# Peak HRMS frontend

Responsive React/Vite workspace for the HRMS screens. The new onboarding and workspace flows are frontend previews and are not connected to the existing FastAPI APIs.

For the standalone ZIP delivery, follow [Run the wireframes](RUN-WIREFRAMES.md): Node/npm requirements, exact extraction/start commands, demo navigation and persistence limits. No backend is required to run the screens.

See [Onboarding API integration handoff](ONBOARDING_API_HANDOFF.md) for the implementation files, existing endpoint references and integration gaps.

See [Group onboarding integration and demo guide](GROUP_ONBOARDING_HANDOFF.md), updated **2026-12-04**, for the current files, six-step JSON/localStorage format, first-run and branding mappings, proposed backend connection sequence, ten-step resource map and demo/acceptance instructions. **The onboarding UI has no backend API integration yet; JSON download and localStorage do not create a backend client or activate company setup.**

Open the [updated original-format data model](docs/Hotel%20Vivek%20HRMS%20data%20model%20(updated).html) for the current captured fields and schema in the original HTML layout. The separate [frontend alignment companion](docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html) remains available as an additional reference. These are review documents based on a pinned backend snapshot; they do not change the database or imply API integration is complete.

## Phases 6–7: hierarchy and employee onboarding (2026-12-07)

Current feature branch: **codex/company-setup-hierarchy-employees**, created from QA f1b8fce with only the preserved tenant frontend restored from a268d41. The separate phases 1–4 admin portal stays on **features/p_admin_portal**, in services/peak/admin-frontend. It is not copied into this tenant branch.

See [Phase 6–7 handoff](PHASE6_7_HANDOFF.md) for every affected screen/file, parent-ID examples, CSV columns, integration mapping, data lifetimes and the demo checklist. Phase 6 adds nested legal companies and nested same-company outlets, safe parent selection and a searchable review tree. Phase 7 adds the shared individual employee form alongside CSV, fixes Hotel Vivek Add/Import navigation, and feeds added/imported people into their own directory.

**Backend remains untouched and unconnected. Phase 5 S3 Publish is deferred until Renjith supplies the pre-signed upload and provisioning contract. Parent IDs in the preview are not backend RIDs. No main/QA merge or PR is included.** The December 2 HTML model remains a dated reference; the newer frontend additions are specified in this handoff.

## Run locally

```bash
npm install
npm run dev
```

The Vite development server proxies `/api` requests to `http://localhost:8000`.

The platform console and new client workspaces are frontend previews. The six-step group configuration is saved in browser `localStorage` when **Save draft & exit** or **Go live & prepare invitation** succeeds and is restored in the client list after refresh. Unsaved form edits, subsequent company setup, module records and role sessions remain in React memory and reset on refresh. No real authentication, email delivery, payments or backend writes are performed by these flows. The separate invitation preview described below persists only local demonstration records. The existing Hotel Vivek demo keeps its separate sample screens and storage.

Open workspace shows a branded login with HR Manager, Department head, General Manager and Employee previews. Each role opens its relevant screen; new group records stay scoped to that group. Employee previews show the selected employee’s records and separate chat history.

Imports support CSV. Export Excel workbooks to CSV first. Templates, validation errors, row corrections and employee numbering are handled locally in the browser.

Run `npm test` for invitation links/storage, CSV, import isolation, numbering and payroll checks, and `npm run build` for the production bundle.

## Six-step group onboarding JSON download

Open **Onboard new group**, complete its six steps, then click **Go live & prepare invitation**. After the existing validations and confirmation pass, this action automatically downloads `<group-code>-group-onboarding-mock-YYYY-MM-DD.json`, saves the group configuration in this browser, and opens that same group's administrator invitation composer. Open workspace remains available for its existing branded role login preview. No download occurs for an invalid/unconfirmed launch. Saving a draft or opening an existing workspace does not trigger this export.

The `peak-hrms.group-onboarding-preview` file has `schemaVersion: 1`, an export timestamp, the generated group ID, `mode: "frontend-mock"`, `backendConnected: false`, and six sections under `steps`:

1. `groupProfile`: name, code, industry, workspace slug, city and country.
2. `brandExperience`: application name, logo, accent, navigation style, density and welcome message.
3. `companyStructure`: the companies added in Step 3, with names/codes and IDs when present. An intentionally deferred company structure stays empty.
4. `modulesDefaults`: selected modules, currency, time zone, financial year start and language.
5. `primaryAdmin`: name, email and selected access role.
6. `reviewLaunch`: selected launch date, confirmation and local preview status.

Uploaded logos now use embedded data URLs so newly uploaded logos remain usable in the downloaded JSON. Launch waits while a logo is being read. This remains a local demo snapshot: it does not create a deployment, run first-run setup, provision an admin, send invitations or write to any API/database. It excludes subsequent company-setup and operational records. If file generation fails, an inline error keeps the wizard open for retry. The existing ten-step company export below remains a separate action.

Implementation: [PlatformConsole.jsx](src/PlatformConsole.jsx), [groupOnboardingExport.js](src/groupOnboardingExport.js), and [group-onboarding-export.test.mjs](tests/group-onboarding-export.test.mjs).

## First administrator invitation preview

See [First-admin invitation handoff](FIRST_ADMIN_INVITATION_HANDOFF.md), updated **2026-12-04**, for the screen flow, local link behaviour, data format and teammate integration steps. **This feature sends no email and creates no backend account.**

Group launch now uses **Go live & prepare invitation**: it still downloads the six-step JSON and saves the demo group, then opens a prefilled invitation composer. Existing Live clients also have **Admin invitation** below Open workspace. The composer supports recipient name/email/mobile, link validity, live email preview, local invitation preparation, copy link, email download and revocation. Its setup link opens a branded recipient screen with provided name/email, mobile validation and workspace confirmation, then a preview-complete state and existing role login.

The separate localStorage key is **peak-admin-invitations-v1**. Links use the current origin/path and an opaque `#admin-setup=<id>` hash; they work only in the browser profile and origin containing that record. Other browsers/devices cannot resolve them. Expiry/revocation/completion are local preview states, not security controls or backend first-run status. No password, setup key or access token is requested/stored. Invitation details are synthetic local demo data. Clearing this site's storage invalidates the previews. The existing six-step JSON contract remains unchanged.

Implementation: [AdminInvitation.jsx](src/AdminInvitation.jsx), [adminInvitation.js](src/adminInvitation.js), [adminInvitation.css](src/adminInvitation.css), platform/app routing and [invitation tests](tests/admin-invitation.test.mjs). Token verification, first-admin creation, temporary-password login and password setup still need backend-connected UI. The invitation preview does not create client infrastructure.

## Browser storage for the group demo

- Storage key: `peak-demo-groups-v1`. Its versioned `peak-hrms.demo-groups` document contains six-step group onboarding snapshots in `groups`, using the same `peak-hrms.group-onboarding-preview` format as the downloaded files. Files already in Downloads are not automatically imported.
- **Save draft & exit** saves even incomplete drafts. **Go live & prepare invitation** saves a validated local Live group and still downloads its JSON. Refresh returns to the platform client list; choose **Continue setup** or **Open workspace** to reopen the saved group. Group branding, embedded logo, companies, selected modules, defaults, primary admin details and launch configuration are restored. The current wizard step and role session are not restored.
- `src/demoGroupStorage.js` validates stored records and restores only the six-step fields. The Hotel Vivek sample remains separate. Later ten-step company records, employee counts, operational module records, chats and credentials are excluded from this storage; company setup starts fresh after refresh for a new group.
- This is local browser persistence for demonstrations, not backend/database persistence or authentication. Use synthetic data. It belongs to the exact origin and browser profile: `http://localhost:5173` and `http://127.0.0.1:5173` have different storage. Clearing this site's browser data removes the saved demo groups; downloaded JSON files remain separate. Other devices/profiles do not automatically receive these records.
- If storage is full or blocked, save/launch displays a message and keeps the form open for retry. A launch download may already have succeeded before a storage failure; it is not proof of persistence. Invalid/unsupported saved JSON falls back to sample clients with a visible notice and is not silently removed. No automatic autosave, JSON import, cross-tab merge or database synchronisation was added.
- Validation helpers and cases are in [demo-group-storage.test.mjs](tests/demo-group-storage.test.mjs), including restore, multiple groups, draft-to-live replacement, malformed data and blocked/quota storage errors.

## Mock company setup JSON export

Open **Company setup → 10. Review & go live → Download setup JSON**. The button works for a draft or a preview that has gone live, including a draft with blockers. It downloads `<group-code>-company-setup-mock-YYYY-MM-DD.json` from the current group's setup state. Exporting does not activate the workspace or change its data.

The versioned `peak-hrms.setup-preview` file contains:

- `group`: the available group profile, logo, theme, modules, operating defaults and primary admin details. The legacy Hotel Vivek demo supplies its name/code; it does not have a separate group configuration in the setup component.
- `companySetup`: legal entities/signatories, outlets, registrations, banks, departments, designations, grades, employment types, numbering, time settings, users, outlet categories, employee-import summary and available imported records, selected go-live date and local preview status. IDs and company/outlet references remain unchanged.
- `review`: the current checklist, blocker count and readiness including whether a go-live date was selected. These are frontend checks, not a backend review run.
- Export metadata: `schemaVersion: 1`, timestamp, `mode: "frontend-mock"` and `backendConnected: false`.

The file captures values already held in the current UI; it does not generate missing records. Unimported CSV rows, raw upload data and operational workspace collections are excluded. The legacy demo may have an imported count without underlying imported records. Current captured identity values are exported as held; a bank record containing only last four digits cannot produce a full account number. Use synthetic demo data for a shared mock fixture. This format is not an API request, database seed, client deployment configuration or refresh/restore feature; a backend developer must map and validate it against the real APIs. No first-run integration or persistence was added.

Implementation: [TenantOnboarding.jsx](src/TenantOnboarding.jsx) renders the Step 10 action; [tenantSetupExport.js](src/tenantSetupExport.js) builds and downloads the snapshot. Snapshot isolation, relationships and readiness are covered in [tenant-setup-export.test.mjs](tests/tenant-setup-export.test.mjs).

## Design direction

- Manrope from Google Fonts
- White, warm-grey and ink palette with restrained indigo accents
- Desktop, tablet and mobile layouts
- Reduced-motion support and keyboard-visible focus states
- Shared primitives for buttons, fields, cards, tables, badges and responsive navigation

## Documentation maintenance

Every frontend file change must include a detailed, dated update to this README in the same task and, when committed, the same commit. Record the date in `YYYY-MM-DD` format using Asia/Kolkata time, explain the affected screens/files and resulting behavior, and include actual validation results and relevant limitations. Keep the main setup and integration instructions current. This standing requirement is recorded in [AGENTS.md](AGENTS.md).

## Data model reference

- [Original-format updated HTML](docs/Hotel%20Vivek%20HRMS%20data%20model%20(updated).html): the original styling, fonts, navigation, domain diagrams, field dictionaries, filters and SQL/Mermaid copy controls, with current schema fields and capture mappings. The requested destination is `C:\Users\Niraj Gurav\Downloads\Hotel Vivek HRMS data model (1).html`; an [untouched original backup](docs/source-backups/Hotel%20Vivek%20HRMS%20data%20model%20(original-2026-12-02).html) is retained in this checkout. Recreate the working copy with `node scripts/update-original-model-reference.mjs`; copying it back to Downloads is a separate explicit file operation.
- [Interactive HTML reference](docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html): group/company, people/access, change/go-live and React-state diagram views; searchable/filterable table fields; screen mapping, import columns and integration gaps. Open the file directly in a browser, or visit `/docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html` while the Vite server is running.
- [Machine-readable model JSON](docs/hrms-data-model-2026-12-02.json): 40 tables, 563 stored columns, 87 logical relationships, 35 employee-import columns and 13 screen-group mappings.
- [Editable Mermaid ER source](docs/hrms-data-model-2026-12-02.mmd): full extracted table/column reference and logical relationships. These are application references, not asserted physical SQL foreign-key constraints.
- [Generator](scripts/generate-model-reference.mjs) and [HTML template](scripts/model-reference.template.html): reproducible document source. From this frontend folder, run `node scripts/generate-model-reference.mjs`.

The generator reads backend Git objects at `5b947926723c150c0285fe4d0c61c1dad48804ba` and labels the UI baseline as `c1485d0`. That backend commit must be available in the local Git repository; fetching its branch may be necessary on another developer's machine. Regeneration does not fetch, import or execute backend modules, switch branches, write SQL, or migrate a database. Frontend mappings are curated against the current screens and must be reviewed when the app changes.

The separate frontend-alignment companion embeds its data and SVG renderer, so its diagrams and filters do not need a runtime CDN. Google Fonts is optional; system fonts are used when unavailable. The original-format update preserves the source file's Mermaid CDN and font imports instead. Both references separate deployed client configuration, nested legal entities and frontend-only module collections, and mark effective-date/reason forms, history views and consistent sensitive-value masking as pending Jira work.

## Change log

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
