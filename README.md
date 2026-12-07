# hrmss

## Tenant frontend: phases 6–7 (2026-12-07)

Branch: `codex/company-setup-hierarchy-employees`, based on `origin/qa` (`f1b8fce`). The preserved tenant frontend from `feature/PEAKHRMS-171-frontend-wizard-ui` (`a268d41`) is restored here, with the company hierarchy and employee onboarding changes described below. QA contained only this root README at the time of branching; this branch intentionally brings across **frontend files only**.

- [Frontend README and dated change log](services/hrms-core/frontend/README.md)
- [Phase 6–7 implementation, integration dependencies and demo guide](services/hrms-core/frontend/PHASE6_7_HANDOFF.md)
- Run from `services/hrms-core/frontend`: `npm ci`, then `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`.

**Backend code, APIs, schema and Docker configuration are untouched. No merge to main or QA and no PR is part of this change.**

The separate Peak admin portal (phases 1–4) remains on `features/p_admin_portal`, under `services/peak/admin-frontend`. It is intentionally not copied into this tenant UI branch. Phase 5 (S3 Publish) is deferred pending Renjith's pre-signed upload contract and provisioning integration.
