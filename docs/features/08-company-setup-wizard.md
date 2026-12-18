# 08 Company setup wizard (backend)

Contract: Ranjith's ten-step onboarding wireframes + data model v1.2 (28-Nov, review candidate). Built in phases on the existing
engine, so every step keeps the eleven rules (dating, no overlaps, deactivate-never-delete, audit, scope, masking, Excel import).

| Wizard step | Status | API |
|---|---|---|
| 0 First-run | **Built (PEAKHRMS-181)** | `GET /api/first-run`, `POST /api/first-run/verify`, `POST /api/first-run/admin` |
| 0A Masters | **Built (PEAKHRMS-181)** | `/api/setup/master-items` (+ `/{rid}/customise`, `/{rid}/reset`), states with GST codes |
| 1 Legal entities | **Built (PEAKHRMS-181)**; TAN/CIN/GSTIN encryption in PEAKHRMS-182 | `/api/setup/legal-entities` (+ constitution, incorporation date), `/api/setup/entity-signatories` |
| 2 Outlets | **Built (PEAKHRMS-181)** | `/api/setup/outlets` (site created from the address; parent outlet; attendance radius) |
| 3 Registrations | PEAKHRMS-182 | today: `/api/setup/statutory-registrations` (entity + type + state) |
| 4 Bank accounts | PEAKHRMS-182 (IFSC from RBI's list) | today: `/api/setup/bank-accounts` |
| 5 Departments & designations | PEAKHRMS-182 (+ actual headcount) | today: departments, department-entities, designations, grades, employment types, cost centres |
| 6 Employee numbering | Phase 3 | today: `/api/setup/number-series` |
| 7 Holidays & shifts | PEAKHRMS-184 (holidays by state + outlet override; shifts/weekly offs by outlet + department override) | today: holiday calendars, shifts, weekly offs |
| 8 Users & roles | Phase 3 | today: `/api/users`, role permissions |
| 9 Import employees | Phase 4 (+ PEAKHRMS-183 PF/ESI per employee, PEAKHRMS-188 cost split) | today: `/api/employee/import` (dry run, mapping, multiple jobs) |
| 10 Review & go-live | **Built (PEAKHRMS-181)** | `GET /api/setup/review`, `/api/setup/review/runs`, `/api/setup/go-live` (+ `/cancel`) |

## Step 0 - First-run
- Shown only while the client has no active master admin. `GET /api/first-run` returns only `{needed}`.
- `POST /api/first-run/verify {token}`: the one-time token from the client's Secrets Manager (`SETUP_TOKEN`, injected by infrastructure).
  Returns what screen 2 shows: tenant code and name, industry, country and currency, financial year start, time zone, domain,
  app version, masters pack version and contents (all from `client.yaml` and the release).
- `POST /api/first-run/admin {token, details_confirmed: true, full_name, email, mobile}` creates the first master admin with a
  temporary password (shown once). From then on the token no longer works (409).
- 10 wrong tokens in 15 minutes lock the endpoints for 15 minutes. No token configured = browser first-run off (403); the CLI
  `python -m app.admin create-admin` still works.
- Laptops: `SETUP_TOKEN=local-setup-token` (docker-compose). With the demo data loaded there is already an admin, so first-run says
  `needed: false`; start with `SEED_DEMO=false` under a new project name (`-p <name>`) to see it.

## Step 0A - Masters
- Pack file `services/hrms-core/backend/app/masters/pack_in.yaml`, bundled with the release and loaded at every start-up:
  states with GST state codes, outlet categories, registration types (with owner level ENTITY / ENTITY_STATE / OUTLET),
  role templates, entity constitutions.
- `GET /api/setup/master-items?master_type=outlet_category`. Each row: `source` platform / own, `is_customised`, `pack_version`.
- Platform rows change only with a release. To edit one: `POST /{rid}/customise` (the client owns it; releases stop changing it);
  `POST /{rid}/reset` hands it back. "Turn off" / "Turn on" = deactivate / reactivate. Own rows: create and edit freely.
- Statutory figures (PT slabs, LWF amounts, minimum wages) are deliberately **not** in the pack: they need a verified source and
  a compliance reviewer (v1.2 section 7).

## Step 1 - Legal entities
- **Entity tree, as many levels as the client needs** (e.g. Group > Company > Sub-entity): `parent_legal_entity_rid` ("Under"),
  `entity_level` (a code from Masters: `GROUP`, `COMPANY`, `SUB_ENTITY`, `DIVISION`, or the client's own), `is_employer`.
  - `is_employer: false` = a level that only groups others: no PAN needed, no registrations / bank account / numbering checks,
    and it cannot have outlets or employees. An entity that has outlets or employees cannot be switched to grouping-only (409).
  - Loops are refused. Units below a company are outlets (step 2), which can also nest.
  - **Access follows the tree**: a user scoped to an entity sees everything below it, including entities added later.
  - Review shows the tree: `structure.legal_entities[].entities[]` (children) and `.outlets[]`.
- New fields: `constitution` (a code from Masters, e.g. `PVT_LTD`, `LLP`) and `incorporation_date`.
- Authorised signatories are their own dated records: `/api/setup/entity-signatories` (name, designation, purpose, optional
  person); "From / To" on the screen = `valid_from` / `valid_to`; end one with `POST /{rid}/end`.

## Step 2 - Outlets
- An outlet is an operating unit of **one** legal entity (hotel, restaurant, cafe...) at a **site** (physical premises = location).
- Create with the address (`state_rid`, `city`, `address`, `pincode`) and the site is created for you; or give `location_rid` to put
  the outlet on an existing site - several outlets, even of different companies, can share one site.
- The entity is linked to the site (entity at location) automatically from the outlet's start date.
- `parent_outlet_rid` = "Inside another outlet" (e.g. a cafe inside a hotel); loops are refused.
- `category` must be an active outlet category in Masters. `attendance_radius_m` 1-5000.
- Excel template and import: `GET /api/setup/outlets/template.xlsx`, `POST /api/setup/outlets/import`.

## Employee identifiers and salary account (completeness check H2, H3)
- Persons now hold `uan` (12 digits) and `esic_number` (10 digits) next to `pan` and `aadhaar`; all four are encrypted and masked
  for roles whose permission lists them (HOD and outlet manager by default).
- `/api/hr/employee-bank-accounts`: the account an employee is paid into (holder, bank, IFSC, number encrypted, savings/current).
  Dated, one in force at a time; switch accounts from a date with `PUT` + `effective_from` (history kept).
- Onboarding (`POST /api/employee/add`) takes an optional `salary_account`; the employee import takes `uan`, `esic_number`,
  `bank_account_number`, `bank_ifsc`, `bank_name`, `account_holder_name` (keep account numbers as text in Excel so leading zeros stay).

## Branding (agreed 30-Nov)
- `GET /api/branding` (public, for the sign-in page): display name, tagline, colours, theme, logo URL.
- `PUT /api/setup/branding` and `POST /api/setup/branding/logo` (PNG/JPEG/WebP, max 1 MB; SVG refused) - master admin by default.

## Step 10 - Review and go-live
- `GET /api/setup/review`: the structure tree (tenant -> legal entities -> outlets, nested) and the checklist computed from the
  stored data, with every blocker and warning pointing at its step and record (`issues[].step`, `object_type`, `object_rid`).
- Blockers: no legal entity; entity without PAN or registered state; no outlet; entity without a salary bank account;
  entity without an employee number series. Warnings: entity without outlets; PF/ESI/PT missing (may legitimately not apply -
  never assumed); outlet without this year's holiday calendar; entity without an HR admin; no employees yet.
- `POST /api/setup/review/runs` saves a run (kept as it was; re-run = new run).
- `POST /api/setup/go-live {go_live_date, note}` runs a fresh review and refuses while blockers remain (409 lists them). One active
  go-live per client; `POST /api/setup/go-live/cancel {reason}` to change it. Needs `setup:approve` (master admin by default;
  HR can view). Setup stays editable after go-live. Invites, attendance and leave start as those modules are released.
