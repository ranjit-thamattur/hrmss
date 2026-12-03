# Onboarding integration: console (Neeraj) ↔ backend (Aryaman)

Date: 3-Dec-2026 · From the 2-Dec meeting: "Hotel Vivek config JSON" and "keep Neeraj and Aryaman aligned on onboarding".

## 1. The config JSON

There's no new format. The JSON uses the console's own two export formats, so whatever the console saves is exactly what the backend loads:

| File | Format | What it holds |
|---|---|---|
| `hotel-vivek.group-onboarding.json` | `peak-hrms.group-onboarding-preview` v1 | The six-step group wizard: profile, brand, companies, modules, primary admin, launch |
| `hotel-vivek.company-setup.json` | `peak-hrms.setup-preview` v1 | The ten-step company setup: entities, outlets, registrations, banks, departments, designations, grades, types, numbering, holidays, shifts, weekly offs |

**How the screens talk to the server (agreed 3-Dec with Priyanka/Renjith): one request at the last step, not a POST per screen.**
The wizard keeps each step's input in the browser (React state / localStorage). Only the final step calls the API, with the whole JSON:

```
POST /api/setup/wizard/submit?dry_run=true     "Check": validates everything, returns problems + the review; nothing is saved
POST /api/setup/wizard/submit?dry_run=false    "Submit": saves all of it in ONE transaction, or nothing (422 with the problems)
```

The response has `saved`, `message`, `created` (counts), `errors` (step, item, message: show them on the step they belong to),
`left_for_client` (blank PAN/registrations/bank accounts: never invented) and `review` (`can_go_live`, blockers, warnings).
The per-record endpoints (`POST /api/setup/legal-entities` ...) stay for later edits after go-live and for imports.

Postman: `postman/Wizard-Final-Submit.postman_collection.json` + `postman/wizard-local.postman_environment.json` (see `docs/demo/WIZARD-POSTMAN-DEMO.md`).
`scripts/apply_onboarding_json.py` posts a saved console JSON the same way from the command line.

Rules:
- **The HV files stay out of the repo, because the repo is public.** Share them directly. PAN, TAN, GSTIN, CIN, PF/ESI/PT numbers and bank accounts are left blank on purpose. The script never invents them. The client enters them in QA.
- The submit reads three fields the console doesn't have yet: `companySetup.effectiveFrom`, `outlets[].pincode` and `weeklyOffs[].days`. Neeraj, please add them to the forms so a console export loads without hand edits.
- In `peak-demo-groups-v1`, the group id `hotel` is reserved for the built-in sample, so the file uses `hotel-vivek`.

## 2. The console doesn't create a deployment (the open question from the meeting)

Each client is its own deployment: `client.yaml` plus its own database plus its own AWS account. The sequence:

1. **Peak (console):** fill in the six steps, which give the group JSON.
2. **Peak AWS + infrastructure (Renjith):** the group JSON is stored in Peak's AWS (S3); from it, Renjith's process creates the client's AWS account and stack, sets `client.yaml` from the group JSON (the script prints that block), sets `SETUP_TOKEN` and hands the token to the client. The console only shows the status *Requested → Provisioning → Ready*. Saving in the console provisions nothing.
3. **First-run (client admin, on the client's own URL):** the screens below.
4. **Company setup:** the ten steps in the UI; the last step sends the whole JSON once (`/api/setup/wizard/submit`).
5. **Review & go live:** `GET /api/setup/review`, then `POST /api/setup/go-live`.

## 3. First-run screens Neeraj needs to build (not in the UI yet)

| Screen | API | Notes |
|---|---|---|
| App start | `GET /api/first-run` | `{"needed": true}` shows the setup screen; `false` shows the normal sign-in |
| Enter setup token | `POST /api/first-run/verify` `{token}` | Shows the deployment details from client.yaml (name, country, currency, FY, time zone, masters version) for the admin to confirm. A wrong token returns 403; 10 wrong tries lock it for 15 minutes. |
| Create first admin | `POST /api/first-run/admin` `{token, details_confirmed: true, full_name, email, mobile}` | Shows `temporary_password` once. After that the token stops working. |
| Sign in | `POST /api/auth/login` | Returns `NEW_PASSWORD_REQUIRED` plus a `session` |
| Set password | `POST /api/auth/new-password` `{email, new_password, session}` | Returns `token`. Use `Authorization: Bearer <token>` from then on. |

The wizard's "Primary admin" step fills in `full_name`/`email` here. It doesn't create the user itself.

## 4. Console fields → backend (what the final submit does with each part)

| Console | Backend |
|---|---|
| Brand: appName, welcome, accent | `PUT /api/setup/branding` `display_name, tagline, accent_colour`; logo: `POST /api/setup/branding/logo` (PNG/JPEG/WebP ≤ 1 MB; **the console allows SVG and 2 MB, so align**) |
| Group + companies | `POST /api/setup/legal-entities`: group node `entity_level: GROUP, is_employer: false`, companies `COMPANY` with `parent_legal_entity_rid` |
| Outlets (category label) | `POST /api/setup/outlets` with category **code** (Hotel→HOTEL, Restaurant→REST, Bar and restaurant→BAR, Café→CAFE, Catering→CATER). "Inside another outlet" is `parent_outlet_rid` and uses the parent's `location_rid`. |
| Departments (+ entities) | `departments` + `department-entities` |
| Designations | `designations` (`title`, `job_family`) |
| Grades, employment types, shifts, weekly offs | `grades`, `employment-types`, `shifts` (`break_minutes`), `weekly-offs` (`days_off`) |
| Numbering | `number-series` (`object: employee`, one per company or one for the group) |
| Registrations, banks | `registrations` and `bank-accounts`: by outlet/status/expiry in PEAKHRMS-182; IFSC checked against RBI in 182 |
| Review & go live | `GET /api/setup/review` (blockers/warnings) and `POST /api/setup/go-live` |

## 5. Employee onboarding (agreed order: register entities → onboard → assign)

| Need | API |
|---|---|
| Excel bulk import | `GET /api/employee/import/template.xlsx`, then `POST /api/employee/import` with `dry_run=true` first. It returns counts plus a reason for each rejected row; nothing is saved on a dry run. |
| Single employee, multi-step form | Collect all steps in the UI, then send one `POST /api/employee/add` (person + job + optional login) |
| Assign / change / end assignment | `POST /api/employee/{rid}/assignments`, `PUT .../assignments/{rid}` (from `effective_from`; backdated changes go for approval) and `POST .../assignments/{rid}/end` |

**Backend gap (Aryaman):** an assignment has `location_rid` (site) but no `outlet_rid`. An outlet inside another one (a café inside a hotel) shares its site, so we can't tell which outlet a person works at. Add `outlet_rid` to employment-assignments and to the import (`location_code` → `outlet_code`). This is a small change; it goes with 182 or as its own ticket.

## 6. To fix before the frontend branch is pushed

- `TenantOnboarding.jsx` seed and `PlatformConsole.jsx` contain PAN-like values, registration and FSSAI numbers, bank last-4 digits, and people's names and emails at `@hotelvivek.in`. **If any of these are real, remove them before pushing to the public repo.** Use blanks or `.example` addresses instead.
- The console's `hotel` sample duplicates the HV JSON. Replace it with the JSON's values so there's one source.

## 7. To confirm with Gerald

The third legal entity (the brief says 3 entities and 5 locations; only SLH and HVPL are known) · street addresses · the primary admin's email · the employee number style (per company or group) · the department, designation, grade and shift lists (proposed defaults are in the JSON) · the Tamil Nadu holiday list (PEAKHRMS-184) · the launch date.
