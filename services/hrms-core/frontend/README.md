# Peak HRMS tenant frontend

## Hosted workspace configuration — 2026-12-09

Local defaults remain admin **5174** -> tenant **5173**. A hosted tenant must set public/config.js to window.__PEAK_TENANT_CONFIG__ = { adminPortalUrl: 'https://YOUR-ADMIN-DOMAIN/' }; the admin deployment must set its existing tenantPreviewUrl to the real tenant frontend URL. Runtime config overrides VITE_ADMIN_PORTAL_URL. Hosted pages no longer silently default to a local peer. For the current CloudFront admin and an intentional local tenant test, see [Ranjit's deployment instructions](../../peak/frontend/docs/HOSTED_WORKSPACE_DEPLOYMENT.md). No production tenant URL has been invented or deployed. Feature-branch publication and a draft PR were authorized on 2026-12-09; no QA/main merge or deployment is included. The demo bridge remains a frontend preview.

Updated **2026-12-09** (Asia/Kolkata). Active integration branch: **codex/admin-tenant-demo-handoff**.

**The tenant company-setup screens remain frontend-only: no company API, real authentication/first-run, invitation delivery or database connection. The separate admin portal has S3 configuration upload. Draft PR #8 targets QA for frontend review; it has not been merged. This documentation task changes no backend, QA/main or application behavior.**

Port **5173 is the tenant HRMS app**. The old platform console is removed. Port **5174 is the only Peak admin portal**, in the independent services/peak/frontend package. This integration branch includes both services; the earlier codex/company-setup-hierarchy-employees and features/p_admin_portal branches remain preserved.

## Run and demonstrate

Run the admin app in one terminal:

```powershell
cd D:\Apps\HRMS\services\peak\frontend
npm.cmd ci
npm.cmd run dev
```

Run this tenant app in another:

```powershell
cd D:\Apps\HRMS\services\hrms-core\frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Start at **http://127.0.0.1:5174/** → Tenant workspaces → **Open workspace** on a Ready demo tenant. The new 5173 tab receives that group's configuration and shows its branded four-role login. HR Manager opens company setup and employee screens. Newly configured groups need a local simulated Ready deployment status before Open workspace is enabled; View tenant → Demo controls provides that status simulation. It does not provision AWS resources.

Opening **http://127.0.0.1:5173/** directly shows Hotel Vivek's sample tenant login. It no longer shows a client list or six-step onboarding. Client screens contain no navigation to Peak admin. Switch role / sign out returns to the selected tenant’s own role picker. Platform operators keep their separate 5174 tab open. The actual sample Hotel Vivek retains its legacy screens and saved setup; other tenant IDs use their own empty setup/operational records.

See the [demo bridge handoff](../../peak/frontend/docs/DEMO_WORKSPACE_HANDOFF.md) for public URL settings, exact message checks, data lifetimes, error recovery, files and integration boundaries. Defaults require no environment file. For different URLs, configure VITE_ADMIN_PORTAL_URL here and VITE_TENANT_PREVIEW_URL in the admin app; use the exact same hostname/ports in the browser. The Vite config retains its existing /api proxy, but these preview flows make no backend API calls.

## Company setup and employee onboarding

Send backend integrators the focused [Ten-step company setup handoff](COMPANY_SETUP_10_STEP_HANDOFF.md), updated **2026-12-09**. It is dedicated to the in-app ten-step wizard: each step has its GUI workflow, exact fields, required/optional behavior, button actions, validation, local data and backend handoff. It also covers shared navigation, Masters, local progress versus review, RID mapping, bulk/per-resource save strategy and acceptance checks. **The ten-step wizard remains frontend-only; the separate admin portal’s S3 configuration upload does not connect these screens to company APIs.**

Phases 6–7 remain implemented: nested legal companies and same-company outlets, stable parent IDs, cycle/orphan validation, searchable hierarchy/review, individual employee creation and CSV import sharing numbering/validation/records. Hotel Vivek Add employee and Import open the correct screens. See [Phase 6–7 handoff](PHASE6_7_HANDOFF.md) for fields, parent-to-RID mapping, module scope and backend dependencies.

Step 10's **Download setup JSON** still exports the selected tenant's ten-step setup using peak-hrms.setup-preview. No backend client or go-live is created. Export Excel to CSV before import; validation, correction and record creation are local. The separate sensitive-field/history/effective-date Jira work is not claimed complete.

## Persistence and retired previews

- The admin portal owns its separate sample/configuration localStorage on **5174**. Six-step onboarding and invitation previews live there; saving configuration also uploads JSON to S3 when its upload endpoint is configured. That separate upload does not persist ten-step company setup or provision a tenant.
- The bridge stores only the selected projected configuration in this tab's **sessionStorage**, key peak-tenant-demo-handoff-v1. Reload restores branding and returns to role selection. This cache contains no employee/module records or authentication secrets.
- New-group setup, operational records and role sessions remain React state and reset on reload. Reopen through the portal for updated branding/configuration. There is no ongoing two-way sync.
- Hotel Vivek keeps its sample setup under the existing peak-tenant-onboarding-v3 localStorage key. It is not applied to other tenant IDs.
- Old peak-demo-groups-v1 and peak-admin-invitations-v1 browser records are not deleted or silently imported. The old tenant PlatformConsole.jsx is removed; earlier invitation/export/storage helper files and tests remain historical references with no mounted admin route.
- [GROUP_ONBOARDING_HANDOFF.md](GROUP_ONBOARDING_HANDOFF.md), [ONBOARDING_API_HANDOFF.md](ONBOARDING_API_HANDOFF.md), [FIRST_ADMIN_INVITATION_HANDOFF.md](FIRST_ADMIN_INVITATION_HANDOFF.md) and [RUN-WIREFRAMES.md](RUN-WIREFRAMES.md) contain older workflow/ZIP history. Use the current bridge guide above for today's entry flow. The older six-step download/custom invitation screens are not active on 5173.

## Checks and documentation

Run npm test and npm run build from this folder. The full combined checkout checks protocol parity between independent services; the parity test skips if this tenant folder is copied out alone. No dependency versions were changed.

Every frontend change must update this README with a dated description, file/screen scope, actual validation and remaining dependencies, as recorded in [AGENTS.md](AGENTS.md). AGENTS.md was not edited by this change.

## Data model reference

- [Original-format updated HTML](docs/Hotel%20Vivek%20HRMS%20data%20model%20(updated).html): the original styling, fonts, navigation, domain diagrams, field dictionaries, filters and SQL/Mermaid copy controls, with current schema fields and capture mappings. The requested destination is `C:\Users\Niraj Gurav\Downloads\Hotel Vivek HRMS data model (1).html`; an [untouched original backup](docs/source-backups/Hotel%20Vivek%20HRMS%20data%20model%20(original-2026-12-02).html) is retained in this checkout. Recreate the working copy with `node scripts/update-original-model-reference.mjs`; copying it back to Downloads is a separate explicit file operation.
- [Interactive HTML reference](docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html): group/company, people/access, change/go-live and React-state diagram views; searchable/filterable table fields; screen mapping, import columns and integration gaps. Open the file directly in a browser, or visit `/docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html` while the Vite server is running.
- [Machine-readable model JSON](docs/hrms-data-model-2026-12-02.json): 40 tables, 563 stored columns, 87 logical relationships, 35 employee-import columns and 13 screen-group mappings.
- [Editable Mermaid ER source](docs/hrms-data-model-2026-12-02.mmd): full extracted table/column reference and logical relationships. These are application references, not asserted physical SQL foreign-key constraints.
- [Generator](scripts/generate-model-reference.mjs) and [HTML template](scripts/model-reference.template.html): reproducible document source. From this frontend folder, run `node scripts/generate-model-reference.mjs`.

The generator reads backend Git objects at `5b947926723c150c0285fe4d0c61c1dad48804ba` and labels the UI baseline as `c1485d0`. That backend commit must be available in the local Git repository; fetching its branch may be necessary on another developer's machine. Regeneration does not fetch, import or execute backend modules, switch branches, write SQL, or migrate a database. Frontend mappings are curated against the current screens and must be reviewed when the app changes.

The separate frontend-alignment companion embeds its data and SVG renderer, so its diagrams and filters do not need a runtime CDN. Google Fonts is optional; system fonts are used when unavailable. The original-format update preserves the source file's Mermaid CDN and font imports instead. Both references separate deployed client configuration, nested legal entities and frontend-only module collections, and mark effective-date/reason forms, history views and consistent sensitive-value masking as pending Jira work.

## Change log

### 2026-12-09 — Authorized draft PR delivery after latest QA sync

Fetched latest origin/qa 7af4b6764ecf2647758aeaadb4640bffa9402203 and incorporated its history into codex/admin-tenant-demo-handoff (d14d440). QA matched the source tree used to implement this change. The user authorized the feature-branch commit/push and draft PR with detailed runtime/deployment instructions; no direct QA/main commit, merge into QA/main, automerge or deployment. Both frontend README change entries, deployment instructions, PR rationale and detailed ten-step handoff are included. Application code did not change during this synchronization; the previously recorded passing tests/builds and local browser verification still apply.

### 2026-12-09 — Deployment-time trusted admin URL for workspace handoff

Added public/config.js (window.__PEAK_TENANT_CONFIG__.adminPortalUrl) and src/runtimeConfig.js; index.html loads this public config before the app module. Runtime settings override the existing VITE_ADMIN_PORTAL_URL build fallback. src/useDemoWorkspace.js now resolves the configured portal inside the handoff flow, reports missing/invalid configuration without crashing the whole app, and gives exact-origin recovery guidance. Both independent demoWorkspaceProtocol.js copies resolve local defaults only on local pages, validate peer URL shape/HTTPS and retain all existing origin/window/protocol/request/tenant checks. The local Hotel Vivek handoff and role picker still work; no server authentication is implied.

Added tests/workspace-config.test.mjs for runtime precedence, local versus hosted configuration and invalid URLs. **All 37 tenant tests and the production build passed; the admin's 26 tests and build passed.** Browser testing verified local admin-to-tenant handoff; hosted deployment and the hosted-to-local cross-origin browser retest require the correct runtime config. No live S3 upload was run for this fix.

See [Ranjit's deployment handoff](../../peak/frontend/docs/HOSTED_WORKSPACE_DEPLOYMENT.md) for actual URLs, two-service deployment, config.js caching and controlled hosted-to-local testing. The tenant .env.example and shared demo guide are updated. The admin's separate branding UI now limits logos to 128 KB against the existing 256 KB JSON limit; no tenant company-setup fields or backend files changed. The detailed ten-step documentation is preserved and included in the authorized handoff. On 2026-12-09 the user authorized commit, feature-branch push and a draft PR to QA after synchronising latest QA 7af4b67 into the feature branch. No QA/main merge or deployment is included.


### 2026-12-09 — Expand the dedicated ten-step GUI and backend handoff

- Rewrote COMPANY_SETUP_10_STEP_HANDOFF.md to cover only the in-app company wizard. Removed unrelated onboarding/deployment material.
- Added one detailed section for each of the ten screens: navigation, captured fields/keys, required inputs, options, buttons, current validation/state updates and backend integration responsibilities. Included exact local Step 10 blocker rules and JSON-export behavior.
- Documented implementation gaps visible in the handlers: Save & continue only navigates, bank save discards the full account number, invitations/resends are local previews, holiday coverage is a boolean, Copy last year copies loaded rows forward, and sidebar/review completion can differ.
- Added the Masters drawer, source map, per-resource versus aggregate save choice, identity/RID/error/history/approval rules and a backend acceptance checklist.
- Validation: inspected the actual form/action/helper source; verified ten ordered step sections and every relative source link; checked the guide contains no unrelated onboarding flow; git diff --check passed. Documentation only: no application tests/build/server or live API verification was run. No backend/application change, commit, push, PR update or merge.


### 2026-12-09 — Focused ten-step company setup handoff

- Added COMPANY_SETUP_10_STEP_HANDOFF.md for the backend teammate, separating the ten-step tenant wizard from six-step admin configuration/S3 upload and first-run.
- Documented all ten screens/collections, source files, preview persistence/export, parent-ID-to-RID mapping, employee integration, candidate API paths, bulk-submit contract, review/go-live behavior and outstanding effective-date/history/masking work. Endpoint availability must be verified against the target backend OpenAPI.
- Updated this README's current scope/persistence notes to distinguish the separate admin S3 upload from unconnected company setup; recorded the existing draft PR without merging or updating it.
- Validation: inspected wizard/bootstrap/export/employee/hierarchy code and prior handoffs; found no API calls in the reviewed wizard/helper files; verified 11 local source references and four document links; git diff --check passed. No tests/build/server/live API calls were run because this task changes documentation only.
- No frontend behavior, backend, database, infrastructure, QA/main, commit, push, PR update or merge changes.


### 2026-12-07 — Keep all client navigation inside its workspace

- Removed Back to Peak admin from TenantLogin.jsx, the Hotel Vivek AppShell in App.jsx, GroupWorkspace.jsx and the handoff recovery screen. Removed the related onBack/onPlatform callbacks and cross-origin navigation function, rather than hiding buttons with CSS.
- Removed the new-group Customize workspace shortcut and module configuration redirect because they also led clients to the platform admin portal. Disabled modules now show a disabled Not enabled action; company setup remains available inside the client workspace.
- Switch role / sign out continues to clear only the preview role session and show the same client's branded login. Selected branding and in-memory new-group setup remain in that tab. The portal URL is retained privately in useDemoWorkspace.js only for validating the inbound demo message origin; it is not a client navigation destination.
- Updated this README, the root README, the admin README and DEMO_WORKSPACE_HANDOFF.md to document the one-way operator launch and client-only navigation. Platform operators use their original 5174 tab. The 5174 Open workspace handoff remains available.
- Validation: 34 existing tenant tests passed. The production build passed. Browser checks verified Hotel Vivek and Meridian login/workspaces expose no Peak admin links, Meridian exposes no Customize workspace control, disabled modules stay disabled, and sign-out returns to the same branded client login. The 5174 Open workspace handoff still worked. No new tests were added for this navigation-only UI removal.
- Frontend only on codex/admin-tenant-demo-handoff. No backend/API/auth/storage contract changes, no main/QA merge or PR; AGENTS.md unchanged.

### 2026-12-07 — Remove duplicate admin console and connect the standalone portal

- Integration branch codex/admin-tenant-demo-handoff starts from 8a93a2b and restores only the independent admin frontend from features/p_admin_portal (6fad7e6). Both frontend services can run in one checkout; earlier feature branches stay intact.
- Removed src/PlatformConsole.jsx and its mounted directory/group wizard/invitation routes. App.jsx now begins with tenant role login, renders the selected GroupWorkspace or preserved Hotel Vivek sample, and navigates back to the real admin origin. TenantLogin.jsx and GroupWorkspace.jsx use Back to Peak admin. Added tenantPreviewDefaults.js and loading/recovery styling.
- Added demoWorkspaceProtocol.js and useDemoWorkspace.js for a projected configuration handoff through exact-origin/source/window/request/tenant-checked postMessage. .env.example documents the public portal URL. Per-tab sessionStorage restores only that selected configuration on reload; role/setup/module state is not made persistent. No password/JWT/setup key/employee records are transferred.
- Added five protocol tests in demo-workspace.test.mjs, updated this README, root README, archived-guide notices and the shared demo bridge documentation. Parent references, CSV/individual employee behavior and Hotel Vivek's existing local setup remain intact.
- Validation: tenant 34 tests and admin 12 tests passed; both Vite production builds passed on the final implementation. Browser verified 5174 Meridian Open workspace → branded 5173 role login → empty company setup; reload/role switching retained tenant identity; Back to Peak admin opened that tenant's details on 5174; direct 5173 showed Hotel Vivek login/tenant screens with no legacy console. Final production builds and Git whitespace checks passed. The later directory-row Hotel Vivek launch, preserved wizard and copied-link recovery were also verified in the browser.
- Still frontend only. Real Cognito login/invites, backend persistence/first-run, deployment readiness and phase 5 S3 Publish remain dependencies.

### 2026-12-07 — Phase 6 hierarchy and phase 7 employee entry on a separate QA-based branch

- Restored only services/hrms-core/frontend from the preserved a268d41 tenant checkpoint into codex/company-setup-hierarchy-employees, based on QA f1b8fce. The phases 1–4 portal branch is preserved independently. Root README and PHASE6_7_HANDOFF.md document the branch split and dependencies. AGENTS.md is restored unchanged from the preserved frontend; its instructions were not edited.
- Phase 6: added tenantHierarchy.js and HierarchyTree.jsx; extended legal-entity and outlet add/edit forms, parent-code CSV imports, full paths, search/expand/collapse and review blockers in TenantOnboarding.jsx. Stable parentEntityId/parentOutletId replace name-based nesting; old unambiguous inside names migrate safely. Cycles, orphans and cross-company outlet parents are rejected. GroupWorkspace.jsx now includes descendant companies in local company scope.
- Phase 7: added SingleEmployeeDialog.jsx and employeeOnboarding.js; both wizard step 9 and directory use the same validated record/numbering path as CSV. tenantImport.js validates optional email/phone/date and active outlet assignment. Individual entry resets dependent outlet choices; imported/manual records stay together in employeeImport.importedRecords. Reserved older workspace/sample employee numbers avoid collisions. Revalidation at save time protects pending CSV imports after a manual addition.
- App.jsx shares Hotel Vivek setup and directory data, opens the actual Add employee dialog, and routes Import to step 9 instead of its static screen. Hotel Vivek keeps its existing localStorage key; new-group setup/module data remains in React memory. Legacy fake XLS/XLSX import counters are cleared on load without dropping actual saved employee rows. Excel must be exported to CSV. Historical sample dashboards/other legacy screens remain illustrative and are not live backend metrics.
- Added responsive hierarchy/dialog styles in onboarding.css, eight behavioral tests in hierarchy-employees.test.mjs and a synthetic Hotel Vivek CSV fixture. The setup JSON format remains version 1 with additive parent fields in companySetup arrays; six-step group JSON is unchanged.
- Validation: all 29 Node tests pass, including deep (50-company) hierarchy reload, safe migration, invalid parents, employee parity/isolation, stale CSV, reserved codes and setup export. Vite production build passed. Browser verified nested company and third-level outlet creation, search retaining ancestors, individual employee numbering/directory visibility, corrected Hotel Vivek Add/Import routes, actual CSV dry run/import/re-upload (0 ready on repeat), company-dependent outlet reset, and an independent initially empty group through company/outlet/department/designation creation to directory employee creation and the shared step 9. Mobile 390×844 and tablet 834×1112 screenshots were inspected with no page horizontal overflow; desktop was also exercised. Browser error/warning logs were empty in the final checks.
- No backend/API/database/Docker changes. No first-run/Cognito/S3 integration was added. Priyanka review and real backend connection remain dependencies; phase 5 is deferred.

### 2026-12-07 — Preserve frontend work before the QA-based Peak admin service split

- Preserving the complete existing frontend, invitation preview, tests and handoff documentation on `feature/PEAKHRMS-171-frontend-wizard-ui` before creating the meeting-requested `features/p_admin_portal` branch from QA. This checkpoint retains the tenant UI and its original demo behavior for reference and recovery.
- The next implementation will introduce a separate `services/peak/admin-frontend` service on the QA-based branch, reusing selected platform screens without merging this entire frontend branch or backend changes into QA/main. Friday's phased scope is the independent portal, manual Cognito invitation UI and cross-tenant user KPI views; actual Cognito delivery, deployment readiness and live KPI data require the owners' integration contracts.
- Baseline validation: all 21 Node tests and the Vite production build passed on 2026-12-07; Git whitespace checks passed. This entry does not claim that the service split or live integrations are already complete.

### 2026-12-04 — First administrator invitation and setup preview

- Added a responsive invitation composer after six-step launch and an Admin invitation entry for existing Live preview clients. Prefills provided admin name/email, allows invitation-specific edits and optional mobile, and shows a live branded email preview with 24-hour/48-hour/7-day validity.
- Added local invitation preparation, copy-link fallback, .eml download, revocation and replacement; implemented an opaque setup-link route with prefilled readonly identity, required mobile/confirmation validation, unavailable/revoked/expired states, refresh persistence and preview completion leading to branded role login.
- Added src/AdminInvitation.jsx, src/adminInvitation.js, src/adminInvitation.css and tests/admin-invitation.test.mjs; updated src/PlatformConsole.jsx and src/App.jsx routing. Updated this README, RUN-WIREFRAMES.md and both onboarding handoffs; added FIRST_ADMIN_INVITATION_HANDOFF.md with the real delivery/first-run API integration responsibilities.
- Local demo invitations use peak-admin-invitations-v1. No email is sent; no administrator, authentication session, deployment or backend company record is created. Links resolve only in the originating browser profile/site. No setup token/password/JWT is requested or persisted, and six-step group JSON remains unchanged.
- Validation: all 21 Node tests passed, including seven invitation cases; the Vite production build passed and Git whitespace checks passed. Browser checks verified group launch/export handoff, prefilled identity, preparation, copy, email download, confirmation validation, setup completion/reload, branded-login continuation, revoke/replacement/missing-link behaviour, and desktop/tablet/mobile layouts with no horizontal overflow.
- Scope: frontend only on feature/PEAKHRMS-171-frontend-wizard-ui; backend, API contracts and databases untouched by this change. No commit, push, PR or merge performed.

### 2026-12-04 — Standalone wireframe ZIP handoff

- Added `RUN-WIREFRAMES.md` with Node/Vite requirements, locked dependency installation, Windows/macOS/Linux startup commands, expected demo screens, localStorage behavior and standalone-package limitations.
- Linked the guide here and prepared a frontend-only archive containing source, configuration, lockfile, tests and reference documents. Excluded `.git`, `node_modules`, `dist`, backend code, runtime environments, browser data and API tokens.
- Clarified that the screens require no backend and remain API-unconnected; older handoff material must be reconciled with the later PEAKHRMS-181 final-submit contract before integration. Reference generators need the full Git repository and are not required to run the ZIP.
- Validation: extracted the archive to a fresh temporary folder, installed its 47 locked packages with `npm ci`, passed all 14 Node tests and built the Vite production bundle successfully using Node 22.15.1. Verified all 48 packaged files and checked that dependency folders, build output, Git metadata, environment files and API-run reports are absent. Git whitespace check passed. No application runtime changes were made.
- Scope: frontend handoff documentation and local ZIP creation only; no backend changes, commit, push, PR or merge.

### 2026-12-03 — Frontend delivery preparation and validation

- Prepared the current frontend changes for delivery on `feature/PEAKHRMS-171-frontend-wizard-ui`: group/company mock JSON exports, six-step group browser persistence, tests, API handoffs and the updated data-model references/generators with original-format backup. Frontend instructions are included to preserve the user's dated README requirement.
- Updated both handoff guides to reference the follow-up delivery rather than describe the latest source as permanently uncommitted. Remote availability must be verified separately; the GitHub access check reports READ for the active `niraj-peakpa` account.
- Validation: reran all 14 Node tests and the Vite production build successfully; scanned changed frontend source/docs/scripts/tests for common credential/private-key signatures and checked Git whitespace. Confirmed `node_modules/` and `dist/` are ignored and are not tracked. No backend code, migrations or infrastructure are included.
- Delivery scope: feature-branch commit and push attempt only, as requested. No PR into `qa` and no merge into `main`; this entry does not claim that the remote push succeeded.

### 2026-12-03 — Detailed lifecycle stages and teammate first-run responsibility

- Expanded `GROUP_ONBOARDING_HANDOFF.md` with sections 1.1–1.4 explaining platform client provisioning, first-run administrator access and authenticated group/company hierarchy. Each stage specifies its purpose, current frontend behavior, backend support, required implementation work and evidence of completion, with a common business example and clear ownership/order.
- Added bold notices at the top and within the first-run section stating that the first-run UI is absent and must be built/connected by the integrating teammate. Explicitly distinguished the demo Primary admin capture from real user creation, preview group Live from backend company go-live, and local group/entity IDs from server identifiers.
- Added the same bold teammate-action notice to `ONBOARDING_API_HANDOFF.md` and pointed it to the detailed lifecycle sections in the primary guide.
- Validation: checked Markdown links, JSON examples, code-fence balance, all three lifecycle sections, bold responsibility notices and Git whitespace. Application tests/build and backend tests were not rerun for this documentation-only clarification.
- Scope: Markdown only; no runtime code, backend/API/database, commit, push, PR or merge changes.

### 2026-12-03 — Updated teammate handoff for backend API integration

- Updated `GROUP_ONBOARDING_HANDOFF.md` as the primary shareable guide, with a bold opening statement that six-step group onboarding, branded login and ten-step setup have no backend API connection. Distinguished existing backend APIs from missing frontend wiring and from the unsupported create-client/provisioning operation.
- Added current source/supporting-test paths, six-step exported JSON example, localStorage key/wrapper, demo persistence boundaries, separate company export, source-sharing status and the difference between local Live flags and backend activation. Documented that the current JSON/storage additions are uncommitted beyond baseline `c1485d0`, so a teammate needs the current source as well as this guide.
- Added a concrete integration sequence covering a proposed API client, explicit demo/connected boundary, missing first-run inputs, real login/password-change, API-driven permissions, branding/hierarchy adapters, async forms, company setup hydration, import and server review/go-live. Rechecked pinned first-run/auth/branding source and retained endpoint/schema caveats and acceptance checks.
- Updated `ONBOARDING_API_HANDOFF.md` to point at the primary guide and remove stale memory-only/previous-test-count statements. Updated the README link and this dated entry.
- Validation: checked Markdown local links, JSON examples, code-fence balance, key status statements and Git whitespace. Application tests/build and backend smoke tests were not rerun for this documentation-only update; earlier application verification is clearly identified as prior evidence.
- Scope: Markdown documentation only. No runtime/frontend behavior, backend/API/database, dependency, commit, push, PR or merge changes.

### 2026-12-03 — Persist six-step demo groups in browser localStorage

- Added `src/demoGroupStorage.js` to store versioned six-step group JSON under `peak-demo-groups-v1` and restore the client list on startup. Restores only the group configuration and preserves separate Hotel Vivek demo behavior; company setup and operational state are excluded.
- Updated `src/PlatformConsole.jsx` to save group drafts and launched groups before leaving the wizard, restore saved branding/settings after refresh, and show browser-storage status text. Failed writes display a retry message while retaining the open form. The existing automatic JSON download is retained.
- Added `tests/demo-group-storage.test.mjs` for a fresh-load round trip with branding/company data, multiple groups, incomplete drafts, replacing a draft with its launched record, malformed snapshots and unavailable/full storage. Updated this README and `GROUP_ONBOARDING_HANDOFF.md` to distinguish group persistence from temporary workspace data, and explain the storage key and origin boundaries.
- Validation: all 14 Node tests passed and the Vite production build passed. Browser-tested saving a new synthetic draft, refreshing, resuming its populated fields, launching it with changed branding, receiving its JSON download, refreshing again, and reopening its branded four-role login. No browser console errors were observed. Git whitespace check passed.
- Scope: frontend demo persistence and documentation only; no backend/API/database changes, first-run integration, commit, push, PR or merge.

### 2026-12-02 — Automatic JSON download from six-step group onboarding

- Updated `src/PlatformConsole.jsx` so **Go live & prepare invitation** downloads the entered six-step group configuration before opening the branded role login. Existing validation/confirmation checks run first; export failure leaves the wizard open with a retry message. The launch button's accompanying text explains the download.
- Added `src/groupOnboardingExport.js` with a versioned, detached frontend mock containing group profile, brand experience, company structure, modules/defaults, primary administrator and review/launch data. The same group ID is used for the file and opened workspace. Nested company setup and operational collections are excluded.
- Changed newly uploaded logos to embedded data URLs instead of temporary blob URLs, retaining the existing 2 MB limit, read-error feedback and an in-progress launch guard. This makes newly uploaded logo data portable in the JSON.
- Added `tests/group-onboarding-export.test.mjs` covering all six sections, non-default branding/admin choices, company/deferred-company data, group isolation, excluded operational state and detached snapshots. Added usage and format instructions here and updated the handoff demo guide. The separate Step 10 company-setup export remains available.
- Validation: all 11 Node tests and the Vite production build passed. Browser-tested all six steps with a new synthetic Meridian group, a company, custom branding and Payroll selection; unconfirmed launch stayed on the wizard. Confirmed launch downloaded the JSON and opened the matching branded four-role login. Parsed the actual download to verify six sections, chosen values, confirmation, local Live status and `backendConnected: false`. Git whitespace check passed.
- Scope: frontend and documentation only; no backend/API/database changes, first-run integration, commit, push, PR or merge.

### 2026-12-02 — Downloadable mock group and company setup JSON

- Added a **Mock setup export** action to Step 10, **Review & go live**, in `src/TenantOnboarding.jsx`. Available before/after local go-live and while blockers remain, without changing existing launch checks or setup state.
- Added `src/tenantSetupExport.js` for a detached, versioned JSON snapshot of the current group branding/profile, company-setup collections, available imported employees and review results. Whitelisted group fields exclude nested setup/operational data; raw CSV staging rows are omitted. The export explicitly identifies itself as a frontend mock and preserves record IDs/references for developer mapping.
- Added `tests/tenant-setup-export.test.mjs` to check group isolation, nested-state exclusion, company/outlet references, snapshot independence, imported-record selection, draft/live status and readiness. Updated this README with usage, file format and limitations.
- Validation: all 9 Node tests passed and Vite production build passed using direct Node invocations (the shell's bare `npm` executable resolved incorrectly). Browser-tested navigation to Step 10 and the actual JSON download; parsed the downloaded file and confirmed Hotel Vivek name/code, 2 entities, 7 outlets, 9 review checks, 3 blockers, draft status and `backendConnected: false`. Git whitespace check passed.
- Scope: frontend export and documentation only. No backend/API/database changes, first-run integration, client provisioning, commit, push, PR or merge.

### 2026-12-02 — Updated the source HTML model without changing its format

- Prepared `docs/Hotel Vivek HRMS data model (updated).html` for the user's original Downloads file, preserving the original HTML design rather than replacing it with the separately styled companion. Kept the CSS, fonts, navigation, six domain sections, Mermaid version, tables, search and copy controls.
- Replaced the earlier proposed schema definitions with the inspected backend's 40 tables and 563 stored fields, including hierarchy, employer/grouping-only entities, signatories, Person + Employment assignment, identity fields, employee salary accounts, versioning, audit, review and go-live. Logical references target the correct `id` or `rid`; no backend schema or database was altered.
- Added 25 current-frontend capture groups within the existing domain sections. Each lists captured field names and their backend mapping or pending status. Local payroll, leave, performance, exit, circular and chat collections remain identified as frontend-only rather than invented persisted tables.
- Updated the sample structure from the current frontend seed (seven outlets and entity codes SLH/HVPL). Marked these as UI samples, not confirmed client seed data. Kept the SQL section as an explicitly column-only reference rather than a migration or a claim of new physical foreign keys.
- Added `scripts/update-original-model-reference.mjs` to reproduce the original-format working copy from the untouched backup and verified model JSON. Saved the pre-edit source in `docs/source-backups/Hotel Vivek HRMS data model (original-2026-12-02).html`.
- Validation: checked the original and updated CSS blocks are identical, all 563 fields and reference targets are present, required section/control IDs remain, embedded scripts compile, and the backup matches the pre-edit source. Browser verification rendered all seven Mermaid diagrams with no diagram/console errors; schema search opened the expected company/PAN record and all 40 dictionary tables and seven sample rows were present. Application tests/build were not rerun for this reference-only update.
- Scope: HTML reference content and README documentation only; no application runtime, backend, database, Git commit, push, PR or merge changes.

### 2026-12-02 — Data model and frontend alignment reference

- Added `docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html` as an updated companion to the original Hotel Vivek HTML model. It uses the current Manrope/white workspace styling and identifies itself as a review draft, not an approved schema migration.
- Extracted all 40 tables and 563 stored fields from the pinned phase-1 ORM model, with API field metadata from the catalogue. Distinguished 30 versioned catalogue resources from 10 fixed system tables, and documented database nullability separately from API requiredness.
- Added four interactive SVG relationship views, schema search/domain filters, expandable field dictionaries, screen-to-backend mapping, React memory collections, backend employee-import columns, source links and JSON/Mermaid/SVG export controls.
- Added `docs/hrms-data-model-2026-12-02.json`, `docs/hrms-data-model-2026-12-02.mmd`, `scripts/generate-model-reference.mjs` and `scripts/model-reference.template.html` so another developer can inspect and reproduce the reference. Logical references are not labeled as physical SQL foreign keys.
- Documented the differences between the original design, the pinned backend and our frontend: per-client deployment, group/company hierarchy, separate signatories, Person + Employment assignment, calendar JSON, local Live flags, prototype-only modules and pending API/audit/masking work.
- Validation: generator assertions checked catalogue/table coverage, unique column names, logical reference targets, versioned-table classification and required sensitive import columns. Embedded JavaScript compiled and JSON parsed. Browser checks passed for all four diagram tabs, keyboard tab navigation, record links, search, domain filtering, empty results, expand/collapse, and mobile/tablet page-width behavior; no browser console errors were observed. Application tests/build were not rerun because the running application source and dependencies were not changed.
- Scope: documentation/reference generation only. The original Downloads HTML, backend code, database schema, migrations and application behavior are unchanged. No commit, push, PR or merge was performed for this reference.

### 2026-12-02 — Group onboarding handoff and documentation requirements

- Added [GROUP_ONBOARDING_HANDOFF.md](GROUP_ONBOARDING_HANDOFF.md) so another developer can understand the six-step group onboarding prototype, identify its components, map supported fields to the verified backend phase-1 APIs, and run a repeatable demo.
- Documented the distinction between platform client creation, first-run setup for an existing deployment, and a group/company hierarchy inside a client. Client provisioning remains outside the current backend API and the platform console remains a prototype pending product confirmation.
- Included first-run/authentication sequencing, branding field and logo constraints, the transition to ten-step company setup, separate frontend/backend startup instructions, and prototype versus API-connected demo scripts. These instructions describe integration work still to be done; no API connection was implemented by adding the document.
- Updated this README to link both onboarding handoff documents.
- Added [AGENTS.md](AGENTS.md) with the user's standing requirement to update this README for every frontend file change, including the actual date, purpose, affected areas, validation and relevant limitations.
- Validation: checked local Markdown links, code-fence balance in the group onboarding guide and Git whitespace checks. Application tests/build were not rerun for these documentation-only changes. Backend code, database schema and application behavior are unchanged.
