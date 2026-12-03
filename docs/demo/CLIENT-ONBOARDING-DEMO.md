# Demo: onboarding a client and setting up its company (backend, Swagger + Postman)

About 25 minutes. Synthetic data only. Backend branch `feature/PEAKHRMS-181-wizard-phase1` (PR #6).

## The story in one picture

```text
Peak AI's HRMS clients - each one is its OWN deployment (client.yaml + own database + own AWS account)

  Hotel Vivek (client HV)          Sunrise Hospitality (client SUN, synthetic)      ... next hotel client
  localhost:8000, already live      localhost:8001, onboarded LIVE in the demo
  database hrms_hv                  database hrms_sun

Inside ONE client: the company structure the client sets up itself (wizard steps 1-10)
  Sunrise Group (grouping only)
    └─ Sunrise Hotels Pvt Ltd (company)      ── outlets: Sunrise Beach Hotel (Chennai) ─ Sunrise Beach Cafe (inside)
         └─ Sunrise Resorts LLP (sub-entity with its own PAN) ── outlet: Sunrise Lake Resort (Kodaikanal)
```

Two things the audience must take away (decisions 0007 and 0008):
1. **A new client is not created by a screen.** Peak AI deploys it from a `client.yaml` file into its own database and AWS account, then gives
   the client a one-time **setup token**. The client's first admin uses it once (first-run). There is no "create client" API, so Neeraj's
   platform console wizard is a mock-up of that vendor step.
2. **Inside a client, the client sets up its own company**: group > company > sub-entity > outlets, then registrations, banks,
   departments, numbering, holidays, users and employees, and finally Review and go-live.

## What is built and what is next (Jira)

| Part of the demo | Status | Ticket |
|---|---|---|
| First-run, masters, entities and signatories, outlets, Review and go-live, entity tree, employee UAN/ESIC and salary account, branding | Built, CI green, PR #6 | PEAKHRMS-181 |
| Company Setup CRUD (all 28 entities), onboarding, roles and masking, approvals, audit | Built, PR #4 | PEAKHRMS-135 to 141, 147 to 170 |
| Employee import (Excel/CSV, dry run, column mapping) | Built | PEAKHRMS-125, 42 |
| Registrations by outlet, IFSC from RBI's list, encryption of TAN/CIN/GSTIN, actual headcount | Next (8 days) | PEAKHRMS-182 |
| PF/ESI on/off per employee, PF number, parents' names, date of birth optional | Backlog | PEAKHRMS-183 |
| Holidays by state with outlet override; shifts by outlet with department override | Backlog | PEAKHRMS-184 |
| Cost split across entities after payroll, by cost centre % | Backlog | PEAKHRMS-188 |
| Screens (Neeraj's prototype, not connected yet) | UI branch | PEAKHRMS-171, 173 |

---

## 0. Preparation (about 15 minutes before; Git Bash)

```bash
cd ~/Downloads/PeakAI/hrms_HV/hrmss
git checkout feature/PEAKHRMS-181-wizard-phase1 && git pull

# Client 1 - Hotel Vivek, already live, synthetic demo data (port 8000)
docker compose up --build -d
bash scripts/smoke-test.sh                                # must end with SMOKE TEST PASSED

# Client 2 - Sunrise Hospitality, a NEW client: own database, empty (port 8001)
docker compose -p peak-hrms-sunrise -f docker-compose.yml -f docker-compose.new-client.yml down -v    # start clean
API_PORT=8001 DB_PORT=5433 COGNITO_PORT=9230 ADMINER_PORT=8082 \
  docker compose -p peak-hrms-sunrise -f docker-compose.yml -f docker-compose.new-client.yml up -d
sleep 30 && curl -s localhost:8001/api/first-run            # must say {"needed":true}
curl -s localhost:8001/api/health                           # "client":"SUN"
```

In **Postman**, import 4 files from the `postman/` folder:
- `Client-Onboarding-Demo.postman_collection.json` + `client-demo-sunrise.postman_environment.json` (Sunrise, port 8001)
- `Peak-HRMS-Core.postman_collection.json` + `local.postman_environment.json` (Hotel Vivek, port 8000)

Browser tabs: http://localhost:8001/docs (Sunrise) · http://localhost:8000/docs (Hotel Vivek) · Postman.

> Do a full practice run, then reset Sunrise with the two `peak-hrms-sunrise` commands above so the demo starts empty.

---

## Part A - Onboard a new client: Sunrise Hospitality (5 min)

Postman: select the environment **"Sunrise demo client (localhost:8001)"**, open the collection **Client onboarding demo**, folder **A**.
Click **Send** on each request in order and read the response out loud.

| Request | What to point at | What to say |
|---|---|---|
| A1 Branding | The client's name from its config | "This is a brand-new deployment. Nobody can sign in yet." |
| A2 First-run needed? | `"needed": true` | "No admin exists, so it waits for the setup token." |
| A3 Wrong token | **403** | "Wrong tokens are refused, and 10 wrong tries lock it for 15 minutes." |
| A4 Verify token | `deployment`: SUN, Sunrise Hospitality, India, INR, FY April, Asia/Kolkata, masters pack | "These details come from the client's `client.yaml`, not from typing. If anything is wrong, we stop and the vendor fixes the file." |
| A5 Create first admin | `temporary_password`, `roles: ["master_admin"]` | "The first master admin. The password is shown once." |
| A6 Token again | **409** | "The token is now dead." |
| A7 Sign in | `"challenge": "NEW_PASSWORD_REQUIRED"` | "First sign-in forces a new password." |
| A8 New password | `token` | "Signed in. Postman keeps the token for the next calls." |
| A9 Who am I | roles, scope, permissions | "The screens read this to show or hide buttons; nobody picks their own role." |
| A10 Branding | name Sunrise People, colours | "The client's look, saved on the server; the sign-in page reads it." |
| A11 Review | `can_go_live: false`, blockers | "Review is computed from the data. Right now there's nothing, so it's blocked." |

**In Swagger instead (optional, more visual):** http://localhost:8001/docs → `POST /api/first-run/verify` → Try it out →
`{"token": "local-setup-token"}` → Execute. Then use Postman for the rest.

---

## Part B - Set up the company (12 min, wizard steps 0A to 10)

Same collection, folders **0A** to **10**, in order. Every request saves the ids the next one needs.

| Folder | Wizard step | What to point at | What to say |
|---|---|---|---|
| 0A Masters | 0A | Outlet categories, entity levels, registration types with level, TN = GST 33 | "Shipped with each release. The client can add its own or customise, never overwritten by an update." |
| 1 Legal entities | 1 | 1.1 group with no PAN, 1.2 company under it, 1.3 sub-entity with its own PAN, 1.4 duplicate code **409** | "Group > Company > Sub-entity, any depth. A sub-entity with its own PAN is a legal entity (decision 0008). Codes are unique, not case-sensitive." |
| 2 Outlets | 2 | 2.1 `location_rid` filled automatically; 2.2 cafe `parent_outlet_rid`; 2.4 group outlet **422** | "An outlet belongs to one company and sits on a site; the site comes from the address. A grouping-only level can't have outlets or staff." |
| 3 Registrations | 3 | PF, ESI, PT | "Today per company and state. Outlet-level licences, statuses and expiry alerts are PEAKHRMS-182." |
| 4 Bank accounts | 4 | salary account per company | "Account numbers are encrypted. IFSC checked against RBI's list in 182." |
| 5 Organisation | 5 | department in both companies, designation, grade, type, cost centre | "Every one of these is dated: change from a date, full history." |
| 6 Numbering | 6 | 6.2 preview `SUN-0001` | "One series for the group; numbers are never reused." |
| 7 Time | 7 | TN 2026 holidays on both sites, morning shift, Sunday off | "By state with outlet overrides is PEAKHRMS-184." |
| 8 Users | 8 | HR admin scoped to the **group** | "Access to the group covers everything under it, including companies added later." |
| 9 First employee | (9) | 9.2 `employee_number: SUN-0001`; 9.3 salary account | "Person plus job. The bulk Excel import is shown on Hotel Vivek next." |
| 10 Review and go live | 10 | 10.1 tree + `can_go_live: true` + warnings; 10.3 **201**; 10.4 **409**; 10.5 audit | "Warnings don't block: Sunrise Resorts has no PF yet, and we never assume PF applies. One go-live per client, and every step is in the audit log." |

**Show the tree in Swagger (strong visual):** http://localhost:8001/docs → Authorize (paste `token` from Postman's collection
variables) → `GET /api/setup/review` → Execute → scroll to `structure`.

---

## Part C - A client already live: Hotel Vivek (5 min, port 8000)

Postman: environment **"Peak HRMS local (synthetic)"**, collection **Peak HRMS Core + Hotel Vivek APIs**, folder **00** (sign in).

| Show | Request | What to say |
|---|---|---|
| Group tree | folder 06 → "Review: structure, checklist, blockers" | "Demo Vivek Group > Vivek Hotels > Vivek Resorts; Vivek Foods; two companies on the Ooty site." |
| Same data, four roles | folder 03 → "7a Data scope", "8 Masking" | "Ooty HR sees only Ooty; the head of department sees their team with ID numbers masked." |
| Backdated change | folder 03 → 3b to 3e | "Backdated changes wait for approval, and no one approves their own." |
| Employee import | folder 04 → "Employee master import (dry run)" | "9 rows: 4 in, 5 rejected with the reason for each. A dry run saves nothing." |
| Separate databases | Adminer (`docker compose --profile tools up -d`, http://localhost:8081, PostgreSQL / db / hrms / hrms / **hrms_hv**) | "Hotel Vivek's database has no Sunrise data, and Sunrise's (hrms_sun) has no Hotel Vivek data." |

Finish with **Run collection** on the Hotel Vivek collection: about 360 requests, all green. "This same run happens on every pull request."

---

## Part D - Where the screens are (3 min, optional)

Neeraj's prototype (PEAKHRMS-171) shows how the screens will look. **It is not connected to the backend yet**: data is in the browser and
resets on refresh.

```powershell
Set-Location 'D:\Apps\HRMS\services\hrms-core\frontend'   # on Neeraj's laptop, or wherever the UI branch is checked out
npm.cmd ci
npm.cmd run dev                                               # http://localhost:5173
```

Say: "The six-step 'onboard new group' screen is the vendor step we just did with a config file and a setup token. Company setup's
ten steps map one-to-one to the APIs you just saw. Connecting them is next, after Priyanka locks the flow (PEAKHRMS-173)."

---

## Questions you may get

| Question | Answer |
|---|---|
| Can a client be created from the admin screen? | No, by design: each client is its own deployment in its own AWS account. Peak AI deploys it from `client.yaml`; the client uses the setup token once. |
| Can Hotel Vivek see Sunrise's data? | No. Different databases, different sign-in pools, different AWS accounts in production. |
| Group with several companies? | Yes: Group > Company > Sub-entity, any depth. Access to a level covers everything below it. |
| Split salary across companies? | Decided 2-Dec: one payslip, the parent entity pays salary/PF/ESI; cost is split after payroll by cost centre % (PEAKHRMS-188). |
| PF/ESI not for everyone? | On/off per employee is PEAKHRMS-183. Review only warns, it never assumes PF applies. |
| IFSC? | Validated against RBI's official list, with bank and branch filled in automatically (PEAKHRMS-182). |
| When are the screens connected? | After the flow is locked (PEAKHRMS-173); the APIs are ready now. |

## After the demo

```bash
docker compose -p peak-hrms-sunrise -f docker-compose.yml -f docker-compose.new-client.yml down -v   # remove Sunrise
docker compose --profile tools stop adminer                                                       # if you started Adminer
```

## If something goes wrong

| Problem | Fix |
|---|---|
| A2 says `needed: false` | Sunrise was used before: run the two reset commands in section 0. |
| A7 says the password is wrong | Run A5 again only after a reset; the temporary password is from that run. |
| Port 8001/5433/9230 busy | Use other numbers in the `up` command and in the Postman environment `baseUrl`. |
| Sunrise API not starting | `docker compose -p peak-hrms-sunrise logs api --tail 60` |
| A request after a failed one fails | The ids chain: fix the failed one (read its error), then continue from it. |
