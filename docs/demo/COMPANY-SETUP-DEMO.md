# Demo: company setup in Postman (about 8 minutes)

Shows: the wizard's **one** final request saves a whole company structure (any depth, shared premises), all or nothing.
Sign-in is Cognito's (Renjith), so this demo starts with a token.

## Reset to a fresh start (before every run, ~1 minute)

```bash
cd ~/Downloads/PeakAI/hrms_HV/hrmss
docker compose -p peak-hrms-empty down -v
API_PORT=8001 DB_PORT=5433 COGNITO_PORT=9230 ADMINER_PORT=8082 SEED_DEMO=false \
  docker compose -p peak-hrms-empty up -d --build          # --build only after new code
curl -s localhost:8001/api/health                          # repeat until it answers
docker compose -p peak-hrms-empty exec api python -m app.admin local-admin setup.admin@example.com
```

Postman (desktop app): import `postman/Company-Setup.postman_collection.json` (or the Hotel Vivek collection you were sent; not in
the repo) and `postman/company-setup-local.postman_environment.json`; pick the environment **Peak HRMS company setup (localhost:8001)**;
open **View → Show Postman Console**.

## Run: open each request, Send, read

| Request | Say |
|---|---|
| **0.1** Get a token | "In AWS the user signs in on Cognito's page and the screens get this token. On a laptop we stand in for Cognito." |
| **1.1** Check | Show the Body first: "Everything from the wizard's screens as one JSON: companies, sub-entities, sites, outlets at any depth, departments, shifts, numbering." Send: nothing saved, `created` counts, `left_for_client` (PAN, PF/ESI, bank accounts: the client enters them), `review`. |
| **1.2** Check with a mistake | "One outlet has an unknown category: the error names that outlet, so the screen can show it on the right step." |
| **1.3** Submit | "One request, one transaction: all saved, or nothing." |
| **1.4** Submit again | "Nothing new, nothing duplicated. A changed value would be saved as a new version from today, with history." |
| **2.1** Review | Open `structure`: group → companies → sub-entities; outlets nested (hotel → café → kiosk), each with its site. Blockers: PAN, salary account. |
| **2.4 / 2.5** Sites, outlets | "One site holds outlets of two companies (for Hotel Vivek: Yaal Catering, Desiway and CPU on Hotel Vivek's premises)." |
| **2.11** Audit | "Who saved what, and when; nobody can edit it." |

## If asked

| Question | Answer |
|---|---|
| How deep can the tree go? | Any depth, for entities and outlets; loops are refused. |
| Entity or outlet? | Own PAN → legal entity; no PAN → outlet. |
| Where are users and roles? | In Cognito, per client (decided 4-Dec). |
| Employees next? | CSV import and single-employee form exist; linking each job to an outlet (not just a site) is next. |
