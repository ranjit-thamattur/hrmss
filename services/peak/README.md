# peak

Peak's own platform service: the admin portal for configuring client groups, first-admin invitations and platform metrics.
Deployed to Peak's AWS account only, never into a client's account. It talks to client deployments only through their
published APIs, never their databases.

- `frontend/` - the admin portal (port 5174 locally).
- `infra/` - AWS CDK: hosts the portal, plus a demo copy of the tenant app for Open workspace, on S3 + CloudFront in Peak's account.
- `backend/` - not built yet.
