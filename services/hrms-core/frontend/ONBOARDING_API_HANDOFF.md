# Onboarding frontend and API integration handoff

> **Current entry flow — 2026-12-07:** The old 5173 platform console is removed on `codex/admin-tenant-demo-handoff`. Begin at the independent admin portal on 5174 and choose Open workspace for a Ready demo tenant. [Current bridge guide](../../peak/admin-frontend/docs/DEMO_WORKSPACE_HANDOFF.md) supersedes older client-list/group-launch/invitation navigation below. Earlier ZIPs and feature branches are unchanged; backend integration and S3 Publish remain pending.

> **2026-12-07 update:** [Phase 6–7 handoff](PHASE6_7_HANDOFF.md) describes the newer stable parent IDs, N-layer company/outlet hierarchy, shared CSV/individual employee entry, branch boundaries and integration dependencies. **These remain frontend previews with no backend connection. Phase 5 S3 Publish is deferred to Renjith’s contract.** Earlier sections below are historical context; use the newer handoff for these fields and flows.

Updated: **2026-12-04** (Asia/Kolkata)

**NO BACKEND APIs ARE CONNECTED TO OUR CURRENT ONBOARDING UI. The six-step group wizard, branded login and ten-step company setup remain frontend previews. JSON downloads and localStorage are demo persistence only; no real client, admin login, company database record or backend go-live is created by these actions.**

Use the updated [Group onboarding integration and demo guide](GROUP_ONBOARDING_HANDOFF.md) as the primary step-by-step handoff. It includes the current six-step JSON format, browser storage, exact files, verified first-run/authentication examples, ten-step API map and proposed integration order.

**TEAMMATE ACTION REQUIRED: production first-run/authentication remains unconnected. The 2026-12-04 frontend invitation composer and recipient details/confirmation screens are local previews only. No email is sent and no admin is created. Connect token verification, server deployment confirmation, first-admin creation and real login/password change using the existing APIs; agree secure invitation delivery separately. See [First-admin invitation handoff](FIRST_ADMIN_INVITATION_HANDOFF.md) and sections 1.1–1.4 of the primary guide.**

UI branch: `feature/PEAKHRMS-171-frontend-wizard-ui`

Backend integration reference: `feature/PEAKHRMS-XXX-wizard-phase1`, PR #6, inspected at commit `5b947926723c150c0285fe4d0c61c1dad48804ba`.

Frontend folder: `D:\Apps\HRMS\services\hrms-core\frontend`

## Current status

**The new group onboarding wizard and ten-step company setup wizard are frontend-only. They are not connected to backend APIs. This UI change adds no backend endpoints. The separate backend phase-1 branch already provides first-run, branding, review and go-live APIs; it does not provide a create-client/provisioning API.**

The work changes the frontend only. Backend code, API contracts, database schema, migrations and infrastructure have not been changed by this UI work. `c1485d0` is the original UI baseline; JSON-export, demo localStorage and handoff additions belong to the subsequent frontend delivery containing this guide. Obtain that delivery commit or current source from Niraj; this Markdown does not deliver those source files by itself. Confirm remote availability from the successful push result; on 2026-12-03 the active GitHub account still reported READ access. No PR into `qa` or merge into `main` is part of this work. The backend phase-1 branch has not been merged into this UI branch.

This document records the current implementation and integration gaps. It does not implement or authorize backend changes. Endpoint references below were checked against the backend phase-1 branch source, not a running backend. That branch is newer than the backend code in this UI checkout.

## Current screen flow and files

```text
Platform console / Client workspaces
  -> Onboard new group (six steps)
  -> Go live & prepare invitation
  -> Invitation composer / local recipient setup preview
  -> Branded login / four role previews
  -> Group workspace
  -> Company setup (ten steps)
  -> Review & go live
  -> Operational module screens
```

| Area | Frontend implementation | Styling / supporting code |
| --- | --- | --- |
| Master admin console and six-step group onboarding | [src/PlatformConsole.jsx](src/PlatformConsole.jsx), `GroupWizard` component | [src/platform.css](src/platform.css) |
| Branded login and role selection | [src/TenantLogin.jsx](src/TenantLogin.jsx) | [src/tenantLogin.css](src/tenantLogin.css) |
| Ten-step company setup | [src/TenantOnboarding.jsx](src/TenantOnboarding.jsx), `TenantOnboarding` component | [src/onboarding.css](src/onboarding.css) |
| New-group module screens and actions | [src/GroupWorkspace.jsx](src/GroupWorkspace.jsx) | [src/groupWorkspace.css](src/groupWorkspace.css) |
| Employee mapping, numbering, payroll preview, navigation and CSV exports | [src/tenantWorkspaceModel.js](src/tenantWorkspaceModel.js) | Pure frontend helpers |
| CSV validation, row corrections and import numbering | [src/tenantImport.js](src/tenantImport.js) | Browser-local file processing |
| Six-step group JSON and browser persistence | [src/groupOnboardingExport.js](src/groupOnboardingExport.js), [src/demoGroupStorage.js](src/demoGroupStorage.js) | Versioned mock snapshots, `peak-demo-groups-v1` storage key |
| Separate Step 10 company JSON | [src/tenantSetupExport.js](src/tenantSetupExport.js) | Captured setup records and frontend review results; not an API body |
| Application entry and Hotel Vivek demo integration | [src/App.jsx](src/App.jsx), [src/main.jsx](src/main.jsx) | Existing Hotel Vivek sample screens remain separate |

The six group steps are Group profile, Brand & experience, Company structure, Modules & defaults, Primary admin, and Review & launch.

### Browser URLs

The Vite development URL is `http://localhost:5173/`. These screens switch using React state (`view`, `page` and wizard step state). Separate browser routes such as `/group-onboarding` and `/company-setup` have **not** been implemented. Internal screen identifiers such as `W4` are not API endpoints or URL paths.

### State and side effects

- Explicit draft save/group launch stores the six-step group configuration in localStorage under `peak-demo-groups-v1`. Reload restores group cards and branding on the same origin/profile. Unsaved edits, subsequent company setup, operational records and selected roles remain in React memory and reset. Saved groups do not migrate automatically between localhost, 127.0.0.1, devices or browser profiles.
- Group launch downloads the six-step mock JSON, stores its group configuration, sets the local client status to `Live` and opens its administrator invitation composer. Its setup link opens a local recipient preview; Open workspace still opens role login. Company setup launch sets `setupData.live` to `true` and has a separate Step 10 JSON download. These are separate UI actions, not backend activation or provisioning. No endpoint accepts the full mock export as a create-client request.
- The displayed `<group>.peakhr.app` address is preview text. Launch does not create DNS, hosting, a database or a deployed tenant workspace.
- New logo uploads use embedded data URLs for JSON/localStorage portability; they do not upload an asset to a backend. Current UI limits/formats differ from the real branding-upload API; see the primary guide.
- HR Manager, Department head, General Manager and Employee are role previews. Role selection, Google, Microsoft and Phone OTP buttons do not authenticate an account or send an OTP.
- Admin invitation and resend actions update the preview only; they send no email.
- Imports, approvals, payroll calculations, settlements and chat summaries operate on frontend records. They do not submit backend writes, transfer money or call an AI service.
- The older Hotel Vivek demo separately uses localStorage keys `peak-tenant-onboarding-v3` and `peak-brain-conversations-v2`. Do not treat those demo records as persisted new-client data.

## Existing backend API references — not wired to these screens

The Vite configuration proxies `/api` to `http://localhost:8000`. A configured proxy does not mean the wizard calls the API. See [vite.config.js](vite.config.js).

Backend OpenAPI documentation is exposed at `/docs`, with the specification at `/openapi.json`. Inspect the running environment's specification before implementing payloads.

### Group / client onboarding gap

`GET /api/setup/client` reads the authenticated client's deployment configuration. It is **not** a client-directory or create-group endpoint. Each client is deployed in its own AWS account/database from `client.yaml`; first-run setup uses the deployment's setup token.

The backend phase-1 branch provides `GET /api/first-run`, `POST /api/first-run/verify` and `POST /api/first-run/admin` for a deployment's first administrator. It also provides public `GET /api/branding`, `PUT /api/setup/branding` and `POST /api/setup/branding/logo`. These APIs are not connected to this frontend yet. They do not create new client deployments.

The platform directory and create-client wizard remain mock-ups. Confirm their intended production scope with Priyanka before integration. Existing accepted decisions also specify no chatbot inside HRMS; a future Ask Brain link is tracked under PEAKHRMS-131. The embedded chats in this UI are prototypes pending that product confirmation.

### Ten-step company setup reference

These are related existing resources, not a completed one-to-one integration mapping.

| Wizard step | Existing API resource paths | Integration notes |
| --- | --- | --- |
| 0. First-run and masters | `/api/first-run`, `/api/first-run/verify`, `/api/first-run/admin`, `/api/setup/master-items?master_type=outlet_category` | First-run creates the first admin for an existing deployment. Masters support `POST /{rid}/customise` and `POST /{rid}/reset`; role scope still applies. |
| 1. Legal entities | `/api/setup/legal-entities`, `/api/setup/states`, `/api/setup/entity-signatories` | Phase 1 adds `parent_legal_entity_rid`, entity levels and employer/grouping-only entities. Signatories are separate dated records. Resolve state names to backend references. |
| 2. Outlets | `/api/setup/outlets` | An outlet belongs to one legal entity. Send its address to create a physical site automatically, or use `location_rid` for an existing site. `parent_outlet_rid` maps to Inside; categories come from masters. |
| 3. Registrations | `/api/setup/statutory-registrations` | Map UI labels, statuses and scopes to the backend enum/reference fields; do not submit the UI record unchanged. |
| 4. Bank accounts | `/api/setup/bank-accounts` | Inspect the actual schema for account handling. The UI retains only the account's last four digits after save; this cannot supply a full account number later. |
| 5. Organisation | `/api/setup/departments`, `/api/setup/department-entities`, `/api/setup/designations`, `/api/setup/cost-centres`, `/api/hr/grades`, `/api/hr/employment-types` | Resolve UI codes and labels to backend records and relationship references. |
| 6. Numbering | `/api/setup/number-series`, `GET /api/setup/number-series/{rid}/preview` | Replace local number generation with the backend's numbering rules and allocation flow. Preview does not allocate a number. |
| 7. Time setup | `/api/setup/holiday-calendars`, `/api/hr/shifts`, `/api/hr/weekly-offs` | Map holiday coverage to location references and map UI time/pattern fields to API fields. |
| 8. Users & roles | `/api/users`, `/api/setup/role-permissions` | User creation returns a temporary password; it does not establish the preview's email invitation/resend flow. Load authenticated roles, scope and permissions from `/api/auth/me`. |
| 9. Import employees | `GET /api/employee/import/template.xlsx`, `POST /api/employee/import` | Available through the configured employee package. Use `dry_run=true` first; inspect mapping, person/job grouping and row report schemas. The backend supports Excel or CSV employee imports. |
| 10. Review & go live | `GET /api/setup/review`, `POST /api/setup/review/runs`, `GET /api/setup/go-live`, `POST /api/setup/go-live`, `POST /api/setup/go-live/cancel` | Use the stored-data structure tree, checklist, blockers and warnings. Launch requires a fresh backend review and permission; UI launch flags currently remain local. |

Steps 3-8 have existing resource APIs, but the backend wizard document schedules additional wireframe features in later phases. Available resource CRUD does not mean every screen field or workflow is already supported.

### Common catalogue resource operations

For resources generated by `setup.py`, the route pattern is:

```text
GET    {resource}                   List records
POST   {resource}                   Create, when the resource is creatable
GET    {resource}/{rid}             Read a record
PUT    {resource}/{rid}             Update from an effective date
GET    {resource}/{rid}/history     Read versions
POST   {resource}/{rid}/deactivate  Deactivate
POST   {resource}/{rid}/reactivate  Reactivate
POST   {resource}/{rid}/end         End a dated record
GET    {resource}/template.xlsx     Download the backend Excel template
POST   {resource}/import            Import, when supported (file + dry_run)
```

For example, `{resource}` can be `/api/setup/legal-entities`. Generic resource deletion is refused with HTTP 405; use the supported lifecycle operations. `/api/users` has its own router and uses `/{user_id}/activate`, not the generic `reactivate` suffix.

The generic catalogue importer uses Excel templates; the dedicated employee importer in phase 1 supports Excel or CSV. The frontend preview processes CSV locally. Inspect each endpoint's template and response before wiring imports; field mappings and dry-run reports are not automatically interchangeable.

Catalogue lists return `{total, page, size, as_of, items}`. Other list endpoints, including `/api/users` and saved review runs, return arrays. Use `rid` for catalogue record URLs; users and review runs have their own identifiers. Match the endpoint schema rather than assuming one universal envelope.

### Authentication, approvals and audit

```text
POST /api/auth/login
POST /api/auth/new-password
GET  /api/auth/me
GET  /api/health
GET  /api/setup/changes
POST /api/setup/changes/{change_id}/approve
POST /api/setup/changes/{change_id}/reject
GET  /api/setup/audit
```

`/api/setup/changes` handles backend pending changes, including backdated record updates. It is not the same as the preview's leave or payroll approvals inbox.

## Integration requirements and known differences

1. Read the backend contract first. UI objects use local string IDs, codes and labels; the backend commonly uses numeric `rid` references and different field names. Add explicit request/response mapping.
2. Resolve the tenant from authenticated backend context. The backend schema ignores a submitted `client_id`; selecting a client in the platform preview is not server-side tenant authorization. Enforce permissions and data scope on the server, not just through hidden navigation.
3. Preserve backend effective dating and approval behavior. Creates use `valid_from` / `valid_to`; updates use `effective_from` / `change_reason`. HTTP 202 can indicate a pending approval rather than an applied change.
4. Replace preview readiness rules with `/api/setup/review`. The UI currently requires PF, ESI, GST and professional-tax entries for each entity (allowing an Exempt status). Phase 1 treats missing PF/ESI/PT as warnings, distinguishes grouping-only entities from employers, and requires other conditions such as employer numbering. Do not treat the preview checklist as an agreed statutory rule.
5. Separate group provisioning from company record creation. Creating legal entities through the existing setup API does not create a new tenant, database, deployment or platform client account.
6. Replace preview-only persistence and feedback with server results, loading states and recoverable errors. Rehydrate saved records after refresh and handle retries without duplicate creations/imports.
7. Establish contracts for operational modules separately. Working frontend payroll, leave, performance, circular and settlement screens do not demonstrate matching backend APIs. The catalogue resources listed here must not be assumed to implement those workflows.
8. Keep mock data, local payroll formulas and preview chat summaries separate from production business rules. Real invitations, SSO/OTP, payments and AI responses require their own confirmed integrations.
9. Preserve API error details and handle HTTP 401, 403, 404, 409 and 422 explicitly. Outside-scope requests can return 403 as well as 404. The UI must show HTTP 202 as pending approval rather than a completed update.

## Source references

Authoritative phase-1 sources (pinned to the inspected backend commit):

- [Wizard phase-1 contract and staged rollout](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/docs/features/08-company-setup-wizard.md)
- [Data dictionary](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/docs/data-dictionary.md)
- [Phase-1 backend router registration](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/services/hrms-core/backend/app/main.py)

The relative links below point at this checkout's older backend for context. Read the phase-1 versions when implementing the new endpoints:

- [Backend route registration](../backend/app/main.py)
- [Resource paths, fields, enums and relationships](../backend/app/core/specs.py)
- [Generated request schemas and effective dating](../backend/app/core/schemas.py)
- [Generic setup routes, client read, changes and audit](../backend/app/routers/setup.py)
- [Authentication routes](../backend/app/routers/auth.py)
- [User management routes](../backend/app/routers/users.py)
- [Conditional client-package loading](../backend/app/client_package.py)
- [Hotel Vivek employee routes](../../hotel_vivek_backend/hotel_vivek/api/employees.py)

## Local verification

From the frontend folder:

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

Historical frontend verification on 2026-12-03 passed 14 automated tests and the production build. Tests cover CSV/import handling, numbering, company/outlet isolation, payroll/role previews, JSON snapshots and demo storage restore/failure. Browser checks also verified draft save/reload, launch download and restored branded login. These checks do not verify live API integration, authentication, tenant provisioning or backend persistence. Tests/build were not rerun for this documentation-only update.
