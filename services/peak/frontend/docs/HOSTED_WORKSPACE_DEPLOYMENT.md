# Hosted workspace preview: deployment handoff for Ranjit

Updated: **2026-12-09 (Asia/Kolkata)**. Branch: **codex/admin-tenant-demo-handoff**.

**Frontend configuration fix only. Backend, Lambda, infrastructure source, database and API contracts are untouched. The user authorized commit, feature-branch push and a draft PR to QA on 2026-12-09; no merge into QA/main or deployment is included.** The earlier PR #8 was merged by Ranjit; this is follow-up work for a new review. Latest QA 7af4b67 was fetched and incorporated into the Codex branch before publication; its source matched the starting implementation.

> **Update 2026-12-09 (infra):** the CDK stack in `services/peak/infra` now does steps 2-6 automatically. Every deploy
> builds both frontends, hosts the tenant app as a demo site on its own CloudFront origin (`TenantDemoUrl` output), and
> writes both `config.js` files pointing at each other (uncached, invalidated). Push to `qa` deploys it; no manual
> config edits needed. The steps below remain the reference for hosting the tenant app anywhere else.

## Problem and change

The deployed admin config currently sends Open workspace to http://127.0.0.1:5173/. The local tenant receiver previously trusted only its build-time VITE_ADMIN_PORTAL_URL, defaulting to http://127.0.0.1:5174/. A message from the hosted admin is therefore rejected and the preview times out. This is separate from configuration JSON upload to S3.

The tenant now loads **/config.js** before its application module. Set **window.__PEAK_TENANT_CONFIG__.adminPortalUrl** there. That exact origin is the trusted message sender. Runtime config overrides VITE_ADMIN_PORTAL_URL; local defaults apply only when the page itself runs on localhost, 127.0.0.1 or ::1. Hosted pages without a peer URL display a configuration error rather than silently choosing localhost. Peer URLs must be absolute HTTPS URLs (HTTP allowed only for loopback), without credentials, query or fragment. Paths are supported but trust uses the exact origin. No origin is inferred from query parameters, referrer or incoming messages; source-window, request ID, tenant ID and protocol checks remain in place.

## Deploy both frontends, step by step

1. Fetch origin and check out codex/admin-tenant-demo-handoff for review once publication is complete. Review the draft PR before approving or merging it. Latest QA 7af4b67 is included in this feature branch. No direct QA/main commit is part of this handoff.
2. Build **services/hrms-core/frontend** and **services/peak/frontend** separately: run npm ci and npm run build inside each folder. Deploy each folder's **dist/** to its respective static hosting location. Do not upload the repository root, node_modules or credentials. Dependencies and lockfiles were not changed by this fix.
3. Provide the actual tenant frontend HTTPS URL. The placeholder below is not an existing deployment. The tenant build currently uses root asset paths; host it at its own origin root, or explicitly configure and verify a Vite base-path build before hosting under a subpath. No infrastructure source is changed here.
4. In the **admin deployment**, preserve the existing upload/metrics settings and set tenantPreviewUrl to the real tenant frontend URL. For example:

~~~js
window.__PEAK_CONFIG__ = {
  tenantPreviewUrl: 'https://YOUR-TENANT-FRONTEND/',
  portalMetricsUrl: '', // preserve a real value if one has since been configured
  configUploadUrl: '/api/configuration-uploads'
};
~~~

5. In the **tenant deployment**, replace the copied dist/config.js with:

~~~js
window.__PEAK_TENANT_CONFIG__ = {
  adminPortalUrl: 'https://d3tpt49smatmr0.cloudfront.net/'
};
~~~

Use the exact admin hostname used in the browser. Update it if the admin domain changes. These settings are public frontend addresses only: never include passwords, setup tokens, JWTs or AWS credentials. Ensure the deployment writer preserves this file rather than overwriting it with the empty local-development template on every release.

6. Ensure each origin serves its own config.js as JavaScript with short/no cache, not the SPA HTML fallback. Serve the root index.html with suitable short caching. Invalidate /config.js and /index.html in the relevant CloudFront distributions after replacing settings/builds. Versioned asset caching may remain. Both compiled bundles and their runtime configs must be deployed; changing only the old admin config does not update the old tenant receiver.
7. Keep the admin tab open. Sign in with the demo login, select a Ready sample tenant, and click Open workspace. The new tab must use the configured hosted tenant address and show the selected group's branding and role picker. Changing the demo readiness dropdown does not provision infrastructure.

## Controlled hosted-admin to local-tenant test

This mode intentionally opens the operator's computer, not a shared hosted client. Local port 5173 must already be running. Leave admin tenantPreviewUrl explicitly set to http://127.0.0.1:5173/ only for this test. In the LOCAL tenant public/config.js, set adminPortalUrl to the exact hosted admin URL shown above, then reload the tenant. Alternatively set VITE_ADMIN_PORTAL_URL in an ignored local .env file and restart Vite; do not commit environment files. Runtime config takes precedence if both exist.

Open a fresh workspace tab FROM the hosted portal; a copied hash link is not sufficient. The portal must remain open. Pop-ups must be allowed. Configure no wildcards or extra untrusted origins. Restore the local tenant template to {} when returning to an all-local 5174 -> 5173 demo, or it will continue expecting the hosted sender. Browser policies may restrict HTTPS-to-loopback previews; use two hosted HTTPS frontends for the shared team demo.

## Upload limit correction

The active six-step wizard now accepts PNG/JPG/SVG logos **up to 128 KB (131072 bytes)** instead of advertising 2 MB. Its JSON embeds the logo as base64, so the file grows by roughly one third. The complete pretty-printed UTF-8 configuration must still fit within **256 KB (262144 bytes)**. The new shared validation rejects oversized/unsupported logos before reading and rejects a logo candidate if the resulting configuration is too large. Upload validation checks the final JSON again before any signing/upload request. A 128 KB logo does not guarantee that an arbitrarily large company list fits.

Existing saved logos are not deleted or silently compressed. If an old configuration exceeds the limit, remove/replace its logo or reduce its content; the error now explains the recovery. No Lambda limit, signed policy, S3 key, storage layout or image hosting was changed. Raising limits or separate logo storage remains a coordinated follow-up with Ranjit, not an implicit backend change.

## Acceptance checks

- All-local defaults still open the chosen tenant with correct branding (5174 -> 5173).
- Runtime tenant adminPortalUrl overrides the build-time value. An unconfigured hosted receiver reports the missing setting; wrong origins/windows/request IDs/tenant IDs are rejected.
- Both hosted configs contain the correct peer URLs; Open workspace no longer sends team members to their own localhost for the shared demo.
- Keep the admin tab open; initial handoff completes and a same-tab tenant reload restores its projected configuration. It is a demo snapshot, not real authentication or live data sync.
- A supported logo at/below 128 KB is accepted if the final JSON fits; >128 KB is rejected, and a >256 KB configuration cannot start an upload. Saving without a logo remains supported.
- Saving a small synthetic configuration on the deployed admin returns upload success; independently verify its configuration.json in S3. This local fix has NOT performed a new live S3 upload.
- Run both test suites and builds. Local results: **26 admin tests and 37 tenant tests passed; both production builds passed**. Browser check: the local Hotel Vivek handoff completed and the new logo limit appeared. Hosted deployment and a cross-origin hosted-to-local browser retest remain Ranjit's deployment verification.

## Boundaries

This does not implement client provisioning, Cognito sign-in/first-run, actual invitation delivery, live metrics or ten-step company API integration. It does not change the upload Lambda's UUID-based naming. Preserve the existing POST signing and S3 upload integration.
