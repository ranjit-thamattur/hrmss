import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import { configJs, type PortalSettings } from './config.js';

export interface PeakAdminStackProps extends StackProps {
  stage: string;
  /** The portal's Vite build output (services/peak/frontend/dist). */
  distDir: string;
  settings: PortalSettings;
  /** Optional custom domain, e.g. admin.peakhrms.example. Needs certificateArn too. */
  domainName?: string;
  /** ACM certificate for domainName. CloudFront only accepts certificates in us-east-1. */
  certificateArn?: string;
}

/**
 * Peak admin portal: private S3 bucket behind CloudFront (Origin Access Control). Deployed to Peak's own AWS account only.
 * Hashed files under assets/ are cached for a year; index.html and config.js are never cached and are invalidated on deploy.
 */
export class PeakAdminStack extends Stack {
  constructor(scope: Construct, id: string, props: PeakAdminStackProps) {
    super(scope, id, props);
    const { distDir, settings, domainName, certificateArn, stage } = props;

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
    const entry = new s3deploy.BucketDeployment(this, 'DeployEntry', {
      sources: [
        s3deploy.Source.data('index.html', readFileSync(indexFile, 'utf8')),
        s3deploy.Source.data('config.js', configJs(settings)),
      ],
      destinationBucket: bucket,
      cacheControl: [s3deploy.CacheControl.fromString('no-cache')],
      prune: false,
      distribution,
      distributionPaths: ['/', '/index.html', '/config.js'],
      memoryLimit: 512,
    });
    entry.node.addDependency(assets);

    new CfnOutput(this, 'PortalUrl', { value: `https://${domainName || distribution.distributionDomainName}/` });
    new CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
  }
}
