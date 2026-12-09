import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { configJs, portalSettings, tenantConfigJs } from '../lib/config.js';
import { PeakAdminStack, type PeakAdminStackProps } from '../lib/peak-admin-stack.js';

function fakeDist(): string {
  const dir = mkdtempSync(join(tmpdir(), 'peak-dist-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><script src="./config.js"></script>');
  writeFileSync(join(dir, 'config.js'), 'window.__PEAK_CONFIG__ = {};');
  writeFileSync(join(dir, 'assets', 'index-abc.js'), 'console.log(1)');
  return dir;
}

function fakeTenantDist(): string {
  const dir = mkdtempSync(join(tmpdir(), 'tenant-dist-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><script src="/config.js"></script>');
  writeFileSync(join(dir, 'config.js'), 'window.__PEAK_TENANT_CONFIG__ = {};');
  writeFileSync(join(dir, 'assets', 'index-def.js'), 'console.log(2)');
  return dir;
}

function synth(extra: Partial<PeakAdminStackProps> = {}): Template {
  const stack = new PeakAdminStack(new App(), 'Test', {
    stage: 'test', distDir: fakeDist(), tenantDistDir: fakeTenantDist(), settings: portalSettings('https://tenant.example.test/'),
    env: { account: '111111111111', region: 'ap-south-1' }, ...extra,
  });
  return Template.fromStack(stack);
}

test('bucket is private, encrypted, TLS-only and kept on stack deletion', () => {
  const t = synth();
  t.hasResource('AWS::S3::Bucket', {
    DeletionPolicy: 'Retain',
    Properties: Match.objectLike({
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
      VersioningConfiguration: { Status: 'Enabled' },
    }),
  });
  t.hasResourceProperties('AWS::S3::BucketPolicy', {
    PolicyDocument: Match.objectLike({
      Statement: Match.arrayWith([Match.objectLike({ Effect: 'Deny', Condition: { Bool: { 'aws:SecureTransport': 'false' } } })]),
    }),
  });
});

test('CloudFront reads the bucket through Origin Access Control and forces HTTPS', () => {
  const t = synth();
  t.resourceCountIs('AWS::CloudFront::OriginAccessControl', 2);
  t.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      DefaultRootObject: 'index.html',
      DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
    }),
  });
  t.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
    ResponseHeadersPolicyConfig: Match.objectLike({
      SecurityHeadersConfig: Match.objectLike({ FrameOptions: { FrameOption: 'DENY', Override: true } }),
    }),
  });
});

test('index.html and config.js are deployed uncached and invalidated; assets are cached', () => {
  const t = synth();
  t.hasResourceProperties('Custom::CDKBucketDeployment', { SystemMetadata: { 'cache-control': 'public, max-age=31536000, immutable' }, Prune: false });
  t.hasResourceProperties('Custom::CDKBucketDeployment', {
    SystemMetadata: { 'cache-control': 'no-cache' },
    DistributionPaths: ['/', '/index.html', '/config.js'],
  });
});

test('custom domain needs a us-east-1 certificate', () => {
  assert.throws(() => synth({ domainName: 'admin.example.test' }), /given together/);
  assert.throws(() => synth({ domainName: 'admin.example.test', certificateArn: 'arn:aws:acm:ap-south-1:111111111111:certificate/x' }), /us-east-1/);
  const t = synth({ domainName: 'admin.example.test', certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/x' });
  t.hasResourceProperties('AWS::CloudFront::Distribution', { DistributionConfig: Match.objectLike({ Aliases: ['admin.example.test'] }) });
});

test('config.js only accepts public http(s) URLs', () => {
  assert.equal(configJs(portalSettings()), 'window.__PEAK_CONFIG__ = {"tenantPreviewUrl":"","portalMetricsUrl":""};\n');
  assert.throws(() => portalSettings('javascript:alert(1)'), /must start with http/);
  assert.throws(() => portalSettings('https://x.test/"};alert(1)//'), /not allowed/);
  assert.throws(() => portalSettings('', 'ftp://metrics.test'), /must start with http/);
});

test('missing frontend build stops synth with a clear message', () => {
  assert.throws(() => new PeakAdminStack(new App(), 'NoBuild', { stage: 'test', distDir: '/nonexistent', tenantDistDir: fakeTenantDist(), settings: portalSettings() }), /npm run build:web/);
});

test('configuration bucket is private and versioned; the function may only PutObject under configurations/', () => {
  const t = synth();
  t.resourceCountIs('AWS::S3::Bucket', 3);
  t.hasResourceProperties('AWS::S3::Bucket', {
    VersioningConfiguration: { Status: 'Enabled' },
    CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedMethods: ['POST'] })] },
    PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
  });
  const policies = Object.values(t.findResources('AWS::IAM::Policy')).filter(p => JSON.stringify(p).includes('configurations/*'));
  assert.equal(policies.length, 1);
  const statements = (policies[0] as any).Properties.PolicyDocument.Statement;
  const actions = statements.flatMap((s: any) => [s.Action].flat());
  assert.ok(actions.every((a: string) => a.startsWith('s3:PutObject') || a.startsWith('s3:Abort')), `unexpected actions: ${actions}`);
});

test('upload API is throttled and reached through CloudFront /api/* without caching', () => {
  const t = synth();
  t.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: 'POST /api/configuration-uploads' });
  t.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
    StageName: '$default',
    DefaultRouteSettings: { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 },
  });
  t.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      CacheBehaviors: [Match.objectLike({ PathPattern: '/api/*', ViewerProtocolPolicy: 'https-only', CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad' })],
    }),
  });
  t.hasResourceProperties('AWS::Lambda::Function', { Runtime: 'nodejs22.x', Environment: { Variables: { CONFIG_BUCKET: Match.anyValue() } } });
});

test('config.js tells the portal where to ask for upload URLs', () => {
  assert.match(configJs(portalSettings(), { configUploadUrl: '/api/configuration-uploads' }), /"configUploadUrl":"\/api\/configuration-uploads"/);
});

test('missing tenant app build stops synth with a clear message', () => {
  assert.throws(() => new PeakAdminStack(new App(), 'NoTenant', { stage: 'test', distDir: fakeDist(), tenantDistDir: '/nonexistent', settings: portalSettings() }), /tenant app build/);
});

test('demo tenant site: private bucket behind its own CloudFront, uncached entry files', () => {
  const t = synth({ settings: portalSettings() });
  t.resourceCountIs('AWS::CloudFront::Distribution', 2);
  t.hasResourceProperties('AWS::CloudFront::Distribution', { DistributionConfig: Match.objectLike({ Comment: 'Peak tenant HRMS demo (test)' }) });
  t.resourceCountIs('Custom::CDKBucketDeployment', 4);
  t.hasOutput('TenantDemoUrl', {});
});

function entryMarkers(t: Template): Record<string, string> {
  // Which distribution each DeployEntry's config.js refers to (Source.data deploy-time values become SourceMarkers).
  const out: Record<string, string> = {};
  for (const [id, r] of Object.entries(t.findResources('Custom::CDKBucketDeployment')) as [string, any][]) {
    if (!id.includes('DeployEntry')) continue;
    out[id.startsWith('TenantDemo') ? 'tenant' : 'portal'] = JSON.stringify(r.Properties.SourceMarkers ?? null);
  }
  return out;
}

test('each config.js points at the other site, filled in at deploy time', () => {
  const t = synth({ settings: portalSettings() });
  const markers = entryMarkers(t);
  assert.match(markers.portal, /"TenantDemoDistribution[0-9A-F]+","DomainName"/);
  assert.match(markers.tenant, /\["Distribution[0-9A-F]+","DomainName"/);
});

test('an explicit tenantPreviewUrl overrides the demo site; the demo still learns the portal address', () => {
  const t = synth({ settings: portalSettings('https://tenant.example.test/') });
  const markers = entryMarkers(t);
  assert.doesNotMatch(markers.portal, /TenantDemoDistribution/);
  assert.match(markers.tenant, /\["Distribution[0-9A-F]+","DomainName"/);
});

test('with a custom domain the demo tenant trusts that domain', () => {
  const t = synth({ settings: portalSettings(), domainName: 'admin.example.test', certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/x' });
  assert.equal(entryMarkers(t).tenant, 'null');
});

test('tenant config.js carries only the admin portal address', () => {
  assert.equal(tenantConfigJs('https://admin.example.test/'), 'window.__PEAK_TENANT_CONFIG__ = {"adminPortalUrl":"https://admin.example.test/"};\n');
});
