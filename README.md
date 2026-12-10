# Peak HRMS

| Part | Folder | Run |
|---|---|---|
| Peak admin portal (tenants, S3 upload, invites) | `services/peak/` | see `services/peak/frontend/README.md` (port 5174) |
| Tenant HRMS app (ten-step company setup) | `services/hrms-core/frontend/` | `npm --prefix services/hrms-core/frontend run dev` (port 5173) |
| HRMS API (company setup, employees) | `services/hrms-core/backend/` + `services/hotel_vivek_backend/` | `docker compose up --build -d` (port 8000), see `RUN-LOCALLY.md` |

**Frontend ↔ backend:** the tenant app's company setup sends one request at the last step (`POST /api/setup/wizard/submit`);
how to run both together: [docs/integration/RUN-FRONTEND-WITH-BACKEND.md](docs/integration/RUN-FRONTEND-WITH-BACKEND.md).
Rules: synthetic data only on laptops; real client data only in QA/production. Never commit real data.

# Frontend history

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
