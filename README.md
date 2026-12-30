# Peak HRMS

## PEAKHRMS-257 to 260 frontend retest

Step 9 checks joining dates and minimum age, Step 7 prevents repeated holiday dates and Step 10 lists existing duplicates. Attendance blocks unverified L marks for HR review. HR can record opening carry with a reason under Leave → Balances. See the [frontend checks and handoff](services/hrms-core/frontend/README.md#frontend-fixes-for-peakhrms-257-to-260).

## PEAKHRMS-238 biometric attendance codes

Single-day and date-range imports recognise A, L, H, N, J and X. HR can review J and X under **Attendance → View exceptions**. Time-only overnight pairs stay blocked pending confirmation. See the [code table and import walkthrough](services/hrms-core/frontend/README.md#biometric-codes-and-hr-review).

## PEAKHRMS-249 employee date of birth

**Company setup → Step 9** and **Employee directory → Add employee** now flag a future date of birth immediately. The same check applies to edits and CSV import. DOB must be on or after 1 January 1900. Employees must be at least 18 today and when joining.

## PEAKHRMS-248 employment types

In **Company setup → Step 5 → Employment types**, add each category before assigning it. **Step 9** and **Employee directory** display the category name. Step 10 sends its code, for example `PERM` for Permanent. Use **Unspecified** to clear an assignment. See the [tenant README](services/hrms-core/frontend/README.md#employee-employment-types) for CSV and server verification.

## Tenant frontend demo — 2026-12-18

For Aryu: [start the frontend, run the three acceptance checks and find the backend integration rules](services/hrms-core/frontend/README.md#2026-12-18--handoff-for-aryu).

In Company setup, Step 7 accepts an Excel holiday calendar. Employees can edit pending personal leave before the first approval decision and submit missed leave with a mandatory reason for HR review. The tenant frontend saves attendance and leave in the browser.

See the [missed-leave walkthrough](services/hrms-core/frontend/README.md#test-a-missed-leave-request-as-riya) and the [holiday calendar template](services/hrms-core/frontend/public/templates/holiday-calendar.xlsx).

## Attendance and leave frontend checkpoint — 2026-12-17

On `codex/attendance-leave-frontend`, HR can import one day or an inclusive date range from a biometric workbook, review discrepancies, and save a batch to browser storage with a JSON download. The tenant frontend also supports leave-policy approval, employee applications and HR decisions. Device sync and attendance/leave API integration are pending. See the [tenant README](services/hrms-core/frontend/README.md) for the import walkthrough and the [handoff](services/hrms-core/frontend/ATTENDANCE_LEAVE_HANDOFF.md) for the workbook contract.

## Combined local integration — 2026-12-14

On **codex/attendance-leave-frontend**, Aryu's `feature/PEAKHRMS-230-setup-load-and-save-again` was fast-forwarded to existing head **44cdd0e** and our uncommitted Attendance & Leave work was restored. Setup load/save-again and local attendance, leave policies, employee applications and approvals are now available together. A frontend mapping fix keeps local company/outlet IDs and leave coverage linked after server Load; an empty server cannot erase the local setup draft. His backend/migration changes are imported unchanged. No new project commit/push or QA/main change.

Tenant **107 tests/build** and admin **26 tests** passed, plus isolated browser checks using a **simulated API**. Later on 14-Dec Docker was installed: dedicated project `peak-hrms-niraj-integration-20261214` now runs the real API on **8014** with frontend **5173** connected. **82 backend tests passed**; actual API health, login and empty saved-setup reads through the frontend proxy passed. Full PostgreSQL UI save/reload/go-live and Postman remain pending for the guided walkthrough. Attendance/leave remains frontend only; employee/user API reload (PEAKHRMS-231) and outlet-level FSSAI remain pending. See the [current combined-flow guide](services/hrms-core/frontend/README.md#current-combined-working-copy--2026-12-14) and [Attendance & Leave handoff](services/hrms-core/frontend/ATTENDANCE_LEAVE_HANDOFF.md). The 11-Dec section below describes the earlier setup-only published commit.

## Ten-step frontend handoff — 2026-12-11

The current Codex delivery covers the ten-step company setup, blank Hotel Vivek, required employee DOB/gender, dynamic renewals, scoped departments and completed frontend fixes **PEAKHRMS-224** (raised yesterday, 10-Dec) and **PEAKHRMS-232**. Both Jira cards still await review; no Jira transition is performed. **Attendance & Leave is IN PROGRESS and excluded from this commit**; local drafts/dependencies/tests are preserved for the next commit. The pushed time/leave routes say In progress. Read the [detailed tenant README](services/hrms-core/frontend/README.md) for all ten steps, JSON, reset/persistence, exact delivery scope and pending per-step backend integration. No new backend edits or QA/main changes.

## Blank Hotel Vivek frontend — 2026-12-11

The tenant app on 5173 now opens Hotel Vivek with no seeded setup, employees or workflow records. Its previous local frontend data is archived once for recoverable Reset/Undo; other tenants, the 5174 admin portal, S3 and Docker/backend data are unchanged. New setup persists in browser storage. See [tenant README](services/hrms-core/frontend/README.md) for the exact reset keys, manual first-preview-admin flow and verification. No commit or push.

| Part | Folder | Run |
|---|---|---|
| Peak admin portal (tenants, S3 upload, invites) | `services/peak/` | see `services/peak/frontend/README.md` (port 5174) |
| Tenant HRMS app (ten-step company setup) | `services/hrms-core/frontend/` | `npm --prefix services/hrms-core/frontend run dev` (port 5173) |
| HRMS API (company setup, employees) | `services/hrms-core/backend/` + `services/hotel_vivek_backend/` | `docker compose up --build -d` (port 8000), see `RUN-LOCALLY.md` |

**Frontend ↔ backend:** the tenant app's company setup sends one request at the last step (`POST /api/setup/wizard/submit`);
how to run both together: [docs/integration/RUN-FRONTEND-WITH-BACKEND.md](docs/integration/RUN-FRONTEND-WITH-BACKEND.md).
Rules: synthetic data only on laptops; real client data only in QA/production. Never commit real data.

# Frontend history

## 2026-12-11 — Tenant role restrictions and login message

On codex/attendance-leave-frontend, **Company setup is now exclusive to the tenant Master admin preview role**. Both tenant shells use shared role/module guards for menus, direct ?screen= links and browser history, with a Not allowed screen for denied access. HR keeps employee import through a restricted employee-only view. Employee phone navigation remains usable. The existing Attendance & Leave work, its data and earlier bank masking/eye/mobile fixes are preserved; the new Master admin can manage attendance/leave without bypassing configured approval roles.

The company-setup login now says **Email or password is wrong.** for rejected credentials; protected-request session-expiry handling remains distinct. See the [tenant README](services/hrms-core/frontend/README.md) for the role matrix, changed files, test results and demo steps. Frontend preview controls do not replace server authorisation. No backend, QA/main, Jira, commit, push or hosted changes.

## 2026-12-10 — Combined Aryu integration with Attendance, Leave and PEAKHRMS-224

Only **codex/attendance-leave-frontend** was fast-forwarded from QA baseline **a91136e** to Aryu's existing **63db025415dae51f7e30df87e248b871bd3866ce**, from **origin/feature/PEAKHRMS-181-backend-frontend-integration**. QA itself is still at a91136e; local main and remote QA/main were not changed. No project commit, push, merge commit or deployment was created. A verified file backup and safety stash preserve the original 26 changed/new files. Restoring our work auto-merged README.md and TenantOnboarding.jsx without conflicts; Attendance & Leave, bank masking/eye buttons and mobile action wrapping remain present.

Aryu's backend, Docker and API files are included exactly as supplied by his commit; this integration task makes no backend edits. The optional company-setup API panel remains off by default. When explicitly configured it provides Step 10 sign-in, Check, Save and Go live. Attendance & Leave still uses localStorage/Download JSON; it has not become API-backed by bringing in the company-setup integration. See the [tenant README](services/hrms-core/frontend/README.md) for setup and validation.

Validation: **62 tenant tests, 26 admin tests and both production builds passed**. Combined browser checks covered a real XLSX template/import and JSON export, policy creation, an employee application, HR approval, the resulting 11/12-day balance, reload persistence, and preserved masking/eye controls. The actual integrated Step 10 action row wraps inside its card at 390 px. Sign-in -> Check -> Save -> Go live was exercised against a temporary synthetic local API because no real HRMS API was responding; this does not establish database/backend correctness. Temporary test services were stopped. The known wrong-password message from PEAKHRMS-224 remains unfixed. Existing Excel/runtime-config build notices remain.

## 2026-12-10 — Attendance & Leave frontend (local WIP; excluded from this delivery)

Active branch: **codex/attendance-leave-frontend**, based on latest QA **a91136e**. Frontend-only implementation; no backend/infra/schema/Docker changes, commit or push.

The tenant frontend now shares Attendance, Leave and leave approvals between Hotel Vivek and new groups. HR can select a date and import the biometric workbook directly, preview blocking errors, explicitly skip/replace existing attendance, review exceptions and correct records with history. Sync is a toast-only future integration. The missed-punch concept is removed rather than renamed. HR can create/revise detailed leave policies; employees apply under configured rules; staged decisions update local requests and balances. Final data-changing forms use **Download JSON** and save group-isolated records in localStorage. The invitation UI uses normal Continue/sign-in wording without exposing the identity-provider vendor.

See the [Attendance & Leave handoff](services/hrms-core/frontend/ATTENDANCE_LEAVE_HANDOFF.md) for screens, exact Excel headers, policy fields/rules, local-storage key, JSON operations, sample flows, changed files and backend dependencies. The tenant README records current validation. Existing admin S3 upload and deployment configuration remain separate. New dependency: pinned ExcelJS 4.4.0, lazy-loaded for real XLSX import/export.

Validation: **58 tenant tests, 26 admin tests and both production builds passed**. Local browser checks covered real Excel import/export, policy creation/revision, employee leave application, HR approval, attendance exceptions/correction, reload persistence, tenant isolation, mobile/tablet layouts and the invitation Continue action. The Excel runtime has an expected large lazy-chunk warning. No hosted deployment was performed.

## 2026-12-09 — QA synchronization and authorized draft PR handoff

Fetched latest origin/qa **7af4b6764ecf2647758aeaadb4640bffa9402203** (Ranjit's prior PR #8 merge). Its source tree exactly matched our starting implementation; the QA history was incorporated into the Codex feature branch in **d14d440** before publishing this follow-up. This does not merge the feature branch into QA. The user authorized committing/pushing only **codex/admin-tenant-demo-handoff** and opening a **draft PR targeting qa**, with no merge/automerge or deployment. The PR description includes both frontend runtime config instructions, the logo/upload-limit rationale, the ten-step company guide, validation and remaining dependencies.

## 2026-12-09 — Hosted workspace configuration and logo upload limit

**Frontend follow-up on codex/admin-tenant-demo-handoff. The user authorized commit, feature-branch push and a draft PR to QA on 2026-12-09. Backend/Lambda/infrastructure source are untouched; no QA/main merge or deployment is included.** The detailed ten-step documentation is included in this handoff.

The tenant frontend can now read its trusted admin URL from deployment-time public/config.js (window.__PEAK_TENANT_CONFIG__.adminPortalUrl), ahead of the VITE_ADMIN_PORTAL_URL build setting. The admin continues to read tenantPreviewUrl from its existing runtime config. Hosted pages require explicit peer configuration rather than silently falling back to localhost; exact origin/source-window/request/tenant checks remain. Both local frontends still default to 5174 -> 5173. Actual hosted tenant deployment and both runtime URLs are Ranjit's deployment dependency.

The active six-step branding screen replaces the misleading 2 MB logo claim with a 128 KB input limit and explains the 256 KB total JSON limit. Supported-type, base64-expanded candidate and final UTF-8 JSON checks run before upload; no backend limit changes or data migration. Save/review copy now distinguishes browser storage, hosted S3 upload and separate deployment/invitation stages.

Changed areas: both frontend protocol/handoff files and environment examples; tenant index.html, public/config.js and src/runtimeConfig.js; admin GroupWizard.jsx, configurationUpload.js and configurationLimits.js; focused runtime/URL/upload-limit tests. Validation: **26 admin tests, 37 tenant tests and both production builds passed**. Local browser handoff reached Hotel Vivek's branded role picker and the new logo guidance was visible. No hosted deployment or new live S3 upload was performed for this fix.

- [Deployment instructions for Ranjit](services/peak/frontend/docs/HOSTED_WORKSPACE_DEPLOYMENT.md)
- [Local draft PR explanation: what changed and why](services/peak/frontend/docs/PR_DESCRIPTION_WORKSPACE_CONFIG.md)

## 2026-12-09 — Ten-step company setup integration guide

Backend teammates can use the [focused company setup handoff](services/hrms-core/frontend/COMPANY_SETUP_10_STEP_HANDOFF.md) for a dedicated in-app GUI guide: every step’s fields, button actions, validation, local data and backend handoff, plus source files and integration acceptance checks. **The tenant company wizard remains frontend-only; admin S3 configuration upload is a separate feature.** Documentation-only addition, with no new application/backend changes, commit, push or merge.

## 2026-12-08 — Readable S3 folder metadata (Lambda dependency)

The frontend upload request now includes optional validated **groupCode** metadata alongside the unchanged **groupId**. Proposed naming: **configurations/demo/<groupId>/configuration.json**. **Folder naming will remain UUID-only until Ranjit updates and deploys the upload Lambda. No backend or infrastructure files were changed.**

See the [Lambda handoff for Ranjit](services/peak/frontend/docs/S3_TENANT_FOLDER_HANDOFF.md) for the request contract, proposed code, compatibility rules, existing-folder/code-change considerations and verification steps. Frontend handoff branch: **codex/admin-tenant-demo-handoff**. The user authorized committing and pushing this branch on **2026-12-08** so Ranjit can pull it. Nothing is deployed by this handoff.

## 2026-12-08 — Minimal login with Lottie, no visible watermarks

The admin login uses the original **Connected forms** Lottie animation in a seamless six-second loop in its left panel. Rive, its WebAssembly assets and stock artwork are removed. No watermark, creator overlay, credit link or playback control appears on the login. The login form is on the right. A plain animated Lottie profile icon replaces the person above “Welcome back”. It reveals briefly, then stays still; there is no gaze, peeking or password-focus animation.

Run **services/peak/frontend** at http://127.0.0.1:5174/. The tenant frontend remains **services/hrms-core/frontend**, port **5173**. The [admin README](services/peak/frontend/README.md) records changed files, animation generation, validation and dependencies.

**Frontend-only handoff on codex/admin-tenant-demo-handoff. QA, main, backend and infrastructure are unchanged. Commit/push authorization applies only to this feature branch; no deployment is included.**

## 2026-12-08 — Admin demo login, QA upload retained

On codex/admin-tenant-demo-handoff, latest QA c70da5e is included before the login change. Run the current admin service from services/peak/frontend on port 5174; the client frontend stays services/hrms-core/frontend on port 5173. Admin demo credentials are **admin / PeakDemo@123**, defined in services/peak/frontend/src/demoAdminSession.js. See the [admin README](services/peak/frontend/README.md) for session behavior, files, checks and integration limitations.

**Frontend demo gate only: not API security or Cognito authentication. Ranjeet's S3 upload/runtime/infrastructure code is retained unchanged. No direct QA commit, main/QA merge, PR or deployment was performed.** Deployed QA already stores configuration JSON in S3; provisioning from that JSON is separate. Older phase notes below record earlier frontend milestones.

Updated **2026-12-07** (Asia/Kolkata). Integration feature branch: **codex/admin-tenant-demo-handoff**.

| App | Folder | URL |
| --- | --- | --- |
| Peak admin — group configuration, invitations and platform metrics previews | services/peak/frontend | http://127.0.0.1:5174/ |
| Tenant HRMS — branded role login, ten-step company setup and HR modules | services/hrms-core/frontend | http://127.0.0.1:5173/ |

Run npm ci and npm run dev in each service folder, in separate terminals. For the tenant service, use npm run dev -- --host 127.0.0.1 --port 5173 --strictPort to keep the bridge on its documented port. Node 22.12+ is required by the existing locked tooling.

Begin at **5174 → Tenant workspaces → Open workspace** on a Ready demo tenant. The selected group's configuration is handed to a new 5173 tab, which shows its branded role picker and own company setup/module data. Direct 5173 opens Hotel Vivek's sample tenant login. The duplicate 5173 admin console is removed. Client login/workspace/recovery screens have no navigation back to Peak admin. Sign-out stays inside the selected client; platform operators keep their original 5174 tab open.

- [Demo startup, protocol, persistence, error recovery and dependencies](services/peak/frontend/docs/DEMO_WORKSPACE_HANDOFF.md)
- [Admin README and dated change log](services/peak/frontend/README.md)
- [Tenant README and dated change log](services/hrms-core/frontend/README.md)
- [Phases 6–7 hierarchy and employee handoff](services/hrms-core/frontend/PHASE6_7_HANDOFF.md)

The integration branch starts from tenant commit 8a93a2b and restores only the preserved admin service from features/p_admin_portal (6fad7e6). Both packages stay independent; the prior features/p_admin_portal and codex/company-setup-hierarchy-employees branches are unchanged. No merge to main or QA, and no PR.

**Our work remains frontend-only. The hosted admin S3 configuration upload uses Ranjit’s existing signing service. The demo workspace handoff is not authentication, client provisioning, first-run activation or ten-step wizard API integration. Earlier phase notes below are historical; the current deployment/configuration instructions above take precedence.**

Each port has separate browser storage. Only a projected configuration is transferred by checked postMessage; no credentials or employee records are transmitted. New-group setup/module data remains temporary React state, with only its branding/configuration cached per tab for reload. Hotel Vivek retains its sample setup storage. Old 5173 console groups are not automatically migrated.
