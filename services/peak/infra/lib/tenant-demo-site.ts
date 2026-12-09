import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import { Construct } from 'constructs';

export interface TenantDemoSiteProps {
  stage: string;
  /** The tenant HRMS frontend's Vite build output (services/hrms-core/frontend/dist). */
  distDir: string;
  headers: cloudfront.IResponseHeadersPolicy;
}

/**
 * A shared DEMO copy of the tenant HRMS frontend, hosted in Peak's account so Open workspace works from the deployed
 * portal. It only shows configuration the portal sends it (no backend, no client data). Real clients get their own
 * deployment in their own AWS account.
 */
export class TenantDemoSite extends Construct {
  readonly bucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;
  readonly url: string;
  private readonly indexFile: string;
  private readonly assets: s3deploy.BucketDeployment;

  constructor(scope: Construct, id: string, props: TenantDemoSiteProps) {
    super(scope, id);
    const { distDir, headers, stage } = props;
    this.indexFile = join(distDir, 'index.html');
    if (!existsSync(this.indexFile)) {
      throw new Error(`No tenant app build at ${distDir}. Run "npm run build:web" (or npm run build in services/hrms-core/frontend) first.`);
    }

    this.bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(30) }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `Peak tenant HRMS demo (${stage})`,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: headers,
        compress: true,
      },
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
    });
    this.url = `https://${this.distribution.distributionDomainName}/`;

    this.assets = new s3deploy.BucketDeployment(this, 'DeployAssets', {
      sources: [s3deploy.Source.asset(distDir, { exclude: ['index.html', 'config.js'] })],
      destinationBucket: this.bucket,
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
      prune: false,
      memoryLimit: 512,
    });
  }

  /** Deploys index.html and this site's config.js (uncached, invalidated). configJsText may contain deploy-time values. */
  deployEntry(configJsText: string): void {
    const entry = new s3deploy.BucketDeployment(this, 'DeployEntry', {
      sources: [
        s3deploy.Source.data('index.html', readFileSync(this.indexFile, 'utf8')),
        s3deploy.Source.data('config.js', configJsText),
      ],
      destinationBucket: this.bucket,
      cacheControl: [s3deploy.CacheControl.fromString('no-cache')],
      prune: false,
      distribution: this.distribution,
      distributionPaths: ['/', '/index.html', '/config.js'],
      memoryLimit: 512,
    });
    entry.node.addDependency(this.assets);
  }
}
