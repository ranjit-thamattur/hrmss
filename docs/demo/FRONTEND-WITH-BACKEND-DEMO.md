# Demo from the screens only: proving the backend is really working (about 10 minutes)

## The idea in one picture

```
Browser (Niraj's screens, port 5173)  --one request-->  HRMS API (port 8001)  -->  Postgres database
   steps 1-9: data stays in the browser                 checks every rule           stores it
   step 10:  Check / Save / Show what the server has     answers with results  <--   reads it back
```

Everything you show happens in **step 10** of the company setup. Three things on that screen can only come from the server:

1. **Green "Connected to the HRMS server" bar**: the server's own name, version and client code.
2. **Check with server**: errors the server found (the screens' own checks can't produce these messages).
3. **"Stored in the server's database"**: counts, the saved tree and the audit trail, read back from the database. They stay after a
   page refresh, while the browser copy does not; and they show who saved it and when.

## Before (15 minutes early)

```bash
cd ~/Downloads/PeakAI/hrms_HV/hrmss
# backend: empty deployment on 8001, plus the database viewer (Adminer) on 8082
docker compose -p peak-hrms-empty down -v
API_PORT=8001 DB_PORT=5433 COGNITO_PORT=9230 ADMINER_PORT=8082 SEED_DEMO=false \
  docker compose -p peak-hrms-empty --profile tools up -d --build
docker compose -p peak-hrms-empty exec api python -m app.admin local-admin setup.admin@example.com

# frontend: switch the API on (only once)
printf 'VITE_HRMS_API=on\nVITE_API_PROXY_TARGET=http://localhost:8001\n' > services/hrms-core/frontend/.env.local
npm --prefix services/hrms-core/frontend install
npm --prefix services/hrms-core/frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173/?screen=W4 → choose **Master admin** → **Company setup**. Keep one tab only.
(Since Niraj's 11-Dec change only Master admin can open Company setup. The Hotel Vivek workspace now starts empty: enter companies yourself, from the client's chart.)

## The demo

| # | Do | Say |
|---|---|---|
| 1 | Click through steps 1-9 briefly (companies, outlets, organisation, time). | "These are Niraj's screens. While I move between steps nothing goes to the server: it all stays in the browser, as agreed." |
| 2 | Open step **10 Review & go live**. Point at the **green bar**. | "This bar comes from the server itself: its name, version and the client it belongs to. If the backend were off, it would be red." |
| 3 | Sign in with `setup.admin@example.com` / `Peak@12345`. | "In AWS this is Cognito's sign-in page. On my laptop this box stands in for it." |
| 4 | Click **Show what the server has**. | "The database is empty: nothing has been saved yet." |
| 5 | Click **Check with server**. | "Now the whole setup goes to the server once, as a check. It ran every rule and saved nothing." Point at problems (with **Fix now**), go-live blockers and the items left for the client (PAN, PF/ESI, bank). |
| 6 | If there's a problem, click **Fix now** → fix it → back to step 10 → **Check with server** again. | "The server's error tells the screen which step to open." |
| 7 | Click **Save to server**. The "Stored in the server's database" box appears. | "One request, one transaction. This box is read back from the database: the companies, outlets and sites, the tree, and the audit trail of who saved what." |
| 8 | **Refresh the page** (F5), go to step 10, click **Show what the server has**. | "The screens' copy is local, but this comes from the server, so it's still here after a refresh. That's the proof it's stored." |
| 9 | Click **Check with server** again. | "Nothing new: the server already has all of it. Saving again never duplicates." |
| 10 | Adminer (see below): run query **A**. | "And here is the actual PostgreSQL database: the same companies and outlets." |
| 11 | Step 1 → pick a company → **Add company below** (e.g. code `ACC12`, PAN `AAACA1234A`) → step 10 → **Check with server**. | "The server sees exactly one new record." The button now says **Save 1 new to server**. |
| 12 | Adminer: run query **A** again → no ACC12 yet. Then click **Save 1 new to server** → run **A** again → ACC12 is there, under its parent. Run **B**. | "Nothing reached the database until Save. Now it's there, with who saved it and when." |
| 13 | Optional: **F12 → Network** tab, then click Check. | "One request, `wizard/submit`, and the server's answer." |

## From the command line (no Adminer needed)

```bash
# open a SQL prompt inside the database container (type \q to leave)
docker compose -p peak-hrms-empty exec db psql -U hrms -d hrms_hv

# or run one query and come back
docker compose -p peak-hrms-empty exec db psql -U hrms -d hrms_hv -c "SELECT code, registered_name, entity_level FROM legal_entities WHERE valid_to IS NULL;"
docker compose -p peak-hrms-empty exec db psql -U hrms -d hrms_hv -c "SELECT o.code, o.name, e.code AS company FROM outlets o JOIN legal_entities e ON e.rid=o.legal_entity_rid AND e.valid_to IS NULL WHERE o.valid_to IS NULL;"
docker compose -p peak-hrms-empty exec db psql -U hrms -d hrms_hv -c "SELECT at, actor, action, resource, after->>'code' AS code FROM audit_log ORDER BY at DESC LIMIT 10;"
docker compose -p peak-hrms-empty exec -T db psql -U hrms -d hrms_hv < docs/demo/adminer-queries.sql   # all queries A-D
```

Watch the API while you click (each request prints a line): `docker compose -p peak-hrms-empty logs -f api`

## Adminer: the database itself

Open http://localhost:8082 → System **PostgreSQL** · Server **db** · Username **hrms** · Password **hrms** · Database **hrms_hv** → **Login**.
Left menu → **SQL command** → paste → **Execute**. (The "Rows ~ -1" column on the table list is only an estimate: ignore it.)
The same queries are in `docs/demo/adminer-queries.sql`.

**A — companies and outlets, as saved**
```sql
SELECT 'company' AS kind, e.code, e.registered_name AS name, p.code AS parent, e.entity_level AS type, e.created_at
FROM legal_entities e LEFT JOIN legal_entities p ON p.rid = e.parent_legal_entity_rid AND p.valid_to IS NULL
WHERE e.valid_to IS NULL
UNION ALL
SELECT 'outlet', o.code, o.name, e.code, o.category, o.created_at
FROM outlets o JOIN legal_entities e ON e.rid = o.legal_entity_rid AND e.valid_to IS NULL
WHERE o.valid_to IS NULL
ORDER BY kind, parent NULLS FIRST, code;
```

**B — the latest changes (audit trail)**
```sql
SELECT at, actor, action, resource, rid, after->>'code' AS code FROM audit_log ORDER BY at DESC LIMIT 15;
```

## If something goes wrong

| You see | Fix |
|---|---|
| Red bar "HRMS server not reachable" | Backend not running or still starting: `docker compose -p peak-hrms-empty ps`, wait, reload the page. |
| No server panel in step 10 at all | `.env.local` missing or the dev server was started before it: stop it (Ctrl+C) and start again. |
| "Sign-in failed" | Run the `local-admin` command again. |
| Check lists "already saved; not changed here" | You edited a company or outlet that was saved before. Saving adds new records only; a saved record is changed with an effective date and reason (Swagger `PUT /api/setup/legal-entities/{rid}`). |
| Adminer won't open on 8082 | Start it: `API_PORT=8001 DB_PORT=5433 COGNITO_PORT=9230 ADMINER_PORT=8082 SEED_DEMO=false docker compose -p peak-hrms-empty --profile tools up -d adminer` |
