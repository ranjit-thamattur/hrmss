# Admin → tenant frontend demo handoff

Updated **2026-12-07**, Asia/Kolkata. Integration branch: `codex/admin-tenant-demo-handoff`.

**FRONTEND DEMO ONLY. Open workspace does not deploy a client, run first-run, create an administrator, authenticate a user, send an invitation, publish to S3 or call a backend API. Phase 5 and production authentication/provisioning remain integration dependencies.**

## One admin entry, separate tenant app

| Service | Folder | Local URL | Responsibility |
| --- | --- | --- | --- |
| Peak admin | `services/peak/frontend` | `http://127.0.0.1:5174/` | Client configuration, deployment-status simulation, invitations and platform metrics previews |
| Tenant HRMS | `services/hrms-core/frontend` | `http://127.0.0.1:5173/` | Selected group's branded role login, ten-step company setup and HR modules |

The integration branch contains both independent frontend packages so two terminals can run them without switching branches. It starts from tenant phase 6–7 commit `8a93a2b` and restores only the admin frontend from `features/p_admin_portal` (`6fad7e6`). Neither earlier feature branch is rewritten. No backend folders, Docker configuration, database/schema or API implementations are copied/modified; no main/QA merge or PR is included.

The legacy tenant `PlatformConsole.jsx` is removed. Port 5173 never mounts a platform directory, six-step group wizard or old invitation composer. Opening 5173 directly shows the Hotel Vivek sample's branded role login. Its sample tenant screens and saved setup remain available. The old six-step JSON/storage and invitation helper/reference files remain historical artifacts with no live entry point in this tenant bundle; their older browser records are not deleted or silently migrated.

## Hosted configuration update — 2026-12-09

See [HOSTED_WORKSPACE_DEPLOYMENT.md](HOSTED_WORKSPACE_DEPLOYMENT.md) for the two runtime config files, deployment/cache steps, exact trusted origins and intentional hosted-to-local testing. The tenant now reads public/config.js adminPortalUrl before the VITE_ADMIN_PORTAL_URL build fallback. Local defaults apply only on local pages; hosted frontends require explicit peer URLs. Do not treat a localhost tenantPreviewUrl as a shared hosted tenant deployment. Local workflow below remains supported.

## Run both apps

Terminal 1:

```powershell
cd D:\Apps\HRMS\services\peak\frontend
npm.cmd ci
npm.cmd run dev
```

Terminal 2:

```powershell
cd D:\Apps\HRMS\services\hrms-core\frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Use the same hostname everywhere. `localhost` and `127.0.0.1` are different origins. Defaults require no `.env` file. For other local ports/base paths, configure public `VITE_TENANT_PREVIEW_URL` in the admin app and `VITE_ADMIN_PORTAL_URL` in the tenant app before starting Vite. Matching `.env.example` files describe these values. Use absolute HTTP(S) base URLs without credentials, queries or fragments. Origin checks intentionally reject a mismatched hostname/port. These are public frontend settings, never credentials.

## Operator flow

1. Begin at 5174 → **Tenant workspaces**, or the overview's workspace list.
2. For Hotel Vivek or Meridian, use **Open workspace** on the row or **View tenant → Open workspace**.
3. A new tenant tab opens on 5173 with the selected group's name, application name, accent, embedded logo, navigation/density, configured companies and enabled modules. Choose one of the four existing role previews.
4. A newly configured group is initially **Not provisioned**. The Open workspace action is disabled until its **local demo** status becomes Ready. For testing, use **View tenant → Demo controls · simulate readiness → Ready**. This does not create infrastructure or verify AWS readiness.
5. New groups use their own configured companies, fresh company setup and empty employee/module data. Portal sample login-user counts do not seed employee records. The known `hotel-vivek` sample retains the legacy Hotel Vivek dataset/setup separately.
6. **Switch role / sign out** returns to that group’s own branded role picker. Login, workspace and recovery screens expose no Back to Peak admin action. Client-side Customize workspace and module-configuration redirects are removed; disabled modules remain unavailable. Platform operators use their original 5174 tab for configuration and other clients. Company setup remains inside the client workspace.
7. Reopen from 5174 after configuration edits to receive the latest saved portal configuration. An already-open workspace is a detached snapshot; it is not a live data sync.

## Bridge implementation and boundaries

- `useWorkspaceLaunch.js` in the portal opens a tab with an opaque request correlation ID and tenant ID in its fragment. Branding, administrator details, logos, passwords and tokens are **not embedded in the URL**.
- `useDemoWorkspace.js` in the tenant requests its configuration from the opener. The portal answers via `window.postMessage` with an explicit target origin. This deliberately requires the originating portal tab while establishing the initial handoff.
- Both sides check the **exact origin, source window, protocol, request ID, tenant ID and message type**. The request ID correlates a local preview exchange; it is not an authentication/setup token.
- `demoWorkspaceProtocol.js` exists in each independent frontend, with a contract test comparing the copies in a combined checkout. Neither frontend imports source from the other package. The comparison test is skipped when the tenant frontend is copied out alone; its other unit tests remain standalone.
- Payload projection permits only display/configuration fields: group identity, branding, group defaults, primary-admin display identity, company names/codes and a known module list. It excludes setup/module collections, employee rows/counts, invitation records, backend tokens, setup keys and passwords. Company IDs are local generated preview references, never backend RIDs.
- The receiver validates and projects again before mounting. Each launch has a fresh nonce and separate tab state; mismatched or stale messages cannot replace another group's configuration. Configured company codes must be unique.
- Initial transfer retries for up to 15 seconds; the portal reports an unconfirmed launch after 20 seconds. Popup blocking, missing opener, invalid links, bad data and unavailable storage have visible recovery text. Keep both servers running and choose Open workspace again if the initial handshake fails.

## Data lifetimes

| Data | Location | Reload behavior |
| --- | --- | --- |
| Portal configuration, sample tenant status and prepared invitation previews | Existing `peak-admin-portal-preview-v1` localStorage on **5174** | Restored by the portal; no migration of old 5173 groups |
| Selected handoff's projected configuration | `peak-tenant-demo-handoff-v1` **sessionStorage** in the launched 5173 tab, keyed/checked by request and tenant IDs | Same-tab reload restores branding, then shows role picker; closing the tab ends this cache |
| New-group company setup, employees, module records, selected role | React state in that tenant tab | Reset on refresh; no database/localStorage persistence or portal sync added |
| Hotel Vivek sample setup | Existing `peak-tenant-onboarding-v3` localStorage on 5173 | Existing sample setup persists; it is never reused for another tenant ID |

There is no shared localStorage across ports. The message bridge explicitly transfers one configuration snapshot. It does not transfer operational records back to the portal, so platform user KPIs remain separate from tenant employee counts. Use synthetic data for demonstrations. A copied URL in another browser/profile without its originating tab/cache is not a portable invitation and should show recovery guidance rather than Hotel Vivek.

## Validation

Current results are recorded in both service READMEs. Unit tests cover identical protocol copies, payload exclusion, malformed URLs/identity, duplicate company codes and rejecting wrong origins/windows/nonces/tenants. Browser testing covers actual new-tab transfer, selected branding, fresh company setup, reload, client-local role switching/sign-out, absence of platform navigation and direct 5173 landing. Earlier return-to-admin behavior is retired.

Production must replace this demo bridge with deployment-owned tenant URLs, Cognito sign-in/claims and API-backed tenant resolution/permissions. The hosted admin configuration upload uses the existing S3 signing integration; this preview bridge does not provision from S3 or connect tenant first-run APIs.
