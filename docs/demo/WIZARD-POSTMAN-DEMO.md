# Demo: Neeraj's wizard screens → API, in Postman (about 10 minutes)

**The point to show:** the wizard screens send **one** request at the last step, not a POST per screen. That one request saves all of it, or none of it.

## Before (15 minutes early)

```bash
cd ~/Downloads/PeakAI/hrms_HV/hrmss
git pull
docker compose -p peak-hrms-sunrise -f docker-compose.yml -f docker-compose.new-client.yml down -v   # frees port 8001 if Sunrise is up
docker compose -p peak-hrms-empty down -v
API_PORT=8001 DB_PORT=5433 COGNITO_PORT=9230 ADMINER_PORT=8082 SEED_DEMO=false \
  docker compose -p peak-hrms-empty up -d --build
curl -s localhost:8001/api/first-run     # {"needed":true}  (if empty, wait 20 s and retry)
```

In Postman (the desktop app, or the web app with the Postman Desktop Agent so it can reach localhost):
1. **Import** both `postman/Wizard-Final-Submit.postman_collection.json` (synthetic Demo Coast Group) **or** the Hotel Vivek collection
   you were sent (it isn't in the repo), and `postman/wizard-local.postman_environment.json`.
2. Pick the environment **Peak HRMS wizard (localhost:8001)** in the top right.
3. Open **View → Show Postman Console** so you can see each response summary.

To run the demo a second time, run the two `down -v` / `up -d` lines again. Each run needs a fresh deployment.

## The demo: open each request, click Send, then read the response

| Folder / request | What to say |
|---|---|
| **1. Platform console**: Branding | "Neeraj's six-step group wizard produces the group JSON. It's stored in Peak's AWS (S3), and Renjith's provisioning creates the client's own deployment from it. Everything below runs on the client's deployment." |
| **2.1** Is first-run needed? | "A brand-new deployment: nobody has set it up yet." |
| **2.2** Verify the setup token | "The details come from client.yaml: name, currency, financial year, time zone. The admin confirms them." |
| **2.3** Create first admin | "The temporary password is shown once, and the token stops working after this." |
| **2.4 / 2.5** Sign in, set password | "The token is saved automatically for the next requests." |
| **3.1** Final step, `dry_run=true` | Show the **Body** tab: "This is everything from wizard steps 1–9 as one JSON: companies, outlets, departments, shifts, numbering." Then Send: `saved: false`, the `created` counts, `left_for_client` (PAN, PF/ESI, bank accounts, which the client enters) and `review`. "Check button: nothing saved." |
| **3.2** Final step, `dry_run=false` | `saved: true`. "One request, one transaction. If any item were wrong, nothing would be saved." |
| **3.3** Submit again | 422, nothing duplicated. "Double-clicking Submit can't create duplicates." |
| **4.1** Review | The tree: group → companies → outlets (the café sits inside the hotel). The blockers are PAN and salary account. "Go-live stays locked until the client enters them." |
| **4.2–4.7** | Lists of companies, outlets, departments and shifts: proof that it is all saved. |
| **4.8** Audit | "Every change is recorded with who made it and when." |

Optional, to show all-or-nothing: in 3.1, change one outlet's `"category"` to `"Spaceport"`, then send. You get one error naming that outlet, and nothing is saved.

## If they ask

| Question | Answer |
|---|---|
| Why not a POST per step? | Agreed 3-Dec: the screens keep the data and submit once. Half-finished setups never reach the database. |
| Where are the old per-record APIs? | They're still there, for edits after go-live and for Excel imports. The wizard doesn't use them. |
| How does the client deployment get created? | From the group JSON stored in Peak's AWS (S3). Renjith's provisioning work is in progress. |
| Real Hotel Vivek data? | Only company and outlet names. Statutory numbers and bank details are entered by the client in QA, never on a laptop. |
