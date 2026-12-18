# 0009 - Sign-in in Cognito, company setup scope, N-layer structure (4-Dec sync)

Status: accepted · 2026-12-04 (Renjith, Priyanka, Aayush, Niraj, Aryaman)
Supersedes in part: 0004 (roles in our database) once the Cognito work lands.

| # | Decision | What it means in this repo |
|---|---|---|
| 1 | Cognito handles sign-in, roles and permissions; one user pool per client, in the client's AWS account | Target: no user table and no roles/permissions table here; the API reads roles/permissions from the Cognito JWT claims. **Not done yet**: today `app_users` and role permissions still drive access. To be changed with Renjith's Cognito setup (separate ticket). |
| 2 | First admin is invited manually from the Peak admin portal after the client's AWS is ready; Cognito sends the invite | The browser first-run (`/api/first-run/*`) is no longer part of the flow. Kept in code until #1 is done; removed from the Postman collections. Laptops use `python -m app.admin local-admin`. |
| 3 | Peak admin portal Publish uploads the group JSON to Peak's S3 (pre-signed URL); CDK builds the client's stack; master data moves to a YAML file in the tenant's S3 | Infrastructure (Renjith). The backend keeps reading `client.yaml` and the masters pack at start-up. |
| 4 | Aryaman: company setup only (entities, legal entities, outlets) + CSV employee onboarding; Postman collections for company setup only | `POST /api/setup/wizard/submit` (one final request); `postman/Company-Setup.postman_collection.json`. The first-run/Sunrise demo collection and files are removed. `Peak-HRMS-Core` stays as the CI regression suite. |
| 5 | Entity hierarchy is N-layer | Legal entities (`parent_legal_entity_rid`) and outlets (`parent_outlet_rid`) nest to any depth; sites can be shared by outlets of several companies. Wizard JSON: `parent`, `sites`, `site`. See docs/integration/onboarding-console-backend.md §3. |
| 6 | Employees: both CSV bulk import and single-employee creation | Both exist (`/api/employee/import`, `/api/employee/add`). Next: link assignments to an outlet. |
| 7 | Branches from QA, not main; front end built in parallel, integrated at the end | Niraj: `features/p_admin_portal`. |
