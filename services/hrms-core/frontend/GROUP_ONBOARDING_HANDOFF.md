# Group onboarding: developer integration and demo guide

> **Current entry flow — 2026-12-07:** The old 5173 platform console is removed on `codex/admin-tenant-demo-handoff`. Begin at the independent admin portal on 5174 and choose Open workspace for a Ready demo tenant. [Current bridge guide](../../peak/admin-frontend/docs/DEMO_WORKSPACE_HANDOFF.md) supersedes older client-list/group-launch/invitation navigation below. Earlier ZIPs and feature branches are unchanged; backend integration and S3 Publish remain pending.

> **2026-12-07 update:** [Phase 6–7 handoff](PHASE6_7_HANDOFF.md) describes the newer stable parent IDs, N-layer company/outlet hierarchy, shared CSV/individual employee entry, branch boundaries and integration dependencies. **These remain frontend previews with no backend connection. Phase 5 S3 Publish is deferred to Renjith’s contract.** Earlier sections below are historical context; use the newer handoff for these fields and flows.

Updated: **2026-12-04** (Asia/Kolkata)

**IMPORTANT — OUR SIX-STEP GROUP ONBOARDING, BRANDED LOGIN AND TEN-STEP COMPANY SETUP ARE NOT CONNECTED TO BACKEND APIs RIGHT NOW. They do not create a real client, authenticate an account, save company records to a database, or perform backend go-live. JSON download and browser localStorage are demo features only. The separate backend already has APIs; connecting this UI to them is still pending.**

**TEAMMATE IMPLEMENTATION REQUIRED — REAL FIRST-RUN IS NOT CONNECTED. The new invitation composer and recipient details/confirmation screen are frontend previews only; no setup key is verified, email delivered or administrator created. Connect secure invitation delivery, server verification/admin creation and real temporary-password login/password change. See [First-admin invitation handoff](FIRST_ADMIN_INVITATION_HANDOFF.md). The lifecycle stages below remain distinct.**

| Reference | Value |
| --- | --- |
| UI branch | `feature/PEAKHRMS-171-frontend-wizard-ui` |
| UI baseline commit | `c1485d0` |
| Local frontend folder | `D:\Apps\HRMS\services\hrms-core\frontend` |
| Backend reference branch | `feature/PEAKHRMS-XXX-wizard-phase1` (PR #6) |
| Backend source inspected | `5b947926723c150c0285fe4d0c61c1dad48804ba` |

The endpoint descriptions below were verified from that backend commit, including a source recheck of first-run, authentication and branding for this update. Backend branches can change; check the running `/openapi.json` before implementing. `c1485d0` is the original UI baseline; JSON-export, localStorage and handoff additions belong to the subsequent frontend delivery containing this guide. Use that delivery's commit from `git log -1`, not the baseline alone. On 2026-12-03, the GitHub access check reported READ for `niraj-peakpa`; remote delivery must be confirmed by a successful push. Obtain the current frontend files or confirmed delivery commit from Niraj before integration. Sending this Markdown alone does not deliver the source files.

## 1. Read this before connecting anything

**The current group onboarding is a frontend prototype. There are no backend API calls in these onboarding/login flows.** It uses React state, local IDs and local validation. Explicit draft save and group launch now persist the six-step group configuration in browser `localStorage`; refresh restores the client cards and branding. Unsaved edits, subsequent ten-step setup, operational records and role sessions for new groups still reset. Neither persistence mechanism is a backend/database connection.

| What works now | What is still missing |
| --- | --- |
| Six-step group wizard, local validation and branded workspace preview | Client provisioning API/infrastructure integration; no create-client endpoint exists in the inspected backend |
| Automatic six-step JSON download on launch and saved group configuration in localStorage | Real first-run/token verification and first-admin creation |
| Four-role login preview and sign-in-method dialogs | Real login/password change, token/session handling and permission-based access |
| Ten-step company setup, local review and separate JSON export | API loading/saving, backend review/go-live, effective-date approvals and record history |

**There are no newly added backend endpoints in this frontend work. Backend code, database schema and migrations are untouched. Nothing has been merged into `main`; no PR into `qa` has been opened as part of this work.**

There are three different concepts:

| Concept | Meaning | Backend support |
| --- | --- | --- |
| Platform client creation | Create a new tenant/deployment, domain, database and AWS resources | No create-client/provisioning API. The platform directory and six-step create-client wizard are mock-ups. |
| First-run setup | Confirm an already provisioned client's configuration and create its first master admin | `/api/first-run`, `/verify`, `/admin` |
| Group/company hierarchy | Create a GROUP legal-entity node and companies/sub-entities inside the current authenticated client | `/api/setup/legal-entities` using parent references and entity levels |

### 1.1 Stage one: platform client creation — prepare the client's HRMS installation

**Purpose:** create the environment in which a new client will run HRMS. Example: Meridian Hospitality becomes a customer and needs its own deployed application, database, domain configuration and AWS resources under the agreed per-client deployment model.

**Inputs and work:** the infrastructure/deployment owner prepares `client.yaml`, the application deployment, database, domain configuration and setup credentials. The first-run setup token must come from that deployment's approved configuration/secret process. Entering a workspace slug in our UI does not reserve or create the domain.

**What our UI does now:** `GroupWizard` in `src/PlatformConsole.jsx` collects six sets of preferences: group profile, branding, company names/codes, modules/defaults, primary admin details, and review/launch. Explicit save/launch writes a demo snapshot to browser localStorage; launch also downloads JSON and opens the administrator invitation composer. Its local link opens a recipient setup preview; Open workspace still opens branded role login.

**What it does not do:** create an AWS account/resource, deploy the application, configure DNS, create a client database or provision a backend tenant. The platform list is a local demo directory, not a server-wide customer directory.

**Backend availability:** the inspected backend has no create-client/provisioning endpoint. `GET /api/setup/client` reads the current deployed client's configuration; it does not create or list all clients. Creating a legal entity is also not a substitute for provisioning.

**Teammate action:** coordinate with the infrastructure/backend owner to obtain the already provisioned deployment URL, current API contract and setup-token process. Confirm with Priyanka whether the production platform console remains a separate mock or needs a separately specified provisioning workflow. Do not invent or assume a create-client API, or submit the exported mock JSON as one request.

**Completion evidence:** the client's actual backend is reachable and exposes its health/OpenAPI documentation with the intended configuration. A local card saying Live is not deployment evidence.

### 1.2 Stage two: first-run setup — create initial administrator access

**Purpose:** initialise administrator access to an HRMS installation that already exists. This stage does not create another deployment or complete the ten-step company setup.

**CURRENT GAP — THE PRODUCTION FIRST-RUN FLOW IS NOT CONNECTED. A frontend-only admin invitation composer and recipient-details/confirmation preview were added on 2026-12-04. They send no email, verify no setup key, create no user and do not implement temporary-password login/password change. The teammate must connect the existing first-run/auth APIs and implement secure invitation delivery. See [First-admin invitation handoff](FIRST_ADMIN_INVITATION_HANDOFF.md). The Primary admin capture and local invitation do not create real accounts.**

The existing backend flow to implement is:

1. Call `GET /api/first-run` when bootstrapping the deployed client's connected UI. `needed: true` means first-run is required. `needed: false` means go to normal sign-in and skip first-admin creation.
2. When needed, show a setup-token entry screen. Call `POST /api/first-run/verify` with `{ "token": "<deployment setup token>" }`.
3. Display the returned deployment details for confirmation. The user is checking an existing client's configuration, not freely creating a new client. If it is wrong, the infrastructure owner must correct it.
4. Collect `full_name`, `email` and `mobile`, and require `details_confirmed: true`. Call `POST /api/first-run/admin` with these values and the same verified setup token. Exact request examples are in section 4.
5. Handle the successful response containing the created user's identifier and temporary password. Present that password once, then continue to real sign-in and the required password-change flow. Do not treat first-admin creation as an authenticated session.
6. Use `POST /api/auth/login`, handle a required-password challenge through `POST /api/auth/new-password`, then load `GET /api/auth/me` for actual roles, scope and permissions.

**Missing frontend pieces for the teammate:** setup-token input; verification/loading/error states; deployment-details confirmation; mobile input; actual admin-create submission; one-time temporary-password handling; real login/password-change forms; and session/permission-driven navigation. Current role preview buttons, Google/Microsoft dialogs and Phone OTP previews are not authentication integrations.

The first-run backend creates a `master_admin`. The UI's Group owner / Group administrator labels have no implemented permission distinction and are not arbitrary roles accepted by this endpoint. Once an active master admin exists, the setup token can no longer be used for first-admin creation. Repeated calls, invalid tokens and unavailable deployments must follow the API error responses, not a local success message.

**Teammate responsibility:** implement these missing frontend screens and wire them to the existing backend contract; no new first-run endpoint is required for the inspected phase-1 flow. Keep setup tokens, passwords and authentication credentials out of demo exports, `peak-demo-groups-v1`, URLs and recordings.

**Completion evidence:** on an isolated fresh deployment, token verification and admin creation succeed through real API calls; subsequent first-run status is `needed: false`; the created administrator can sign in and the UI derives access from `/api/auth/me`. A stored `primaryAdmin` JSON object is not evidence of user creation.

### 1.3 Stage three: group/company hierarchy — organise businesses inside the client

**Purpose:** after authentication, record the business structure within the current client's HRMS. Example: Meridian Hospitality Group is a grouping parent, Meridian Hotels Limited and Meridian Foods Limited are its companies, and each company has its own outlets.

The client/deployment is the outer boundary. A GROUP legal-entity record is a node inside that boundary; despite using the same group name, it is not another client deployment. A grouping-only GROUP node does not need to represent an employing company.

**Backend mapping:** create/read the hierarchy through `/api/setup/legal-entities`. Use master-backed entity levels such as `GROUP` and `COMPANY`, and use the parent's returned `rid` as the child's `parent_legal_entity_rid`. A grouping-only node uses `is_employer: false`; actual employing companies require their supported legal fields and completeness checks. Add authorised signatories through `/api/setup/entity-signatories`. Configure operating locations through `/api/setup/outlets`, not as invented deployment records.

**What our UI does now:** Step 3 of group onboarding stores company names/codes locally. `createTenantSetup(group)` then builds a local company-setup state, and `TenantOnboarding` renders the ten steps. The local string IDs, saved JSON and React updates are not persisted backend entity records.

**Teammate action:** after real authentication, load masters and existing records; map UI names/codes to verified request fields; collect missing required legal inputs; create parent records before dependent children; retain returned `rid` values; and hydrate the ten-step wizard from server records. Map local identities explicitly rather than using `groupId` or a UI entity `id` as a backend `rid`. Submit edits with the effective-date/reason/approval rules documented later in this guide.

**Completion evidence:** the authenticated client can reload the saved parent/child companies, signatories and outlets from the backend. Records remain within the server-authorised client and scope. Adding a second company does not create a second tenant/database/deployment.

### 1.4 The intended sequence and ownership

1. **Infrastructure/deployment owner:** provision the client's HRMS environment through the established deployment process.
2. **Integrating teammate — frontend work pending:** build first-run token verification, deployment confirmation and first-admin creation, then real login/password setup against existing APIs.
3. **Integrating teammate — API integration pending:** connect authenticated group/company hierarchy and the ten-step company setup to backend records, then use the server review/go-live operations.

**FIRST-RUN, GROUP DEMO LAUNCH AND COMPANY GO-LIVE ARE DIFFERENT. The six-step button currently marks a local group preview Live; first-run creates administrator access; company go-live is a later backend decision after setup review. None of the mock Live labels proves that the missing first-run or backend integration has been completed.**

Creating a GROUP legal entity does not provision another tenant. Each client runs in its own deployment, AWS account and database, configured through `client.yaml` and infrastructure-owned setup credentials.

Confirm the intended platform-console scope with Priyanka. The existing decision also specifies a future Ask Brain link, not an embedded HRMS chatbot. Keep the current platform and chat prototypes separate from the connected production flow until that decision is resolved.

This handoff does not change backend code, schemas, infrastructure, or application behavior. Do not merge into `main` or open a PR into `qa` as part of using this guide.

## 2. Files and current control flow

Paths are relative to this frontend folder.

| File | What the integrating developer should inspect |
| --- | --- |
| [src/PlatformConsole.jsx](src/PlatformConsole.jsx) | `GroupWizard`: six steps, draft validation and review. `PlatformConsole`: client list, active client, preview session and screen transitions. |
| [src/groupOnboardingExport.js](src/groupOnboardingExport.js) | Creates the six-step `peak-hrms.group-onboarding-preview` snapshot and downloads it on group launch. This is not a provisioning request. |
| [src/demoGroupStorage.js](src/demoGroupStorage.js) | `loadDemoGroups` / `saveDemoGroups`; localStorage key `peak-demo-groups-v1`. Restores only group configuration, not company setup, module records or authentication. |
| [src/tenantSetupExport.js](src/tenantSetupExport.js) | Separate Step 10 company-setup/review snapshot; not the six-step group export and not a server review result. |
| [src/platform.css](src/platform.css) | Platform directory, wizard, brand preview and responsive styles. |
| [src/TenantLogin.jsx](src/TenantLogin.jsx) | Branding display, four-role preview and sign-in-method preview dialogs. Replace preview entry with actual authentication in connected mode. |
| [src/tenantLogin.css](src/tenantLogin.css) | Branded sign-in layout and responsive styles. |
| [src/GroupWorkspace.jsx](src/GroupWorkspace.jsx) | Receives `client` and preview `session`; opens company setup, modules and customization. Currently writes updates into the parent client object. |
| [src/TenantOnboarding.jsx](src/TenantOnboarding.jsx) | `createTenantSetup(group)` builds empty local setup; `TenantOnboarding` renders the ten-step company wizard. |
| [src/tenantWorkspaceModel.js](src/tenantWorkspaceModel.js) | Preview record mapping, numbering, navigation and local payroll helpers. Do not use these as authoritative backend business rules. |
| [src/tenantImport.js](src/tenantImport.js) | Local CSV import; requires adapting to the dedicated backend employee importer. |
| [src/App.jsx](src/App.jsx) | Starts with the platform console. Opening Hotel Vivek enters separate legacy sample screens; other clients enter `GroupWorkspace`. |
| [vite.config.js](vite.config.js) | `/api` proxy to `http://localhost:8000`. No proxy change alone connects the screens. |
| [tests/group-onboarding-export.test.mjs](tests/group-onboarding-export.test.mjs), [tests/demo-group-storage.test.mjs](tests/demo-group-storage.test.mjs), [tests/tenant-setup-export.test.mjs](tests/tenant-setup-export.test.mjs) | Export shape, group isolation, storage restore/failure and snapshot tests. They do not test live API integration. |

Current preview navigation:

```text
App -> PlatformConsole
  clients -> Onboard new group -> GroupWizard
  Save draft & exit -> localStorage group snapshot -> clients (Draft)
  Go live & prepare invitation -> group JSON download -> localStorage group snapshot
                           -> clients updated locally (Live) -> TenantLogin
  Refresh -> saved six-step groups restored -> client list (no role session restored)
  Continue as role -> GroupWorkspace
  Company setup -> TenantOnboarding (10 steps)
  Company setup Go live -> setupData.live = true (local only)
```

`PlatformConsole` uses `view` values `clients`, `wizard`, `login`, `workspace`, plus `clients`, `active`, `editing` and `session` state. It is not a URL router. All screens currently use `http://localhost:5173/`; `/group-onboarding` and `/company-setup` routes do not exist.

`GroupWizard` receives `original`, `clients`, `onSave`, `onClose`, `onLaunch`. Its draft includes `name`, `code`, `domain`, `industry`, `country`, `city`, `appName`, `logo`, `accent`, `navigation`, `density`, `welcome`, `entities`, `modules`, `currency`, `timezone`, `fiscal`, `language`, `admin`, `email`, `role`, `launchDate`, `confirmed`, `status` and `employees`.

That draft is a view model, **not an API request body**. Local `id` values are not backend `rid` values.

### Current JSON and localStorage formats

The automatic six-step file is named `<group-code>-group-onboarding-mock-YYYY-MM-DD.json`. Its structure is:

```json
{
  "format": "peak-hrms.group-onboarding-preview",
  "schemaVersion": 1,
  "exportedAt": "2026-12-03T10:00:00.000Z",
  "mode": "frontend-mock",
  "backendConnected": false,
  "groupId": "group-demo-001",
  "steps": {
    "groupProfile": { "name": "Meridian Collective", "code": "MCG", "industry": "Hospitality", "domain": "meridian-demo", "city": "Pune", "country": "India" },
    "brandExperience": { "appName": "Meridian People", "logo": "", "accent": "#24785f", "navigation": "Light", "density": "Comfortable", "welcome": "Welcome to Meridian." },
    "companyStructure": { "entities": [{ "name": "Meridian Services Limited", "code": "MSL" }] },
    "modulesDefaults": { "modules": ["People", "Attendance", "Reports"], "currency": "INR", "timezone": "Asia/Kolkata", "fiscal": "April", "language": "English" },
    "primaryAdmin": { "name": "Demo Administrator", "email": "admin@example.com", "role": "Group administrator" },
    "reviewLaunch": { "launchDate": "2026-12-03", "confirmed": true, "previewStatus": "Live" }
  }
}
```

This is a synthetic shape example; optional fields can be absent in actual records. A saved draft can be incomplete and has `previewStatus: "Draft"`. Company IDs appear only when already available locally. `groupId` identifies the UI record, not a backend tenant ID.

The storage key `peak-demo-groups-v1` contains a wrapper with `format: "peak-hrms.demo-groups"`, `schemaVersion: 1` and a `groups` array of these snapshots. It is written only on explicit save/launch, not on each field edit. The Hotel Vivek sample remains separate. New logos are embedded data URLs. Storage read errors show a notice; write errors keep the wizard open. A download can already have happened before a storage write fails, so a downloaded file is not evidence of a saved backend/client record.

Use the same origin/profile for demo persistence: `http://localhost:5173` and `http://127.0.0.1:5173` have different storage. Clearing site data removes saved demo groups. Downloaded files remain in Downloads separately; the app does not import them automatically. Inspect storage in DevTools → Application → Local Storage → the frontend origin → `peak-demo-groups-v1`.

The company wizard's separate `<group-code>-company-setup-mock-YYYY-MM-DD.json` uses `format: "peak-hrms.setup-preview"` with `group`, `companySetup` and `review`. It exports currently available captures; bank records may contain only last four digits and the legacy employee-import sample may have counts without underlying rows. It is not a complete API seed or backup/restore contract.

**Do not POST either exported JSON file or the localStorage wrapper to an assumed create-group endpoint. No such endpoint exists in the inspected backend.** Map only supported fields to verified endpoints after authentication; obtain missing required inputs through the UI. Do not automatically migrate browser demo data into a real client database.

## 3. Six preview steps: what maps to the backend

| Preview step | Current behavior | Connected implementation |
| --- | --- | --- |
| 1. Group profile | Enter name, code, workspace slug, industry, country and city. Code/domain uniqueness checked against two sample clients and local additions. | Existing deployment details come from first-run verification. Show them for confirmation. There is no create-client endpoint or global domain-availability check. Incorrect deployment details require the infrastructure owner to correct configuration. |
| 2. Brand & experience | Set application name, welcome message, logo, color, navigation and density. | After authentication, use branding write/upload APIs for supported fields. Navigation style, density and other unsupported preferences need an agreed persistence contract. |
| 3. Company structure | Store company names/codes inside `draft.entities`. | Create legal entities in the current deployment after authentication. Use an optional GROUP node as parent; complete required legal fields in company setup. Persist returned numeric `rid` values. |
| 4. Modules & defaults | Toggle modules; choose currency, timezone, fiscal month and language. | Currency/timezone/fiscal values are deployment configuration where exposed. No module-entitlement update API is established for this draft. Do not equate a checked module with available backend functionality or permission. |
| 5. Primary admin | Store name/email and a preview role label. No invitation is sent. | For first-run, call `/api/first-run/admin`. Connect the invitation recipient preview’s required mobile field and details confirmation to the server contract. The endpoint creates a `master_admin`; it does not accept the preview's arbitrary owner/admin role selection. |
| 6. Review & launch | Download the six-step mock JSON, save group configuration in browser storage, mark the local client Live and open the administrator invitation composer; its recipient link and role login remain previews. | First-run completion leads to login/password change and Company setup. Real company go-live uses `/api/setup/review` and `/api/setup/go-live` later. The group's preview `launchDate` and company `go_live_date` are different concepts. Do not present the preview launch flag as backend activation. |

## 4. Recommended connected flow

This is an integration proposal using verified endpoints, not behavior already implemented in the UI.

1. Load `GET /api/branding` to render the deployment's sign-in identity.
2. Call `GET /api/first-run`.
3. If `needed` is `true`, show a setup-token field and call `POST /api/first-run/verify`.
4. Display the returned deployment details for confirmation. They describe an existing deployment, not a new tenant draft.
5. Collect full name, email and mobile; create the first master admin with `/api/first-run/admin`.
6. Show the returned temporary password once, then go to real sign-in. Successful first-run creation is not an authenticated session.
7. Sign in using `/api/auth/login`; handle `NEW_PASSWORD_REQUIRED` through `/api/auth/new-password`.
8. Call `/api/auth/me`; use its roles, scope and permissions to control the interface. The user does not choose their own production role.
9. Load branding, masters and saved entity records; open Company setup. Save supported branding and hierarchy changes through their APIs.
10. Connect the remaining company steps, import dry run, review and go-live. Persisted records must reappear after refresh.

If first-run returns `needed: false`, skip token/admin creation and show sign-in. Seeded Hotel Vivek demo databases normally follow this path.

### Where to implement the integration

These are proposed changes, not existing API wiring:

1. Add a shared API client, for example `src/api/client.js`, with an agreed base URL, Bearer-token handling, JSON/multipart support and preserved HTTP status/error details. Use relative `/api/...` calls with the development proxy; configure the production API origin separately. Never silently fall back to sample data after an API failure.
2. Add an explicit connected/demo boundary at `App.jsx`. In connected mode, bootstrap branding/first-run from the actual deployment rather than treating a selected local client card as tenant context. Keep `demoGroupStorage.js`, mock downloads and the four-role selector in demo mode only. Existing localStorage records must not override server identity, scope, branding or permissions.
3. Add a first-run screen/component: token entry → deployment confirmation → first admin full name/email/mobile. The current six-step wizard does not have this complete flow. The backend creates `master_admin`; the preview's Group owner / Group administrator dropdown currently stores labels only and must not grant production permissions.
4. Adapt `TenantLogin.jsx` for real email/password and required-password-change forms. Load roles/scope/permissions from `/api/auth/me`; replace self-selected preview roles in connected mode. Handle sign-out/401 using the team's session strategy. Keep setup tokens, passwords and auth tokens out of `peak-demo-groups-v1` and JSON exports.
5. Adapt branding and entity capture through separate request/response mappers. Load confirmed deployment fields from first-run/configuration; use branding APIs only for supported preferences. Build the hierarchy through legal-entity resources after authentication, saving returned `rid` references. Show unsupported module-entitlement, layout-density and navigation preferences as demo-only until their contract is agreed.
6. Hydrate `TenantOnboarding.jsx` from resource APIs rather than `createTenantSetup` in connected mode. Its current form saves and parent callbacks are synchronous: add async pending/error states and await server success before closing a form or advancing. Refetch affected lists after successful writes; show 202 as pending approval without overwriting approved values.
7. Connect the employee-import template/dry run and server review/go-live last. Make persisted backend review and go-live responses authoritative. A group card's local Live status must never bypass incomplete company setup or permissions.

Confirm the active backend OpenAPI contract and supported schemas before writing each mapper. The pinned backend source is newer than this UI checkout's backend; do not integrate against the older local backend by mistake. Running the backend in a separate checkout preserves current uncommitted UI work.

### First-run requests

```http
GET /api/first-run
```

Response: `{"needed": true}` or `{"needed": false}`.

```http
POST /api/first-run/verify
Content-Type: application/json

{"token": "<setup-token-from-deployment-owner>"}
```

Response includes `token_valid` and `deployment`: tenant code/name, industry, country, currency, financial year start, time zone, domain, application/environment details and masters-pack information.

```http
POST /api/first-run/admin
Content-Type: application/json

{
  "token": "<same-verified-setup-token>",
  "details_confirmed": true,
  "full_name": "Demo Administrator",
  "email": "admin@example.com",
  "mobile": "+919000000001"
}
```

These identity values are synthetic examples. HTTP 201 includes `user_id`, `email`, `roles`, `temporary_password`, `next` and `note`. The setup token stops working once an active master admin exists. First-run can return 409 when setup is already complete, 403 when disabled/token invalid, 429 after repeated wrong tokens, or 503 while the client is not ready. Render API messages and prevent duplicate submissions.

### Authentication

```text
POST /api/auth/login        {email, password}
POST /api/auth/new-password {email, new_password, session}
GET  /api/auth/me           Authorization: Bearer <token>
```

Login returns either a `token` or a `challenge` with `session`. Do not treat a password-change challenge as successful authentication. Clear the authenticated UI on 401. Keep setup tokens and temporary passwords out of URLs, persistent draft state and demo recordings.

## 5. Branding integration

| API | Use |
| --- | --- |
| `GET /api/branding` | Public display name, tagline, primary/accent colors, theme and logo URL. |
| `GET /api/branding/logo` | Public image; no uploaded logo can return 404. |
| `PUT /api/setup/branding` | Authenticated branding changes; requires `setup:change`. |
| `POST /api/setup/branding/logo` | Authenticated multipart upload; form field is `file`. |

Map `appName` to `display_name` and `welcome` to `tagline`. Agree how the current single UI color maps to backend `primary_colour` and `accent_colour`. Backend `theme` accepts `light`, `dark`, `system`; the preview's `Charcoal`/`Light` navigation selection is not an equivalent whole-app theme.

Example authenticated branding body:

```json
{
  "display_name": "Meridian People",
  "tagline": "A better everyday for our people.",
  "primary_colour": "#24785F",
  "accent_colour": "#A76A20",
  "theme": "light"
}
```

**Logo mismatch to fix:** the UI currently allows PNG/JPG/SVG up to 2 MB and stores an embedded data URL for portable JSON/browser-storage demos. The backend accepts PNG/JPEG/WebP up to 1 MB and rejects SVG. Real integration must upload an accepted file, use the returned `logo_url`, then reload branding to verify persistence. Do not send the preview data URL as though it were an uploaded backend file URL. When uploading FormData, let the browser set the multipart boundary.

## 6. Group hierarchy inside one deployment

Load entity-level and constitution codes from masters and state references from `/api/setup/states`. Category/level labels shown to users must map to actual master codes, not display labels.

Create an optional grouping-only node through `POST /api/setup/legal-entities`:

```json
{
  "code": "MCG",
  "registered_name": "Meridian Collective",
  "short_name": "Meridian",
  "entity_level": "GROUP",
  "is_employer": false,
  "change_reason": "Initial group structure"
}
```

Use the returned `rid` as `parent_legal_entity_rid` when creating companies. A company request uses fields such as `registered_name`, `short_name`, `entity_level: "COMPANY"`, `is_employer: true`, `state_rid`, `pan` and `constitution`. Resolve all references from API responses; do not invent IDs. Employer completeness requirements are evaluated by the backend.

A grouping-only entity cannot own outlets or employ staff. Signatories are separate dated records at `/api/setup/entity-signatories`. Outlets use `/api/setup/outlets` and `parent_outlet_rid` for Inside. The backend creates a physical site from the outlet address when appropriate; do not create duplicate sites separately.

## 7. Transition to ten-step company setup

Replace the empty `createTenantSetup(group)` bootstrap with API hydration in connected mode. Keep returned record identifiers and translate UI fields through explicit adapters.

| Company step | Existing resource / operation |
| --- | --- |
| 1. Entities / signatories | `/api/setup/legal-entities`, `/api/setup/entity-signatories` |
| 2. Outlets / masters | `/api/setup/outlets`, `/api/setup/master-items` |
| 3. Registrations | `/api/setup/statutory-registrations` |
| 4. Company bank accounts | `/api/setup/bank-accounts` |
| 5. Organisation | `/api/setup/departments`, `/department-entities`, `/designations`, `/cost-centres`; `/api/hr/grades`, `/api/hr/employment-types` |
| 6. Numbering | `/api/setup/number-series` |
| 7. Time | `/api/setup/holiday-calendars`, `/api/hr/shifts`, `/api/hr/weekly-offs` |
| 8. Users | `/api/users`, `/api/setup/role-permissions` |
| 9. Employees | `GET /api/employee/import/template.xlsx`, `POST /api/employee/import` with `dry_run=true` first |
| 10. Review / activation | `GET /api/setup/review`, `POST /api/setup/review/runs`, `POST /api/setup/go-live` |

In the organisation row, the abbreviated `/department-entities`, `/designations` and `/cost-centres` suffixes share the `/api/setup` prefix. Phase-1 resource availability does not include every later-phase wireframe extra.

Go-live body: `{"go_live_date": "<YYYY-MM-DD>", "note": "<review note>"}`. The server runs a fresh review and returns 409 if blockers remain; the authenticated user needs `setup:approve`. Use warnings and blockers from the server rather than the preview's stricter local checklist. Grouping-only entities have different requirements from employers. Missing PF/ESI/PT entries can be warnings, not universal blockers.

The employee import supports Excel/CSV and its own mapping/report schema. Use its template, including PAN, Aadhaar, UAN, ESIC and salary-account columns. The preview's `date_of_joining` and `reports_to` do not match backend `joining_date` and `reports_to_employee_number`; do not reuse the preview CSV body without mapping.

## 8. Integration rules and known gaps

- Introduce a shared API client that preserves status codes and API error details. Current wizard saves are synchronous; change them to await requests, disable duplicate submits and keep forms open on errors.
- Use backend `rid` values for catalogue URLs. Catalogue lists return `{total, page, size, as_of, items}`; `/api/users` and saved review-run lists return arrays. Adapt each response shape.
- The client is determined by deployment/authenticated context. A selected platform card or browser-supplied `client_id` is not tenant authorization.
- Supported catalogue edits send `effective_from` and `change_reason`; create requests use `valid_from` / `valid_to` where needed. HTTP 202 means Sent for approval: leave approved data intact and show pending status.
- Catalogue history uses `GET {resource}/{rid}/history`; saved-record removal uses Deactivate/End, not DELETE. `/api/users` is a separate non-versioned contract and currently lacks effective-date/reason fields and record history; confirm this exception with the backend owner.
- Mask PAN, Aadhaar and bank account numbers in display/history/import previews. Never submit a masked placeholder as a replacement value. The effective-date/history/masking Jira work starts after PEAKHRMS-173 locks the flow and still requires Priyanka's review and a recording.
- Keep unsupported module screens explicitly in preview mode. UI payroll, leave approvals, settlements and chats are not evidence that matching production APIs are available.
- On HTTP 401 request sign-in again; handle 403 permission/scope denial, 404 missing/inaccessible records, 409 conflicts and 422 validation errors. Logo upload can also return 413; first-run can return 429/503.

## 9. Run the UI and backend without switching away from UI work

### A. Existing UI preview — works now without backend integration

PowerShell:

```powershell
Set-Location 'D:\Apps\HRMS\services\hrms-core\frontend'
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173/` (or the running server's `http://127.0.0.1:5173/`). If this checkout already has a dev server using port 5173, reuse it. The UI demo does not write backend data. Since 2026-12-03, explicit draft save and launch persist the six-step group configuration under browser `localStorage` key `peak-demo-groups-v1`, through `src/demoGroupStorage.js`. Reload restores saved client cards and branding. Use the same origin/profile for the demo: localhost and 127.0.0.1 have separate storage. Unsaved edits, company setup, module records and role sessions still reset. Clearing this site's storage removes the locally saved groups. Storage failures keep the form open with an error; invalid saved records fall back visibly to samples. This is not real client provisioning, authentication or database persistence.

### B. Backend in a separate checkout

Use a new target directory; keep the UI checkout on its feature branch. This guide does not ask you to merge the backend branch into it.

```powershell
Set-Location 'D:\Apps'
git clone --branch feature/PEAKHRMS-XXX-wizard-phase1 --single-branch https://github.com/ranjit-thamattur/hrmss.git HRMS-backend-demo
Set-Location 'D:\Apps\HRMS-backend-demo'
docker compose up --build -d
docker compose ps
```

If the clone directory already exists, inspect that checkout and its changes instead of cloning over it. Start Docker Desktop before running Compose. Check port conflicts first; configurable ports are documented in `RUN-LOCALLY.md`. API documentation is `http://localhost:8000/docs`; contract is `http://localhost:8000/openapi.json`.

From Git Bash in that backend directory, run:

```bash
bash scripts/smoke-test.sh
```

Expected final line: `SMOKE TEST PASSED`. This has not been run as part of writing this handoff. See the backend's `RUN-LOCALLY.md` for its synthetic demo accounts. Do not put production data into a laptop demo.

Seeded demo data normally already has an admin, so `/api/first-run` returns `needed: false`. A first-run demo needs a fresh isolated database with `SEED_DEMO=false`; ask the backend owner to prepare an isolated Compose project and non-conflicting ports. Do not delete existing volumes just to show first-run. The local backend documents `local-setup-token` as its default synthetic setup token; use the actual deployment-provided value outside that demo.

If the API uses a port other than 8000, update the frontend proxy target to the correct local API. This is a frontend development configuration change; it does not create an API integration.

## 10. Demo scripts

### Current prototype demonstration

1. Open the UI and explain that it is a frontend preview.
2. Click Onboard new group. Use synthetic values: Meridian Collective, code MCG, slug meridian-demo (or another unused value).
3. Set application name Meridian People, a green accent and a short welcome message. Show the live preview.
4. Add Meridian Services Limited with company code MSL, or demonstrate that company creation can be deferred.
5. Choose modules and operating defaults. Enter Demo Administrator / admin@example.com.
6. Review the draft, choose a launch date, tick confirmation and click Go live & prepare invitation. This now automatically downloads `<group-code>-group-onboarding-mock-YYYY-MM-DD.json` with all six steps, then opens the prefilled administrator invitation composer. Prepare an invitation and test its local setup link; Open workspace preview leads to the branded login. Inspect `steps.groupProfile`, `brandExperience`, `companyStructure`, `modulesDefaults`, `primaryAdmin` and `reviewLaunch`. The versioned snapshot is explicitly `frontend-mock` with `backendConnected: false`; it is not a provisioning API payload. Newly uploaded logos are embedded data URLs. Existing company-setup/operational state is excluded.
7. Show the branded four-role login. Continue as HR Manager and open Company setup. The separate ten-step wizard has its own Step 10 **Download setup JSON** action; that is a different snapshot from the automatic six-step group download.
8. Explain the two local statuses: the group card can say Live while its company setup is incomplete. No deployment, invitation or backend activation has occurred.
9. Show Save draft & exit and refresh. Reopen the saved draft from the client list and confirm its entered fields remain. After launch, refresh again and reopen its branded login. Explain that the six-step configuration is stored in this browser; subsequent company setup and module data still need backend integration to persist.

Use this script for UI review only. It is not an API integration demonstration.

### Connected demonstration — after implementation

1. Show the correct branding from `/api/branding` and the first-run decision from `/api/first-run`.
2. On a fresh deployment, verify the setup token, confirm returned deployment details and create the first admin. Do not expose the setup token or temporary password in the recording.
3. Sign in and complete required password change. Show that `/api/auth/me` determines permissions.
4. Save supported branding; refresh and confirm the logo/name/colors persist.
5. Create a GROUP node and a child company using backend IDs. Refresh and confirm the hierarchy remains.
6. Complete supported company setup, run the real employee-import dry run and display its validation report.
7. Show server review blockers/warnings. Attempt Go live only after blockers are resolved; confirm the persisted decision with `GET /api/setup/go-live`.
8. For the audit/masking ticket, demonstrate a normal dated edit, a backdated edit returning 202, history and masked values. Obtain Priyanka's review and attach the short recording to the ticket.

## 11. Handoff checklist

- [ ] UI branch sharing/push is confirmed; source is available to the backend developer.
- [ ] Current JSON/storage changes and this guide are included in the shared delivery commit; the baseline `c1485d0` alone is not treated as the latest implementation.
- [ ] Demo storage/exports are separated from connected mode; old mock groups cannot become server tenant identity or silently populate production data.
- [ ] Priyanka confirms platform mock-up scope and the final screen flow (PEAKHRMS-173).
- [ ] Separate backend checkout starts and the smoke test passes.
- [ ] First-run, authentication and permission handling are connected before protected mutations.
- [ ] Unsupported draft preferences are identified; no invented API requests are sent.
- [ ] Branding file constraints, field mappings and real hierarchy IDs are implemented.
- [ ] Company review/go-live uses backend results rather than local Live flags.
- [ ] Reload persistence, API error paths and restricted-role behavior are demonstrated.
- [ ] Documentation states what remains a preview; review recording is linked after approval.

### Verification status for this handoff

- Most recent application validation from 2026-12-03: 14 frontend Node tests and Vite build passed; browser checks verified draft save/reload, launch JSON download and restored branded login.
- This documentation update rechecked current source files, mock JSON/storage shapes and pinned first-run/auth/branding source. It does not execute the backend, smoke tests or live mutations.
- Documentation validation checks local Markdown links, JSON examples, code-fence balance and Git whitespace. Application tests/build are not rerun for this documentation-only update.
- **Real API integration, server persistence, authentication, approvals/history/masking acceptance, Priyanka's sign-off and the Jira screen recording are still pending.**

## 12. Authoritative references

- [Broader onboarding API handoff](ONBOARDING_API_HANDOFF.md)
- [Pinned backend wizard contract](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/docs/features/08-company-setup-wizard.md)
- [Pinned data dictionary](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/docs/data-dictionary.md)
- [Pinned first-run router](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/services/hrms-core/backend/app/routers/first_run.py)
- [Pinned branding router](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/services/hrms-core/backend/app/routers/branding.py)
- [Pinned deployment/run guide](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/RUN-LOCALLY.md)
- [Accepted client/deployment and Ask Brain decision](https://github.com/ranjit-thamattur/hrmss/blob/5b947926723c150c0285fe4d0c61c1dad48804ba/docs/decisions/0007-core-setup-backend-first.md)
