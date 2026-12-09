import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import { CONFIG_UPLOAD_PATH, configJs, tenantConfigJs, type PortalSettings } from './config.js';
import { TenantDemoSite } from './tenant-demo-site.js';

export interface PeakAdminStackProps extends StackProps {
  stage: string;
  /** The portal's Vite build output (services/peak/frontend/dist). */
  distDir: string;
  /** The tenant HRMS frontend's build output (services/hrms-core/frontend/dist), hosted as a shared demo. */
  tenantDistDir: string;
  settings: PortalSettings;
  /** Optional custom domain, e.g. admin.peakhrms.example. Needs certificateArn too. */
  domainName?: string;
  /** ACM certificate for domainName. CloudFront only accepts certificates in us-east-1. */
  certificateArn?: string;
}

/**
 * Peak admin portal: private S3 bucket behind CloudFront (Origin Access Control). Deployed to Peak's own AWS account only.
 * Hashed files under assets/ are cached for a year; index.html and config.js are never cached and are invalidated on deploy.
 * /api/configuration-uploads (Lambda behind a throttled HTTP API, same address) hands out pre-signed S3 POSTs so the portal
 * can save each group's configuration JSON to a private, versioned bucket without any AWS credentials in the browser.
 * A second S3 + CloudFront site hosts a demo copy of the tenant HRMS frontend for Open workspace (TenantDemoSite).
 */
export class PeakAdminStack extends Stack {
  constructor(scope: Construct, id: string, props: PeakAdminStackProps) {
    super(scope, id, props);
    const { distDir, tenantDistDir, settings, domainName, certificateArn, stage } = props;

    const indexFile = join(distDir, 'index.html');
    if (!existsSync(indexFile)) {
      throw new Error(`No portal build at ${distDir}. Run "npm run build:web" (or npm run build in services/peak/frontend) first.`);
    }
    if (!!domainName !== !!certificateArn) {
      throw new Error('domainName and certificateArn must be given together.');
    }
    if (certificateArn && !certificateArn.startsWith('arn:aws:acm:us-east-1:')) {
      throw new Error('CloudFront needs an ACM certificate in us-east-1.');
    }

    // Private bucket: no public access, only CloudFront can read it.
    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(30) }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Security headers for every response.
    const headers = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      comment: `Peak admin portal (${stage}) security headers`,
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), includeSubdomains: true, override: true },
      },
      customHeadersBehavior: {
        customHeaders: [{ header: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()', override: true }],
      },
    });

    // ---- Demo tenant HRMS frontend (Open workspace target). Its config.js gets this portal's address, and the portal's
    // config.js gets its address, both filled in at deploy time, unless tenantPreviewUrl is set explicitly.
    const tenantDemo = new TenantDemoSite(this, 'TenantDemo', { stage, distDir: tenantDistDir, headers });

    // ---- Group configuration uploads: the portal saves each group's configuration JSON here, through a pre-signed POST.
    // Private, encrypted, versioned (every save is kept as a version), kept if the stack is deleted.
    const configBucket = new s3.Bucket(this, 'ConfigBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      removalPolicy: RemovalPolicy.RETAIN,
      // The browser posts the file straight to S3. Who may upload what is decided by the signed policy, not by CORS;
      // a custom domain narrows it further. ('*' otherwise: the CloudFront address would make a dependency loop.)
      cors: [{
        allowedMethods: [s3.HttpMethods.POST],
        allowedOrigins: domainName ? [`https://${domainName}`] : ['*'],
        allowedHeaders: ['*'],
        maxAge: 3000,
      }],
    });

    const presignFn = new NodejsFunction(this, 'PresignConfigUpload', {
      entry: fileURLToPath(new URL('../lambda/presign-config-upload.ts', import.meta.url)),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      environment: { CONFIG_BUCKET: configBucket.bucketName },
      bundling: { externalModules: [], format: OutputFormat.CJS, minify: true, sourceMap: false },
      logGroup: new logs.LogGroup(this, 'PresignConfigUploadLogs', {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      description: `Peak admin portal (${stage}): pre-signed S3 POST for group configuration JSON`,
    });
    // Signing a POST for a key needs PutObject on it; nothing else (no read, no delete, no other prefix).
    configBucket.grantPut(presignFn, 'configurations/*');

    // HTTP API, throttled: there is no sign-in in front of the portal yet, so keep abuse cheap.
    const api = new apigw.HttpApi(this, 'Api', { apiName: `peak-admin-${stage}`, createDefaultStage: false });
    api.addRoutes({
      path: CONFIG_UPLOAD_PATH,
      methods: [apigw.HttpMethod.POST],
      integration: new HttpLambdaIntegration('PresignConfigUploadIntegration', presignFn),
    });
    new apigw.HttpStage(this, 'ApiStage', {
      httpApi: api,
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 2, burstLimit: 5 },
    });

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `Peak admin portal (${stage})`,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        // Follows each object's Cache-Control, set by the two deployments below.
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: headers,
        compress: true,
      },
      // /api/* goes to the API on the portal's own address: no CORS, no API URL to configure, never cached.
      additionalBehaviors: {
        '/api/*': {
          origin: new origins.HttpOrigin(`${api.apiId}.execute-api.${this.region}.${this.urlSuffix}`),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy: headers,
        },
      },
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200, // includes India
      // TLS 1.2+ applies only with a custom certificate; the default *.cloudfront.net certificate has a fixed policy.
      ...(domainName && certificateArn
        ? {
            domainNames: [domainName],
            certificate: acm.Certificate.fromCertificateArn(this, 'Certificate', certificateArn),
            minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
          }
        : {}),
    });

    // 1) Build files (hashed names): cached for a year. Old files are kept so open tabs keep working after a deploy.
    const assets = new s3deploy.BucketDeployment(this, 'DeployAssets', {
      sources: [s3deploy.Source.asset(distDir, { exclude: ['index.html', 'config.js'] })],
      destinationBucket: bucket,
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
      prune: false,
      memoryLimit: 512,
    });

    // 2) index.html and this environment's config.js: never cached, deployed after the files they point to, then invalidated.
    const portalUrl = `https://${domainName || distribution.distributionDomainName}/`;
    const tenantPreviewUrl = settings.tenantPreviewUrl || tenantDemo.url;
    const entry = new s3deploy.BucketDeployment(this, 'DeployEntry', {
      sources: [
        s3deploy.Source.data('index.html', readFileSync(indexFile, 'utf8')),
        s3deploy.Source.data('config.js', configJs({ ...settings, tenantPreviewUrl }, { configUploadUrl: CONFIG_UPLOAD_PATH })),
      ],
      destinationBucket: bucket,
      cacheControl: [s3deploy.CacheControl.fromString('no-cache')],
      prune: false,
      distribution,
      distributionPaths: ['/', '/index.html', '/config.js'],
      memoryLimit: 512,
    });
    entry.node.addDependency(assets);

    tenantDemo.deployEntry(tenantConfigJs(portalUrl));

    new CfnOutput(this, 'PortalUrl', { value: portalUrl });
    new CfnOutput(this, 'TenantDemoUrl', { value: tenantDemo.url });
    new CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
    new CfnOutput(this, 'TenantDemoBucketName', { value: tenantDemo.bucket.bucketName });
    new CfnOutput(this, 'ConfigBucketName', { value: configBucket.bucketName });
  }
}
