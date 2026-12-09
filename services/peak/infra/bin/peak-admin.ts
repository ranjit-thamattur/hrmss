#!/usr/bin/env node
// CDK app for the Peak admin portal. Deploys to Peak's own AWS account only (never a client account).
//   npm run deploy -- -c stage=prod [-c tenantPreviewUrl=https://...] [-c portalMetricsUrl=...] [-c domainName=... -c certificateArn=...]
import { fileURLToPath } from 'node:url';
import { App, Tags } from 'aws-cdk-lib';
import { portalSettings } from '../lib/config.js';
import { PeakAdminStack } from '../lib/peak-admin-stack.js';

const app = new App();
const context = (key: string): string => String(app.node.tryGetContext(key) ?? '').trim();

const stage = context('stage') || 'dev';
if (!/^[a-z][a-z0-9-]{0,19}$/.test(stage)) throw new Error('stage must be lower-case letters, digits and dashes, e.g. dev or prod.');

// Peak's own AWS account (cdk.json "peakAccount"). Stop early if the current credentials belong to any other account,
// e.g. a client's: this portal must never be deployed there.
const account = context('peakAccount');
if (!/^\d{12}$/.test(account)) throw new Error('cdk.json "peakAccount" must be the 12-digit Peak AWS account ID.');
const signedIn = process.env.CDK_DEFAULT_ACCOUNT;
if (signedIn && signedIn !== account) {
  throw new Error(`These AWS credentials are for account ${signedIn}, not Peak's account ${account}. Switch to a Peak profile (e.g. --profile).`);
}

new PeakAdminStack(app, `PeakAdminPortal-${stage}`, {
  stage,
  distDir: fileURLToPath(new URL('../../frontend/dist', import.meta.url)),
  tenantDistDir: fileURLToPath(new URL('../../../hrms-core/frontend/dist', import.meta.url)),
  settings: portalSettings(context('tenantPreviewUrl'), context('portalMetricsUrl')),
  domainName: context('domainName') || undefined,
  certificateArn: context('certificateArn') || undefined,
  env: {
    account,
    // Fixed in cdk.json, not taken from the profile. us-east-1: CDK is bootstrapped there, and CloudFront certificates live there.
    region: context('peakRegion') || 'us-east-1',
  },
  description: `Peak admin portal + demo tenant app (${stage}): S3 + CloudFront`,
});

Tags.of(app).add('service', 'peak-admin-portal');
Tags.of(app).add('stage', stage);
