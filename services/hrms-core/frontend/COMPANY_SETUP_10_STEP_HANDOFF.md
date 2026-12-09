# In-app company setup — detailed ten-step GUI and backend handoff

Updated: **2026-12-09** (Asia/Kolkata). Source: **codex/admin-tenant-demo-handoff**, application baseline **606fc31**.

**THIS DOCUMENT COVERS ONLY THE TEN-STEP COMPANY SETUP INSIDE THE TENANT HRMS APPLICATION.**

**THE CURRENT WIZARD IS FRONTEND ONLY. Forms, imports, progress, review and Go live operate on local preview data. They do not save company records through APIs, send real invitations, write server audit history or perform backend activation. Backend API integration remains the receiving developer’s work.**

The API references below are integration candidates from existing project handoffs. **Verify the target backend’s current OpenAPI, data dictionary, methods, required fields and permissions before implementing requests. No live backend contract verification or backend change was performed for this document.**

## Open the in-app wizard

Frontend package: **services/hrms-core/frontend**. Development port: **5173**.

```powershell
npm --prefix services/hrms-core/frontend install
npm --prefix services/hrms-core/frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://127.0.0.1:5173/`. For the Hotel Vivek sample, choose the HR Manager role preview and open **Company setup**. This is a role preview, not real authentication. An already selected tenant uses its own branding/local setup context.

Primary implementation: [src/TenantOnboarding.jsx](src/TenantOnboarding.jsx). The wizard changes React step state; there is no separate implemented `/company-setup` browser route for each step.

## Shared GUI and behavior

| Control / area | What the GUI does now | Backend integration needed |
| --- | --- | --- |
| Tenant header | Displays selected tenant name, code and logo. | Resolve tenant and permissions from authenticated deployment context, not editable display data. |
| Left step rail | Opens any selected step and shows local completion ticks/progress. | Hydrate server records and decide whether navigation should require successful saves. |
| Back | Opens the preceding step; disabled on Step 1. | Preserve any pending form/save state appropriately. |
| Save & continue | Opens the next step. It does not submit an API request or validate every record on that step. | Await the agreed save operation, disable duplicate submissions and keep the screen open if it fails. |
| Review complete | Step 10 header action displays a toast; it is not backend go-live. | Keep distinct from the actual activation action. |
| Save & exit | Calls the parent exit handler. It is not a backend draft-save endpoint. | Agree explicit draft persistence/resume semantics. |
| Masters | Opens the outlet-category drawer. | Load allowed masters and wire supported customisations without changing unrelated tenants. |
| Add/Edit modal | Collects form values, applies local updates and closes on success. Required fields use browser form validation; local errors keep the modal open. | Current callbacks are synchronous. An adapter must await requests before closing; map field/server errors and retain input on failure. |
| Company switcher | Filters company-owned records by local selected entity ID. | Map selection to the correct returned legal-entity RID and enforce server scope. |
| Saved status / Draft label | Describes preview state. The header Draft pill is static in the current component. | Do not treat these labels as server persistence or activation evidence; bind to authoritative status. |

**The sidebar completion indicator and Step 10 checklist use different local checks. The server must become the authority in connected mode.**

### Local state and refresh

- `createTenantSetup(group)` starts a tenant setup from the supplied company identity records, with other collections empty and a local primary-admin row. The row is not a real user account.
- New-tenant company setup lives in React state and resets on refresh; it is not saved by a backend.
- The Hotel Vivek sample separately uses `loadHotelSetup()` and `localStorage` key `peak-tenant-onboarding-v3`. It contains demo data and local edits.
- Local UUIDs, numeric IDs, names and codes are not backend RIDs. Keep explicit mappings when connecting records.

## Step 1 — Legal entities

**Component:** `StepEntities`. **State:** `data.entities`; nested `signatories`.

### GUI workflow

1. With no company records, click **Add legal entity**.
2. Choose a parent or keep **Directly under group**.
3. Enter company details and save. The new company becomes selected.
4. Select a company in the list/tree to view its details and signatories.
5. Use **Edit details**, **Add signatory**, or contextual **Add company below** as needed.
6. **Import CSV** can add several companies; it resolves parent company codes before saving the combined local structure.

### Company fields

| GUI field | Frontend key | Current behavior |
| --- | --- | --- |
| Parent company | `parentEntityId` | Selects another company or an empty root. The current record and descendants are excluded from parent choices. |
| Registered name | `name` | Required. |
| Short name | `short` | Required in the form; used in selectors/display. |
| Entity code | `code` | Required, uppercased, duplicate-checked on add, read-only on edit. |
| Registered state | `state` | Current options are Tamil Nadu, Karnataka and Kerala; these are not API state RIDs. |
| PAN | `pan` | Required in the form. Full PAN is displayed in the current company detail view; consistent masking is pending. |
| Registered address | `address` | Optional text field. |
| Status | `status` | New records start Active; this form does not supply a full backend lifecycle contract. |

### Signatory fields and actions

- **Full name** (`name`) and **Designation** (`designation`) are required.
- **Authorised from** (`from`) and **Authorised until** (`to`) are optional dates; the generic modal rejects an end date before the start date.
- **Remove** deletes the selected signatory from the local array. It does not delete a server record.
- These authorisation dates are not the separate `effective_from` / `change_reason` edit/audit fields.

### CSV and validation

Company CSV requires `name`, `code`, `pan`; optional fields include `short`, `state`, `address`, `parent_company_code`. A missing short name falls back to the registered name. Invalid hierarchy, repeated codes or unresolved parents reject the import. Parent rows may appear later in the same file.

### Backend handoff

Candidate resources: `/api/setup/legal-entities`, `/api/setup/entity-signatories`.

- Map `name` to the backend’s registered-name field, state text to a real state reference, and `parentEntityId` to `parent_legal_entity_rid` using returned RIDs.
- Confirm the backend’s legal-entity levels, grouping/employer semantics, constitution and any additional required fields. The visual root is not proof that a persisted GROUP node exists.
- Resolve parents before children or use the backend’s approved bulk-reference contract.
- Signatories must become separate server records with returned identity/date fields.
- Connect approved deactivate/end/history behavior; do not turn local Remove into an assumed DELETE call.

## Step 2 — Outlets

**Component:** `StepOutlets`. **State:** `data.outlets`.

### GUI workflow and fields

Select a company, then click **Add outlet**. The tree can also **Add outlet below** or **Add child outlet** under an existing outlet.

| GUI field | Frontend key | Current behavior |
| --- | --- | --- |
| Outlet name | `name` | Required. |
| Code | `code` | Required, uppercased, unique within its owning company, read-only on edit. |
| Category | `category` | Active category names from the Masters drawer. |
| Parent outlet | `parentOutletId` | Empty means directly under company; only outlets of the same company are offered. |
| City | `city` | Required. |
| Attendance radius (m) | `radius` | Numeric field, nonnegative browser minimum, defaults to 150. |
| Owning company | `entity` | Assigned from the selected company/context; retained when nesting. |

Actions: **Template**, **Import**, **Add outlet**, row **Edit**, **Add child outlet**, **Deactivate/Activate**. Status changes are local. Template columns are `name,code,category,city,parent_outlet_code`. The preview processes CSV, even where the generic file picker offers spreadsheet extensions.

The path is calculated from IDs, so renaming a parent keeps children attached. Cycles, missing/ambiguous parents and cross-company outlet parenting are rejected by shared hierarchy checks. Changing outlet count resets the holiday coverage flag.

### Backend handoff

Candidate resources: `/api/setup/outlets`, `/api/setup/master-items`.

Map `entity` to the owning legal entity RID, category display text to a verified master reference and `parentOutletId` to `parent_outlet_rid`. Confirm required address, physical-site and geofence fields: city/radius alone may not satisfy the backend contract. Use the backend’s site-creation rules rather than inventing a separate duplicate site. Persist deactivate/reactivate actions through the approved API.

## Step 3 — Registrations

**Component:** `StepRegistrations`. **State:** `data.registrations`, filtered by selected company.

### GUI fields

| GUI field | Frontend key | Options / behavior |
| --- | --- | --- |
| Registration type | `type` | PF (EPFO), ESI, GST, Professional tax, Labour welfare fund, Shops and Establishments, FSSAI, CLRA. |
| Applies to | `scope` | Whole company, Tamil Nadu, or an outlet name under the selected company. |
| Registration number | `number` | Required. |
| Status | `status` | Active, Applied, Exempt. |
| Expires on | `expires` | Optional date; blank values can be represented as a display dash. |

Actions: **Template**, **Import**, **Add registration**, row **Edit** and **Remove**. Import requires `type,scope,number`; template additionally offers `entity_code,status,issued_on,expires_on`. Current import assigns the selected company; do not assume `entity_code` overrides it. The sample renewal alert/Assign owner action is a preview, not a real reminder/assignment service.

### Backend handoff

Candidate resource: `/api/setup/statutory-registrations`.

Map registration types, statuses, scopes, state and outlet references to accepted backend values/RIDs. Convert display dates/dashes to typed API values. Implement real renewal ownership/reminders only through their agreed contract. Local Remove requires the backend’s approved deactivation/end operation. The preview’s requirement for four registration types per company is not a statement of universal statutory applicability.

## Step 4 — Bank accounts

**Component:** `StepBanks`. **State:** `data.banks`, filtered by selected company.

### GUI workflow and fields

Click **Add account** or the **Add salary account** warning action.

| GUI field | Frontend key | Validation / behavior |
| --- | --- | --- |
| IFSC | `ifsc` | Required; uppercased; checked using an 11-character IFSC pattern. |
| Bank | `bank` | Required text. The current form does not perform a live IFSC lookup. |
| Branch | `branch` | Required text. |
| Account number | `account` | Required password-type input. |
| Confirm account number | `confirm` | Required; must match account number. |
| Used for | `usage` | Salary, Statutory payments, Reimbursements. |

Saved rows show bank/branch, IFSC, masked account representation, usage and status. **Deactivate/Activate** changes local status. No bank-account edit modal is implemented in this step; the current workflow is add plus status change.

**Important integration gap:** save retains only `last4 = account.slice(-4)`. The full account number and confirmation are discarded. It is impossible to reconstruct a valid backend account from the saved/exported `last4` alone.

### Backend handoff

Candidate resource: `/api/setup/bank-accounts`.

Connect the save while the full account value is still present in the modal, using the backend’s secure field/storage contract. Confirmation is for frontend validation, not an assumed persisted field. Keep returned masked/last-four display data and RID; do not submit a masked placeholder as a replacement account number. The UI requires an active Salary account for every company in its local review. Confirm the actual server rule.

## Step 5 — Organisation

**Component:** `StepOrganisation`. Tabs: Departments, Designations, Grades and Employment types.

| Tab | Fields | GUI actions / local data |
| --- | --- | --- |
| Departments | Required Department name (`name`), Department code (`code`), Default cost centre (`cost`). | Add department, CSV Import and Turn off/Turn on. New records are active and assigned all current company codes in `entities`; cost is text, not a cost-centre RID. |
| Designations | Required Designation (`name`) and Code (`code`); Usual department (`department`) and Grade (`grade`) selectors. | Add designation, CSV Import and Edit. Code is read-only in the edit helper. Department selection stores a display name. |
| Grades | Required Code (`code`) and Grade name (`name`). | Add grade and Edit grade; edit retains the code. The preview does not capture a full numeric pay-band schema despite the card’s title. |
| Employment types | Required Employment type (`name`). | Add type and Configure. Stored as strings in `employmentTypes`; Configure renames the selected value. |

Department/designation import requires `name,code`. Shared add validation duplicate-checks supported coded collections. In the current UI there is no full cost-centre management screen or explicit company-assignment editor for each department.

### Backend handoff

Candidate resources: `/api/setup/departments`, `/api/setup/department-entities`, `/api/setup/designations`, `/api/setup/cost-centres`, `/api/hr/grades`, `/api/hr/employment-types`.

Resolve department/grade/cost-centre references and persist company associations separately where the backend requires it. Convert string employment types to returned records/RIDs. Confirm whether role/designation/grade fields require extra forms. Do not equate a UI department name, code array or cost label with an authenticated reference. Use supported effective-date/reason/history operations for versioned edits.

## Step 6 — Numbering

**Component:** `StepNumbering`. **State:** `data.numbering`.

### GUI workflow

- Choose per-company or group-level numbering using `mode`.
- Edit the displayed series’ **Prefix**, **Digits** and **Next** values. Per-company series identify their company using `entity`; group mode uses `groupSeries`.
- Digit width is constrained to 3–8; next sequence is at least 1. A formatted next-code preview is displayed.
- **Keep codes from the import file when provided** controls `keepImported`.
- **Save series** displays a toast. Input changes already update local state; the button does not call a backend save endpoint.

### Backend handoff

Candidate resource: `/api/setup/number-series`.

Map series ownership/format fields to the real contract. Number allocation must be server-authoritative and handle concurrency/duplicates, rather than rely on a browser counter. Agree how explicit imported numbers advance/reserve a series. The sidebar’s current completion formula uses `numbering.series`, whereas Step 10 also understands group mode; replace this inconsistency with authoritative completion data when integrating.

## Step 7 — Time setup

**Component:** `StepTime`. Tabs: Holidays, Shifts and Weekly offs.

| Tab / action | Fields and actual GUI behavior |
| --- | --- |
| Add holiday | Required Date (`date`) and Holiday name (`name`), plus Holiday type (`type`: National, Paid, Optional). Display dates are formatted locally. Remove deletes from the local array. |
| Apply to all outlets | Sets a single boolean `holidayCoverage = true`; enabled only when outlets and holidays exist. It does not create per-outlet calendar assignment records. |
| Copy last year | Despite the label, the preview copies the currently loaded holiday rows one year forward and skips matching name/date duplicates. It does not fetch a prior-year calendar from an API. |
| Add/Edit shift | Required Shift name (`name`), Code (`code`, immutable on edit), Start/End (`start`, `end`); free-text Break (`break`, default 30 min) and Used by (`scope`, e.g. All/Hotels/Restaurants). CSV import requires `name,code,start,end`. |
| Add/Edit weekly off | Code (`code`), Pattern (`name`) and Used by (`scope`). Pattern/scope are descriptive strings, not a fully structured weekly roster. |

The preview may mix formatted holiday dates and ISO dates; normalize explicitly before submitting. Overnight shift validity, work duration, breaks and weekly-off rules need backend validation.

### Backend handoff

Candidate resources: `/api/setup/holiday-calendars`, `/api/hr/shifts`, `/api/hr/weekly-offs`.

Capture/load actual calendars and their required company/outlet assignment records. Replace the coverage boolean with real server assignment status. Translate text times/breaks/scopes into accepted types/RIDs and confirm how overnight shifts and copied calendars are represented.

## Step 8 — Users & roles

**Component:** `StepUsers`. **State:** `data.users`.

### GUI workflow and fields

Click **Invite admin** to open the **Invite admin user** modal. Its submit button says **Send invite**, but currently prepares a local row only.

| GUI field | Frontend key | Behavior |
| --- | --- | --- |
| Full name | `name` | Required. |
| Work email | `email` | Required email input; duplicate email is checked case-insensitively for new invitations. |
| Role | `role` | Outlet manager, HR admin, Payroll admin, Master admin. These are preview labels, not API permission claims. |
| Can see | `scope` | Whole group, a company short name, or an outlet name. |

A new row has `status: Invited` and `linked: Not linked yet`. **Resend** only displays a toast. **Manage** edits a row’s name/email/role/scope locally. The edit scope choices are currently narrower than the invite choices; confirm company/outlet scope requirements during integration. No full permission-matrix or employee-account linking implementation is present in this screen.

### Backend handoff

Candidate resources: `/api/users`, `/api/setup/role-permissions`; confirm the approved invitation/account-linking operations separately.

Create users/send invitations only through the agreed backend/authentication contract. Load role choices and allowed scopes from server permissions; retain user RIDs and invitation status. Resolve scopes by IDs, not display names. Do not display Invited/resent as a real delivery result until the server confirms it. Verify exceptions for user resources that are not versioned like setup catalogue records.

## Step 9 — Employees

**Component:** `StepEmployees`. Shared code: [src/SingleEmployeeDialog.jsx](src/SingleEmployeeDialog.jsx), [src/employeeOnboarding.js](src/employeeOnboarding.js), [src/tenantImport.js](src/tenantImport.js).

### Option A — Add one employee

Click **Add employee**. Fields:

| Required fields | Optional fields |
| --- | --- |
| First name, Legal entity, Outlet, Department, Designation, Joining date | Last name, Email, Phone, Monthly gross, Employee number |

Changing company resets the outlet selector. Only that company’s active outlets are offered. Add is disabled when required outlet/department/designation masters are absent. Blank employee number uses the configured local numbering series. A successful local save appends a row to **Employees added** and makes it available to the corresponding local directory.

### Option B — Import CSV

1. **Download template** creates the local CSV template.
2. **Choose employee file** reads CSV locally; Excel files must be exported to CSV first.
3. The preview reports total, ready and error rows. It validates configured company/outlet/department/designation references, names, email/phone/date formats and nonnegative monthly gross.
4. **Error report** downloads current issues. **Edit row** opens the source row and revalidates the file on save.
5. **Import N ready rows** is enabled only when ready rows exist and no error rows remain. The shared helper revalidates at save time, assigns/checks employee numbers and appends records.
6. Existing employee/source identities are skipped locally; explicit number collisions cannot overwrite existing people. This is frontend duplicate handling, not a server idempotency guarantee.

Supported preview columns include:

```text
employee_number,first_name,last_name,date_of_birth,phone,email,date_of_joining,
legal_entity_code,location_code,department_code,designation_code,grade_code,
employment_type_code,shift_code,weekly_off_code,reports_to,monthly_gross
```

Required CSV columns include `first_name,legal_entity_code,location_code,department_code,designation_code`. Joining date is required by the individual form but optional in the current CSV validator. Preserve this distinction when reviewing validation gaps.

State lives in `employeeImport`: file/check counts, issues, source/ready records and `importedRecords`. The setup export includes its summary and imported records, not every temporary correction buffer.

### Backend handoff

Candidate operations: `GET /api/employee/import/template.xlsx`, `POST /api/employee/import` with a dry run before commit, and the current individual `/api/employee` creation contract.

Use the server’s actual import template/column mapping and error report. Map codes to RIDs and reconcile field names such as frontend `date_of_joining` versus backend `joining_date`, and `reports_to` versus `reports_to_employee_number`. Do not post the preview CSV model without an adapter.

The present individual form does not capture PAN, Aadhaar, UAN, ESIC or salary account. Accepting an extra CSV column is not proof that it is validated or API-integrated. Align these fields and sensitive-data masking with the backend completeness ticket; this UI does not claim that work complete.

## Step 10 — Review & go live

**Component:** `StepReview`. State: `goLiveDate`, `live`, all setup collections and generated review checks.

### What the operator sees

- A searchable/expandable company/outlet hierarchy and record totals.
- Checklist rows with Ready or Blocked status.
- **Fix now** opens the step responsible for a failed check.
- **Download setup JSON** exports the local setup before or after preview go-live.
- **Go-live date** input and **Go live** button.

### Exact current local checklist

| Check | Current pass rule |
| --- | --- |
| Company/outlet hierarchy | No hierarchy issues. |
| Legal entities | At least one entity; every entity has PAN, registered state and a signatory. |
| Registrations | Every entity has PF (EPFO), ESI, GST and Professional tax rows; Exempt can be recorded. |
| Bank accounts | Every entity has an active Salary account. |
| Outlets | At least one outlet; every outlet has company and category. |
| Holidays and shifts | Coverage flag true, with at least one holiday, shift and weekly-off pattern. |
| Users and roles | At least one active Master admin row. |
| Organisation | At least one department and designation. |
| Numbering | Group mode has a usable prefix/next value, or company series exist with prefix/next values greater than zero. |
| Employees added | Imported/added employee count is greater than zero. |

The Go live button is disabled while checks fail, the date is empty, or local `live` is already true. Clicking it sets `live: true` and shows a success toast. The header **Review complete** action is just a toast, not activation.

**These local checks are not backend statutory requirements. Server warnings/blockers and scope rules must replace them in connected mode. UI statements about activation, invitations, payments or audit logging are not evidence that those services ran.**

### JSON export

Implementation: [src/tenantSetupExport.js](src/tenantSetupExport.js).

```json
{
  "format": "peak-hrms.setup-preview",
  "schemaVersion": 1,
  "exportedAt": "<ISO timestamp>",
  "mode": "frontend-mock",
  "backendConnected": false,
  "group": {},
  "companySetup": {},
  "review": {}
}
```

The empty objects indicate sections, not a complete example payload. `companySetup` contains entities/outlets, registrations, banks, organisation, numbering, time, users, categories, employee summary/records, `previewStatus` and `goLiveDate`. `review` contains ready/blocker counts and the local checks. Filename: `<group-code>-company-setup-mock-YYYY-MM-DD.json`.

**This export is a frontend handoff snapshot, not an API request or database seed. Do not send it directly to an API without schema validation and field/reference mapping.**

### Backend handoff

Candidate operations: `GET /api/setup/review`, `/api/setup/review/runs`, `/api/setup/go-live`; verify exact methods, request fields and permissions against the target backend.

Load the server’s structure/checklist, show server warnings/blockers, trigger the approved go-live action and only show successful activation after its response. Persist any server review/run/decision IDs so the operator can reopen the decision. Server effective-date/approval logic must govern later changes.

## Masters drawer used by the wizard

Source: `MastersDrawer` in [src/TenantOnboarding.jsx](src/TenantOnboarding.jsx).

The top-level **Masters** button opens **Outlet categories**. It lists platform/default and custom categories. **Add category** captures required name/code, uppercases the code, duplicate-checks it and starts it Active. **Import** accepts local CSV requiring name/code. **Turn off/Turn on** changes local availability for outlet selectors; Close returns to the current step.

Candidate backend reference: `/api/setup/master-items` and supported customise/reset operations. Confirm the actual master type/code/RID and editable-platform-item rules. The UI drawer is not a comprehensive master-data administration service.

## Cross-step integration contract and known gaps

### Save strategy

The current wizard contains no shared API client. Agree one supported strategy before implementing:

- **Per-resource saving:** map each step’s records to its approved endpoints, save parents first, retain returned RIDs and hydrate saved state.
- **Aggregate wizard submission:** an earlier project backend/Postman demo exposed `POST /api/setup/wizard/submit?dry_run=true` followed by `dry_run=false`. This is not called by the UI, and its current availability/body was not verified here. If the target backend supports it, build an explicit adapter to that contract.

Do not perform both strategies for the same records and duplicate writes. The mock JSON is not automatically the aggregate endpoint’s accepted body.

### Identity and hierarchy

Map frontend `parentEntityId` → backend `parent_legal_entity_rid`; `parentOutletId` → `parent_outlet_rid`; outlet `entity` → its legal-entity RID. Resolve codes/names into server references. The shared [src/tenantHierarchy.js](src/tenantHierarchy.js) and [src/HierarchyTree.jsx](src/HierarchyTree.jsx) retain local stable IDs and check cycles/orphans/cross-company outlet nesting, but server validation and authorization remain necessary.

### Changes, history, errors and sensitive values

- Add `effective_from` and `change_reason` to supported versioned edit flows; authorisation dates on signatories do not substitute for these fields.
- A relevant HTTP 202 response must display pending approval without presenting the changed value as already approved.
- Add record history where supported and use deactivate/end operations instead of assuming DELETE is available.
- Preserve API status/error details: 401 sign-in recovery, 403 permission/scope denial, 404 unavailable/out-of-scope record, 409 conflict/blocker and 422 validation errors.
- Consistent PAN/Aadhaar/bank masking, full accepted employee columns, effective-date/reason forms and history/approval UI remain completeness work, with Priyanka review/evidence still required.
- Do not infer production roles/permissions from the sample role picker or display labels. Use the authenticated API’s permissions and tenant scope.

## Source map for implementation

Paths are relative to `services/hrms-core/frontend`.

| File | Responsibility |
| --- | --- |
| [src/TenantOnboarding.jsx](src/TenantOnboarding.jsx) | All ten step components, common modals/imports, progress, masters, local review/activation and data bootstrap/persistence. |
| [src/onboarding.css](src/onboarding.css) | Wizard styles and layout. |
| [src/tenantHierarchy.js](src/tenantHierarchy.js) | Parent normalization, paths, choices and validation. |
| [src/HierarchyTree.jsx](src/HierarchyTree.jsx) | Searchable/expandable typed structure and contextual add actions. |
| [src/SingleEmployeeDialog.jsx](src/SingleEmployeeDialog.jsx) | Individual entry fields and company/outlet dependencies. |
| [src/employeeOnboarding.js](src/employeeOnboarding.js) | Shared local employee validation/addition and reserved-number checking. |
| [src/tenantImport.js](src/tenantImport.js) | CSV parsing, issues, duplicate handling and code assignment. |
| [src/tenantSetupExport.js](src/tenantSetupExport.js) | Mock snapshot and browser download. |
| [src/tenantWorkspaceModel.js](src/tenantWorkspaceModel.js) | Local numbering and workspace record helpers. |
| [src/GroupWorkspace.jsx](src/GroupWorkspace.jsx) | Parent ownership/use of a selected tenant’s local setup/employee records. |
| [src/App.jsx](src/App.jsx) | Hotel Vivek sample integration and tenant app entry. |

## Backend teammate acceptance checklist

1. Confirm every form’s required/missing fields against the actual backend contract, including address/site, constitution, account details and employee identifiers.
2. Agree per-resource versus aggregate saving and map all local references to returned RIDs.
3. Reload saved data from the server after refresh/re-login; preserve company/tenant isolation and authorized scope.
4. Verify asynchronous save/error handling and prevent double submissions; do not close a modal before a failed request is resolved.
5. Verify legal entity/outlet parent order, inactive masters, numbering conflicts and CSV correction/dry-run behavior.
6. Wire real invitation delivery/account linking separately from row status labels.
7. Replace local review/activation with the server decision and its blockers/warnings.
8. Complete required effective-date, reason, pending approval, history and sensitive-field handling; obtain the requested business review/evidence.

## Documentation verification and boundaries

Prepared from the current forms, handlers, imports, numbering, employee helper, hierarchy and review/export code. Field tables describe actual frontend capture, not claimed API payloads. API paths are references to verify on the receiving backend branch/environment.

**Documentation-only revision on 2026-12-09. No application behavior, backend, API schema, database, infrastructure or QA/main changes. No tests/build/server/live API verification was run for this documentation task. No commit, push, PR update or merge was performed.**
