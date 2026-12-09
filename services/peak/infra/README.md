# Peak admin portal infrastructure (AWS CDK)

Hosts `../frontend` (the admin portal) and a **demo copy of the tenant HRMS frontend** (`../../hrms-core/frontend`) on **S3 + CloudFront** in **Peak's own AWS account, 543187302175** (`peakAccount` in `cdk.json`).
Never deploy this into a client account: `cdk synth`/`deploy` stop with an error if your AWS credentials are for any other account.

What it creates (stack `PeakAdminPortal-<stage>`):

- A private S3 bucket: public access blocked, encrypted, HTTPS only, versioned (old versions kept 30 days), kept if the stack is deleted.
- A CloudFront distribution reading the bucket through Origin Access Control, HTTPS only, HTTP/2 and 3, price class 200 (includes India), with security headers (HSTS, no framing, nosniff, referrer and permissions policy).
- Two uploads: hashed files under `assets/` cached for a year, and `index.html` + `config.js` with `no-cache`, invalidated on every deploy.
- **Demo tenant app** (`TenantDemoUrl` output): its own private bucket and CloudFront distribution, same headers and caching.
  Open workspace opens it. The two `config.js` files point at each other, filled in at deploy time: the portal gets
  `tenantPreviewUrl` = the demo site, the demo gets `adminPortalUrl` = the portal (the only origin it accepts configuration
  from). It shows only what the portal sends it: no backend, no client data. Real clients run their own copy in their own
  AWS account; this one is for demos and QA.
- **Configuration uploads**: when a group configuration is saved, the portal saves its JSON to a second private, versioned
  bucket (`ConfigBucketName` output) at `configurations/<groupId>/configuration.json`. Every save is kept as an S3 version.
  - `POST /api/configuration-uploads` with `{"groupId": "..."}` (same address as the portal; CloudFront sends `/api/*` to an
    HTTP API, never cached) returns a **pre-signed S3 POST**: `{ method, url, fields, key, expiresAt, maxBytes }`.
  - The browser posts the JSON to `url` with `fields` and the file last. S3 enforces what was signed: that exact key,
    `Content-Type: application/json`, 2 bytes to 256 KB, valid 5 minutes. No AWS credentials reach the browser.
  - The Lambda (`lambda/presign-config-upload.ts`) may only `PutObject` under `configurations/`. The API is throttled to
    2 requests/second (burst 5).
  - **There is no sign-in in front of the portal or this API yet.** Anyone who finds the URL can upload a configuration
    file. Put Cognito (or another authorizer) in front before real client data is saved here.

## Settings

Passed as CDK context (`-c name=value`). `config.js` is generated from them per environment, so one build serves every stage.
They are public URLs only: every browser can read them.

| Context | Default | Meaning |
| --- | --- | --- |
| `stage` | `dev` | Environment name; stack is `PeakAdminPortal-<stage>` |
| `tenantPreviewUrl` | the demo tenant site | Tenant HRMS frontend opened by Open workspace; set only to use another one |
| `portalMetricsUrl` | empty | Live metrics endpoint; empty means not configured |
| `domainName` | empty | Custom domain, e.g. `admin.example.com` (DNS record not created here) |
| `certificateArn` | empty | ACM certificate for `domainName`, **must be in us-east-1** |

## Deploy

Requires Node 22.12+ and AWS credentials for account 543187302175. The stack goes to **us-east-1** (`peakRegion` in `cdk.json`), where CDK is already bootstrapped and where CloudFront certificates must live anyway. Another region needs a one-time `npx cdk bootstrap aws://543187302175/<region>` first.

```bash
cd services/peak/infra
npm ci
npm test                      # stack tests
npm run deploy -- -c stage=prod
```

`npm run deploy` installs, tests and builds both frontends first, then runs `cdk deploy`. The `PortalUrl` output is the address.
With a custom domain, point a CNAME (or Route 53 alias) for `domainName` at the `DistributionDomainName` output.

`npm run synth` and `npm run diff` show what would change without deploying.
