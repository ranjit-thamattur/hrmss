# Peak admin frontend

## Hosted workspace configuration and logo limits — 2026-12-09

See [the deployment guide for Ranjit](docs/HOSTED_WORKSPACE_DEPLOYMENT.md) for both runtime config files, actual hosted tenant URL, controlled hosted-to-local testing and cache invalidation. See [the local PR draft](docs/PR_DESCRIPTION_WORKSPACE_CONFIG.md) for the change rationale and checks. The tenant now supports deployment-time trusted adminPortalUrl; hosted peer URLs must be explicit. Local 5174 -> 5173 defaults still work. Active logos are limited to **128 KB**, and the entire configuration JSON remains limited to **256 KB**; the backend limit is unchanged. The user authorized feature-branch commit/push and a draft PR on **2026-12-09**. No QA/main merge or deployment is included. Earlier delivery notes below describe earlier commits.

Updated: **2026-12-09** (Asia/Kolkata).

**Niraj’s phases 1–4: independent service and QA-based branch; renovated platform portal; manual first-admin invitation UI; cross-tenant user KPI views. The tenant directory and invitation delivery remain frontend previews. No backend code, database, Cognito pool or infrastructure was changed.**

## Readable S3 tenant folders — frontend preparation (2026-12-08)

**Frontend only. Lambda/backend/infra are untouched. UUID folders will continue until Ranjit implements and deploys the naming change.** The upload request now optionally adds groupCode from steps.groupProfile.code, trimmed/uppercased and validated using the wizard’s existing 2–8 character format. Missing/invalid code metadata is omitted for older snapshots. The tenant ID and exported configuration remain unchanged; the browser still uploads with Lambda’s exact signed fields/key.

Changed **src/configurationUpload.js** and **tests/configuration-upload.test.mjs**. Added [docs/S3_TENANT_FOLDER_HANDOFF.md](docs/S3_TENANT_FOLDER_HANDOFF.md) with the proposed **configurations/<lowercase-code>/<groupId>/configuration.json** contract, exact Lambda edits for Ranjit, legacy fallback, code-change/storage considerations and local/hosted verification steps. Also updated docs/INTEGRATION_CONTRACTS.md to reflect the optional metadata and pending Lambda dependency. Both README files are dated and updated. Validation: all **21 frontend tests**, production build and git diff --check passed. No AWS calls, object migrations or deployments were performed. The user authorized committing and pushing this frontend handoff branch on 2026-12-08.

## Minimal login with Lottie profile icon (2026-12-08)

The admin login opens directly to a simple white screen. A plain profile icon appears above “Welcome back”, with a compact username/password form below on the right. The left panel contains the original Connected forms Lottie animation. **The person/animal character, gaze tracking, hands, random peeking, password-focus callbacks and peek scheduler are removed.** The profile glyph does not react to form data or focus.

Both illustrations use the official **lottie-web 5.13.0** lightweight SVG player. The profile icon is an original head-and-shoulders outline with a short reveal, then rests. There is no watermark, creator badge, Credits link or player control anywhere on the login. Artwork is original; the runtime MIT notice remains in a static license file. Rive is completely removed.

### Files and responsibilities

| File | Change / purpose |
| --- | --- |
| src/AdminLogin.jsx | Mounts AdminProfileIcon above the heading; no character focus state or event handlers. Existing credentials, validation, password visibility and demo session behavior retained. |
| src/AdminProfileIcon.jsx | Lazy Lottie profile glyph, one-time playback, reduced-motion/hidden-tab handling, cleanup and a static UserRound fallback. |
| src/AdminLottieVisual.jsx | Original larger Lottie artwork, seamless six-second loop, responsive lazy loading and static fallback. |
| scripts/generate-login-animation.mjs | Generates both original JSON compositions from editable geometric vector definitions. |
| public/animations/profile-icon.json | 96×96 profile outline, 46 frames at 30 fps (about 1.5 seconds); no embedded text, images or external assets. |
| public/animations/connected-forms.json | Original two-form composition, 180 frames at 30 fps (six-second loop); matching first/last keyframe values prevent a restart jump. |
| src/adminLogin.css | 80px circular profile icon (72px on phones), simple spacing and responsive artwork panel; person/hand/peeking selectors removed. |
| public/animations/ATTRIBUTION.md | Records original artwork and runtime license location. |
| public/animations/LOTTIE-WEB-LICENSE.txt | Required runtime MIT notice, without a screen badge or watermark. |
| package.json / package-lock.json | Official lottie-web 5.13.0 dependency from the earlier local visual work; no new package needed for the icon. |
| README.md and this README | Dated final behavior, files, run instructions and checks. |

Removed from the local draft: AdminLoginCharacter.jsx, loginCharacterMotion.js, earlier bear/person assets, Rive component/runtime/WASM assets and credits.html. No character timers or global pointer listeners remain. App.jsx, demoAdminSession.js, tenant frontend, backend, runtime configuration and infrastructure are unchanged. The upload helper now has the separate optional-code metadata change documented above.

### Animation behavior and accessibility

- The left-hand shapes panel loops continuously with slow floating/rotation, easing out and back over six seconds. Position and rotation return to their starting values at the seam. The small profile icon retains its one-time reveal. Reduced-motion preference selects a static frame, and hidden tabs or a hidden mobile panel pause playback.
- The large panel is hidden at widths up to 800px and does not load there. The small Lottie icon remains visible on phones and shares the lazy player module. Both are decorative, excluded from the accessibility tree and keyboard focus order.
- Each player destroys its instance and removes listeners on unmount; pending fetches are aborted. If the icon fails to load, the existing Lucide UserRound fallback stays visible. The form remains usable regardless of animation loading.
- Nothing reads pointer position, password focus, username/password values, keypresses or field length for animation.

### Run and handoff dependencies

1. From **services/peak/frontend**, run **npm install**, then **npm run dev**. Open http://127.0.0.1:5174/. If changing animation dependencies in a running session, restart Vite; **npm run dev -- --force** refreshes its dependency cache.
2. The tenant frontend remains separate in **services/hrms-core/frontend**, port **5173**. The existing demo credentials and session behavior below are unchanged. This gate still provides no backend/Cognito authentication or API authorization.
3. To edit the artwork, change **scripts/generate-login-animation.mjs**, then run **node scripts/generate-login-animation.mjs** from the admin frontend folder. Both JSON assets are regenerated; they require no stock-animation service or account.
4. Build with **npm run build**. Hosting must publish **dist/assets** and **dist/animations**, including both JSON files and the runtime license notice. No Rive/WebAssembly setup is needed. Hosting and S3 upload settings were not changed.

### Validation (2026-12-08)

The actual profile Lottie SVG rendered in the browser with its 96×96 viewBox. Password focus no longer changes the icon. Valid demo sign-in/sign-out worked. Desktop and 390×844 phone layouts were inspected; the phone screen fits without horizontal or vertical overflow. No watermark, credit link or player controls appear. Reduced-motion and real touch-device settings were not manually toggled; handling is implemented.

All 19 existing admin tests passed; the Vite production build and git diff --check passed. The pre-existing runtime config.js bundling notice is unchanged and informational.

**Frontend-only handoff on codex/admin-tenant-demo-handoff. The user authorized committing and pushing this branch on 2026-12-08. No QA/main, backend, S3/runtime-config, infrastructure or deployment changes are included.**

## Admin portal demo login (2026-12-08)

Active branch: **codex/admin-tenant-demo-handoff**. This branch was fast-forwarded to latest fetched QA **c70da5e1370f01b12285d8dab0911011581fb513** before the login change. It retains Ranjeet's folder alignment, runtime configuration, pre-signed S3 upload and deployment infrastructure. No commit was made on QA, no QA/main merge or PR was performed, and this login has not been deployed by this task.

Run from **services/peak/frontend** (the current QA-aligned folder), then open **http://127.0.0.1:5174/**. Sign in with these **public demo credentials**:

- Username: **admin**
- Password: **PeakDemo@123**
- Credential definition: **src/demoAdminSession.js**, DEMO_ADMIN_CREDENTIALS. Change both values there if the agreed demo account changes; rebuild the frontend afterward. These values are intentionally visible in the browser bundle and must not be reused as production credentials.

**This is a frontend UI gate only. It does not secure the S3 upload API, authenticate through Cognito, create an IAM/HRMS user or provide production authorization. Ranjeet still needs a server-side/API authorizer for real protection.**

AdminLogin.jsx and adminLogin.css provide the responsive Manrope login, username/password validation, password visibility toggle, visible error and storage-unavailable handling. App.jsx mounts PortalApp only after the local demo session is accepted. Sign out is available in the normal portal header and group wizard; it unmounts the operator UI and returns to login without deleting saved tenant configurations or invitations. All portal routes, including local invitation previews, are behind this demo gate. Client login on port 5173 is unchanged.

The accepted demo session contains only version, username and issue/expiry timestamps in **sessionStorage**, key **peak-admin-demo-session-v1**. It lasts eight hours, survives same-tab reload, expires back to login and is removed on sign-out. No submitted password, AWS credentials, JWT, setup key or configuration/employee records are stored in this session. Manipulating browser state can bypass this UI gate; the upload API is unaffected by it.

**S3 preservation:** src/configurationUpload.js, src/runtimeConfig.js, public/config.js, services/peak/infra and the QA deployment workflow are unchanged by the login. Deployed QA's Save configuration / Save draft behavior can still upload through the configured endpoint. Local dev defaults to browser-only persistence unless VITE_CONFIG_UPLOAD_URL is configured. The existing 256 KB JSON limit and larger logo-picker allowance are not changed in this task. Infrastructure/provisioning, real invitations and live HRMS APIs remain separate dependencies.

## Connected tenant demo (2026-12-07)

Current integration branch: **codex/admin-tenant-demo-handoff**. It includes both independent frontend packages, preserving the earlier features/p_admin_portal and codex/company-setup-hierarchy-employees branches. Start this service on **5174** and services/hrms-core/frontend on **5173** in separate terminals; no branch switching is needed on this integration branch.

**5174 is the only admin portal.** Open workspace on a Ready demo tenant now launches the separate 5173 app with that selected group's branding and configured companies/modules. Its role picker opens company setup and HR screens with the group's own data. Client screens have no links back to Peak admin; operators keep the original 5174 tab open. Client sign-out returns to that client’s branded role picker. New groups start with fresh setup/employee/module records; the Hotel Vivek sample retains its separate sample setup. No tenant HRMS screens are embedded in this portal.

See [Admin → tenant demo handoff](docs/DEMO_WORKSPACE_HANDOFF.md) for the complete startup/demo steps, projected payload, origin/source/request/tenant checks, per-tab cache, recovery behavior, file ownership and production dependencies. VITE_TENANT_PREVIEW_URL defaults to http://127.0.0.1:5173/; the tenant's VITE_ADMIN_PORTAL_URL defaults to this portal on http://127.0.0.1:5174/. Match the exact hostname/port; no secrets belong in these public settings.

This transfers a one-time **frontend configuration snapshot**, not authentication, deployment readiness verification or ongoing data sync. No passwords/JWTs/setup keys/employee records enter the URL or bridge. The two ports retain separate localStorage. Old groups previously saved in the 5173 console are not silently migrated into this portal. Latest QA now uploads saved configuration JSON to S3 when configUploadUrl is configured. Automated provisioning from that file remains pending.

## What I implemented

| Phase / meeting action | Work completed in this service | Remaining dependency |
| --- | --- | --- |
| Phase 1 / actions 1–2 | Preserved the previous frontend on its existing branch, created `features/p_admin_portal` directly from fetched QA, introduced independent `services/peak/admin-frontend`, its own package/lockfile, Vite entry and local port 5174. Pushed the implementation feature branch to the original repository after verifying write access. | Renjith’s review/hosting and the human handoff message remain separate actions; no message was automatically sent. |
| Phase 2 / action 3 | Renovated the existing platform design into an independent portal: overview, tenant directory, filters, detail dialog, six-step group configuration and integration-readiness screen. No tenant workspace is mounted inside the portal. | Renjith’s review and S3/CloudFront hosting. The directory is still local sample data, not a cross-account tenant inventory API. |
| Phase 3 / action 4 | Manual tenant selection, ready-deployment gating, prefilled/validated admin details, live email example, invitation preparation, copy-link and username/Cognito-handoff preview. No Download email, custom password form or separate email service. | Authorized Cognito invite operation, tenant-to-pool mapping, email template, hosted-login configuration and actual delivery from Renjith/Aryaman. |
| Phase 4 / action 5 | Total login users across tenants, total tenants, ready deployments and pending invitations; per-tenant user breakdown; sample/live source separation; refresh/loading/unconfigured/error handling; opt-in read-only live metrics adapter. | Actual live values require the agreed, authorized platform metrics endpoint. The adapter response is proposed frontend shape, not an existing backend API. |

**Phase 4 is frontend-ready; it is not complete against the meeting’s live-data acceptance criterion until an agreed real endpoint is connected and verified. Phase 3 similarly does not claim real invitation delivery.**

## Branch and preservation evidence

- Original phases 1–4 implementation branch: **`features/p_admin_portal`**. The later linked demo is on **`codex/admin-tenant-demo-handoff`**.
- QA was fetched from `origin` before branch creation. Base: **`f1b8fce5cba23c2de0d491190e00c4e41717be02`**, subject `first commit`. QA contained only the repository README at that point.
- Previous branch: **`feature/PEAKHRMS-171-frontend-wizard-ui`**.
- Preservation commit: **`a268d413f9d75f13c52298955d4673309cfc693c`**, `PEAKHRMS-171: preserve tenant UI and admin invitation preview before portal split`.
- That checkpoint includes the prior tenant UI, invitation preview and standalone ZIP/handoff docs. Its 21 Node tests and Vite build passed before switching branches.
- The preservation checkpoint was pushed to `handoff/feature/PEAKHRMS-171-frontend-wizard-ui` and its remote SHA was verified as a268d413f9d75f13c52298955d4673309cfc693c.
- The standalone portal implementation was committed as **`7d46325cfbca98aacb87508fb7c380d72c0d0723`** and pushed to **`origin/features/p_admin_portal`** in `ranjit-thamattur/hrmss`. The remote branch SHA matched. This documentation may be followed by a delivery-note commit; use `git log -1` for the latest tip. No PR was opened.
- This branch adds a new service to the QA baseline. It does not cherry-pick/merge the entire old UI branch or copy backend services into QA. The old tracked service folders remain in the preserved branch. Existing ignored dependency/build directories in the working folder are not deliveries and are not committed.
- Backend checkout/runtime Docker configuration was not modified by this implementation. No merge into main or QA, and no PR, was performed.

## Run locally

Requires **Node 22.12+** and npm. Locked versions currently include React 19.3.1, Vite 8.4.0, React plugin 6.3.0 and lucide-react 1.84.0. The versions are pinned in package.json and package-lock.json; no AWS SDK or new backend dependency was added.

Windows PowerShell / VS Code terminal:

```powershell
cd D:\Apps\HRMS\services\peak\frontend
npm.cmd ci
npm.cmd run dev
```

macOS/Linux, from this service folder:

```bash
npm ci
npm run dev
```

Open **http://127.0.0.1:5174/**. The service binds loopback and uses strict port selection: it reports a conflict rather than silently switching ports. Stop it with Ctrl+C in its terminal. It requires no Docker and does not proxy requests to the Hotel Vivek backend. Tenant port 5173 is not this new portal.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

Preview serves the production bundle on **http://127.0.0.1:4174/**. The build uses a relative asset base. Renjith must still configure S3/CloudFront, cache/error handling, HTTPS and the intended domain; no hosting resources are created by the build.

Manrope is loaded from Google Fonts, with Arial/system fallback if the font network request is unavailable. White/warm-grey surfaces, ink text and subtle sage accents reuse the existing design direction. Responsive navigation, mobile table cards, keyboard focus and reduced-motion styles are included.

## Deploy (S3 + CloudFront)

The portal is hosted on S3 + CloudFront in Peak's own AWS account (543187302175), set up by the CDK app in [`../infra`](../infra/README.md). `npm run deploy` there tests and builds this app, then uploads it.

Settings are not baked into the build. The page loads `./config.js` (`window.__PEAK_CONFIG__`) before the app; the CDK deploy writes that file per environment from its `tenantPreviewUrl` and `portalMetricsUrl` context, so one build serves every stage. In `npm run dev`, `public/config.js` is empty and the `VITE_*` values from `.env` apply instead (see `src/runtimeConfig.js`). These are public URLs only: never put credentials, tokens or keys in them, because every browser can read them.

## Screen flow and business boundaries

```text
Overview / tenant directory
  -> Onboard group (six steps)
  -> Save configuration / inspect JSON
  -> Deployment remains Not provisioned
  -> Infrastructure reports Ready (future integration)
  -> Operator opens Admin invitations manually
  -> Cognito invitation action (currently a local preview)
  -> Username -> Cognito managed login -> tenant company setup (handoff preview only)
```

### Overview and tenant directory

- The overview shows platform metrics, per-tenant login-user distribution and recent tenant cards. View tenants / View all tenants opens the directory.
- Search matches name, code and industry. The deployment filter is independent of configuration readiness. Empty results have Clear filters.
- View tenant opens a keyboard-accessible native dialog with captured admin/application details, configuration preview/copy and manual invitation access.
- Configuration readiness, deployment readiness and invitation preparation are separate values. A saved group never automatically becomes Ready or creates a user.
- Open workspace is available for Ready demo tenants in the overview/list and tenant detail dialog. It opens the independent tenant frontend through the documented local demo handoff; it does not embed HRMS-core screens. Production tenant URLs and authentication must still come from deployment/integration services.

### Six-step group configuration

The existing platform wizard/design was reused locally in `src/GroupWizard.jsx`: Group profile; Brand & experience; Company structure; Modules & defaults; Primary admin; Review configuration.

- Save draft & exit retains incomplete draft fields locally. Save configuration validates group name/code/slug, application name and primary admin identity, requires confirmation/proposed launch date, and saves for review.
- Existing code/slug conflicts are rejected. Editing a configuration does not alter its deployment/user-count metadata supplied by the directory model.
- Upload logo uses a data URL and waits for file reading; this is demo branding data. Logo limits/production upload storage require the eventual configuration contract.
- **Save configuration does not download JSON, upload to S3, provision a tenant, mark a deployment Ready or open/send an invitation automatically.**
- Preview configuration JSON / Copy JSON is explicitly a frontend review artifact. It retains the six-section `peak-hrms.group-onboarding-preview` schemaVersion 1, `mode: frontend-mock`, `backendConnected: false`, timestamp, group ID and a Draft review status. It is not yet an accepted production provisioning contract.
- Publish/Deploy dependency is described in the detail screen. Real S3 publishing is **phase 5**, outside the current phases 1–4 request; Renjith supplies the pre-signed URL and provisioning pipeline.

### Manual invitation and Cognito flow

1. Open Admin invitations or Invite admin from a Ready tenant. Tenant selection changes the prefilled name/email.
2. Not provisioned, Provisioning and Failed tenants show the readiness explanation and disable Send invite. The model also rechecks readiness before preparing a record.
3. Validate name and work email. Send invite · preview creates a local record and explicitly says no email was sent. It does not generate passwords, increment login-user counts or call Cognito.
4. Copy link copies an opaque local preview URL. If clipboard access fails, the input is selected for manual copying. The email example and preview link correspond to the prepared recipient; changing recipient fields requires preparing a new preview before copying/opening it.
5. Preview invitation opens `#invite-preview=<id>`. The page asks for username only. Continue with Cognito demonstrates the expected handoff; it does not request a password or perform a redirect to an invented domain.
6. The handoff explains Cognito-hosted temporary-password login/password change and return to company setup. The real client application, auth/session handling and callback are integration dependencies.

There is **no .eml download, custom temporary-password generator, mailto/send service, OTP form, custom password-change screen or first-run setup-token screen** in this service. The old first-run/Postman exercise is preserved in the previous branch; it is not the new production portal journey.

Invitation previews persist only in this browser profile/site. A copied link cannot invite a person on another device/browser and is not an authentication credential. Cognito’s real email must contain the approved client sign-in URL and generated login details. Template contents, invitation lifetime, retry/resend semantics and first-admin permission checks must follow the backend/Cognito contract.

### Explicit readiness simulation

View tenant -> **Demo controls · simulate readiness** exposes a local deployment-status selector so reviewers can test gating without provisioning AWS resources. It is deliberately separate from Save configuration. Every change shows a no-AWS-resources-provisioned notice.

This is a demonstrative control, not an operator capability to set real infrastructure readiness. Hide/remove it in connected production mode; the backend/integration must enforce readiness and invite authorization independently of frontend flags.

## KPI definitions and live-data adapter

The four initial cards are **Total users**, **Total tenants**, **Deployments ready** and **Pending invitations**. Total users means login accounts, not employees, imported employee rows or invitation-preview records.

- Demo data is the default and clearly labelled. The four initial synthetic tenants total **20 login users**, **4 tenants**, **2 Ready deployments** and **2 pending invitations**. Adding a local configuration starts with 0 users. Preparing a preview does not create a user or change actual pending-invitation counts.
- Directory filters do not narrow the overview's across-all-tenants total. The breakdown includes each loaded sample tenant, including zero-user tenants.
- Refresh recomputes sample figures or rereads the configured metrics endpoint. Source/time labels identify what was loaded. Switching modes clears the other mode's values.
- Live metrics without configuration show dashes and a dependency message. Network/permission/malformed-response failures show errors and Retry; sample figures are not substituted into live mode.

To connect an **approved metrics endpoint**, copy `.env.example` to `.env.local` and set the public URL:

```dotenv
VITE_PORTAL_METRICS_URL=https://your-approved-platform-api.example/metrics
```

The address above is an example, not an implemented endpoint. Restart Vite after changing environment configuration. **Never place AWS keys, setup tokens, JWTs, passwords or an app-client secret in VITE_* configuration.**

`src/metrics.js` makes a GET request with Accept: application/json, same-origin credentials and AbortSignal. It validates the response and rejects insecure nonlocal HTTP/embedded credentials. HTTPS and local development URLs are supported. Cross-origin CORS and any required authenticated fetch/token provider must be agreed/connected by Aryaman; this code does not create a platform login session. See [proposed integration contracts](docs/INTEGRATION_CONTRACTS.md).

## Storage, isolation and security scope

- Local key: **`peak-admin-portal-preview-v1`**. It is separate from the old tenant wizard/group/chat/invitation keys. Data belongs to the exact origin/profile; 127.0.0.1 and localhost are separate.
- The stored document has schemaVersion 1, public tenant configuration/preview metadata and invitation-preview records. It is not a backend database or authentication system.
- Allowed tenant fields include identity/branding/defaults, initial company names/codes, primary admin name/email, configuration readiness, demo deployment state and sample user-count metadata. Invitation fields are opaque ID, tenant ID/code, recipient name/email, prepared time, Preview prepared status, not-sent delivery and frontend-preview mode.
- Whitelisting excludes passwords, temporary passwords, setup keys, tokens, arbitrary operational/company records and unknown properties when saving. Local sample contacts are synthetic; do not put real sensitive client data in this demo.
- Invalid saved data produces a visible fallback notice without deleting the saved value. A blocked/full browser store causes a visible failed save and leaves the current form/state available for retry.
- Frontend flags, cached roles and local invite IDs are not authorization. Production must validate Cognito tokens and enforce client scope/permissions at the API/authorizer.
- No actual user/permission database tables were deleted or changed based on the meeting. Renjith/Aryaman own reconciliation of their existing backend model with Cognito claims.

## Exact files and responsibilities

| Path relative to this service | Purpose |
| --- | --- |
| `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `.env.example` | Independent service, pinned frontend dependencies, port/build settings and public metrics URL example |
| `src/main.jsx` | Independent React entry; local styles only |
| `src/App.jsx` | Portal shell, navigation, directory/search/filter, tenant detail dialog, explicit readiness simulation and integration status |
| `src/GroupWizard.jsx` | Reused six-step platform configuration UI, with save-only lifecycle |
| `src/InvitationPage.jsx` | Manual admin invitation composer, Cognito email example, copy/open link and username-only handoff preview |
| `src/MetricsPanel.jsx` | Demo/live KPI views, source/time labels, per-tenant distribution and pending/error states |
| `src/portalModel.js` | Synthetic fixtures, validation, readiness gates, public configuration snapshots and namespaced local persistence |
| `src/metrics.js` | Demo aggregation and proposed read-only live endpoint adapter |
| `src/components.jsx` | Local buttons/fields/brand/status and native modal with Escape/focus restoration |
| `src/styles.css`, `src/wizard.css` | Renovated portal styling plus reused wizard styling; responsive/focus/reduced-motion behavior |
| `tests/portal.test.mjs` | Behavior tests for readiness, configuration lifecycle, isolation, secret exclusion, user metrics and HTTP adapter failures |
| `docs/INTEGRATION_CONTRACTS.md` | Proposed adapter shape, Cognito/readiness/S3 dependencies, ownership and validation expectations |

No import points to `services/hrms-core`, `hotel_vivek_frontend` or a backend module. This service can be copied/built independently with its own lockfile. The parent service directories do not require a Node workspace or backend to run it.

## Dependencies and owners

| Dependency | Owner | What Niraj needs | What stays blocked until then |
| --- | --- | --- | --- |
| Portal review and hosting | Renjith | Screen review, S3/CloudFront domain/build deployment settings | Hosted production portal |
| Tenant directory/readiness | Renjith / Aryaman | Authorized inventory contract and trusted ready/failed/provisioning states | Real directory and production invite eligibility |
| Cognito first-admin invitation | Renjith / Aryaman | Safe cross-account operation, tenant pool resolution, permissions, input/result/error contract, email template, resend behavior | Real sends, delivery status and real preview/login URL |
| Cognito demonstration | Aayush / Priyanka | Actual invite example and username-first/managed-login walkthrough | Final review of handoff copy and redirect behavior |
| Live metrics | Renjith / Aryaman | Authorized aggregate endpoint, count definitions (including disabled users), freshness/pagination and auth/CORS contract | Real cross-tenant KPI acceptance |
| Six-step S3 publish | Renjith | Accepted JSON contract, signed method/headers, object-key strategy, URL expiry/refresh, CORS and pipeline completion/readiness signal | Phase 5 publish/upload; no implementation in this delivery |
| Backend integration | Aryaman | Reconcile proposed adapters with actual APIs, wire authenticated data/actions | End-to-end production workflow |
| Jira/review | Priyanka / Niraj | Confirm ticket IDs, move only genuinely accepted work to Done | No ticket status was changed by this coding session |

N-layer company hierarchy and bulk/single employee onboarding remain **phases 6–7** from Niraj's meeting action list. Their screens/schema were not changed here. During Aryaman’s 11–21 December availability constraints, use this README and the integration contract rather than relying on chat history.

## Validation and review checklist

- Baseline tenant UI preservation: 21 tests and its production build passed before switching branches.
- New service: 12 behavior tests currently cover readiness gating, configuration/deployment separation, duplicate identity protection, recipient validation, URL credential exclusion, isolated persistence, malformed/quota storage, six-step snapshots, login-user-vs-employee KPI meaning and live HTTP/permission handling.
- Browser checks performed during implementation: overview/demo counts, live-unconfigured dashes, search/clear, ready/unready tenant switching, invitation gating/preparation/copy, username/Cognito handoff and refresh, configuration save without auto-deployment/download/invite, JSON preview/copy and explicit readiness simulation.
- Responsive checks covered desktop plus 390px mobile and 768px tablet bounds; no document horizontal overflow was observed. Final regression/build/whitespace and additional HTTP-fixture results are recorded in the change log below.
- These checks do not establish actual email delivery, AWS provisioning, production authentication or live multi-account metrics. No backend smoke test or Docker reset is necessary for this frontend-only change and none was performed.

## Change log

### 2026-12-09 — Authorized draft PR delivery after latest QA sync

Fetched latest origin/qa 7af4b6764ecf2647758aeaadb4640bffa9402203 and incorporated its history into codex/admin-tenant-demo-handoff (d14d440). QA matched the source tree used to implement this change. The user authorized the feature-branch commit/push and draft PR with detailed runtime/deployment instructions; no direct QA/main commit, merge into QA/main, automerge or deployment. Both frontend README change entries, deployment instructions, PR rationale and detailed ten-step handoff are included. Application code did not change during this synchronization; the previously recorded passing tests/builds and local browser verification still apply.

### 2026-12-09 — Configure hosted workspace handoff and align logo limits

The hosted admin opened a local tenant whose receiver trusted only local port 5174, causing a checked-origin mismatch. src/useWorkspaceLaunch.js and both copies of src/demoWorkspaceProtocol.js now resolve explicit public peer URLs; local defaults remain local-only. The tenant adds public/config.js, src/runtimeConfig.js and an index.html script, with runtime trusted adminPortalUrl taking precedence over VITE_ADMIN_PORTAL_URL. Both .env.example files document deployment versus local settings. Invalid/missing hosted URLs and failed handoffs display configuration guidance; existing strict origin/window/request/tenant checks are preserved.

GroupWizard.jsx replaces the 2 MB logo claim with **128 KB**, checks supported file type and encoded candidate size, and clarifies browser/S3 save behaviour. New src/configurationLimits.js centralises the unchanged **256 KB UTF-8 JSON** cap and logo policy; configurationUpload.js checks the final snapshot before making requests. Existing snapshots are not deleted, compressed or migrated. Older oversized logos must be removed/replaced; 128 KB is not a guarantee for arbitrarily large configurations. S3 naming/signing/backend source is unchanged.

Added tests/configuration-limits.test.mjs and both packages' workspace-config.test.mjs. **26 admin tests and 37 tenant tests passed; both production builds passed.** Local browser testing completed the Hotel Vivek handoff and verified the corrected limit text. The tenant build contains the separate public config.js. Vite's admin config.js external-script warning is expected for deployment-time configuration. No hosted deployment, cross-origin hosted browser retest or new live S3 upload was performed by this change.

Added [Ranjit's deployment guide](docs/HOSTED_WORKSPACE_DEPLOYMENT.md) and [local PR description](docs/PR_DESCRIPTION_WORKSPACE_CONFIG.md), updated the shared demo guide and root/tenant READMEs. Ranjit must deploy both frontend bundles and set each runtime peer URL; the shared demo needs actual HTTPS tenant hosting. Controlled hosted-to-local testing is documented, with exact trusted origin and local server requirements. This does not implement provisioning, real login, invitation delivery, live metrics, first-run or company API integration.

**Publication on codex/admin-tenant-demo-handoff and a draft PR to QA were authorized on 2026-12-09. Latest QA 7af4b6764ecf2647758aeaadb4640bffa9402203 was fetched and incorporated into the feature branch (d14d440); its source tree matched our starting implementation. No QA/main merge, backend/Lambda/infrastructure change or deployment is included. PR #8 was already merged by Ranjit; this is follow-up review.**


### 2026-12-08 — Prepare feature-branch publication for Ranjit

The user explicitly authorized committing and pushing the completed admin frontend changes to **origin/codex/admin-tenant-demo-handoff**. Scope: minimal Lottie login with swapped sides, original loop/profile assets and generator, optional tenant-code upload metadata, regression tests and dated documentation. Ranjit can install dependencies in services/peak/frontend and run npm run dev (5174). Lambda readable-key support remains his dependency. No backend/infra files, QA/main references, PR or deployment are part of this handoff. Earlier local-only notes describe the preparation stage before this authorization.

### 2026-12-08 — Prepare readable tenant-code metadata for S3 naming

The frontend now sends optional canonical groupCode with groupId when requesting a signed upload. Compatibility tests cover both old and proposed Lambda keys, absent/invalid code metadata and unchanged JSON/identity/signed fields. Added the detailed Ranjit handoff and updated both README files. Actual S3 folder naming remains a Lambda/deployment dependency; backend/infra files are unchanged. Included in the user-authorized frontend handoff on codex/admin-tenant-demo-handoff.

### 2026-12-08 — Swap login and artwork sides

Moved AdminLottieVisual before the form in AdminLogin.jsx and reversed desktop/tablet grid proportions in adminLogin.css: animation on the left, form/branding on the right. Phone layout remains the full-width form with the large artwork hidden. The existing six-second loop and profile icon are retained. Verified the swapped desktop layout in the browser and a 390px phone layout with full-width form, hidden large artwork and no horizontal overflow. Production build and git diff --check passed. Updated both README files. Frontend only; included in the user-authorized feature-branch handoff. No QA/main/backend changes or deployment.

### 2026-12-08 — Seamless loop for the login shapes panel

Enabled continuous looping in AdminLottieVisual.jsx and regenerated connected-forms.json with a six-second outward-and-return motion. Endpoint values match, with eased transitions to prevent a restart snap. Validation: all animated layer endpoint values and the six-second duration passed a direct JSON check; the loop rendered in the browser; all 19 existing tests, the production build and git diff --check passed. The profile icon still plays once. Reduced-motion and hidden-tab handling are retained. Updated root README and this file. Included in the user-authorized feature-branch handoff. No QA/main/backend change or deployment.

### 2026-12-08 — Minimal login and simple animated profile icon

The final local login uses Lottie only: a plain animated profile icon and original Connected forms panel. Removed the person, gaze/hand/peek logic, Rive, playback controls and visible credits. Updated the JSON generator, original asset documentation and both README files. Included in the user-authorized feature-branch handoff. No QA/main/backend change or deployment was performed.

### 2026-12-07 — Remove platform navigation from client-facing screens

- The tenant frontend no longer exposes Back to Peak admin on login, workspace or handoff recovery screens. Removed the Customize workspace/module-configuration redirects as well, so a client-side action cannot take users to this platform portal.
- The portal's existing Ready-gated Open workspace action remains the operator entry point. Keep this original portal tab open while reviewing a client. Client sign-out returns to its own branded role picker, not this app.
- Updated the tenant/root READMEs and docs/DEMO_WORKSPACE_HANDOFF.md. This service's application source is unchanged by this follow-up; only its documentation changed. Tenant verification results are recorded in its README.
- Frontend only; backend, provisioning, Cognito integration and phase 5 S3 dependencies remain unchanged. No main/QA merge or PR.

### 2026-12-07 — Connect Open workspace to the tenant frontend

- Restored this independent service onto codex/admin-tenant-demo-handoff alongside the completed tenant phases 6–7. Original service/tenant branches remain preserved; no backend code or merge to main/QA is included.
- App.jsx now provides Open workspace in overview/directory rows and tenant details, gated on local Ready status. Returning from a tenant opens its portal details via a tenant-ID fragment. Integration readiness distinguishes the connected local preview from pending production sign-in.
- Added useWorkspaceLaunch.js and the standalone demoWorkspaceProtocol.js copy. The portal opens a new tab, responds only to the matching origin/source/window/request/tenant, and sends a projected public/demo configuration rather than employee or auth data. Popup blocking, invalid configuration and missing handoff acknowledgement produce visible recovery notices. .env.example documents the public tenant URL.
- Updated this README, docs/INTEGRATION_CONTRACTS.md and docs/DEMO_WORKSPACE_HANDOFF.md. Tenant PlatformConsole.jsx is removed on this integration branch; 5173 opens a branded role picker, with the old console/invitation routes retired.
- Validation: 12 admin tests and 34 tenant tests passed, including five protocol/data-exclusion/origin/URL cases. Both production builds passed on the final implementation. Actual browser new-tab test verified Meridian branding → role login → empty company setup, same-tenant reload/sign-out and return to tenant details on 5174. Direct 5173 showed Hotel Vivek tenant login/screens. Final production builds and Git whitespace checks passed; the repaired directory-row launch, Hotel Vivek wizard and missing-opener recovery were also verified.
- This is a frontend demo bridge only. Cognito, S3 Publish, actual readiness, backend first-run and persistent tenant records remain unconnected.

### 2026-12-07 — Niraj phases 1–4: independent portal, manual Cognito invitation UI and KPI views

- Preserved previous UI in commit a268d413f9d75f13c52298955d4673309cfc693c on its original feature branch and created features/p_admin_portal from origin/qa f1b8fce5cba23c2de0d491190e00c4e41717be02. QA contained only a README, so this branch intentionally introduces only the standalone platform frontend and its docs/ignore rules.
- Created this independent service with pinned React/Vite/lucide dependencies and strict loopback dev/preview ports 5174/4174. Reused the old platform wizard and visual language without tenant app imports.
- Renovated overview/directory/details, added search/filter and separate lifecycle states. Saving configuration remains local and does not download/publish/provision or auto-invite. Included public JSON preview/copy and explicitly labelled demo readiness controls.
- Added the manual first-admin invitation composer and local link preview aligned with Cognito-managed sign-in. Removed email download/custom setup-key/password capture from the new portal; real delivery remains a dependency.
- Added sample/live KPI modes, total login users (not employee count), source/time metadata, per-tenant distribution, refresh, loading/error/unconfigured states and a proposed cancellable GET adapter. Real endpoint access is not assumed or invented.
- Added detailed setup, ownership, storage/security, recovery, test and integration documentation. README is updated with the actual date as required.
- Final validation: all 12 new-service behavior tests passed; its independent production build passed; Git whitespace checks passed. Desktop, 390px mobile and 768px tablet browser checks passed without document horizontal overflow or console errors. Verified draft save/reload, search/clear, configuration JSON copy, readiness gating/simulation, manual invitation preparation/copy, recipient edits hiding stale links, username-only Cognito handoff/reload, and live-unconfigured behavior. A temporary local HTTP fixture returned 42 users (19 + 23) in live mode and switching back restored the 20-user demo dataset; this verifies the adapter, not production data. The fixture and test-only Vite process were stopped after verification; the main portal remains on port 5174. No backend edits, schema/API changes, infrastructure actions, main/QA merge or PR.
- Delivery: implementation commit 7d46325 was pushed and verified on origin/features/p_admin_portal after original-repository write access became available. The old UI checkpoint a268d41 was independently pushed/verified on the existing private handoff branch. Detailed README/contract documentation and current dependencies are included. No teammate message or Jira update was sent automatically.

Deployed stages: the CDK stack also hosts a demo copy of the tenant app and wires both `config.js` files to each other, so Open workspace works from the hosted portal with no settings (see `../infra/README.md`).
