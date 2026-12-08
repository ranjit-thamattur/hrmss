# Readable S3 tenant folders — handoff for Ranjit

Updated: **2026-12-08** (Asia/Kolkata). Branch: **codex/admin-tenant-demo-handoff**.

**FRONTEND PREPARATION ONLY. We have not changed Lambda, backend services, infrastructure, IAM, S3 objects, QA or main. The user authorized committing and pushing the frontend handoff to codex/admin-tenant-demo-handoff on 2026-12-08. No backend deployment or S3 migration is included.**

**Readable folders will NOT appear from this frontend change alone. Ranjit must implement, test and deploy the upload Lambda change described below. The current Lambda ignores the optional code and continues signing its existing UUID-based key.**

## 1. Intended result

Use the tenant's short code as a readable top-level prefix, retaining the complete tenant ID underneath:

```text
configurations/
  demo/
    d39df473-d312-4da2-ab5a-f4820e0e0bf7/
      configuration.json
```

The S3 console will show **demo/** at the tenant-code level. The existing UUID remains the canonical tenant identity; the display name stays inside the JSON. Keeping both code and ID prevents one tenant from overwriting another if two deployments use the same code. This proposal does not use a tenant name, email address or arbitrary user-supplied path as the key.

## 2. Frontend change already prepared

File: **services/peak/frontend/src/configurationUpload.js**.

When the operator saves a configuration, the existing upload helper asks the configured same-origin upload endpoint for a pre-signed POST. It now sends:

```http
POST /api/configuration-uploads
Content-Type: application/json
```

```json
{
  "groupId": "d39df473-d312-4da2-ab5a-f4820e0e0bf7",
  "groupCode": "DEMO"
}
```

- `groupId` is the same value as `snapshot.groupId`; no UUID or stored tenant identity is changed.
- `groupCode` comes from `snapshot.steps.groupProfile.code`. The helper trims it, converts it to uppercase, and includes it only when it matches `^[A-Z][A-Z0-9]{1,7}$` (the wizard's existing 2–8 character code format).
- Older snapshots with no code, a blank code or an invalid code send only `{ "groupId": "..." }`. This preserves the legacy request contract.
- The helper does not send the tenant name or admin details in this metadata request. The existing configuration file upload still contains the complete snapshot as before.
- The JSON file, `format`, `schemaVersion`, `groupId`, preview flags and all wizard fields are unchanged. `groupCode` is extra upload-request metadata, not a new top-level field in the exported configuration.
- The helper uploads using **the URL and signed fields returned by Lambda** and returns Lambda's `key`. It never constructs or overrides an S3 key in the browser.

The current Lambda at the reviewed local revision reads `groupId` and ignores extra properties. Therefore the prepared frontend also works with its existing response:

```text
configurations/d39df473-d312-4da2-ab5a-f4820e0e0bf7/configuration.json
```

No frontend switch or feature flag is required after the Lambda starts returning the new key.

## 3. Lambda changes for Ranjit

**The following are proposed backend edits for Ranjit. They have NOT been applied in this checkout.**

Target: **services/peak/infra/lambda/presign-config-upload.ts**.

### A. Accept and validate optional code metadata

Keep the existing `groupId` validation, request-size check and response/error handling. Add an optional validated `groupCode`:

```ts
const GROUP_CODE = /^[A-Z][A-Z0-9]{1,7}$/;

// In presignUpload, alongside the existing groupId variable:
let groupCode: string | undefined;
```

Within the existing JSON parsing block, replace the single `groupId` extraction with:

```ts
const body = JSON.parse(raw) as unknown;
if (!body || typeof body !== 'object' || Array.isArray(body)) {
  return reply(400, { error: 'Send an object with groupId and optional groupCode.' });
}

const metadata = body as { groupId?: unknown; groupCode?: unknown };
groupId = metadata.groupId;

if (metadata.groupCode !== undefined) {
  if (typeof metadata.groupCode !== 'string') {
    return reply(400, { error: 'groupCode must be 2-8 letters or digits, starting with a letter.' });
  }
  const code = metadata.groupCode.trim().toUpperCase();
  if (!GROUP_CODE.test(code)) {
    return reply(400, { error: 'groupCode must be 2-8 letters or digits, starting with a letter.' });
  }
  groupCode = code;
}
```

Keep the existing validation of `groupId` immediately after parsing. Validate code again on the server even though the frontend already checks it. Do not accept `/`, `..`, backslashes or an arbitrary complete key/prefix from the request.

### B. Build the readable key and retain the legacy fallback

Update the key helper and its call:

```ts
// Preconditions: groupId and optional groupCode have passed server validation.
export function configurationKey(groupId: string, groupCode?: string): string {
  const prefix = groupCode
    ? `${groupCode.toLowerCase()}/${groupId}`
    : groupId;
  return `configurations/${prefix}/configuration.json`;
}

// In presignUpload, after validation:
const key = configurationKey(groupId, groupCode);
```

Keep the rest of the signing flow: pass this exact `key` as `Key` to `createPresignedPost`, then return that same key and its signed fields. Keep the JSON content-type condition, 256 KB cap, five-minute expiry, private bucket, IAM scope and same-origin endpoint behavior. No change to these is required for naming.

The existing `configurations/*` scope covers the proposed nested keys, but Ranjit should verify this against the actual deployed environment and any consumers of the old path.

Expected response contract remains:

```json
{
  "method": "POST",
  "url": "https://<existing-bucket>.s3.amazonaws.com/",
  "fields": {
    "key": "configurations/demo/d39df473-d312-4da2-ab5a-f4820e0e0bf7/configuration.json",
    "Content-Type": "application/json",
    "Policy": "<generated by AWS SDK>",
    "X-Amz-Signature": "<generated by AWS SDK>"
  },
  "key": "configurations/demo/d39df473-d312-4da2-ab5a-f4820e0e0bf7/configuration.json",
  "expiresAt": "<generated expiry>",
  "maxBytes": 262144
}
```

The `fields` object above is abbreviated: return **all** fields generated by the SDK. Do not construct a manual signature or remove any generated fields.

## 4. Existing folders and code changes

- **No existing S3 objects are renamed, copied or deleted by this frontend change or the proposed signing change.** The existing `meridian/` and UUID-only prefixes remain where they are.
- Saving with the updated frontend and updated Lambda creates/writes the new readable key. An existing tenant can consequently have an old UUID-only copy and a new code/UUID copy; S3 version history belongs to each exact key independently.
- Decide how any provisioning/first-run/configuration reader discovers the new location before deploying. Consumers that assume `configurations/<groupId>/configuration.json` need a compatible lookup or the returned key. Do not treat this change as automatic migration.
- Editing the tenant's code later changes the prefix on its next save under this proposal. Ranjit should agree either to keep the storage code immutable after the first upload or maintain a server-side mapping/discovery rule keyed by `groupId`. The frontend does not silently freeze codes or add a database/mapping service.
- Older clients without `groupCode` keep the legacy key. They must not start failing just because the new field is optional.

## 5. Tests and demo verification

### Frontend checks prepared here

File: **services/peak/frontend/tests/configuration-upload.test.mjs**.

Validation completed locally on **2026-12-08**: **all 21 frontend tests passed**, the Vite production build passed, and git diff --check passed. The pre-existing runtime config.js bundling notice is unchanged. Read-only Git comparison confirmed no changes under services/peak/infra, services/hrms-core or .github; the preparation baseline was e22d184 (before the user-authorized frontend delivery commit). Hosted/AWS verification has not been performed for this change.

The tests cover valid normalized code metadata, compatibility with the current Lambda's legacy key, acceptance of a readable key returned by the future Lambda, exact reuse of signed fields, unchanged uploaded JSON/UUID, and omission of absent/invalid optional codes. Requests are mocked; these tests do not contact AWS or create S3 objects.

From the repository root:

```powershell
npm --prefix services/peak/frontend test
npm --prefix services/peak/frontend run build
```

### Backend tests Ranjit should add

Target: **services/peak/infra/test/presign-config-upload.test.ts**.

| Request / case | Expected |
| --- | --- |
| Valid ID + `groupCode: "DEMO"` | Key `configurations/demo/<ID>/configuration.json` |
| Valid ID + `groupCode: " demo "` | Same normalized key |
| Valid ID without code | Existing `configurations/<ID>/configuration.json` key |
| Two different IDs with code DEMO | Two different signed keys |
| Code with slash, backslash, dots, invalid length, non-string or null | 400; no signed grant |
| Invalid group ID | Existing validation still rejects it |
| Valid signed response | `body.key`, `fields.key` and policy key condition agree exactly |
| Valid signed response | Existing expiry, JSON type and size limits remain enforced |

Ranjit can run the infra test/typecheck commands on his feature branch after implementing the change. **No backend edits or deployment commands were executed as part of this frontend preparation.**

### Hosted verification after Ranjit's deployment

1. Deploy the prepared frontend and Ranjit's reviewed Lambda through the team's normal process; do not directly commit to QA/main.
2. Open the hosted portal's Network panel, enable Preserve log, and save a synthetic tenant with code DEMO.
3. Inspect `POST /api/configuration-uploads`: request should contain the existing `groupId` plus `groupCode: "DEMO"`.
4. Its response should return `configurations/demo/<same-ID>/configuration.json`. If it still returns the UUID-only key, the deployed Lambda has not adopted the new naming contract (or code metadata is absent).
5. Confirm the following S3 POST succeeds using the signed `fields.key` from that response. Download/preview alone does not upload to S3.
6. In S3, open `configurations/` → `demo/` → `<same-ID>/` → `configuration.json`. Download it and verify the same `groupId`, tenant name/code and captured wizard data.
7. Check older saved objects still exist. Do not reset, rename or delete them to make this demo pass.

**Status: frontend contract and mocked compatibility tests prepared for the user-authorized feature-branch handoff; readable S3 folders and hosted verification remain dependent on Ranjit's Lambda implementation and deployment.**
