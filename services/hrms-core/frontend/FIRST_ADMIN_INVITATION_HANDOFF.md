# First administrator invitation preview

> **Current entry flow — 2026-12-07:** The old 5173 platform console is removed on `codex/admin-tenant-demo-handoff`. Begin at the independent admin portal on 5174 and choose Open workspace for a Ready demo tenant. [Current bridge guide](../../peak/admin-frontend/docs/DEMO_WORKSPACE_HANDOFF.md) supersedes older client-list/group-launch/invitation navigation below. Earlier ZIPs and feature branches are unchanged; backend integration and S3 Publish remain pending.

Updated: **2026-12-04** (Asia/Kolkata).

**FRONTEND ONLY. No email is sent, no backend administrator is created, and no deployment, authentication or database API is called. The preview link is not a real authentication credential. Backend integration and secure delivery must be implemented by the integrating developer.**

## Open and demonstrate

1. Start the existing frontend and use the same origin/browser profile throughout.
2. In the six-step group wizard, supply Primary admin name/email. Finish Review & launch and choose **Go live & prepare invitation**. The existing six-step group JSON still downloads and the group is saved; the next screen is now the invitation composer.
3. Alternatively, select **Admin invitation** below Open workspace on any Live preview client, including Hotel Vivek. Open workspace itself still opens the existing role login preview.
4. The composer prefills the provided name/email. Edit these invitation details, optionally supply mobile, choose 24 hours/48 hours/7 days and choose **Send invitation preview**. This prepares a local record and displays an explicit no-email-sent notice.
5. Test **Copy link**, **Download email** (`.eml`) and **Preview admin setup**. The email preview CTA opens the same setup screen. No mail client is opened automatically and no email tool or delivery service is used.
6. The recipient sees group branding and readonly invited name/email. Supply a valid mobile, confirm the workspace details and choose **Complete setup preview**. This only changes local preview status. Open workspace preview continues to branded four-role login; it does not establish an authenticated session.
7. Reopen Admin invitation to inspect local status, or revoke the link and prepare another. Revoked/expired/missing links cannot complete the preview. Expired or revoked invitations allow another invitation to be prepared. Preview completion does not mark any backend first-run state or complete company setup.

## Files and data

| File | Responsibility |
| --- | --- |
| `src/AdminInvitation.jsx` | Invitation composer, live email preview, copy/download actions and recipient setup/completion/unavailable screens |
| `src/adminInvitation.js` | Recipient validation, whitelisted record creation, URL/email generation, persistence and expiry/revocation checks |
| `src/adminInvitation.css` | Manrope/white/ink layout, responsive tablet/mobile styles, focus and reduced-motion support |
| `src/PlatformConsole.jsx` | Launch handoff, per-client Admin invitation action and setup hash route |
| `src/App.jsx` | Brings invitation routes into the platform view when navigating from another preview screen |
| `tests/admin-invitation.test.mjs` | Isolation, no-auth-data export, URL, state/expiry, validation, email and storage failure checks |

- Storage key: `peak-admin-invitations-v1`, separate from six-step groups. JSON has `schemaVersion: 1` and `items`. Records use `format: peak-hrms.admin-invitation-preview`, `schemaVersion: 1`, `mode: frontend-mock`, `backendConnected: false`, random ID, group branding/profile subset, recipient name/email/mobile, creation/expiry times and `prepared`, `revoked` or `preview-complete` status.
- Link: the current frontend origin/path plus `#admin-setup=<random-id>`. Existing query parameters are removed. Name, email, setup keys, passwords and API tokens are not embedded in the link. The ID locates a local record; it is not server validation or access control.
- Recipient details are plain browser demo data. Use synthetic details. No setup key, password, JWT, temporary password or company/module records are captured or stored by this feature.
- **The link only works in the browser profile and origin where the record exists. Sharing it to another browser/device does not deliver an invitation.** `localhost` and `127.0.0.1` have separate storage. Clearing site storage removes these previews. Server-backed invitations will need secure cross-device lookup.
- A valid recipient record can be completed after refresh; a completion/revocation is saved only after storage succeeds. Submission rereads storage to reject an invitation revoked or expired since the screen opened. Corrupt storage is reported and is not silently overwritten.
- The six-step group export remains unchanged. Invitation delivery state/mobile/expiry are not added to that existing JSON contract. Editing invitation details does not rewrite the original group administrator capture or create a server user.

## Teammate implementation: real deployment and first-run

**This screen does not bridge group JSON to infrastructure. The separate client deployment must already exist before a production setup invitation is issued. Provisioning from client.yaml, the database/authentication resources and the real frontend/API address remain infrastructure responsibilities.**

1. Agree a secure invitation issuance/delivery contract and permission checks with the backend owner. No new invitation, email delivery or provisioning endpoint was added here. Do not reuse the localStorage record/UUID as authentication or put deployment setup secrets in a URL.
2. Issue the invitation for a specific already provisioned client and intended recipient. Secure, single-use verification, server-enforced expiry/revocation and delivery belong to the backend; the preview's checks are demonstrative only.
3. On the client application, call `GET /api/branding` and `GET /api/first-run`. If first-run is no longer needed, show normal sign-in rather than creating another administrator.
4. Connect the authorized setup credential process to `POST /api/first-run/verify` with `{token}`. Display and confirm the deployment returned by the server, rather than treating local branding as verified deployment information.
5. Map the confirmed admin fields to `POST /api/first-run/admin`: `token`, `details_confirmed`, `full_name`, `email`, `mobile`. The endpoint creates `master_admin`; the six-step Group owner/Group administrator labels do not directly map to arbitrary backend first-run roles.
6. Continue the actual authentication flow: `/api/auth/login` with the returned temporary password; `/api/auth/new-password` only after a valid `NEW_PASSWORD_REQUIRED` session; `/api/auth/me` after receiving a token. These screens do not implement those API calls or password screens yet. Do not persist authentication secrets in this preview store.
7. Route the authenticated administrator to ten-step company setup. Its JSON is separate from six-step group export and invitation data. API saving, review/go-live and permissions still require their existing integration work.

Preserve backend errors and correct status handling. An admin created successfully closes first-run even if the later password-change step has not completed. Do not change tests to accept 400/403/500 as success. No automatic Docker reset is associated with opening an invitation.
