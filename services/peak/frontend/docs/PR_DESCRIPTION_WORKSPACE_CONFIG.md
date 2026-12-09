# Draft PR description — frontend follow-up

## Suggested title

fix(frontend): configure hosted workspace handoff and align logo upload limits

## Why

Opening a tenant from the hosted admin currently targets local port 5173, while the tenant frontend trusts local port 5174 by default. The origin mismatch prevents the demo configuration handoff. The branding UI also advertises 2 MB logos even though the complete configuration JSON has a 256 KB upload limit, so a previously accepted logo can make S3 saving fail.

## Changes

- Add deployment-time tenant config.js with an explicit trusted adminPortalUrl; preserve VITE_ADMIN_PORTAL_URL as a build-time fallback and local defaults for local pages.
- Require an explicit peer URL on hosted pages, validate HTTPS/noncredentialled URLs and show actionable handoff errors. Preserve exact origin/source-window/protocol/request/tenant validation and independent frontend packages.
- Document both hosted peer URLs, controlled hosted-to-local testing, cache invalidation and the need to deploy both frontend builds/config files.
- Replace the active six-step logo's 2 MB claim with a 128 KB input limit, supported-file validation and a final 256 KB UTF-8 JSON check. Explain recovery for older oversized configurations and clarify save/upload copy.
- Update root, admin and tenant READMEs with dated changes, dependencies and validation. Include the detailed in-app ten-step company setup guide for backend integrators; the screens remain frontend-only.

## Validation

- Admin: 26 tests passed; tenant: 37 tests passed.
- Both production builds passed. Runtime config.js remains a separate public deployment file.
- Local browser: admin login -> Open Hotel Vivek workspace -> branded role picker succeeded; corrected logo guidance was visible.
- Boundary tests cover base64 growth, exact byte limits, UTF-8 JSON size, no network request for oversized JSON, runtime config precedence, hosted config requirements, unsafe URLs and unchanged origin checks.
- No new live S3 upload or hosted deployment was performed for these local edits. Ranjit must verify both deployed origins/config files and S3 object acceptance after deployment.

## Scope and dependencies

Frontend/docs only; no backend, Lambda, infrastructure source, API contract, schema, DB, Docker, dependency or lockfile changes. S3 signed upload and optional groupCode metadata are retained. Production tenant hosting and runtime configuration are required. Provisioning, authentication, invitations and tenant API integration remain separate.

**The user authorized commit, feature-branch push and a draft PR on 2026-12-09. Latest QA 7af4b6764ecf2647758aeaadb4640bffa9402203 was fetched and incorporated into codex/admin-tenant-demo-handoff (d14d440) before publication; it matched our starting code tree. PR #8 was already merged by Ranjit. This follow-up PR must remain draft/unmerged for his review. No backend edits, QA/main merge, automerge or deployment are included.**
