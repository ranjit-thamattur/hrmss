# Peak HRMS — Peak admin portal branch

Updated: **2026-12-07** (Asia/Kolkata).

This checkout is on **`features/p_admin_portal`**, created directly from `origin/qa` at `f1b8fce5cba23c2de0d491190e00c4e41717be02`. At the time of branching, QA contained only this README. The changes on this branch add the separate Peak platform-admin frontend; they do not merge the tenant UI/backend branches into QA or main.

## Start the new portal

Service: **`services/peak/admin-frontend`**. It is an independent React/Vite service, named with a hyphen as agreed in the 4 December meeting.

```powershell
cd D:\Apps\HRMS\services\peak\admin-frontend
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:5174/**. Docker, a tenant backend and port 8001/8002/8003 are not required to view the portal. Node 22.12+ is required. The portal does not import the HRMS-core or Hotel Vivek frontend/backend.

Read the detailed [service README](services/peak/admin-frontend/README.md) for what Niraj implemented, phase status, exact files, startup/demo instructions, validation and dependencies. [Integration contracts](services/peak/admin-frontend/docs/INTEGRATION_CONTRACTS.md) describe the proposed metrics adapter and outstanding Cognito/S3/readiness work.

The implementation is published on [features/p_admin_portal in the original repository](https://github.com/ranjit-thamattur/hrmss/tree/features/p_admin_portal), implementation commit **`7d46325cfbca98aacb87508fb7c380d72c0d0723`**. Repository write access was verified before pushing. This is a feature-branch push only, not a PR or merge.

## Existing work was preserved first

The previous tenant UI, six-step wizard, first-admin preview and handoff docs are preserved on **`feature/PEAKHRMS-171-frontend-wizard-ui`** in commit **`a268d413f9d75f13c52298955d4673309cfc693c`**. All 21 existing frontend tests and its production build passed before the switch.

That preservation commit was also pushed and verified on the existing branch in the private `niraj-peakpa/hrmss-frontend-handoff` repository. The old work is retained locally and remotely.

Because QA was an initial README-only baseline, those application folders are not introduced into this new branch. They remain in the preserved feature branch; their absence in the QA-based working tree is not a backend deletion commit. The separate backend checkout at `D:\Apps\HRMS-backend-demo` and the Docker deployments were not modified by this portal implementation.

Do not switch branches with uncommitted work. After saving/committing current changes, `git switch feature/PEAKHRMS-171-frontend-wizard-ui` restores the previous tenant UI checkout. Use separate checkouts if you need both services' source trees available simultaneously.

## Scope and boundaries

- Phases 1–4: independent service/QA branch, renovated portal, manual first-admin invitation UI, and cross-tenant user KPI views with an opt-in metrics adapter.
- **The default tenant directory and invitation actions are frontend demonstrations. No email is sent and no Cognito user or AWS deployment is created.**
- Live KPI figures require an authorized aggregation endpoint and agreed contract. Missing live configuration shows no sample numbers as live results.
- S3 publishing, infrastructure, Cognito delivery/authentication and real deployment readiness remain explicit dependencies. N-layer company hierarchy and employee-onboarding changes are later phases and were not included here.
- Backend source, APIs, schema, migrations and infrastructure are untouched. No merge into main or QA and no PR is part of this work.

## Change log

### 2026-12-07 — Separate Peak admin frontend, Niraj phases 1–4

- Preserved existing UI on its original feature branch, created `features/p_admin_portal` from fetched `origin/qa`, and added `services/peak/admin-frontend` with its own package/lockfile, entry, Vite config, styles, state/model helpers, screens, tests and developer documentation.
- Reused the platform wizard/design without copying tenant workspace code. Added readiness-aware tenant management and manual invitation previews; removed email download and automatic launch/download/invite coupling from this service.
- Added separate sample/live KPI modes, including total login users across all tenants, source/time labels, refresh and pending/error states. Added detailed ownership and integration dependency notes.
- Validation and final delivery commit are recorded in the service README. No backend changes or merges were performed.
