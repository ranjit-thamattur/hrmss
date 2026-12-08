# Peak admin portal integration handoff

> Updated 2026-12-07: [The local admin → tenant frontend demo bridge](DEMO_WORKSPACE_HANDOFF.md) is implemented on `codex/admin-tenant-demo-handoff`. It transfers display configuration only; it does not satisfy the production Cognito/tenant URL/deployment/S3 contracts below.

Updated: **2026-12-07** (Asia/Kolkata).

**This is a frontend handoff, not an implemented backend contract. No endpoint is added by this service. Default tenant records and invitations are synthetic local previews. Renjith/Aryaman must approve and supply the actual services before real integration is claimed.**

## Lifecycle and responsibility

1. Niraj captures the six-step configuration in the independent Peak portal.
2. Phase 5 will upload accepted JSON to Peak S3 through Renjith's pre-signed URL. No AWS signing key belongs in browser code.
3. Renjith's pipeline/CDK provisions the client account resources, config, database and Cognito pool; it provides trusted deployment readiness.
4. A Peak operator manually invokes the authorized first-admin invitation action after readiness. The integration registers the user in the target tenant pool and Cognito sends its configured invitation. No separate email sender is built here.
5. The user follows the approved client sign-in URL. Username-first entry hands off to Cognito managed login, including temporary-password change, and returns to the tenant app/company setup.
6. Aryaman connects the frontend data/actions, authorizer and company setup using the agreed API contracts. Local demo state is never proof of tenant identity, infrastructure readiness or permissions.

## Tenant directory/readiness contract — required, not supplied

The directory needs stable tenant ID/code/name, displayed branding, primary-admin contact, configuration status/version, trusted deployment state, real tenant/login URL and any invitation delivery summary. The UI currently uses `Not provisioned`, `Provisioning`, `Ready`, `Failed`; map these to the approved server states rather than assuming the preview names are API enums.

List/search/filter/pagination, scope and errors need agreement. A platform operator's ability to view/invite across clients must be authorized server-side. Do not make browser calls directly to arbitrary tenant pools with embedded AWS credentials. The demo-ready selector must not be used in connected production mode.

## First-admin invitation action — required, not supplied

The UI supplies selected tenant ID, full name and work email/username. The backend owns tenant/pool lookup, readiness verification, platform-operator authorization, first-admin role/claims, duplicate-user handling, Cognito invocation, template and delivery/resend outcome. Temporary passwords are generated/delivered by the approved Cognito process; the frontend does not generate, persist or email one.

Confirm the actual request/response method/path with Renjith/Aryaman. No speculative `/api/invites` route or frontend AWS SDK was introduced. Copy-link and email preview must eventually use the approved client sign-in URL and template; current `#invite-preview=<id>` links are same-browser UI demonstrations, not secure invitations.

Expected UI outcomes should distinguish prepared/requested/sent/failed/already-exists when the backend supports them; a successful local preview is never labelled delivered. Define safe errors/retry behavior and resend idempotency before enabling a real send. Cognito expiration/resend settings replace the preview's purely local record; no frontend token-expiry mechanism is implemented here.

## Live metrics — proposed read-only adapter

Configuration: public `VITE_PORTAL_METRICS_URL`, blank by default. Endpoint name is intentionally not assumed. The adapter uses GET, Accept: application/json, credentials: same-origin, cache: no-store and AbortSignal. Relative URLs, HTTPS and local development HTTP endpoints are supported; embedded user/password and insecure nonlocal HTTP are rejected.

Proposed response consumed by `src/metrics.js`:

```json
{
  "schemaVersion": 1,
  "asOf": "2026-12-07T06:00:00Z",
  "counts": {
    "totalUsers": 20,
    "totalTenants": 4,
    "readyTenants": 2,
    "pendingInvitations": 2
  },
  "perTenant": [
    { "tenantId": "hotel-vivek", "code": "HV", "name": "Hotel Vivek Group", "totalUsers": 8 },
    { "tenantId": "meridian", "code": "MRD", "name": "Meridian Healthcare", "totalUsers": 12 },
    { "tenantId": "atlas", "code": "ARC", "name": "Atlas Retail Collective", "totalUsers": 0 },
    { "tenantId": "northstar", "code": "NSH", "name": "Northstar Hospitality", "totalUsers": 0 }
  ]
}
```

Counts must be nonnegative safe integers; readyTenants cannot exceed totalTenants; tenant IDs in the breakdown must be unique; asOf must be a timestamp. The frontend validates these and rejects malformed data. It does not substitute demo metrics on network/error/live-unconfigured paths.

Decisions required: whether totalUsers includes disabled/deleted accounts, what qualifies as pending, tenant membership, timestamp/cache freshness, whether the breakdown is complete or paginated, and how operator authorization works. The backend must aggregate appropriately across client AWS accounts/pools; employee-record totals are not a substitute. Directory filter changes must not narrow the global KPI totals.

Authentication is not provided by this frontend delivery. Same-origin authenticated cookie handling or an approved token-aware fetch layer must be wired by Aryaman. Cross-origin CORS/credentials/headers need an explicit contract. Do not put bearer tokens in the URL or a VITE_* variable. Errors 401/403 remain sign-in/permission errors, never successful counts.

## S3 upload — implemented 2026-12-07 (pre-signed POST)

**Updated 2026-12-08:** the frontend now sends optional canonical groupCode metadata (trimmed uppercase, 2–8 characters, starting with a letter). **The Lambda has NOT been changed here. It still returns UUID-only keys until Ranjit implements and deploys the readable-prefix contract.** Proposed key: `configurations/<lowercase-code>/<groupId>/configuration.json`, with the legacy path when code is absent. See [S3 tenant-folder handoff](S3_TENANT_FOLDER_HANDOFF.md) for exact proposed server edits, compatibility, existing objects, code-change considerations and verification.

Saving a group configuration (draft or ready) saves it in the browser and, when the environment has `configUploadUrl` in `config.js` (deployed stages do; local dev does not), uploads the same `peak-hrms.group-onboarding-preview` JSON (schemaVersion 1) to Peak's private S3 bucket. Code: `src/configurationUpload.js`; infrastructure: `../infra` (see its README).

1. `POST /api/configuration-uploads` (same origin), body `{"groupId": "<id>", "groupCode": "DEMO"}` when a valid wizard code exists; groupCode is optional and omitted for older/invalid code metadata. `groupId` is 8-64 letters, digits or dashes (UUIDs and `draft-<number>`).
2. Response `200`: `{ "method": "POST", "url": "https://<bucket>.s3.amazonaws.com/", "fields": { ... }, "key": "configurations/<groupId>/configuration.json", "expiresAt": "<ISO>", "maxBytes": 262144 }`. Errors: `400` bad body/groupId, `413` request too large, `429` throttled, `500` not configured, each with `{ "error": "..." }`.
3. The browser sends `multipart/form-data` to `url`: every `fields` entry, then `file` (the JSON, `application/json`) last. S3 answers `204`.

S3 enforces the signed key, content type, size (2 bytes to 256 KB) and 5-minute expiry. Each save overwrites the same key; the bucket is versioned, so earlier saves remain as versions. No signed URL is stored in localStorage. Upload success only means the configuration was received, not that anything was deployed; a pipeline trigger and readiness notification are still to be agreed.

**Not yet secured:** the portal and this endpoint have no sign-in. The API is throttled, and the Lambda can only write under `configurations/`, but anyone with the URL can upload. Cognito (or another authorizer) must be added before real client data is saved. The JSON includes the primary admin's name and email.

## Frontend/backend scope and future phases

This service has no import dependency on HRMS-core or Hotel Vivek. The old tenant UI and custom local first-run exercise remain on the preserved frontend feature branch. This portal does not delete their backend endpoints/tables or modify any schema.

N-layer company hierarchy and bulk/single employee onboarding remain later Niraj wireframe phases. Employee HR records and Cognito login users must remain conceptually separate. Company-setup JSON submission belongs to the tenant application/backend integration and is not performed from this Peak portal.

## Review evidence required for connected acceptance

- Platform actor is authenticated and authorized for the selected tenant.
- Configuration upload succeeds with the agreed schema and has separate upload/provisioning readiness states.
- Unready tenant invite is refused server-side; a ready tenant receives the actual Cognito invitation exactly as approved.
- Username/login/password-change callbacks return the user to the correct tenant and permissions are enforced by the API/authorizer.
- Real KPI response agrees with the defined source counts and scope; rejected requests expose no fallback/sample figures as live data.
- Renjith/Priyanka review the UI; Aryaman receives precise versioned contracts and handoff notes, especially for 11–21 December.
