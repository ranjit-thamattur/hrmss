# Company setup: screens (Niraj) ↔ backend (Aryaman)

Updated 9-Dec-2026: decision 0009 (4-Dec) and Niraj's ten-step handoff (9-Dec). Scope: **company setup and employee onboarding only.**
Sign-in, users, roles and the first-admin invite are Cognito's and Renjith's: not in this API's contract for the screens.

## 1. Who does what

| Part | Owner | Notes |
|---|---|---|
| Peak admin portal (tenants, Publish, Send invite, KPIs) | Niraj (screens), Renjith (S3 pre-signed URL, hosting) | Publish uploads the group JSON to Peak's S3. No client API involved. |
| Client deployment (CDK: server, database, tables, Cognito pool), master data YAML in the tenant's S3 | Renjith | The config file becomes `client.yaml`; masters load at start-up. |
| First admin invite, sign-in page, password change, roles and permissions | Cognito (Renjith, Aayush) | The screens get a JWT from Cognito and send it as `Authorization: Bearer <token>`. |
| **Company setup wizard → database** | **Aryaman** | One request at the last step: below. |
| Employee onboarding: CSV import and single-employee form | Aryaman (API), Niraj (screens) | §5 |

## 2. The one call the company-setup screens make

The screens keep every step in the browser (state / localStorage). Only the last step calls the server:

```
POST /api/setup/wizard/submit?dry_run=true     "Check": every rule runs; nothing is saved
POST /api/setup/wizard/submit?dry_run=false    "Submit": saves ALL of it in one transaction, or nothing (422 + the problems).
                                               Saving again adds what is new and updates what changed (new version from today).
GET  /api/setup/wizard                         "Load": the saved setup in the wizard's own keys (PAN/bank masked: last 4 only)
```

Body: the wizard JSON, format `peak-hrms.setup-preview`, `schemaVersion: 1` (example: `postman/samples/demo-company-setup.json`).
Response: `saved`, `message`, `created` (counts), `errors` (`step`, `item`, `message`: show each on its step),
`left_for_client` (blank PAN, registrations, bank accounts: never invented) and `review` (`can_go_live`, blockers, warnings).

The per-record endpoints (`POST /api/setup/legal-entities` and so on) remain for edits after go-live and for imports.

## 3. N-layer structure (4-Dec: "any entity can have children, any depth")

Two trees, each with one parent field and no depth limit (loops are refused):

| Tree | Parent field | In the wizard JSON | Example |
|---|---|---|---|
| Legal entities (have PAN, employ people) | `parent_legal_entity_rid` | `entities[].parent` = id or code of another entity | Taj Group → Taj Hotels Pvt Ltd → Taj Ernakulam Pvt Ltd |
| Outlets (operating units of one entity) | `parent_outlet_rid` | `outlets[].parent` = id or code of another outlet | Taj Ernakulam hotel → café → mini café → pool kiosk |

- **Group node:** when the file has more than one top-level entity and `group.name`, a grouping node (`GROUP`, not an employer) is created on top.
- **Levels:** top-level entities are `COMPANY`, children `SUB_ENTITY`; set `level` (`GROUP`, `COMPANY`, `SUB_ENTITY`, `DIVISION`) to override, and `isEmployer: false` for a node that only groups others.
- **Sites (premises):** `companySetup.sites[]` (`code`, `name`, `address`, `city`, `pincode`, `state`). An outlet with `site` uses it, and outlets of **different companies** can share one site (Hotel Vivek: Yaal Catering, Desiway and CPU of Suresh Lakshan Hotels sit on Hotel Vivek's premises). With no `site`: a child outlet without its own address shares its parent's site; otherwise a site is made from the outlet's address.
- The console's older `inside: "<outlet name>"` still works (same as `parent`).
- `GET /api/setup/review` → `structure` returns the full tree at any depth; each outlet shows its `site`.

Rule we rely on: **a unit with its own PAN is a legal entity; a unit without one is an outlet** (decision 0008, item 5). Priyanka: please confirm this split is the schema you want.

## 4. Niraj's export → backend (answer to COMPANY_SETUP_10_STEP_HANDOFF, 9-Dec)

**Use the aggregate submit, not per-resource saving.** The console's own export (`createSetupExport`) is accepted as the body as it is;
the backend maps the console's keys itself. Do not also call the per-record endpoints for the same records.

| Step | What the submit does with the console's data | What the screens need to change |
|---|---|---|
| 1 Legal entities | `parentEntityId` → parent (any depth); `address` → registered address; signatories with `from`/`to` become dated records. More than one top-level company → a GROUP node on top. | Optional: `constitution` (Masters code: `PVT_LTD`, `LLP`...). PAN may stay blank (review blocks go-live until it is entered). |
| 2 Outlets | `parentOutletId` → parent; category by name or code; `radius` → attendance radius; `status: "Inactive"` → not created. A site is made from the outlet's address/city, or a child without an address shares its parent's site. | Optional: `address`, `pincode`, and `sites[]` + `site` for premises shared by several companies. |
| Masters drawer | `categories[]` that this deployment does not have are added (master type outlet_category). | – |
| 3 Registrations | PF (EPFO)→PF, ESI, GST, Professional tax→PT, LWF, Shops and Establishments→SHOPS, FSSAI, CLRA; `Applied`/`Exempt` need no number; PT/LWF take the company's state. | Outlet-level scope and `expires` are listed for later (PEAKHRMS-182). An `Active` row without a number is listed for the client. |
| 4 Bank accounts | Saved when the row carries the **full** number in `account` (IFSC upper-cased; Salary→salary, Statutory payments→statutory, Reimbursements→other). Rows with only `last4` are listed for the client. | **Keep the full number in memory until the final submit and send it as `account`**; never store it in localStorage or the export file. |
| 5 Organisation | departments (+ company links from `entities` codes), designations, grades, employment types (strings → codes PERM, PROB, CON, TRN). `cost` is not used yet (cost centres: PEAKHRMS-188). | – |
| 6 Numbering | per-company `series` or `mode: "group"`. Numbers are allocated by the server. | – |
| 7 Time | holidays (any date format the console uses) → one calendar per year; applied to every site when `holidayCoverage` is true. Shifts (`break: "30 min"` → 30). Weekly offs: `days`, or the weekday named in the pattern ("Every Sunday"); a pattern without a weekday is listed for later. | For rotational offs, send `days`. |
| 8 Users & roles | Ignored: Cognito (decision 0009). | Remove from the submit, or leave it: it is skipped. |
| 9 Employees | `employeeImport.importedRecords` go through the employee import rules (one person saved whole or not at all). `location_code` holding an outlet code → the job is placed at that outlet; `date_of_joining` → joining date; `reports_to` → manager's employee number. Each rejected record comes back as an error naming the record. | `employee_number` and `monthly_gross` are not saved by setup (numbers from the series; pay with payroll). |
| 10 Review & go live | The response's `review` is the server's checklist (use it instead of the local one). Go-live is a separate call after a successful submit: `POST /api/setup/go-live {go_live_date}`. | "Fix now" can use each error's `step`. |

Error `step` values → console steps: Legal entities, Masters, Sites, Outlets → 1-2 · Registrations → 3 · Bank accounts → 4 ·
Departments, Designations, Grades, Employment types → 5 · Numbering → 6 · Holidays, Shifts, Weekly offs → 7 · Employees → 9.

Before the frontend branch is merged: the console's Hotel Vivek seed holds PAN-like values, registration numbers, bank last-4 digits
and people's names. Confirm they are made up, or replace them with blanks / `.example` data: the repo is public.

## 5. Employee onboarding outside the wizard (after go-live)

| Need | API |
|---|---|
| CSV / Excel bulk import | `GET /api/employee/import/template.xlsx`, then `POST /api/employee/import` with `dry_run=true` first. Place each job with **`outlet_code`** (its site follows); `location_code` is still accepted when there is no outlet. |
| One employee | `POST /api/employee/add`; each job takes `outlet_rid` (or `location_rid`) |
| Assign / change / end | `POST /api/employee/{rid}/assignments`, `PUT .../assignments/{rid}`, `POST .../assignments/{rid}/end`. An outlet must belong to the job's legal entity. |

## 6. Postman and local runs

- `postman/Company-Setup.postman_collection.json` + `postman/company-setup-local.postman_environment.json` (synthetic). Runbook: `docs/demo/COMPANY-SETUP-DEMO.md`.
- On a laptop there is no Cognito sign-in page, so create a local admin once: `python -m app.admin local-admin <email>` (laptop only; refused in QA/production).
- Client files (Hotel Vivek JSON, its collection) stay **out of this public repo**.

## 7. Employment types on employees (PEAKHRMS-248, 21-Dec)

- `employment_type_code` takes the Step 5 **code** (PERM, CON, ...). A **name** ("Permanent") is accepted too and turned into its code; `Unspecified`, blank or a missing field means no type.
- Saving again changes or clears the type of an employee who is already saved: the current job gets a new version from today (same day: corrected in place). An unknown code is an error on that employee.
- An employee who joined **before** the setup was first saved (for example, setup saved today, employee joined 1-Oct): while the setup is **not live**, every setup record (companies, sites, outlets, departments and their links, designations, grades, employment types, shifts, weekly offs, number series) now starts on the earliest joining date in that save, so the job can point at them. Only the first version's start date moves; one audit entry lists the records. The answer's `notes` says so. After go-live this never happens: an earlier start needs an approved backdated change.
- PEAKHRMS-249: a date of birth in the future, or before 1900, is refused (wizard, import and `POST /api/setup/persons`).

**Wrong joining date (26-Dec).** A joining date before 1950, or before the person turned 18 (from the date of birth),
is refused on that employee with the reason, in the Step 10 check and on save. Nothing is saved (as for any other
problem), so a typo such as 1920 never moves the setup's start. Once corrected, the setup moves back only to the real
earliest joining date, and the save reply's note says so.

**Minimum age 18 (PEAKHRMS-212, 28-Dec).** A date of birth that makes the person younger than 18 today is refused
everywhere a person is saved: the persons API (Add employee), the Excel import and the wizard. The joining-date check
above also uses 18.
