# Peak admin portal infrastructure (AWS CDK)

Hosts `../frontend` on **S3 + CloudFront** in **Peak's own AWS account, 543187302175** (`peakAccount` in `cdk.json`).
Never deploy this into a client account: `cdk synth`/`deploy` stop with an error if your AWS credentials are for any other account.

What it creates (stack `PeakAdminPortal-<stage>`):

- A private S3 bucket: public access blocked, encrypted, HTTPS only, versioned (old versions kept 30 days), kept if the stack is deleted.
- A CloudFront distribution reading the bucket through Origin Access Control, HTTPS only, HTTP/2 and 3, price class 200 (includes India), with security headers (HSTS, no framing, nosniff, referrer and permissions policy).
- Two uploads: hashed files under `assets/` cached for a year, and `index.html` + `config.js` with `no-cache`, invalidated on every deploy.

## Settings

Passed as CDK context (`-c name=value`). `config.js` is generated from them per environment, so one build serves every stage.
They are public URLs only: every browser can read them.

| Context | Default | Meaning |
| --- | --- | --- |
| `stage` | `dev` | Environment name; stack is `PeakAdminPortal-<stage>` |
| `tenantPreviewUrl` | `http://127.0.0.1:5173/` | Tenant HRMS frontend opened by Open workspace |
| `portalMetricsUrl` | empty | Live metrics endpoint; empty means not configured |
| `domainName` | empty | Custom domain, e.g. `admin.example.com` (DNS record not created here) |
| `certificateArn` | empty | ACM certificate for `domainName`, **must be in us-east-1** |

## Deploy

Requires Node 22.12+ and AWS credentials for account 543187302175. The stack goes to **us-east-1** (`peakRegion` in `cdk.json`), where CDK is already bootstrapped and where CloudFront certificates must live anyway. Another region needs a one-time `npx cdk bootstrap aws://543187302175/<region>` first.

```bash
cd services/peak/infra
npm ci
npm test                      # stack tests
npm run deploy -- -c stage=prod -c tenantPreviewUrl=https://<tenant-app-url>/
```

`npm run deploy` installs, tests and builds the frontend first, then runs `cdk deploy`. The `PortalUrl` output is the address.
With a custom domain, point a CNAME (or Route 53 alias) for `domainName` at the `DistributionDomainName` output.

`npm run synth` and `npm run diff` show what would change without deploying.
