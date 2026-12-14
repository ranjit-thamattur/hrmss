# Run the tenant app (Niraj's screens) with the HRMS API

The ten-step company setup keeps everything in the browser. With the API switched on, step 10 gets a **"Save to the HRMS server"**
panel: **Check with server** (dry run, nothing saved) → **Save to server** (one transaction, all or nothing) → **Go live on server**.
Errors come back per step, with **Fix now** opening that step. Switched off (the default, and on the hosted S3 demo) nothing changes.

## 0. All checks in one go (with a report of the real results)

`bash scripts/check-own-stack.sh` starts your own stack (below), runs the backend tests, the Company-Setup Postman collection
and the frontend tests and build, and writes `check-report-<project>.txt` with the branch, commit and results. Paste that report
into the handover. Ports are picked automatically (8011, else 8021, ...).

For a **browser demo** use `bash scripts/empty-stack.sh`: an empty server of your own, with the screens pointed at it
(Postman leaves its demo company in the check stack's database).

## 1. Backend: your own empty test stack on port 8011

```bash
# Your OWN test stack: own project, own image, own ports. It never touches the shared Company Setup server
# (project peak-hrms-empty on 8001) and never wipes anything: a new project name = a new, empty database.
export P=hrms-aryu-$(date +%m%d-%H%M)        # write down the name it prints:  echo $P
API_IMAGE=peak-hrms-api:aryu-test API_PORT=8011 DB_PORT=5443 COGNITO_PORT=9240 ADMINER_PORT=8092 SEED_DEMO=false \
  docker compose -p $P --profile tools up -d --build
docker compose -p $P exec api python -m app.admin local-admin setup.admin@example.com
```

## 2. Frontend: switch the API on and point the proxy at your stack (8011)

Create `services/hrms-core/frontend/.env.local` (git ignores it):

```
VITE_HRMS_API=on
VITE_API_PROXY_TARGET=http://localhost:8011
```

(To use the shared Company Setup server instead, put `http://localhost:8001` there. Never reset that server.)

```bash
npm --prefix services/hrms-core/frontend install
npm --prefix services/hrms-core/frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173/ → HR Manager preview → **Company setup** → step **10 Review & go live**.

## 3. In step 10

1. **Sign in** with `setup.admin@example.com` / `Peak@12345`. On a laptop this stands in for Cognito; the token is kept in this browser tab only.
2. **Check with server**: the server runs every rule; the list shows problems (each with *Fix now*), go-live blockers from the server's
   review, and what is left for the client (PAN, PF/ESI numbers, bank accounts).
3. Fix problems in their steps, come back, Check again until it says *No problems*.
4. **Save to server**: everything is saved in one request. Saving again adds what is new and saves a changed value as a new version from today (history and audit kept); nothing is duplicated. In a new browser, **Load saved setup into the screens** fills the steps from the database (bank: last 4 digits only). Edits to already-saved records are listed, not applied (they need an effective date and reason).
5. **Go live on server** opens when the server's review has no blockers (enter PAN and salary account first).

Check the result in Swagger (http://localhost:8011/docs) or Postman (`postman/Company-Setup.postman_collection.json`, skip 1.x).

## Hosted (AWS)

Set in the tenant site's `config.js`: `window.__PEAK_TENANT_CONFIG__ = { hrmsApi: { enabled: true, baseUrl: 'https://<api-host>' } }`.
The sign-in box is the laptop stand-in; with Cognito the token comes from the Cognito sign-in (Renjith) and the box goes away.
The API must allow the tenant site's origin (CORS) or sit behind the same domain.

## What is not connected yet

| Area | State |
|---|---|
| Bank accounts | The screen keeps only the last 4 digits, so accounts are listed for the client to enter. Niraj: keep the full number in memory until Save (never in localStorage). |
| Reloading saved data | After a refresh the screens show the browser copy, not the server's. Loading from the server is the next step. |
| Users & roles step | Ignored by the server: Cognito (decision 0009). |
| Edits after go-live | Use the per-record APIs (with effective date and reason); not wired in the screens yet. |
