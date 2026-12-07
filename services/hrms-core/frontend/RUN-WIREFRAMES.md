# Run the Peak HRMS wireframes

> **Current entry flow — 2026-12-07:** The old 5173 platform console is removed on `codex/admin-tenant-demo-handoff`. Begin at the independent admin portal on 5174 and choose Open workspace for a Ready demo tenant. [Current bridge guide](../../peak/admin-frontend/docs/DEMO_WORKSPACE_HANDOFF.md) supersedes older client-list/group-launch/invitation navigation below. Earlier ZIPs and feature branches are unchanged; backend integration and S3 Publish remain pending.

Prepared: **2026-12-04** (Asia/Kolkata)

This ZIP is a standalone copy of `services/hrms-core/frontend`, based on feature branch `feature/PEAKHRMS-171-frontend-wizard-ui` at `71582a6`, plus the dated packaging documentation. It contains React/Vite source, the dependency lockfile, tests and frontend reference documents.

**This is a frontend demo. No backend, database, Docker, Postman, AWS account or real HRMS login is required. Onboarding and login screens are not connected to backend APIs.**

## Start

1. Install Node.js **22.12 or newer** and npm. The package was verified using Node 22.15.1. Vite's declared supported range is `^20.19.0 || >=22.12.0`.
2. Extract the ZIP completely. Open a terminal in the extracted folder containing `package.json` (not inside `src`).
3. Install the locked dependencies and start the app:

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

On macOS/Linux, use `npm` instead of `npm.cmd`.

4. Open the Local URL printed in the terminal, normally **http://127.0.0.1:5173/**. Keep the terminal running. Stop it with Ctrl+C.

Internet access is needed for the first dependency installation. Google Fonts uses Manrope; system-font fallbacks apply when fonts cannot load. If port 5173 is occupied, Vite may choose the next free port; open the printed URL.

## What to demonstrate

- Start at the platform console and choose **Onboard new group** for the six-step wizard.
- Save a draft, or complete review/confirmation and choose **Go live & prepare invitation**. Launch downloads mock group JSON and opens the administrator invitation composer. Use Admin invitation on an existing Live client to reopen it. Copy/open its local preview link to review the prefilled admin details; Open workspace still opens branded four-role login. No email is sent or backend account created. See FIRST_ADMIN_INVITATION_HANDOFF.md for same-browser link limitations and integration work.
- Select HR Manager to open the group workspace, then **Company setup** for the ten-step wizard. New groups start with their own local setup data.
- Step 10 has a separate **Download setup JSON** action. Module screens are frontend previews with local records.
- Open Hotel Vivek from the client list for its separate sample screens. The responsive layout can be inspected by resizing the browser.

Six-step group settings are saved to `localStorage` under `peak-demo-groups-v1` on explicit save/launch. New-group company setup, operational records and preview role sessions remain temporary and reset on refresh. The legacy Hotel Vivek demo has separate localStorage. Storage belongs to the exact browser profile/origin; changing hostname or port gives a different storage area. This ZIP does not contain anyone's browser-saved demo records; downloaded JSON is not automatically imported.

## Optional checks

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1
```

Open the preview URL printed by Vite. `npm run build` creates `dist` locally; dependencies/build output were intentionally excluded from this ZIP.

## Integration documents

`README.md`, `GROUP_ONBOARDING_HANDOFF.md` and `ONBOARDING_API_HANDOFF.md` explain the frontend and earlier integration plan. Backend contracts have evolved: the later PEAKHRMS-181 branch adds a final company-wizard JSON submit API. Confirm its latest contract with the backend teammate before integration; this ZIP does not implement it.

Some handoff links and reference generators require the full Git repository and pinned backend objects. They are not needed to run the wireframes. This standalone package does not contain `.git`, backend code, runtime client files, Postman environments or API tokens. Use synthetic data for demonstrations.
