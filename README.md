# Peak HRMS frontend demo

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

**Frontend only. Backend code, APIs, schema, databases and Docker are untouched. The demo handoff is not authentication, real deployment, first-run activation or a backend connection. Phase 5 S3 Publish remains deferred pending Renjith's pre-signed upload/provisioning contract.**

Each port has separate browser storage. Only a projected configuration is transferred by checked postMessage; no credentials or employee records are transmitted. New-group setup/module data remains temporary React state, with only its branding/configuration cached per tab for reload. Hotel Vivek retains its sample setup storage. Old 5173 console groups are not automatically migrated.
