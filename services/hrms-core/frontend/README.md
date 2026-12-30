# Peak HRMS tenant frontend

## Test a missed leave request as Riya

1. Start with an active employee covered by an approved leave policy. This walkthrough uses **Riya Demo** as the example. Select **Switch role / sign out → Employee**, choose the employee in **Preview employee**, and continue.
2. Open **Leave → Requests** and check the employee’s existing dates. Choose **Apply for leave** and pick a past working day covered by the policy with no pending or approved request. For example, when testing on **18 Dec 2026**, select **16 Dec 2026** for both dates if available.
3. Enter a **Reason for late application**, for example “I was away and missed filing my request.” Click **Download JSON**. The request appears as **Pending**, with the **Missed leave** label, and reserves the requested days.
4. Switch to **HR Manager** in the same workspace. Open **Leave → Approvals**, find the employee’s **Missed leave** row and click **View**. Read the reason, select **Approved** or **Rejected**, enter a decision note and click **Download JSON**.
5. Switch back to Riya and open **Leave → Requests** to see the decision. **Approved** moves the reserved days to used leave. **Rejected** releases the reservation.

Use a separate request for today or future dates. If Riya already has a pending request for the past day and only needs to correct her reason, use **Requests → View → Edit request** before the first approval decision.

## Attendance and leave checkpoint — 2026-12-18

**Start here for Aryu’s handoff:** [Employee setup, leave approval, version balances and biometric import](ATTENDANCE_LEAVE_HANDOFF.md#acceptance-walkthrough-for-aryu). It includes the fields to check on existing employees, what each role does, expected results, JSON fields and outstanding integration decisions.

From the repository root, run `npm ci --prefix services/hrms-core/frontend`, then `npm --prefix services/hrms-core/frontend run dev`. Open the tenant frontend on port 5173 and select **HR Manager → Attendance → Import attendance**. Use **Single day** for the register date or **Date range** to review several days from one workbook. **Download JSON** saves the reviewed batch in this browser and exports its results.

For leave, HR drafts the policy, the master admin approves it, and an eligible employee can apply against their available balance. Current and future requests follow the policy approval route. To report missed leave, an employee opens **Apply for leave**, selects past dates, explains the late application and submits it to HR. Attendance and leave use tenant-specific browser storage. Device sync, backend persistence and interpretation of ambiguous biometric punches remain pending.

## Frontend fixes for PEAKHRMS-257 to 260

Use the existing tenant workspace. A Master admin can check company setup. Use the HR Manager role for attendance and leave. The setup screens can use the configured API. Attendance imports and opening balances still save in the current browser and download JSON.

| Ticket | How to retest | Expected result |
| --- | --- | --- |
| 257 | Go to **Company setup → Step 9 → Add employee**. Try DOB `2015-01-01` with joining date `1920-05-01`. Then try DOB `2004-02-29` with joining date `2022-02-28`, followed by `2022-03-01`. Repeat in **Edit details** and CSV. | The first pair shows the under-18 and pre-1950 errors. The second start is one day too early. The third passes. Changing either date checks the pair again. Invalid CSV rows stay out of the ready list. |
| 258 | In **Step 7 → Holiday calendar** add 26 Jan 2027 twice. Try the same day under a different name and re-import an identical Excel file. For a previously saved calendar with repeated dates, open **Step 10 → Holidays and shifts**. | Manual duplicates are refused. Excel skips identical rows and blocks conflicting names or types before adding anything. Copy last year fills only missing dates and skips impossible leap dates. All repeated dates appear together in Steps 7 and 10. Follow **Fix now**, remove the extra entries and check again. |
| 259 | In **Attendance → Import attendance**, compare an L for a current employee with an L for a colleague whose last working day is the import date. Also try a range spanning that date. | **HR review** lists blocked L records separately, including those beyond the first 100 preview rows. Correct the source or exit record and upload again, or choose to skip blocked rows. The confirmed L can be imported. An L never updates the employee's job. |
| 260 | Open **Leave → Balances → Record opening carry**. Select an employee covered by an approved, effective policy with carry-forward enabled. Enter days within the cap and a reason. Choose **Download JSON**, refresh and try to record it again. | The dialog stays open for invalid input. The first valid save creates one adjustment. A second entry for the same employee, shared quota and leave year is blocked. The policy's expiry still determines whether the carry adds to the available balance. Without an eligible type, saving is disabled. |

### Labels and fixes to check in the demo

| Screen or label | What HR or the employee sees |
| --- | --- |
| **Import attendance → Single day / Date range** | HR chooses the period and uploads one workbook. The preview shows each employee and date. A date mismatch lists the workbook dates. An unreadable workbook has its own error. |
| **Use new values for …** | When saved punches differ, HR chooses which employee/date corrections to accept. An identical repeat upload skips the existing records. |
| **View exceptions** | Opens the list of saved attendance records needing review, such as attendance during approved leave. Errors in the uploaded file appear in the import preview. |
| **Sync today’s attendance** | Displays a message that device integration is pending. HR can use Excel import today. |
| **Apply for my leave / Apply on behalf of an employee** | The first action uses the HR manager’s linked employee record and balance. The second lets HR select an employee in scope. Employee self-service uses the assigned policy in the background. HR resolves overlapping policies. |
| **Leave type** | The available choices follow the employee and applicable policy, including when HR applies for themself or for someone else. |
| **sub-entity / sub-outlet** | Nested entries show their parent’s name so users can identify the correct company or outlet. |

### Biometric codes and HR review

In **HR Manager → Attendance → Import attendance**, choose **Single day** or **Date range**. The same rules apply to each dated IN/OUT pair across the report sheets. These are the six meanings Gerald confirmed for the Hotel Vivek export.

| Mark | Attendance register | What HR should check |
|---|---|---|
| A | Non-working day | The export does not distinguish absence, a weekly off or a holiday. |
| L | Employment ended | Requires a recorded leaving date on or before this day. Otherwise HR must review the blocked row. The import leaves the employee profile unchanged. |
| H | Half day | Any actual punch is kept. No standard shift length is assumed. |
| N | Not yet employed | If a joining date is recorded, this day must precede it. |
| J | Present | The employee worked before biometric registration. Review with HR. |
| X | Present | The employee was present but a biometric record is missing. Review with HR. |

**Reading the preview**

1. The importer accepts one code in either cell or the same code twice, ignoring case and surrounding spaces. Blank pairs create no row. A normal increasing time pair still records elapsed hours.
2. **J and X** can be saved for HR review. An unverified L is blocked. H, J and X can preserve a single recorded time. For example, `X / 04:37` keeps the OUT time only. All marked rows have blank elapsed hours. J and X count as people present in the daily view. They do not assign full-day pay or working-day credit.
3. **Blocked rows** include a punch beside A, L or N, a joining-date conflict, different marks in the same pair, unknown marks, ordinary incomplete punches, duplicate employee/date records or an unknown employee. Inactive employees are blocked except for an L supported by a leaving date. Fix the source and re-upload, or explicitly skip blocked rows when valid rows exist. The preview shows the first 100 rows and validates the entire selection.
4. Use **Download JSON** to save locally. For J and X, select the date in the register and open **View exceptions → Review**. Check the actual record, enter a reason and save to confirm it or correct it. The HR decision clears that code alert. A separate conflict such as approved leave can remain.
5. On reimport, HR must approve a change from J to X even though both map to Present. The original mark remains in correction history. A matching reimport skips the row.

**Pending with Gerald.** A time-only overnight pair such as `23:20 / 08:02` stays blocked until Gerald confirms how the export identifies the checkout date and which day owns the shift. The importer never assumes the following day. The older six-column format still supports explicit dates on both timestamps.

## Current combined working copy — 2026-12-14

Branch: **codex/attendance-leave-frontend**. Existing commits were fast-forwarded from **1982bf4** to Aryu's **44cdd0ef14225ee412f36447251fa42767a18e13**, from `origin/feature/PEAKHRMS-230-setup-load-and-save-again` (seven commits, including base `504e500`). The local Attendance & Leave drafts were backed up, stashed and restored without conflicts. No new project commit, push, QA/main change or deployment was made in this integration task. The 11-Dec delivery sections below describe the earlier published setup-only snapshot, not the current combined working tree.

### What is now together

- Aryu's company-setup API implementation: load saved setup, versioned save-again, server saved/live/blocker state, encrypted server bank storage and the updated Postman/backend tests. His backend, database migration 0004, Compose and scripts are imported unchanged; no backend edits were authored here.
- Our ten-step setup, blank Hotel Vivek, employee DOB/gender, department availability, renewals and frontend PEAKHRMS-224/232 fixes remain present.
- Our still-uncommitted W10 Attendance, W11 Leave and W26 Approvals are reconnected through `GroupWorkspace.jsx`, with the ExcelJS dependency, local model, hooks, role picker directory fallback and tests preserved. Invitation/metrics copy drafts in the admin frontend are also preserved. The module remains **in progress / frontend only**, not a newly completed attendance/leave backend.

### Real local stack started later on 2026-12-14

After the initial integration checks below, Docker Desktop was installed and started with WSL 2. A dedicated **`peak-hrms-niraj-integration-20261214`** Compose project now runs the branch's image **`peak-hrms-api:niraj-integration-20261214`**, with `SEED_DEMO=false`, its own database/Cognito/files volumes and loopback-only published ports:

| Service | Local address |
| --- | --- |
| Tenant frontend | `http://127.0.0.1:5173/` |
| Real HRMS API | `http://127.0.0.1:8014/` (Swagger at `/docs`) |
| PostgreSQL | `127.0.0.1:5446` |
| Cognito local | `http://127.0.0.1:9244/` |
| Adminer | `http://127.0.0.1:8094/` |

The frontend dev process was launched with `VITE_HRMS_API=on` and `VITE_API_PROXY_TARGET=http://127.0.0.1:8014`; these are process-only settings. No existing `.env.local` or hosted runtime config was changed. To restart that frontend in a new PowerShell terminal:

```powershell
cd D:\Apps\HRMS\services\hrms-core\frontend
$env:VITE_HRMS_API = 'on'
$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:8014'
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

The dedicated Compose environment file is `%TEMP%\peak-hrms-niraj-integration-20261214\integration.env`. Docker's per-user install is `%LOCALAPPDATA%\Programs\DockerDesktop`; an already-open terminal may need restarting so `docker-credential-desktop` is on PATH. For explicit control of **this project only**:

```powershell
cd D:\Apps\HRMS
$testDockerBin = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'
$env:PATH = $testDockerBin + ';' + $env:PATH
$testComposeArgs = @('compose', '--env-file', (Join-Path $env:TEMP 'peak-hrms-niraj-integration-20261214\integration.env'), '-f', 'D:\Apps\HRMS\docker-compose.yml', '-p', 'peak-hrms-niraj-integration-20261214', '--profile', 'tools')
& (Join-Path $testDockerBin 'docker.exe') @testComposeArgs ps
# Start again with the existing data; no reset:
& (Join-Path $testDockerBin 'docker.exe') @testComposeArgs up -d --no-build
# Stop only this project, keeping its volumes:
& (Join-Path $testDockerBin 'docker.exe') @testComposeArgs stop
```

The laptop-only backend admin is `setup.admin@example.com` / `Peak@12345`, created using Aryu's `app.admin local-admin` command in this isolated stack. This is separate from the frontend role picker and frontend Step 8 users. It is not a production credential or an invitation flow; first-run admin bootstrap is already completed for this stack.

**Additional real checks:** Docker build/start succeeded; backend and PostgreSQL are healthy; health through both API 8014 and the frontend `/api` proxy reports Peak HRMS 2.1.0, client HV, local. Actual API sign-in through port 5173 succeeded, and authenticated GET `/api/setup/wizard` returned `saved: false`, zero companies and zero outlets. Browser Step 10 displayed the real **Connected to the HRMS server** status. **All 82 backend tests passed** inside the API container using their separate temporary SQLite database. The image intentionally excludes tests via `services/.dockerignore`, so the unchanged repository `tests` directory was copied into the running test container at `/app/tests`; pytest 8.3.4 was installed only in that container. Earlier temporary-directory test attempts failed because the suite expects its normal package/script layout; the final run used `/app/tests` and passed. No repository backend or image definition was changed.

**Still to test manually:** the full company setup -> real PostgreSQL Check/Save -> edit/save-again -> refresh/Load -> go-live sequence. Postman has not been run against this stack, to leave its setup empty for the user's guided walkthrough. Backend unit tests do not substitute for that PostgreSQL/browser acceptance. Existing frontend browser data was not reset; old local drafts may still appear in the user's browser. Attendance/leave remains local JSON/storage. No commit, push, QA/main change or older-stack reset.

### Resume and identity mapping

`src/serverSetup.js` uses the server's saved values while keeping matching local company and outlet IDs. Companies match by code; outlets match by owning company and outlet code. Parent company/outlet references, bank/registration company links and employee numbering references are translated back to those local IDs. A new browser with no matching local setup uses the server's code-based identities.

This matters because local leave-policy coverage, existing policy/application snapshots, user scopes and operational records reference frontend IDs. Replacing those IDs during **Load saved setup into the screens** would hide applicable leave policies even though the employee still existed. The mapping now preserves those links without rewriting saved attendance/leave histories, approval decisions or policy versions. Company and outlet names, department cost centre/active status, holidays and other server-supported values still come from the server. Inactive departments remain unavailable for new assignments, without changing existing employee records.

The load button in `BackendSetupPanel.jsx` leaves the current draft intact when the API reports `saved: false`. A successful load clears the previous dry-run result, so **Check with server** must be run again before saving the newly loaded data. Loading is an explicit action; opening Step 10 reads server status but does not silently replace the forms.

### Data boundaries and remaining dependencies

| Data / action | Source and behavior |
| --- | --- |
| Company setup steps 1–9 | Browser draft until the explicit Step 10 check/save. The API remains opt-in. |
| Saved setup/status/blockers | Aryu's GET `/api/setup/wizard` and `/api/setup/review`; Check/Save use `/api/setup/wizard/submit?dry_run=true|false`. |
| Save again | Aryu's backend handles current values, effective-dated versions and audit. This integration does not change that contract. |
| Bank account number | Aryu's tab-only cache adds the number to the server submission; local setup/downloads keep only the last four digits. After a refresh, unsent accounts need **Enter account number**; loaded accounts use `accountOnFile`. No full number is put into attendance/leave state. |
| Employee rows / setup users | Existing browser records are retained on Load. Aryu's branch does **not** reload them from the API; PEAKHRMS-231/Cognito integration remains pending. A clean second browser cannot recover these records through Load saved setup alone. |
| Attendance, leave policies, applications, decisions | Tenant-scoped browser storage at `peak-attendance-leave-v1:<tenantId>`, final action JSON downloads, local history and revision checks. No API/database/device connection is added. |
| Biometric sync | Button/toast only; HR imports a biometric workbook for one day or a date range. |
| Registration expiry/renewal owners | Our local renewal logic remains. The current server loader returns registrations with no expiry value (`expires: '—'`); saved expiry/owner round-trip and outlet-level FSSAI are not completed by this integration. |
| S3 | Separate admin-portal configuration upload, unchanged. It does not store attendance/leave records or automatically provision a tenant. |

Keep the same tenant ID, browser profile and origin when resuming local attendance/leave. Moving between localhost and CloudFront, changing ports or using a new browser does not transfer localStorage. No user data was reset during this task.

### How to recheck

1. Install dependencies in `services/hrms-core/frontend` with `npm install` if needed, then `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. The tenant app's default preview works without an API. Admin frontend remains separate on 5174.
2. To exercise real setup persistence, follow [Aryu's integration runbook](../../../docs/integration/RUN-FRONTEND-WITH-BACKEND.md) using a dedicated Docker project, image and unused ports. Do not reset Hotel Vivek/Meridian or use another developer's `down -v` commands. In the tenant's ignored `.env.local`, use `VITE_HRMS_API=on` and `VITE_API_PROXY_TARGET=http://127.0.0.1:<your-api-port>`, then restart Vite. No `.env.local` was created/overwritten for this integration.
3. Master admin -> Company setup -> Step 10 -> sign in to your own API -> Check -> Save -> edit a supported field -> Check -> Save again -> refresh -> Load saved setup into the screens. Check company hierarchy, department cost centre/status and masked banks. Users/employees must already exist locally or be entered/imported separately.
4. HR/Master → Attendance → select report date → Import attendance → Download JSON. For leave, HR creates a policy draft. Master admin opens Leave → Leave policies → Review & history → Approve policy & download JSON. An eligible employee can then apply. The configured request approver opens Approvals → View to record the decision.
5. Refresh, return as Master, load server setup, then revisit attendance and leave with the same company selected. Existing local records and policy coverage must remain. Employee/head/HR/GM retain their restricted menus; Company setup belongs only to Master admin.

### Validation performed on 2026-12-14

- Tenant: **107/107 tests passed**, including three new `tests/setup-attendance-resume.test.mjs` integration cases for company-scoped ID mapping, persisted attendance/leave -> server load -> approval, inactive department behavior and tenant separation. Actual XLSX parsing/template tests also pass.
- Tenant production build passed. The existing lazy ExcelJS chunk is about 927 KB before gzip and still produces Vite's large-chunk notice.
- Admin: **26/26 tests passed** for the preserved admin frontend drafts; no new admin implementation was added in this integration.
- Isolated browser on 5177 with a temporary **simulated API**, outside the product source: Step 10 saved status/blocker, explicit load, invalidation of a pre-load check, empty-server draft preservation, company-scoped attendance, leave coverage, new employee application, HR approval and refresh persistence passed. HR had no Company setup menu; sync produced the expected unavailable-integration toast. No browser console errors were observed. Test records did not touch the user's 5173 browser storage.
- **Real Docker/backend/database/Postman checks were not run here:** Docker CLI is unavailable in this execution environment. Aryu's forwarded 82 backend / 25 Postman results are his reported results, not newly reproduced checks. A real-stack recheck remains before backend acceptance or claiming a complete cross-browser resume flow.

Recovery: the pre-integration copy of all 21 draft files is in `%TEMP%/peak-before-aryu-230-20261214-103328` with a hash manifest. Safety stash `7bfeca22dc82ff906103494fafd7ac2f72886755` remains retained; it was applied, not dropped. Do not apply it again over this working tree.

## Ten-step company setup delivery — 2026-12-11

**Branch: codex/attendance-leave-frontend. This commit delivers the ten-step tenant frontend and the implemented frontend fixes for PEAKHRMS-224 and PEAKHRMS-232. Attendance & Leave is IN PROGRESS, excluded from this commit, and preserved locally for the next commit.** The branch name does not mean the time/leave module is released. The published Attendance, Leave and approval routes show an In progress state without importing the unfinished feature directory.

The baseline is Aryu's existing **63db025415dae51f7e30df87e248b871bd3866ce**, previously brought into this branch. It already contains his backend and optional Step 10 API panel. This commit adds no backend edits, QA/main merge, deployment or Jira transition. The detailed dated worklog below includes local draft work as well as earlier delivered code; the delivery boundary in this section takes precedence.

### Run and enter company setup

From the repository root:

```powershell
npm --prefix services/hrms-core/frontend ci
npm --prefix services/hrms-core/frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open **http://127.0.0.1:5173/?screen=W4**, select **Master admin**, and continue. HR Manager, Department head, GM and Employee cannot open Company setup; they see only their permitted menus, and a blocked direct address shows **Not allowed**. Role selection is a frontend preview, not production authentication/backend authorisation.

The operator portal is separate: **services/peak/frontend**, port **5174**. Its six-step tenant configuration/S3 upload is different from the ten company-setup steps below. This commit does not deploy either service or modify the operator portal's saved tenant configurations.

### Step 1 — Legal entities

Create registered companies inside the tenant group. Enter registered name, short name, unique company code, registered state, PAN and address. Select Directly under group or an existing parent company. Parent references preserve hierarchy; validation rejects cycles, missing parents and invalid relationships. Codes remain stable when editing. Add an authorised signatory with name/designation and optional authorisation dates. Final readiness checks every company for PAN, state and a signatory; the frontend does not verify government identifiers.

Hotel Vivek starts with **no companies**. No SLH/HVPL/HVG company, signatory, address or PAN is created automatically. A different tenant's companies explicitly entered in its operator configuration remain that tenant's input, not Hotel sample data.

### Step 2 — Outlets

Select the owning company, then enter outlet name, code, category, city, parent outlet and attendance radius in metres. Codes are unique inside their company. Top-level outlets sit directly under a company; children can nest under another outlet of the same company. Paths follow parent IDs, including after rename. Activate/deactivate preserves records/history. The existing CSV hierarchy import/template remains available. Attendance radius is stored configuration only; GPS/device attendance enforcement is not implemented by this setup screen.

### Step 3 — Registrations

Add registration/licence rows with type, applies-to scope, number, status and optional expiry. The **current preview readiness rule** requires **PF (EPFO), ESI, GST and Professional tax for each company**; an explicitly recorded Exempt type satisfies the existing rule. This is a frontend readiness rule, not a determination of statutory applicability. FSSAI duplicates or a number containing PF do not substitute for another registration type.

Step 3's completion tick now uses the same per-company check as Step 10, fixing the earlier row-count mismatch. Final review names the company and missing types so the user can correct the actual gap.

Dynamic renewals show the selected company's expired, today, 30-day and 60-day dates. Invalid/no-expiry and Exempt rows are excluded. ISO and supported legacy textual dates are parsed strictly. Assign owner uses an Active/Invited setup user and persists the assignment in this browser; change/clear and reload are supported. There is **no fixed FSSAI banner** and no scheduled reminder/email/server task. Exact storage/error behavior is documented in the renewal section below.

### Step 4 — Bank accounts

Select the company and Add account. The form starts clear: no IFSC example, no Bank/Branch default, and Used for requires a choice of Salary, Statutory payments or Reimbursements. Account number and confirmation are masked by default; each has an independent eye button, reset on reopening. Mismatches and invalid 11-character IFSC shape are rejected. Saved cards keep **only the last four account digits**, purpose and Active/Inactive status. Each company needs an active Salary account for preview readiness.

No bank/IFSC lookup or transaction occurs. Because full account numbers are not retained, this preview is not a complete banking-data payload for future payroll/backend integration. Existing accounts are preserved when changing form defaults.

### Step 5 — Organisation

Departments have name/code/cost centre and company checkboxes in Add/Edit. At least one company is required; Used by reflects the saved selection. Turn off disables the department group-wide, independently of company scope. New employees may use only an active department selected for their company, both manually and through CSV. Changing company clears the employee's department choice. Existing employee assignments remain when a department is disabled or re-scoped.

Designations define title/code, usual department and grade. New/changed usual-department assignments require an active department. An existing designation can retain its exact inactive assignment while another detail is edited, explicitly labelled as historical. Grades define named codes; employment types define engagement categories. These configuration records do not calculate pay, benefits or leave entitlement. Existing codes/records/history are preserved.

### Step 6 — Numbering

Choose group-wide or per-company employee number series. Configure prefix, digit width, next sequence and whether to retain imported employee numbers. Manual and CSV entry share numbering and duplicate checks; reserved/existing codes are avoided. This is a local preview allocator. Production concurrency/authoritative number allocation still belongs to the backend.

### Step 7 — Time setup

Configure holiday rows and outlet calendar coverage, shifts and weekly-off patterns. Shifts capture name/code, start/end, break and scope. Final readiness requires a holiday calendar with coverage, shifts and weekly-off configuration. These are editable setup masters. The new Attendance & Leave processing module, device API, punches, overtime and payroll deductions are **not delivered in this commit**.

### Step 8 — Users & roles

Blank Hotel Vivek contains no seeded admin. **Set up first admin** accepts a name/email and saves an Active Master admin **frontend preview record**. A different tenant with an explicitly supplied primary admin retains that configured profile. Further Invite admin actions prepare local Invited records and scope; resend is a preview. Manage maintains existing user metadata/role/scope.

No Cognito account, password, invitation email, pool/client or backend permission is created here. The tenant preview Master admin is separate from the Peak operator administrator on 5174. Actual first-run/admin provisioning remains the backend/deployment flow.

### Step 9 — Employees

Use Add employee or Download template -> upload CSV -> correct errors -> import clean rows. Required personal fields are **first_name, last_name, date_of_birth, gender and phone**. Joining date remains required in the manual form; optional email/gross/employee number keep existing behavior. Job codes must match configured company, active outlet, available active department and designation.

DOB accepts YYYY-MM-DD and CSV DD-MM-YYYY and stores ISO. Gender labels Female/Male/Other save exactly **female/male/other**; CSV Female/F/M is rejected. Required values and errors are checked per row. Edit row offers required personal controls and revalidates the staged file; final import rechecks again. Invalid batches do not partially create employees. Existing numbering/idempotency remain. Test fixtures never seed the runtime workspace.

Employees added displays DOB, gender and phone. Edit details lets HR correct personal details and joining date. Employee number, company, outlet, department, designation, imported count and source identity stay unchanged. Old DOB/gender is not fabricated. Existing inactive job assignments can remain during personal backfill.

Both entry paths store personal fields directly in **companySetup.employeeImport.importedRecords[]**, alongside names, phone and job codes. They are not placed in a separate demographics block. Example inner record:

```json
{
  "first_name": "Asha",
  "last_name": "Demo",
  "date_of_birth": "1994-03-21",
  "gender": "female",
  "phone": "9000000001",
  "date_of_joining": "2026-04-01",
  "legal_entity_code": "SLH",
  "location_code": "HSL",
  "department_code": "FB",
  "designation_code": "STW"
}
```

Example codes must first exist in the tester's setup; they are not auto-created. The personal requirements apply to the shared frontend entry flow; this commit does not fetch a dynamic per-tenant required-fields configuration.

### Step 10 — Review & go live

Review company/outlet hierarchy, legal details and registrations per company, active salary accounts, outlets, organisation, numbering, calendar/shift/weekly-off setup, active Master admin and actual imported employees. Employee personal-details readiness names missing/invalid values and links to Step 9. Fix now returns to the relevant step. Preview Go live requires passing local checks and a date. Local activation and JSON download do not provision a deployment, send invitations, change backend first-run or create payroll records.

The optional **BackendSetupPanel**, inherited from Aryu's baseline, is off by default. Enable it with VITE_HRMS_API=on (or the documented runtime hrmsApi setting) and a real API target. It supports sign-in, server Check/dry run, Save and Go live through **/api/setup/wizard/submit** and **/api/setup/go-live**. Login 401 now says **Email or password is wrong.** Protected-request 401 remains session expiry; other errors retain existing handling. No environment file, password or token is included in this commit.

**Server load/reload after sign-in and server saves at every Save & continue are not implemented by this delivery.** Browser persistence is not database persistence. The pending API load/save/reload flow and a real backend run are needed before calling the full integrated onboarding lifecycle complete. First-run endpoints and Docker/Cognito/database state remain unchanged.

### JSON, persistence and reset boundaries

Setup downloads remain **peak-hrms.setup-preview**, schemaVersion **1**, mode **frontend-mock**, backendConnected **false**, with group, companySetup and review. employeeImport.importedRecords retains DOB/gender. The operator's six-step configuration uses another format/S3 upload. This commit does not combine contracts or create a provisioning bridge.

Hotel Vivek's entered setup/workflow state persists under **peak-hotel-vivek-workspace-v1**. Its first load of this version archives exact legacy Hotel keys and starts blank; subsequent refreshes keep new records. On the loopback development server, Master admin can expand **Local Hotel Vivek data** to Reset to blank or Undo last reset. The recoverable backup is **peak-hotel-vivek-reset-backup-v1**. Exact keys/error/restore limits appear below. Other tenants, operator storage/S3, Docker volumes, database and Cognito first-run are not reset. Browser origin/profile/port boundaries apply.

### Completed raised Jira fixes included

Only the implemented frontend fixes are listed as completed work. Jira was read on **2026-12-11**: both cards still say **To Do**. This handoff does not transition/comment on tickets or claim QA sign-off; required screenshots/recordings and real integration acceptance remain review work.

| Ticket | Raised | Implemented fix and evidence |
| --- | --- | --- |
| [PEAKHRMS-224](https://peakpa.atlassian.net/browse/PEAKHRMS-224) — Step 10 sign-in message and phone layout | **2026-12-10**, yesterday's ticket | Login 401 uses Email or password is wrong; protected 401 still identifies session expiry. Check/Save/Go live actions wrap inside phone cards. Confirmation stays masked with independent eye controls. API regression tests, prior real panel UI against a synthetic 401 service, bank-eye checks and prior 390 px layout verification cover the behavior. No real database/credentials used. |
| [PEAKHRMS-232](https://peakpa.atlassian.net/browse/PEAKHRMS-232) — Every role sees the same menu | **2026-12-10** | Shared role/module rules; only Master admin gets full Company setup. Other roles get allowed desktop/mobile menus; direct/query/hash/history requests recheck access and show Not allowed. HR import is employee-only with no setup/Masters access. Unit tests and prior five-role browser checks in Hotel Vivek/another tenant cover this. Frontend guards do not replace API authorisation. |

Removing sample banners/bank defaults is additional frontend work. **Complete server-connected acceptance of PEAKHRMS-229/231 is not claimed**, and neither is listed as a completed ticket; those still require the API flow and backend verification.

### Attendance & Leave — IN PROGRESS, next commit

Excel attendance import, device-sync toast, detailed policies, employee applications, balances and staged approvals remain local work in progress. **Their implementation, ExcelJS dependency/lockfile, tests and related assistant/invitation-copy changes are excluded from this commit.** The local drafts and handoff notes are preserved for the next commit. The published time/leave routes show In progress and do not import unfinished files. Do not treat this push as a completed attendance/leave integration.

Historical notes below include combined-worktree checks and uncommitted drafts. They document development history, not everything shipped in this snapshot. This delivery scope takes precedence.

### Selected commit verification

The exact selected snapshot passed **78 tenant tests, 0 failed/skipped**, including the unchanged admin/tenant protocol contract test, and its **production build passed**. It was reconstructed from HEAD plus only the selected files, with no attendance/leave feature directory or ExcelJS declaration. Existing installed dependencies were reused through a temporary node_modules junction; no fresh dependency installation was performed. Browser smoke on isolated port **5177** verified blank Hotel setup, Master admin access, role-restricted menus/direct denial, employee-only HR import and the explicit Attendance/Leave/Approvals In progress routes, with no captured application console errors. The full local draft separately passed **100 tests** after the registration-readiness alignment; that larger count includes unfinished local attendance/leave tests and is not the pushed-snapshot count. The temporary preview was stopped; normal 5173/5174 remain running. No real backend/database or hosted deployment was tested.



## Employee DOB, gender and required personal details — 2026-12-11

**Step 9 Employees -> Add employee** now requires **First name, Last name, Date of birth, Gender and Phone**, matching Aryu's supplied employee requirements. The same shared form is used by HR import/workspace Add employee, so it behaves consistently across tenant previews. No values are prefilled. Joining date remains required in the manual form as before; email and the other optional fields retain their existing behavior. These five personal requirements are implemented in the frontend; this change does not fetch a tenant-specific required-fields configuration from an API or alter the backend's configuration.

### Values and export contract

- **date_of_birth** must be on or after **1 January 1900** and the employee must be at least 18 today. **date_of_joining** uses **YYYY-MM-DD** and must be on or after both 1 January 1950 and the employee’s 18th birthday. The picker uses the browser's local date. CSV accepts **YYYY-MM-DD** or **DD-MM-YYYY** and rejects slash formats. Saved records and exports use **YYYY-MM-DD**. See [frontend retest steps](#frontend-fixes-for-peakhrms-257-to-260).
- **gender**: the dropdown displays **Female / Male / Other** and stores exactly **female / male / other**. CSV values must already use those lowercase strings. Values such as **Female**, **F**, **M** and unknown labels generate a row-level gender error; they are not silently converted.
- **phone** is required and keeps the existing permissive country-independent formatting, with an additional check that it contains 7 to 15 actual digits; punctuation-only values are rejected. No phone verification/OTP is sent. First/last names must be non-empty after trimming.

Both manual and CSV entries save these fields directly on each object in **companySetup.employeeImport.importedRecords[]** in the existing setup JSON. No separate demographics block is added. The setup export, local-storage round trip and company-setup API snapshot preserve them; the directory projection also carries DOB/gender. Records are still matched to configured company/outlet/active department/designation codes and receive employee numbers through the existing numbering rules. Aryu's example field placement is supported; example codes SLH/HSL/FB/STW must exist in the tester's setup rather than being seeded automatically.

```json
{
  "first_name": "Asha",
  "last_name": "Demo",
  "date_of_birth": "1994-03-21",
  "gender": "female",
  "phone": "9000000001",
  "date_of_joining": "2026-04-01",
  "legal_entity_code": "SLH",
  "location_code": "HSL",
  "department_code": "FB",
  "designation_code": "STW"
}
```

### CSV, corrections and older saved employees

**Download template** includes **date_of_birth** and **gender**, plus the existing employee fields. The CSV requires headers/values for first_name, last_name, date_of_birth, gender and phone, as well as the existing company/outlet/department/designation headers. Use the latest template; a missing required header is reported before import, and missing/invalid row values block that batch. Raw source rows remain available for correction; ready/imported rows use the normalised ISO date. **Edit row** uses required personal controls, including a date picker and labelled gender dropdown, then revalidates the whole staged file. Final import rechecks values rather than trusting stale ready rows.

### Employee employment types

1. As Master admin, open **Step 5 → Organisation → Employment types**. Add the categories you use. Each tile shows the code used by the setup API. Employee selectors offer these configured categories and **Unspecified**.
2. Choose **Step 9 → Add employee** or **Employee directory → Add employee**. For CSV imports, use the optional `employment_type_code` header. A configured code or name works, including older records that use `employment_type`. Unknown values require correction. Leave the field empty for an unassigned employee.
3. To correct an existing employee, use **Step 9 → Employees added → Edit details** or open their directory row and choose **Edit employment type**. Select a new type or **Unspecified**, save, then reopen the employee. Clearing removes both the current code and any old name field. Leave policies still match the displayed name. An unassigned employee appears as Unspecified.
4. In **Step 10 → Download setup JSON**, locate the employee by number under `companySetup.employeeImport.importedRecords[]`. A Permanent assignment has `"employment_type_code": "PERM"`. A cleared assignment omits the field. An unavailable legacy value requires a matching type in Step 5 or a correction in Step 9.

| Step 5 name | Code |
| --- | --- |
| Permanent | PERM |
| Probation | PROB |
| Contract | CON |
| Trainee | TRN |
| Intern | INT |
| Part-time (example custom category) | PART |

For custom names the wizard uppercases the name, keeps ASCII letters and digits, and uses the first four characters, falling back to X. Explicit codes take precedence. The form rejects new duplicate codes. For example, Part-time and Part time would both produce PART.

**Server handoff for Aryu** — With the API connected, check and save an employee who joined before the employment type was created. Verify the employee's job points to the intended type in PostgreSQL. Repeat the Company-Setup Postman run with a typed employee. The frontend preserves the joining date. Server-side effective dating and job persistence need separate verification.

**Employees added** shows DOB, gender, phone and employment type and offers **Edit details**. This updates the five personal fields, joining date and optional employment type while preserving employee number, company, outlet, department, designation, numbering, imported count and existing source identity. It supports filling old records without re-importing/reassigning them, including records whose department is now inactive. Existing DOB/gender values are never invented or backfilled automatically. Old incomplete records remain saved; **Step 10 -> Employee personal details** lists problems and links back to Step 9 until they are corrected. Step 9 completion also requires valid personal fields. Existing repeat-import and atomic-batch protections remain.

Files: new **src/employeePersonalDetails.js** (shared fields, strict dates/enum/phone checks and immutable personal backfill); changes in **src/SingleEmployeeDialog.jsx**, **src/tenantImport.js**, **src/TenantOnboarding.jsx** and **src/tenantWorkspaceModel.js**. Existing regression fixtures/helpers now supply the required fields; added **tests/employee-personal-details.test.mjs** and valid/invalid **tests/fixtures/employees-personal-*.csv** examples. Fixture data is for explicit testing only and never seeds Hotel Vivek.

Validation: **all 97 tenant tests passed** and the **production build passed**, with the existing lazy Excel bundle warning. Eight new tests cover missing fields, real calendar validation/normalisation, exact gender values, phone digits, manual/CSV JSON placement, local round trip, invalid CSV batches, personal backfill and duplicate/legacy preservation. Isolated **5176** browser checks verified blank/required controls, Female -> female, blocking an empty gender, saving Asha with DOB/phone, rejecting CSV Female, correcting through Edit row, importing the corrected record, editing saved DOB/gender without changing job/employee number, refresh persistence and the Step 10 Ready state. No application console errors were captured. Test data stayed on that isolated origin; normal 5173 records were not edited during verification. The temporary server was stopped afterward.

Frontend only: no dependency, backend, API endpoint, S3, Docker, QA/main, Jira, commit or push changes. This aligns outgoing record fields with Aryu's provided contract; a real backend/database end-to-end run has not been performed for this change. Existing attendance/leave, role restrictions, blank Hotel Vivek defaults and other local work are preserved.

## Blank Hotel Vivek: sample data removed — 2026-12-11

Hotel Vivek now starts as an **empty tenant workspace**. Its name/code/branding and module configuration remain; no companies, outlets, registrations, bank accounts, departments, designations, grades, employment types, holidays, shifts, weekly offs, users, employees or imported rows are supplied. Attendance, leave policies/requests/imports/history, payroll inputs/runs, candidates, performance records, approvals, notices, events and chats also start empty. The fixed FSSAI renewal example is removed; dynamic renewal detection and local owner assignment remain available once registrations/users are entered. The old sample employee array and fixed dashboard/activity/department datasets are empty, and the retired Hotel-only sample screens are no longer routed into the app.

### Opening and completing the fresh setup

Refresh **http://127.0.0.1:5173/?screen=W4**, choose **Master admin**, then start at **Step 1 -> Add legal entity**. No source change repopulates the former Hotel Vivek/Suresh Lakshan companies or sample bank/licence/user/employee records. Step 8 initially has no user; **Set up first admin** lets the tester enter a name/email and save an Active Master admin **frontend preview record**. It creates no Cognito account, password, backend permission or invitation email. Other tenants with an explicitly supplied primary admin still receive that configured profile. Subsequent people/company setup, roles, department restrictions, bank masking and all Attendance & Leave functionality remain available.

Hotel Vivek uses the existing **GroupWorkspace** flow instead of its previous sample-only dashboard/router. Counts and lists come from entered records rather than fixed figures. Newly entered setup and workspace data persist under **peak-hotel-vivek-workspace-v1**; refreshing or switching roles does not reset them. This local state takes precedence over seed company/admin details received when the admin portal opens Hotel Vivek. Other tenant handoffs keep their existing behavior; this change does not edit the separate 5174 admin portal, its tenant cards or its S3 configurations.

### One-time scoped reset, backup and undo

On the first load without the new Hotel Vivek workspace key, the frontend archives the previous local Hotel Vivek state and starts blank. It touches only these exact keys on the current browser origin/profile:

- peak-hotel-vivek-workspace-v1 (new persisted workspace)
- peak-tenant-onboarding-v3 (legacy Hotel setup)
- peak-brain-conversations-v2 (legacy Hotel conversations)
- peak-attendance-leave-v1:hotel-vivek
- peak-registration-renewals-v1:hotel-vivek and peak-registration-renewals-v1:hotel

The previous raw values are retained in **peak-hotel-vivek-reset-backup-v1**. This is a recoverable reset of active preview data, not secure deletion of all historical copies. The archive must save successfully before active data is cleared; failures are reported and a partial reset attempts rollback. A valid new workspace key prevents the migration from running again. Corrupt new snapshots are reported rather than silently discarded. A storage write failure after editing shows that changes are only in the current session.

On the loopback development server, sign in as Master admin and expand **Local Hotel Vivek data** above the workspace. **Reset Hotel Vivek to blank** backs up and clears this tenant again; **Undo last reset** restores the last saved setup, workflow, attendance/leave and owner values and returns to role selection. Only one last-reset backup is kept. Legacy setup/imported employees and saved attendance directory snapshots can be recovered into the common workspace. Raw legacy assistant conversations are restored to their original key for recovery, but the old assistant format is not automatically rendered as new-format chats. No other tenant keys are enumerated or removed. Localhost versus 127.0.0.1, different ports, browsers and hosted URLs have independent stores; each origin resets once when it first loads this version. S3, Docker volumes, databases, identity pools and real backend first-run state are **not reset**.

### Files and validation

Added **src/tenantSetupDefaults.js** (empty setup factory) and **src/hotelWorkspaceStorage.js** (persisted blank Hotel state, scoped archive/reset/restore). Updated **src/App.jsx** to use the common workspace, **src/TenantOnboarding.jsx** to remove the setup seed/fixed banner and support manual first-preview-admin entry, **src/TenantLogin.jsx**, **src/tenantPreviewDefaults.js**, **src/data.js**, the compatibility **src/features/attendance-leave/adapters.js**, and maintenance-control styles in **src/onboarding.css**. Tests in **tests/hotel-workspace.test.mjs** cover zero-record defaults, one-time reset, tenant isolation, persistence, reset/undo, legacy recovery, invalid storage and rollback. No dependencies or backend contracts changed.

Validation: **89 tenant tests passed** and the **production build passed**, retaining the existing lazy Excel bundle warning. Browser checks on isolated **5176** verified zero companies / 0 of 10 sections ready, no legal entities, empty overview and attendance/leave lists/counts, manual first-admin entry and refresh persistence, reset clearing that profile, undo restoring it, reset leaving the preview blank again, and HR blocked from direct Company setup. The reset-control/sidebar overlap found during testing was corrected. No application console errors were captured. The temporary server was stopped after verification; the normal 5173/5174 servers remain running. Other tenant storage isolation is covered by the focused regression tests, not a new hosted deployment.

Backend and QA/main remain untouched. No commit or push. Existing Attendance & Leave **code** is preserved; Hotel Vivek's old **test records** are intentionally cleared into the local reset backup as requested. This section supersedes older seeded-Hotel demo instructions below.

## Department companies and inactive assignments — 2026-12-11

Company setup -> **Step 5 Organisation -> Departments** now supports company checkboxes in both **Add department** and the new row-level **Edit** action. New forms start with no companies selected; saving requires at least one valid company from this tenant. Edit restores the saved choices and keeps the department code read-only. Name, cost centre and company selection can be updated without replacing the department ID or changing its Active/Off status. **Used by** shows the selected company codes. To make a department unavailable everywhere, use **Turn off** rather than unchecking all companies. Toggle remains group-wide; checkboxes control company availability independently.

### Rules for new assignments

- **Single-employee entry** (Step 9, HR import and workspace Add employee all share this dialog) only offers active departments selected for that employee's legal entity. Changing the entity clears the department selection and refreshes its options. If no active department is available, the form explains how to configure one and disables Add employee.
- **Employee CSV check/import, row correction and final save** use the same availability rule. Unknown, inactive or out-of-company department codes are rejected, including ready rows checked before a subsequent department change. Invalid batches do not create partial employee records. Employees already imported are recognised and skipped before new-assignment checks, so repeat imports do not invalidate historical assignments after deactivation/re-scoping.
- **New designations** offer active departments available to at least one tenant company. New/changed assignments are validated on save, and designation CSV import checks a supplied department too. Editing a designation may retain its exact existing inactive/unavailable department, explicitly labelled as an existing assignment; this allows unrelated title/grade corrections without forcing reassignment. Picking a different department requires an active one. A designation's usual department remains a default association, not a restriction that its job title can only be used in that department.

### Preserving saved records

Turning off a department or removing a company from its scope does **not** delete, move or rewrite existing employees, designations, payroll/reporting history, leave requests/policies or attendance records. Department codes stay stable. Renaming a department updates its master name; historical designation name strings are retained and can be kept when editing their existing assignment. Existing record display/report filters continue to include their saved department. Attendance & Leave policy scope/history is unchanged; the new checks govern employee and designation assignment, not historical policy coverage.

Scopes use the existing **departments[].entities** company-code array and **active** boolean in tenant setup. Existing local-storage keys, JSON exports and API payload shape are unchanged. Old snapshots missing the entities field retain their prior group-wide availability; an explicit empty array is unavailable. Removed/foreign company codes do not become valid assignment targets. Existing department CSV imports retain their previous group-wide default and can be narrowed using Edit afterward. No migration clears or rewrites user data, and no backend permission/validation is added.

### Files and verification

Changed **src/TenantOnboarding.jsx** (checkbox field rendering, Add/Edit department, designation choices/import validation), **src/SingleEmployeeDialog.jsx** (company-specific choices and reset), **src/tenantImport.js** (shared assignment checks and historical re-import skipping) and **src/onboarding.css** (scoped checkbox layout). Added **src/departmentAccess.js** for shared rules/immutable department saves and **tests/department-access.test.mjs** for seven regression cases.

Validation: **all 82 tenant tests passed**, including company scope, invalid selections, legacy snapshots, active filtering, shared manual/CSV validation, batch atomicity, historical re-imports, immutable employee/designation retention and existing designation edits. **Production build passed**, with the existing lazy Excel bundle warning. Browser checks on isolated **5176** passed: missing-company validation; HVPL-only creation and Used by tag; edit checkbox restoration; employee choices by company and clearing after entity switch; adding a test employee; changing scope to SLH; disabling the department; filtering new employee/designation choices; retaining/saving an existing designation's inactive department; and reload persistence of scope/status plus the saved employee. No browser console errors were captured. Test-only records remain isolated from regular 5173 data; the temporary server was stopped after verification.

To test locally: close/reopen any old dialog, choose **Master admin -> Company setup -> Step 5**, add a demo department for one company, then check its availability from **Step 9 -> Add employee** while switching companies. Turn it off and repeat; existing records must still appear. **Frontend only; backend, QA/main, Attendance & Leave work, dependencies and Jira untouched. No commit or push.**

## Blank new bank-account form — 2026-12-11

Company setup -> **Step 4 Bank accounts -> Add account** now opens with empty IFSC, Bank, Branch, Account number and Confirm account number fields for both Hotel Vivek and other tenants. Removed the hardcoded HDFC Bank/Ooty values. **Used for** starts at **Select account purpose** and requires an explicit selection instead of preselecting Salary. The IFSC field also has no example placeholder. The missing-salary-account shortcut opens this same blank form. Cancel/reopen discards unsaved input; account/confirmation fields still start masked and retain their independent eye controls. Existing account cards, validation, last-four-digit-only saving, renewal owners and Attendance & Leave are unchanged. Close the already-open dialog and reopen it after the dev-server update to see the new defaults.

Changed **src/TenantOnboarding.jsx** and this README only for this follow-up. Validation: tenant production build passed with the existing lazy Excel bundle warning. Browser inspection on 5173 confirmed all six input/select values are empty, account fields remain password inputs, and cancel/reopen resets an unsaved bank name and Salary selection. No account was saved during verification. No new automated test was added or full suite rerun for this form-default change. Frontend only; no backend/API/storage contract, dependency, QA/main, commit or push changes.

## Registration renewals and owner assignment — 2026-12-11

Company setup -> **Step 3 Registrations**, available to the tenant Master admin, now includes **Renewals from saved registrations** for the selected company. It reads current registration records, including newly added, edited and imported rows. The fixed Hotel Vivek FSSAI example was initially labelled as a frontend sample; it has now been removed as part of the blank Hotel Vivek update above. Only actual entered/imported expiry dates drive the dynamic list.

### Dates and renewal windows

- Every non-Exempt registration with a valid expiry date is considered. Active and Applied records can appear; no-expiry placeholders and invalid dates are excluded. Exempt records do not generate alerts.
- The list includes already expired records, records expiring today, and expiry dates up to **60 calendar days ahead**, inclusive. It distinguishes the **30-day** and **60-day** windows and sorts the earliest dates first. Moving an expiry beyond 60 days or removing its registration clears its alert; setting Exempt excludes it.
- Supports date-input/CSV **YYYY-MM-DD** values and existing seed dates such as **14 Jan 2027** / **14 January 2027**, with strict calendar validation. Date comparisons use calendar-day arithmetic, avoiding DST/off-by-one differences. Today follows the tenant's timezone, falling back to **Asia/Kolkata** when absent/invalid. While Step 3 is mounted it refreshes every minute and when the page gains focus or visibility, so the window advances without changing data.
- Empty companies display a clear no-renewals message. These are in-browser calculations; neither section schedules tasks, emails, notifications or 60/30-day server reminders.

### Saved owners and storage boundaries

**Assign owner / Change owner** opens a selector of Active or Invited users from this tenant's Step 8 setup users. **Save owner** stores their ID, name/email snapshot and assignment timestamp immediately; success is shown only after the local-storage write succeeds. **Clear owner** removes that assignment. With no eligible setup user, the UI asks the operator to add one in Step 8. This action does not invite users, grant access, contact them, or alter their role.

Owners are stored separately under **peak-registration-renewals-v1:<encoded-tenant-ID>**, with schemaVersion 1, tenantId and assignments keyed by the registration's company ID plus registration ID. Hotel Vivek uses tenant ID **hotel**. This keeps tenants and companies with overlapping registration IDs separate, preserves assignments across refresh/re-entry, and keeps frontend-only owner metadata out of the setup export/API request. A changed expiry retains its owner; an owner name is a saved snapshot rather than a live directory lookup. Local storage is scoped to the browser origin/profile, not shared between 5173/hosted URLs/devices or synced to S3. Clearing site data removes assignments. Registration deletion hides its assignment without deleting other records; unused assignment metadata remains local until its storage is cleared. Open tabs reload owner metadata on relevant storage events.

Blocked/full storage displays an error without claiming success. Invalid saved owner data is reported, assignment actions are disabled until loading succeeds, and **Retry loading owners** is available; malformed data is not silently overwritten. Existing registration/setup storage, Attendance & Leave keys/records, role guards and backend request contracts are unchanged. No dependencies added.

### How to verify

1. On 5173 choose **Master admin -> Company setup -> 3. Registrations**, after entering at least one legal entity. Use the dynamic panel; no fixed example is seeded.
2. Add/edit a test registration with a valid expiry in the next 60 days. Confirm its scope, number, expiry, day count and unassigned owner appear only under its selected company. A date in the past shows Expired, today shows Expires today, and beyond 60 days shows no alert.
3. Assign an existing setup user, save, refresh, choose Master admin again and return to Step 3. The owner must remain. Change/clear the owner and verify the result. Switch companies/tenants to confirm isolation. Use disposable demo data, not actual licence information, for these checks.

Files: **src/registrationRenewals.js** (strict dates/windows and isolated storage), **src/RegistrationRenewals.jsx** (alerts/owner actions), **src/TenantOnboarding.jsx** (Step 3 wiring and labelled fixed example), **src/onboarding.css** (scoped responsive layout) and **tests/registration-renewals.test.mjs**. Validation: **75 tenant tests passed**, including seven new renewal/storage cases; **production build passed**, with the pre-existing lazy Excel bundle warning. Browser verification on isolated **5176** passed for seed legacy-date countdown, owner save/reload/clear, company filtering, adding an expired registration, editing it beyond the window, and owner controls at **390 px**. No browser console errors were captured. Test records stayed on that isolated origin; the regular 5173 data was untouched. The temporary server was stopped after verification; normal 5173/5174 servers remain available.

Frontend only: no backend, API contract, database, S3, QA/main, Jira, commit or push changes. Real scheduled reminders and shared owner assignments still require backend work.

## Role access and sign-in feedback — 2026-12-11

On **codex/attendance-leave-frontend**, PEAKHRMS-232 adds an explicit **Master admin** tenant preview role and one shared, fail-closed screen policy. **Company setup (W4), its Masters drawer and the integrated Step 10 panel belong to Master admin only.** The Peak platform administrator on port 5174 is a separate role/application. Selecting a tenant preview role is not real authentication or a grant of backend permissions.

| Tenant preview role | Available work |
| --- | --- |
| Master admin | Company setup and enabled workspace screens; people and attendance/leave administration |
| HR Manager | People/import/onboarding, attendance/leave, payroll preparation, compliance, performance, reports, exit workflows and self-service; no Company setup, finance approval, GM dashboard or candidate/employee phone-only screens |
| Department head | Overview, directory, attendance/leave, review, reports, assigned leave approvals and timeline; no setup or payroll processing |
| General Manager | Overview, payroll approval/output preview, compliance, increments, reports, GM dashboard and assigned leave approvals; no setup, employee import or payroll processing |
| Employee | Own leave, phone review, self-service and timeline only |

Enabled modules further restrict every role, including Master admin. Desktop menus, mobile menus, cards/links, direct screen requests and browser history all use the same policy. Unknown roles/screens are denied. The explicit rule table is in src/tenantAccess.js; it is a frontend preview policy and does not replace API authorisation. Existing leave approval stages remain role-specific: Master admin can maintain policies/attendance but does not bypass a request waiting for HR/department head/GM.

### Screen links and employee import

Screen destinations use **?screen=W4** (Company setup), **?screen=W13** (Run payroll), etc. A restricted destination renders **Not allowed**, with Back to workspace and Switch role/sign out actions; its screen is not mounted. A destination does not choose a role. Navigation preserves the existing workspace-demo/tenant handoff fragment, and Back/Forward recheck the selected role. The optional #screen= form is also recognised; use the query form with tenant handoff URLs.

HR's W5 employee import now uses an employee-only view: no setup rail, Masters drawer, banking or Step 10 navigation. It still uses the existing import validation, numbering and individual-employee entry paths. If company masters are missing it asks the Master admin to prepare them. This closes the previous alternate route into the full setup wizard. Other roles do not see employee creation/import controls.

To demonstrate: open **http://127.0.0.1:5173/?screen=W4**, choose HR Manager, Department head, GM or Employee -> Not allowed. Switch to **Master admin** -> full ten-step setup. HR Manager -> Import opens the employee-only screen. Employee phone navigation contains Home, Leave, Review and Timeline rather than an empty menu.

### Wrong-password message — PEAKHRMS-224

src/hrmsApi.js now translates **401 from /api/auth/login** to **Email or password is wrong.** A 401 on an already protected request still means **Sign-in expired or missing. Sign in again.** Network errors, 403 responses, server failures and first-password challenges retain their existing handling. No backend endpoint, token contract or credential was changed.

### Files, preservation and validation

New: src/tenantAccess.js (roles/modules), src/useTenantScreen.js (destination/history), src/AccessDenied.jsx and src/tenantAccess.css. App.jsx and GroupWorkspace.jsx apply guards to both tenant shells; TenantLogin.jsx adds Master admin; TenantOnboarding.jsx separates employee import from configuration. tenantWorkspaceModel.js re-exports rolePages for existing consumers. The attendance/leave model/UI recognise the new Master admin management role while preserving HR, employee/team scope, policy versions, local-storage keys, balances, import rules and approval-stage checks. hrmsApi.js and focused tests cover the login correction. No dependency changes.

Browser checks passed for all five roles in both Hotel Vivek and Meridian: Master admin alone opens setup; other roles lack its menu/link and get Not allowed on direct entry; HR import has no Masters/setup navigation; Back/Forward cannot bypass denial; saved leave records remain visible to the selected employee; Master admin can view/manage leave; employee mobile Home/Leave/Review/Timeline navigation fits at 390 px. The actual Step 10 login showed the corrected message against an isolated synthetic 401 service, with no real backend/database access. Temporary API/frontend test services are stopped after verification; normal ports 5173/5174 remain running. Final suite/build results are recorded in the change log below.

Attendance & Leave and earlier 224 masking/eye/mobile fixes are preserved. All prior work was backed up before editing. Backend, QA/main, Jira status, commits and pushes are untouched. These two tickets still require review/evidence before Jira closure; no ticket was transitioned.

## Combined branch: Aryu integration + Attendance & Leave — 2026-12-10

Current branch **codex/attendance-leave-frontend** now points to Aryu's existing **63db025415dae51f7e30df87e248b871bd3866ce** from **feature/PEAKHRMS-181-backend-frontend-integration**, plus our restored uncommitted frontend work. It was a fast-forward from a91136e, with no new project commit or merge commit. The original 26 changed/new files were backed up and stashed before updating; the safety stash is retained. README.md and TenantOnboarding.jsx auto-merged without conflicts. All original Attendance & Leave sources/tests, bank-number masking/eye controls and review action CSS were preserved. QA/main were not switched, committed to, merged into or pushed.

Included from Aryu: BackendSetupPanel.jsx, hrmsApi.js, hrms-api.test.mjs, API wiring in TenantOnboarding.jsx, Vite proxy configuration and environment examples, plus his existing backend/Docker/docs. Those backend files have no local edits. Our work remains uncommitted and unstaged. No dependencies changed as part of this synchronization.

### Optional company setup API connection

Normal **5173** keeps the existing preview default: no API connection unless configured. Attendance & Leave remains browser-local regardless of this company-setup setting. For the real local company backend, follow [Aryu's integration runbook](../../../docs/integration/RUN-FRONTEND-WITH-BACKEND.md). Do not reset existing demo containers or volumes merely to turn the frontend option on.

For an existing backend on port 8001, the frontend's ignored .env.local can contain:

```dotenv
VITE_HRMS_API=on
VITE_API_PROXY_TARGET=http://127.0.0.1:8001
```

Restart Vite after changing those settings. For hosted use, the integration runbook describes the public hrmsApi.enabled/baseUrl runtime settings; the existing adminPortalUrl setting is separate. No real credentials belong in VITE_* settings. API mode adds Step 10's server sign-in and Check -> Save -> Go live panel; it does not add API calls to the Attendance & Leave module.

### Combined validation and remaining limits

**62 tenant tests, 26 admin tests, both production builds and git diff --check passed.** The new total includes Aryu's four API-client tests alongside our 21 attendance/leave/XLSX cases. Existing large lazy Excel chunk and admin config.js bundling notices remain.

The combined app was browser-tested at an isolated temporary origin on port 5175, without editing .env.local or public/config.js. Checks passed: XLSX download/valid import and operation JSON; five-section policy creation/review; employee-scoped application for one day; HR approval and balance 12 allocated / 1 used / 11 available; reload persistence; and bank confirmation masking/show-hide controls. The actual BackendSetupPanel actions, not only the earlier fixture, fit inside their card at 390 px. A temporary synthetic API exercised sign-in and Check/Save/Go live button transitions; it had no database. No real HRMS server answered on local ports 8000/8001/8003, so a real-backend/database end-to-end run is still required. Temporary 5175/API test services were stopped; the normal 5173/5174 servers remain available. Synthetic test data belongs only to that isolated browser origin.

PEAKHRMS-224: masking and mobile wrapping remain fixed. The wrong-password response still says "Sign-in expired or missing" and is explicitly not fixed by this synchronization. No Jira updates, commit, push or deployment.

## Review action buttons on phones — 2026-12-10

PEAKHRMS-224 layout fix: src/onboarding.css now wraps action groups inside the company setup Review & go live cards. Buttons stay inside the card, allow long labels to wrap, and the direct Check/Save/Go live row has internal spacing. The change is scoped to .ob-review-layout; action strips elsewhere and Attendance & Leave are untouched. No JSX, API integration or submission logic was added for this layout fix.

Initially inspected the integrated frontend at commit 63db025 through GitHub read-only: BackendSetupPanel.jsx renders the three buttons inside .ob-section__actions, using the same shared stylesheet. Before that integration was brought into this checkout, its exact container/button-class layout and labels were reproduced in a temporary non-interactive local fixture. Before the fix, the 390 px fixture row had 396 px of content in 322 px of space, clipping Go live behind sideways scrolling. After the fix, all buttons fit and wrap at 390 px and 320 px; at 1280 px they remain on one row. The fixture was removed after verification. The later combined-branch check above also verifies the actual integrated action row at 390 px.

This is a CSS-level fix for the reported integrated layout. The combined-branch check above exercises its server-action UI against a synthetic API; a real-backend end-to-end check remains required. The wrong-password message from PEAKHRMS-224 remains pending. Keep this section and its change-log entry with the review-action CSS hunks for a future bug-only commit; leave Attendance & Leave hunks unstaged. No commit, push, Jira update, QA/main merge or deployment.

## Bank account confirmation masking — 2026-12-10

PEAKHRMS-224 partial fix: Company setup -> Step 4 Bank accounts -> Add account masks both **Account number** and **Confirm account number** by default. Each field has an independent eye button to show/hide the entered value. Visibility resets to hidden when the form is reopened. src/TenantOnboarding.jsx provides the local visibility state and accessible Show/Hide labels; src/onboarding.css positions the controls and provides keyboard focus styling. Matching/required-field validation, account saving and the existing last-four-digit cards are unchanged. This masks the display; it does not add encryption or change API/storage behaviour.

This small frontend fix is separate from the uncommitted Attendance & Leave work below. A future bug-only commit must stage only src/TenantOnboarding.jsx, the account-input/review-action rules in src/onboarding.css and the PEAKHRMS-224 sections of this README; do not stage the whole README or use git add . because it also contains Attendance & Leave documentation. The Step 10 sign-in message remains pending; the phone button wrapping is documented separately above. No backend, dependency, Jira status, commit, push or deployment changes.

## Attendance & Leave — IN PROGRESS / local draft, not in this commit — 2026-12-10

Current branch: **codex/attendance-leave-frontend**, created from QA a91136e and now including Aryu's integration commit 63db025. The shared module replaces the static Hotel Vivek attendance/leave paths and new-group inline forms. Entry points are Attendance (W10), Leave (W11), Approvals (W26) and employee Apply for leave. Detailed implementation and backend handoff (local uncommitted ATTENDANCE_LEAVE_HANDOFF.md, next commit).

HR has **Import attendance** for one day or an inclusive date range, row validation/preview, per-record discrepancy confirmation, exceptions and correction history. **Sync today's attendance** shows an integration-pending toast only. The missed-punch concept is removed, not relabelled. Leave includes requests/balances/calendar, detailed versioned policies with five review sections, an employee application form, staged approvals and pending-request withdrawal. Group timezone determines today. HR has separate **Apply for my leave** and **Apply on behalf of an employee** actions. Master admin links the HR Manager preview to an employee in Company setup → Step 8 → HR Manager employee link.

Every completed data-changing form ends in **Download JSON**: validation -> localStorage save -> operation export. Key: **peak-attendance-leave-v1:<tenant ID>**. It stores isolated module records and a minimal directory snapshot, not credentials or employee financial identifiers. Navigation/filter clicks do not create data. Browser/profile/origin storage is separate from S3 and backend databases; actual APIs, attachments and biometric sync are not connected. Storage/validation failure is explicit, and stale-tab writes are refused.

New source under src/features/attendance-leave/ contains the shared UI/CSS, pure model, actual XLSX reader/template, storage hook, Hotel Vivek sample adapter and lazy-loading entry. Existing App.jsx, GroupWorkspace.jsx, TenantLogin.jsx, tenantWorkspaceModel.js and preview content connect the flows and remove retired wording. Package/lockfile add **exceljs 4.4.0**; previously locked dependency versions are unchanged. Admin changes are customer-facing invitation text only. No backend, infrastructure, schema, API, Docker, QA/main, commit or push changes.

## Hosted workspace configuration — 2026-12-09

Local defaults remain admin **5174** -> tenant **5173**. A hosted tenant must set public/config.js to window.__PEAK_TENANT_CONFIG__ = { adminPortalUrl: 'https://YOUR-ADMIN-DOMAIN/' }; the admin deployment must set its existing tenantPreviewUrl to the real tenant frontend URL. Runtime config overrides VITE_ADMIN_PORTAL_URL. Hosted pages no longer silently default to a local peer. For the current CloudFront admin and an intentional local tenant test, see [Ranjit's deployment instructions](../../peak/frontend/docs/HOSTED_WORKSPACE_DEPLOYMENT.md). No production tenant URL has been invented or deployed. Feature-branch publication and a draft PR were authorized on 2026-12-09; no QA/main merge or deployment is included. The demo bridge remains a frontend preview.

Updated **2026-12-11** (Asia/Kolkata). Active feature branch: **codex/attendance-leave-frontend**.

**Company setup is a preview by default, with an optional Step 10 API connection supplied by Aryu's integration commit. Attendance & Leave remains frontend-only. Real invitation delivery and the hosted identity flow remain dependencies. The separate admin portal has S3 configuration upload. Earlier PR/phase entries below describe their historical delivery state; this combined branch has not been committed or pushed.**

Port **5173 is the tenant HRMS app**. The old platform console is removed. Port **5174 is the only Peak admin portal**, in the independent services/peak/frontend package. This integration branch includes both services; the earlier codex/company-setup-hierarchy-employees and features/p_admin_portal branches remain preserved.

## Run and demonstrate

Run the admin app in one terminal:

```powershell
cd D:\Apps\HRMS\services\peak\frontend
npm.cmd ci
npm.cmd run dev
```

Run this tenant app in another:

```powershell
cd D:\Apps\HRMS\services\hrms-core\frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Start at **http://127.0.0.1:5174/** → Tenant workspaces → **Open workspace** on a Ready demo tenant. The new 5173 tab receives that group's configuration and shows its branded role picker. **Master admin opens Company setup; HR Manager uses employee import/directory and operations.** Newly configured groups need a local simulated Ready deployment status before Open workspace is enabled; View tenant → Demo controls provides that status simulation. It does not provision AWS resources.

Opening **http://127.0.0.1:5173/** directly shows Hotel Vivek's sample tenant login. It no longer shows a client list or six-step onboarding. Client screens contain no navigation to Peak admin. Switch role / sign out returns to the selected tenant’s own role picker. Platform operators keep their separate 5174 tab open. The actual sample Hotel Vivek retains its legacy screens and saved setup; other tenant IDs use their own empty setup/operational records.

See the [demo bridge handoff](../../peak/frontend/docs/DEMO_WORKSPACE_HANDOFF.md) for public URL settings, exact message checks, data lifetimes, error recovery, files and integration boundaries. Defaults require no environment file. For different URLs, configure VITE_ADMIN_PORTAL_URL here and VITE_TENANT_PREVIEW_URL in the admin app; use the exact same hostname/ports in the browser. The Vite config retains its existing /api proxy, but these preview flows make no backend API calls.

## Company setup and employee onboarding

Send backend integrators the focused [Ten-step company setup handoff](COMPANY_SETUP_10_STEP_HANDOFF.md), updated **2026-12-09**, for the preview GUI contract: fields, validation, local data, shared navigation, Masters and RID mapping. For the later optional Step 10 API connection, use [Aryu's integration runbook](../../../docs/integration/RUN-FRONTEND-WITH-BACKEND.md) and the combined-branch notes above. The separate admin portal's S3 configuration upload does not itself connect company setup to the API.

Phases 6–7 remain implemented: nested legal companies and same-company outlets, stable parent IDs, cycle/orphan validation, searchable hierarchy/review, individual employee creation and CSV import sharing numbering/validation/records. Hotel Vivek Add employee and Import open the correct screens. See [Phase 6–7 handoff](PHASE6_7_HANDOFF.md) for fields, parent-to-RID mapping, module scope and backend dependencies.

Step 10's **Download setup JSON** still exports the selected tenant's ten-step setup using peak-hrms.setup-preview. No backend client or go-live is created. Export Excel to CSV before import; validation, correction and record creation are local. The separate sensitive-field/history/effective-date Jira work is not claimed complete.

## Persistence and retired previews

- The admin portal owns its separate sample/configuration localStorage on **5174**. Six-step onboarding and invitation previews live there; saving configuration also uploads JSON to S3 when its upload endpoint is configured. That separate upload does not persist ten-step company setup or provision a tenant.
- The bridge stores only the selected projected configuration in this tab's **sessionStorage**, key peak-tenant-demo-handoff-v1. Reload restores branding and returns to role selection. This cache contains no employee/module records or authentication secrets.
- New-group setup, operational records and role sessions remain React state and reset on reload. Reopen through the portal for updated branding/configuration. There is no ongoing two-way sync.
- Hotel Vivek keeps its sample setup under the existing peak-tenant-onboarding-v3 localStorage key. It is not applied to other tenant IDs.
- Old peak-demo-groups-v1 and peak-admin-invitations-v1 browser records are not deleted or silently imported. The old tenant PlatformConsole.jsx is removed; earlier invitation/export/storage helper files and tests remain historical references with no mounted admin route.
- [GROUP_ONBOARDING_HANDOFF.md](GROUP_ONBOARDING_HANDOFF.md), [ONBOARDING_API_HANDOFF.md](ONBOARDING_API_HANDOFF.md), [FIRST_ADMIN_INVITATION_HANDOFF.md](FIRST_ADMIN_INVITATION_HANDOFF.md) and [RUN-WIREFRAMES.md](RUN-WIREFRAMES.md) contain older workflow/ZIP history. Use the current bridge guide above for today's entry flow. The older six-step download/custom invitation screens are not active on 5173.

## Checks and documentation

Run npm test and npm run build from this folder. The full combined checkout checks protocol parity between independent services; the parity test skips if this tenant folder is copied out alone. No dependency versions were changed.

Every frontend change must update this README with a dated description, file/screen scope, actual validation and remaining dependencies, as recorded in [AGENTS.md](AGENTS.md). AGENTS.md was not edited by this change.

## Data model reference

- [Original-format updated HTML](docs/Hotel%20Vivek%20HRMS%20data%20model%20(updated).html): the original styling, fonts, navigation, domain diagrams, field dictionaries, filters and SQL/Mermaid copy controls, with current schema fields and capture mappings. The requested destination is `C:\Users\Niraj Gurav\Downloads\Hotel Vivek HRMS data model (1).html`; an [untouched original backup](docs/source-backups/Hotel%20Vivek%20HRMS%20data%20model%20(original-2026-12-02).html) is retained in this checkout. Recreate the working copy with `node scripts/update-original-model-reference.mjs`; copying it back to Downloads is a separate explicit file operation.
- [Interactive HTML reference](docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html): group/company, people/access, change/go-live and React-state diagram views; searchable/filterable table fields; screen mapping, import columns and integration gaps. Open the file directly in a browser, or visit `/docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html` while the Vite server is running.
- [Machine-readable model JSON](docs/hrms-data-model-2026-12-02.json): 40 tables, 563 stored columns, 87 logical relationships, 35 employee-import columns and 13 screen-group mappings.
- [Editable Mermaid ER source](docs/hrms-data-model-2026-12-02.mmd): full extracted table/column reference and logical relationships. These are application references, not asserted physical SQL foreign-key constraints.
- [Generator](scripts/generate-model-reference.mjs) and [HTML template](scripts/model-reference.template.html): reproducible document source. From this frontend folder, run `node scripts/generate-model-reference.mjs`.

The generator reads backend Git objects at `5b947926723c150c0285fe4d0c61c1dad48804ba` and labels the UI baseline as `c1485d0`. That backend commit must be available in the local Git repository; fetching its branch may be necessary on another developer's machine. Regeneration does not fetch, import or execute backend modules, switch branches, write SQL, or migrate a database. Frontend mappings are curated against the current screens and must be reviewed when the app changes.

The separate frontend-alignment companion embeds its data and SVG renderer, so its diagrams and filters do not need a runtime CDN. Google Fonts is optional; system fonts are used when unavailable. The original-format update preserves the source file's Mermaid CDN and font imports instead. Both references separate deployed client configuration, nested legal entities and frontend-only module collections, and mark effective-date/reason forms, history views and consistent sensitive-value masking as pending Jira work.

## Change log

### 2026-12-30 — Company setup, attendance and leave

Based on Aryu’s `3f5e03a`. These fixes change frontend validation and rendering only. No new dependencies, API endpoints, migrations or changes to the attendance storage version are required.

#### PEAKHRMS-257 — Check joining dates before Step 10

- `src/employeePersonalDetails.js` now checks DOB and joining date together. The minimum joining date is 1 January 1950. Employees must be at least 18 today and on their joining date. A person born on 29 February turns 18 on 1 March in a non-leap year. Dates are compared as calendar days. The browser supplies today's date. The server remains authoritative on save.
- `src/SingleEmployeeDialog.jsx`, `src/TenantOnboarding.jsx` and `src/tenantImport.js` use these rules in Step 9, the directory, CSV validation, row corrections and setup review. Edit details can correct the joining date while retaining the employee number and job assignment. No automatic edits to saved people.

#### PEAKHRMS-258 — One holiday per calendar date

- `src/holidayCalendarImport.js` compares dates in the current setup calendar, including older display dates. `src/TenantOnboarding.jsx` uses ISO dates for new entries. Manual entry, Excel import and Copy last year all prevent duplicates. Existing repeats are reported together and remain available for manual cleanup.
- Step 7 stays incomplete and Step 10 links back to it. `src/BackendSetupPanel.jsx` disables server check, save and launch while duplicates remain. Loading a saved setup remains available.

#### PEAKHRMS-259 — Review unconfirmed employment endings

- `src/tenantWorkspaceModel.js` carries the last working day from the employee's non-cancelled exit into the attendance directory. `src/features/attendance-leave/model.js` checks each L against its own attendance date. A missing, invalid, cancelled or later exit cannot justify the mark. A settled exit with a matching date is allowed even when the employee is listed as Exited.
- `src/features/attendance-leave/AttendanceLeave.jsx` separates blocked L rows from the J and X alerts that HR can review after import. Older saved L records without supporting dates appear in exceptions and are preserved. PEAKHRMS-255 must enforce the same rule on the server. Overnight punch interpretation remains pending.

#### PEAKHRMS-260 — Restore the opening carry dialog

- Removed the undefined missed-leave reference in `AttendanceLeave.jsx`. HR sees eligible quota owners, a required reason and the policy cap. Switching employee clears the previous person's amount and reason. `model.js` also rejects blank amounts and whitespace-only reasons. The browser stores the adjustment and downloads the JSON. No previous-year records are fetched.

#### Verification

- Run `npm test` and `npm run build` from `services/hrms-core/frontend`. The branch contains 140 frontend tests. The local development suite passed all 147, including seven additional local-only tests. Regression tests cover employee dates, holiday conflicts, Excel L marks, carry validation and dialog rendering in `tests/employee-personal-details.test.mjs`, `tests/holiday-calendar.test.mjs`, `tests/attendance-excel.test.mjs`, `tests/attendance-leave.test.mjs` and `tests/opening-carry.test.mjs`.
- Isolated Chrome sessions verified add, edit and CSV errors, manual and Excel holiday conflicts and both repeated dates in Step 10. Single-day and two-day imports covered 13 employees. Of 26 rows, 25 saved to an empty register including one supported L. The unsupported L was excluded. A repeat against existing records skipped 25 without overwriting them.
- Recorded opening carry for all 13 employees and checked each downloaded employee ID, amount and reason. Verified required reason, cap and repeat submission after refresh. The production build passed with the ExcelJS chunk size advisory. No demo controls or fixture identifiers were found in the build. No live API, database or hosted QA changes were tested.
- A second two-day browser check used 13 employees with 24 existing employee/date records. Of 26 incoming rows, HR skipped two blocked L marks (one missing exit and one day before the exit). The L on the actual leaving date was valid. Leaving all replacement boxes clear preserved the 24 existing records.
- On the Balances screen, a policy without carry-forward correctly disabled entry. With a five-day cap, a blank reason and six days were refused. Adding two days to a 12-day balance showed 14 after refresh and a second entry was refused.

**Handoff to Aryu** — The frontend checks use the same age and date boundaries as `3f5e03a`. Recheck Step 10 against your configured API. For PEAKHRMS-255, validate every L against the authoritative leaving date, even when the browser preview was valid. For leave integration, enforce the quota owner, leave year, cap, reason and duplicate checks on the server. See [attendance and leave handoff](ATTENDANCE_LEAVE_HANDOFF.md).

### 2026-12-24 — PEAKHRMS-238 biometric codes in single-day and bulk imports

- **Attendance → Import attendance.** `src/features/attendance-leave/excel.js` reads Gerald's six marks on either side of an IN/OUT pair. The preview distinguishes blocked records from J and X entries that HR can save and review. See [Biometric codes and HR review](#biometric-codes-and-hr-review) for the mapping, examples and pending overnight decision.
- **Register, exceptions and history.** `AttendanceLeave.jsx` shows the code and status. `model.js` preserves the optional `biometricCode` field in browser storage, import JSON, comparisons and prior values. Existing rows without codes still work. A marked day has `hours: null`. Half days also trigger an exception if they conflict with approved leave. No backend, employee status, payroll, dependency or deployment changes.
- **Verification.** All 135 frontend tests passed in the combined PEAKHRMS-238 and PEAKHRMS-249 handoff. `tests/attendance-excel.test.mjs` covers all six codes in both modes, single punches, blocked rows, storage, HR confirmation and J-to-X replacement. The Vite production build passed with its ExcelJS chunk size warning. A separate Chrome session verified single-day and date-range JSON downloads, HR review, explicit skipping of blocked rows and register display.
- **Workbook check.** Parsed the supplied report in two ranges to stay under 5,000 rows per import. A temporary roster matched its employee codes without assuming joining dates. All six marks were recognised. The check did not write to the workspace or verify real employment dates.

### 2026-12-24 — PEAKHRMS-249 employee date of birth

#### Employee birth date validation

Previously a future birth date could reach Step 10 before the server rejected the save. The shared date picker in `src/SingleEmployeeDialog.jsx` and `src/TenantOnboarding.jsx` now shows an inline error and blocks submission in Add employee, Edit details and Edit row. The shared checks in `src/employeePersonalDetails.js` also cover CSV validation, final import and setup review. Existing records remain unchanged until corrected.

**How to retest**

1. In **Company setup → Step 9 → Add employee**, enter tomorrow's date. Expect “Date of birth cannot be in the future.” The form stays open and keeps the other fields. Repeat in **Employee directory → Add employee**.
2. Try **31 December 1899**. Expect a message stating that the earliest allowed date is 1 January 1900. The original calendar check included both endpoints. The minimum-age rule introduced on 30 December now rejects a DOB of today. Correct the value and save. Reopen **Edit details** to verify it.
3. Import a CSV with a future DOB in either supported format. Check that the row reports a `date_of_birth` issue. Use **Edit row** to correct it and revalidate before importing.

**Scope.** This is frontend validation. The server independently checks its own calendar date, which may differ near midnight in another time zone. There is no new minimum employment age or joining-date rule. The API payload, dependencies and database are unchanged by this fix.

**Verification.** Added boundary and regression cases in `tests/employee-personal-details.test.mjs`. All 132 frontend tests passed in the isolated DOB check before the combined handoff. The production build passed with Vite's large chunk warning. Chrome checks covered both Add employee screens and Step 9 Edit details, including rejection, correction and reopening the saved record. CSV was checked through automated tests. No backend tests were run for this frontend fix.

### 2026-12-18 — Keep Hotel Vivek reset controls local

The tenant workspace previously showed its reset and undo panel to Hotel Vivek master admins on hosted sites. In `src/App.jsx`, the whole panel now requires a development build served from localhost, 127.0.0.1 or IPv6 loopback. This changes panel visibility only. Existing employee records and browser storage keep their previous behaviour.

Validation: 128 frontend tests passed. The production build succeeded, and its JavaScript assets contained none of the local panel or button labels.

### 2026-12-18 — Handoff for Aryu

The feature commit is `66fe44f` on `codex/attendance-leave-frontend`. From the repository root, run `npm ci --prefix services/hrms-core/frontend`, then `npm --prefix services/hrms-core/frontend run dev`. Open the [tenant app on port 5173](http://127.0.0.1:5173/). For leave testing, use an active employee with an approved policy covering the test dates and enough balance.

| Flow | Acceptance check |
| --- | --- |
| Bulk holidays | As Master admin, open **Company setup → Step 7 → Holiday calendar → Add holiday → Import calendar**. Import the [Excel template](public/templates/holiday-calendar.xlsx) into an empty calendar. Expect three additions. Select the same file again and expect three duplicates skipped. |
| Edit a pending request | As the employee, open **Leave → Requests → View → Edit request** before the first approval decision. Change a full day to a half day if the policy allows it. Verify the request ID stays the same and only half a day is reserved. |
| Missed leave | Follow the [Riya walkthrough](#test-a-missed-leave-request-as-riya). Verify that a blank late reason blocks submission and that HR can approve or reject the request even if the policy normally routes leave to another role. |

### 2026-12-20 — PEAKHRMS-248 employment type codes and corrections

The employee forms previously sent the display name Permanent. The setup wizard expected PERM and could reject the entire save. The tenant frontend now follows the Step 5 mapping in `setup_submit.py` at `de96444`. See [employee employment types](#employee-employment-types) for the test procedure.

- `src/employmentTypes.js` centralises code mapping, legacy value handling and duplicate code checks. `TenantOnboarding.jsx`, `SingleEmployeeDialog.jsx`, `GroupWorkspace.jsx` and `employeePersonalDetails.js` support configured options, editing and clearing.
- `tenantImport.js` and `tenantSetupExport.js` normalise CSV, manual entry and older browser records for the wizard. `tenantWorkspaceModel.js` supplies readable names for directory and leave eligibility. `BackendSetupPanel.jsx` surfaces employment type errors before submission.
- A clean export of the staged frontend passed all 130 tests and the production build. Chrome checks covered changing and clearing through both editors, downloading Step 10 JSON, and adding a Part-time employee with joining date 2026-12-07. The export contained PART and the original date. Database saves and Postman remain pending.

**Backend handoff.** These leave actions currently save in the browser and download JSON. Use `src/features/attendance-leave/model.js` and `tests/attendance-leave.test.mjs` as the reference for server-side validation. For edits, check request ownership, pending status, the first approval decision and `editVersion` before replacing the reservation. For late submissions, validate the employee’s dates and reason on the server and route the request to HR. Preserve the original policy snapshot for audit. The frontend exports `missedLeave` on the request.

**Verification.** The isolated feature commit passed all 128 frontend tests and the production build. To repeat those checks, run `npm --prefix services/hrms-core/frontend test` and `npm --prefix services/hrms-core/frontend run build`.

### 2026-12-18 — Missed-leave demo walkthrough

Added the employee-to-HR test steps above and linked them from the repository README. The walkthrough includes the two roles, a sample date and reason, and the expected balance after each decision. This documentation update uses the previously verified Riya scenario.

### 2026-12-18 — Employee missed-leave requests go to HR

In **Employee → Leave → Apply for leave**, select dates entirely before today in the tenant timezone. The form requires a **Reason for late application** even when the leave type normally makes the reason optional. The employee can submit without advance notice. The effective policy, service eligibility, leave balance, overlap, holiday, duration and document checks still apply. Submit current or future days separately under the normal policy route. A fresh request is distinct from an edit to past dates on a pending request.

HR opens **Leave → Approvals → View** to read the reason and approve or reject the pending request. The request and its downloaded JSON carry `missedLeave: true`. The frontend uses that flag to route it to HR while retaining the original policy snapshot. Existing records without the flag follow their saved policy route. Approval moves reserved days into used leave; rejection releases the reservation. This is a browser-local approval workflow.

Validation: 131 frontend tests passed and the production build succeeded. In isolated Chrome on 18 December, Riya Demo applied for 16 December under a policy normally requiring GM approval and three days’ notice. The form blocked an empty reason. HR saw her explanation in the approval inbox, approved the single request, and the decision persisted after refresh.

### 2026-12-18 — Clear date warning for pending leave edits

In **Leave → Requests → View → Edit request**, changing the range to one that starts in the past shows one message: “Past leave dates can’t be changed.” Keeping the original dates allows an employee to correct the reason on their own pending request before the first approval decision. They can also move the request to an eligible current or future date. The later missed-leave feature above covers fresh employee applications for past dates. A zero-day notice policy permits same-day applications.

The change is in the frontend leave form and its shared validation model. In an isolated Chrome session dated 18 December, extending Riya Demo’s 15 December request to 16 December showed exactly one warning. Restoring the original date and editing her reason saved successfully. The fresh application form blocked a past start date. All 130 frontend tests and the production build passed.

### 2026-12-18 — Bulk holiday calendar and employee leave request edits

- **Company setup → Step 7 → Holiday calendar → Add holiday** opens a choice. **Add holiday** keeps the existing single-date form. **Import calendar** offers a [downloadable Excel workbook](public/templates/holiday-calendar.xlsx). Replace the three illustrative rows with the dates approved by your company. Keep the sheet name `Holidays` and the row-one headers `Date`, `Holiday name`, `Type`. Dates accept Excel date cells or ISO text (`YYYY-MM-DD`). The supported holiday types are National, Paid and Optional.
- Selecting the file previews the counts. **Import holidays** adds the new rows to the same company setup calendar used by leave calculations. Existing entries and repeated rows with the same date, name and type are skipped. A conflicting type or invalid row blocks the entire import and identifies the row. The limit is 5 MB and 5,000 rows. Calendar coverage still uses the existing **Apply to all outlets** control.
- **Leave → Requests → View → Edit request** lets an employee, including the linked HR Manager applying personally, update a self-submitted request awaiting its first decision. The existing approval-queue status is **Pending**. **Update request & download JSON** rechecks dates, policy, attachments, overlap and available quota. It replaces the existing reservation, preserves the request ID and original submission time, and records who updated it. A request submitted on another person’s behalf is outside this employee edit flow. Once any approval stage records a decision, or the request is withdrawn, editing is locked.
- Implementation lives in `HolidayActions.jsx`, `holidayCalendarImport.js` and `features/attendance-leave/`. Both flows use the existing tenant frontend storage and export paths. No new API or database changes.
- Validation: 129 frontend tests passed and the production build succeeded. In an isolated browser on port 5173, opened single-holiday entry, imported all three Excel rows, verified repeat-upload duplicate handling, submitted Asha’s leave, edited it to half a day, approved it as HR and verified the edit action disappeared.

### 2026-12-17 — Available leave across a scheduled policy revision

In **Apply for leave**, **Apply for my leave** and the on-behalf form, the leave start date selects the policy rules for the request. **Available now** uses the allowance already earned as of today. When a later revision starts during the same leave year, the balance follows the employee’s existing paid quota under the same policy. Pending reservations and approved usage are deducted once. Future increases, credits for newly eligible employees and next year's entitlements are excluded from today's allocation.

For Hotel Vivek, selecting 18 December on 17 December uses DEMO 2 v3 for the application and the available Casual leave from v2 for the balance check. This calculation runs in `src/features/attendance-leave/model.js` for both preview and submission. Existing policy versions, application snapshots and stored records require no migration.

Verified with both approved policy exports in an isolated browser. Asha’s employee application and Sam’s HR self-service application each showed 12 days for both start dates. Each two-day submission exported v3 and left 10 days for that employee. The regression test also covers approval, a future allowance increase, next-year leave and an employee joining after the balance date. All 123 tenant tests and the production build passed.

### 2026-12-17 — Employment type on employee records

In **Company setup → Employees** or **Employee directory → Add employee**, choose the person’s employment type when known. To update an existing employee as HR Manager or Master admin, open **Employee directory**, click their row, choose **Edit employment type** and save. The original employee number and linked HR identity are preserved. Reopen the leave form and choose a date covered by an approved policy to check eligibility.

The employee form and leave policy coverage picker share the standard categories and the tenant’s configured employment types. New setup records use the existing CSV field `employment_type_code`. The directory also reads the older `employment_type` field. A blank value stays unspecified until HR supplies it. The change affects the tenant frontend and its local employee data.

Updated `SingleEmployeeDialog.jsx`, `GroupWorkspace.jsx`, `tenantWorkspaceModel.js` and the leave policy editor. All 122 tenant tests and the production build passed. An isolated browser test added an employee with a tenant-defined type, updated two existing employees, and verified Casual leave for both under an approved policy limited to their employment type.

### 2026-12-17 — HR identity and Master admin policy review

The workspace sidebar and personal leave both use the active HR employee linked in **Company setup → Users & roles**. For an unlinked HR session the sidebar displays the role name. The HR Manager creates, edits and resaves policy drafts. In **Leave → Leave policies**, the Master admin opens **Review for approval**, reads the draft and chooses **Approve policy & download JSON**. If it needs changes, contact HR and leave the draft pending. HR edits and saves the same version for another review. This frontend workflow sends no notification.

Only an approved, active policy effective on the requested start date can supply leave types. The employee must also match its coverage and service rules. A previous version can remain applicable until its successor takes effect. The policy’s leave-request approvers govern individual requests separately from Master admin approval of the policy. Older Master-admin-authored drafts can be reopened and saved by HR before review.

Updated the workspace identity in `GroupWorkspace.jsx`, review actions and role checks in `src/features/attendance-leave`, and frontend role tests. All 121 tenant tests and the production build passed. An isolated browser test verified the linked HR name, personal leave identity, read-only Master admin review, approval and subsequent availability of Casual leave.

### 2026-12-17 — Import attendance for a date range

1. Open **HR Manager → Attendance → Import attendance**. **Single day** uses the date selected on the register.
2. For several days, select **Date range**, enter **From date** and **To date**, and choose the biometric Excel file once. Both dates are included. HR can adjust either date and preview the same file again. The last date can be today in the workspace timezone or earlier.
3. Review the employee code, date and punches for each row. For example, selecting 15–17 December in a monthly export includes dated punches and marks for those three days across the report sheets. A missing day or empty IN/OUT pair creates no attendance record. Ambiguous marks and duplicate employee/date pairs require review. The limit is 5,000 employee/date records per biometric import and 5 MB per workbook.
4. Choose any saved values to replace by employee **and date**. Identical rows are skipped. Click **Download JSON** to save one batch in this browser and export its results. A multi-day batch includes `dateFrom`, `dateTo` and `dates` (the distinct dates submitted after validation). Each inserted or replaced record carries its own date. Single-day batches keep `date`.

Verified with the frontend test suite and a browser import. The browser check covered changing dates after choosing the file, rejecting a reversed range, comparing JSON with browser storage, repeating an upload, and approving a correction for just one date.

### 2026-12-17 — Direct import of prefixed Excel exports

In **HR Manager → Attendance → Import attendance**, HR can choose the original biometric workbook even when its exporter uses a namespace prefix such as `x:workbook`. If ExcelJS cannot open the workbook or returns no worksheets, the frontend retries with an in-memory copy whose SpreadsheetML element names ExcelJS recognizes. The original file stays on disk. Employee matching, date selection, discrepancy review and saving use the existing import flow.

The retry is loaded on demand from `src/features/attendance-leave/prefixedWorkbook.js`. JSZip and Saxes are now explicit frontend dependencies at the versions already in the lockfile. This supports the prefixed XML workbook format seen in the Asha sample. Legacy binary XLS is a separate format.

All 119 frontend tests passed and the production build succeeded. A regression test uses the original synthetic workbook from Downloads. In the browser, selecting 14 or 15 December showed the date mismatch and disabled saving. Selecting 17 December displayed one valid record for employee 001, 09:00–18:00, and enabled saving.

### 2026-12-17 — Attendance import date errors

HR’s attendance import now shows the selected date and the dates found above the biometric report’s IN/OUT columns when they differ. An empty date header prompts HR to add the date. If the Excel reader cannot open the workbook, the message explains that date checking could not start and suggests saving a fresh Excel Workbook (.xlsx) copy. These checks run before saving attendance.

Updated the biometric reader in `src/features/attendance-leave/excel.js` and its regression tests. The production build and all 118 frontend tests passed. In the local browser demo, the 17 December Asha workbook showed the mismatch for both 14 and 15 December. Selecting 17 December displayed one valid row for employee 001 with 09:00 IN and 18:00 OUT.

### 2026-12-17 — HR leave type availability and hierarchy labels

In **Leave → Apply for my leave**, the linked HR employee’s designation and the request start date determine which approved policy supplies the leave types. **Apply on behalf of an employee** asks HR to choose the employee first, then updates the choices for that person. A disabled Leave type field now explains the next action, including selecting an employee or policy, resolving an overlap or reviewing coverage. HR can open **Review leave policies** from the application. In the saved demo, the receptionist policy supplies Casual leave and Sick leave for Asha. An HR employee with a different designation needs coverage under an approved policy effective on the application date.

Company setup steps **1, 2 and 10** display the immediate parent after a child’s name. A nested company reads “sub-entity of”, a direct outlet reads “outlet of”, and a nested outlet reads “sub-outlet of”. The labels use the saved parent IDs so renaming a parent updates the display. Company scope, attendance outlet filters and leave-policy coverage choices also use these labels. JSON continues to use the existing IDs and names.

The changes are in `AttendanceLeave.jsx`, `tenantHierarchy.js`, `HierarchyTree.jsx`, `TenantOnboarding.jsx` and `GroupWorkspace.jsx`. All 117 tenant frontend tests passed and the production build succeeded. An isolated browser test reproduced the blank leave type with the saved demo, approved coverage for the linked manager, and verified the employee and leave type in both application JSON downloads. The same test checked all three hierarchy labels in steps 1, 2 and 10.

### 2026-12-17 — HR personal leave and on-behalf applications

In **Company setup → Step 8 → Users & roles → HR Manager employee link**, Master admin selects an existing employee and saves. Each tenant preview has one HR Manager role. Its link lives in `workspaceData.hrManagerEmployeeId` and persists with that workspace. Imported employees need a stable employee number. An empty link, a missing record or an exited employee prevents a personal application. A production deployment with multiple HR logins will need an authenticated account-to-employee mapping.

On the Leave screen, **Apply for my leave** locks the employee, applies their assigned policy for the start date and shows their own balance even when HR is viewing a different company. **Apply on behalf of an employee** starts with an empty employee selector. Selecting an employee loads their coverage and balance. Pending requests reserve leave against the selected employee. New local request records and JSON exports include `applicationMode` and `requesterEmployeeId` alongside the requester role. Existing requests can still be read.

Implementation spans `TenantLogin.jsx`, `TenantOnboarding.jsx`, `GroupWorkspace.jsx`, `tenantWorkspaceModel.js` and `features/attendance-leave/`. All 116 frontend tests passed and the production build succeeded. In an isolated browser session we checked the unlinked message, saved the link in Step 8, signed in again, submitted one personal request and one for a different employee, and verified the separate balances.

### 2026-12-17 — Employee leave application summary

In **Employee → Apply for leave**, the summary shows the requested duration, available balance and approval role. HR’s assigned policy determines those values in the background. The application form in `src/features/attendance-leave/AttendanceLeave.jsx` omits the internal policy name and version. The duration reads “1 day” for a single day.

Validation: all 115 tenant frontend tests passed and the production build succeeded. A browser check verified that Asha’s application displayed her balance and approver without the policy label or name, including after HR resolved an overlap.

### 2026-12-16 — Employee leave policy assignment (PEAKHRMS-237)

In **Employee → Apply for leave**, the employee chooses a leave type. Changing the start date recalculates which approved, active policy version covers the employee on that date. Coverage includes company, outlet, department, designation, employment category, probation and minimum service.

With one match, assignment is automatic. With zero matches, the form asks the employee to contact HR about coverage. With multiple matches and no valid HR assignment, the form blocks submission. To resolve this, open **HR Manager or Master admin → Leave → Leave policies → Overlapping policy assignments**, select the leave start date, find the employee, choose the policy and click **Assign & download JSON**. The employee can then reopen the form in the same browser. HR can use the same panel to change the assignment. Selecting a policy when applying on behalf of an employee applies to that request only.

The assignment is a tenant-local preference for that employee and policy ID. It follows approved versions only while the chosen policy is eligible. A single eligible policy always applies automatically. Existing requests retain their saved version and balances. Older browser records load with no explicit assignments. The model and employee/HR screens are in `src/features/attendance-leave/model.js` and `AttendanceLeave.jsx`. The JSON operation is `employee-leave-policy-assigned`. Cross-device assignments and server enforcement depend on the leave API.

Validation: all 115 tenant tests passed and the production build succeeded. An isolated Hotel Vivek browser test covered zero and one matching policy, an overlap that blocked submission, HR resolution, and Asha reopening the form with her read-only policy and 11 days available.

### 2026-12-16 — PEAKHRMS-237 leave policy setup and approval

The tenant Leave screen lists policy versions in a payroll-style review table with designation coverage, leave types, effective date, status and actions. HR can save and reopen a draft. Approval activates its configured status on the effective date. Draft revisions leave the previous approved version available to employees. Previously saved policies without approval metadata retain their existing availability. Each application keeps its original policy snapshot.

**Local walkthrough**

1. As **HR Manager**, open **Leave → Create leave policy**. Under **Coverage & eligibility**, select a designation configured in Company setup. Empty selection covers all designations. Coverage also respects the selected companies, outlets, departments and employment categories.
2. Under **Leave types**, give Casual leave (CL) an annual quota of 12 days. Add Sick leave (SL), choose **Share with Casual leave**, and set **Reason required above (days)** to 1 for SL. Both types draw from the same entitlement, negative allowance and opening carry. Each keeps its own application limits, notice and reason rule.
3. Set the employee request approver, review the rules, then choose **Save draft & download JSON**. Refresh and open **Leave policies → Edit draft** to continue editing the same version.
4. Switch to **Master admin** in the same tenant and browser. Open **Leave → Leave policies → Review for approval → Approve policy & download JSON**. For a change, ask HR to edit and save the draft, then reopen it for approval.
5. As an employee with the selected designation, apply for one chargeable day of SL. At a threshold of 1 the reason is optional for one day and required above one day. A pending one-day request reserves one day from the common quota. With 12 days allocated and no previous usage, Balances shows 11 available. An employee outside the designation scope cannot select the policy. Review the application under the approval role configured in step 3.

**Implementation and handoff.** The editor, policy review table and employee form live in `src/features/attendance-leave/AttendanceLeave.jsx`. The leave model in the same folder handles draft edits, approval, designation matching, shared quota accounting and chargeable-day validation. `leave-policy-draft` and `leave-policy-approved` export separate JSON operations through the tenant’s existing browser store. Aryu’s API must provide durable shared records, authenticated reviewer identity and server-side validation. The local role switch demonstrates both sides on one browser.

**Validation.** All 113 tenant frontend tests passed and the production build succeeded. New regression cases cover draft persistence and approval, eligibility, legacy policies, revision continuity, shared usage and carry, and exact reason-threshold boundaries. Vite still reports its existing lazy ExcelJS chunk-size warning. The walkthrough above is a manual QA path.

### 2026-12-16 — PEAKHRMS-238 attendance discrepancy review and upload age

In Attendance, pick the report date, choose Import attendance and open the biometric export. New employee/date pairs are inserted. Identical pairs are skipped. For a changed record HR sees the saved and incoming status, IN, OUT or remarks that differ. Select “Use new values” for each approved change before the final Download JSON. Unselected changes retain their saved values. Confirmation is bound to the compared values; earlier approvals cannot authorize a later change. Each replacement keeps the record ID and its correction history. Rows absent from the file remain intact.

The register displays the last successful local import in the tenant timezone and whole hours elapsed. The on-screen warning starts at 24 hours and updates while the page is open. A workspace without import history shows an empty state. An invalid file or a cancelled preview does not record a successful import. Overnight punches and vendor letter codes continue to require review.

The attendance parser and rules exist locally; the backend routers on this branch do not expose an attendance import endpoint. For shared operation, the API needs to return saved attendance by date, the latest successful tenant upload timestamp and confirmed per-row results, including conflict handling when a saved value changes after preview. Until connected, upload history and approvals for changed attendance are browser-local.

Validation: all 110 tenant frontend tests passed and the production build succeeded. Regression coverage includes the 24-hour boundary, per-row approvals, unchanged records and stale confirmations. Changes are in the attendance-leave model, AttendanceLeave.jsx and attendance-leave.test.mjs.

### 2026-12-16 — Company hierarchy, organisation order and biometric import

- **PEAKHRMS-241** — In Steps 1 and 2, select **Add below… → Company / Outlet** on a company. Both routes reuse the existing forms, parent IDs and owning-company duplicate checks. An outlet offers only a child outlet. Step 10 uses the same company and outlet labels in its read-only tree. See `HierarchyTree.jsx` and `TenantOnboarding.jsx`.
- **PEAKHRMS-242** — Step 5 opens Grades first, followed by Departments and Designations. Grade and department precede the designation in its add/edit form. Step 8 offers the same assignment order on first admin, invite and manage. These are optional setup codes saved with the preview user. Existing assignments survive edits, including historical codes. They do not grant sign-in permissions.
- **Attendance import** — In Attendance choose a register date covered by the export, then **Import attendance → Choose Excel file**. The supplied November .xls contains OOXML. The parser recognises monthly SNo/E. Code headers and date-specific IN/OUT pairs across location sheets, ignoring unrelated summary sheets. Old six-column workbooks can still be read. The template download was removed. See `src/features/attendance-leave/excel.js` and `AttendanceLeave.jsx`.
- Exact employee code matching, both working times in order, and a valid attendance date are required for biometric Present rows. Blank pairs are ignored. Letter codes, single punches, reversed times and duplicate codes for a day need review. HR can explicitly select only valid rows. Existing records default to Skip; Replace retains previous values. Saving writes locally and downloads JSON. Live uploads and biometric sync still depend on the API.
- **Validation** — Exercised the supplied report across all 30 days with a temporary matching directory; no employee fixture is included. Browser checks used three synthetic legal entities, tested parent selection and outlet creation, verified the Grades landing tab, and checked both admin creation forms. The regression suite includes multi-sheet import, historical dates, mixed time cell types and duplicate codes. All 108 tenant tests and the production build passed. An isolated HR browser session opened the original 15 November report slice and correctly blocked all rows against an empty demo directory.


### 2026-12-14 — Start the real backend alongside tenant port 5173

Started a dedicated seeded-off Compose project on loopback ports 8014/5446/9244/8094 and connected the existing frontend dev process using process-scoped API/proxy variables. Added exact startup/stop commands, local test-admin details, volume/data boundaries and verification above. Real API health, sign-in and empty saved-setup reads through the frontend proxy succeeded; Step 10 displayed the actual server connection. All 82 backend tests passed after supplying the image-excluded test package at its expected path. Full PostgreSQL UI round-trip/go-live and Postman remain pending for the guided test. No frontend implementation, backend source, `.env.local`, hosted configuration, commit or push changed.

### 2026-12-14 — Combine Aryu's saved-setup branch with local Attendance & Leave

Fast-forwarded only the Codex branch to existing commit `44cdd0e` and restored all local attendance/leave/admin drafts from a retained safety backup/stash. Imported backend files are untouched. Updated `serverSetup.js` to preserve local company/outlet reference IDs while applying server values, keeping leave coverage and existing employees linked; translated hierarchy/numbering/bank/registration company references. Updated `BackendSetupPanel.jsx` so an empty server cannot wipe a local draft and a successful load discards an older check result. Added three resume regression tests, detailed combined-flow/startup/dependency instructions above, and refreshed root README and Attendance & Leave handoff. Tenant 107 tests/build, admin 26 tests and isolated simulated-API browser resume/application/approval checks passed. Real Docker/Postman verification remains pending because Docker is unavailable here. No new project commit, push, QA/main change, data reset or deployment.

### 2026-12-11 — Prepare ten-step setup delivery; Attendance & Leave remains in progress

Documented every setup step, required values, validation, JSON/persistence, reset/undo, role access, backend limits and completed frontend fixes PEAKHRMS-224/232, including the 10-Dec ticket. Aligned Step 3 completion with the per-company registration check in Step 10 and added focused readiness tests. Prepared a runnable company-setup-only snapshot; unfinished attendance/leave implementation and dependencies remain local for the next commit. Selected-snapshot test/build results are recorded in the delivery section above. No backend changes, QA/main merge, deployment or Jira update.


### 2026-12-11 — Required employee DOB/gender and personal-field handoff

Added required date-of-birth and gender controls to single-employee entry and required last name/phone alongside first name. Shared CSV validation accepts ISO/DD-MM-YYYY DOB, stores ISO, rejects non-lowercase gender enums and preserves the fields at companySetup.employeeImport.importedRecords[]. Added CSV template/correction support, saved personal-detail editing and a Step 10 completeness check for older records. Updated test fixtures and eight focused tests; all 97 tenant tests, production build and isolated browser checks passed. Detailed field contract, examples, correction flow, validation and backend limitation are documented above. Frontend only; no commit or push.

### 2026-12-11 — Remove Hotel Vivek seed data and start an empty local workspace

Removed the sample setup, employees, metrics/activity and Hotel-only sample router; Hotel Vivek now uses the common record-driven workspace with empty defaults. Added scoped one-time archival/reset, persistent new data and recoverable Reset/Undo controls for Master admin. Removed the fixed renewal example while preserving dynamic renewals and owner assignment. Added manual first-preview-admin entry to allow a zero-user setup to be completed without seeded profiles. Root/tenant README and Attendance & Leave handoff describe exact storage boundaries and the unchanged backend first-run state. All 89 tenant tests and production build passed; isolated browser checks verified empty records, persistence, reset/undo and the setup role guard. Frontend only; no dependency/backend changes, commit or push.

### 2026-12-11 — Department company checkboxes and new-assignment validation

Added Add/Edit department company selection, stable department codes and accurate Used by tags. Filtered employee-form department choices by active status/company, reset them after company changes, and enforced the same rule for CSV checking/final saves. New/changed designation assignments reject unavailable departments while edits can retain an existing assignment; historical employees remain untouched and repeat imports remain idempotent. Shared logic, scoped checkbox styles, seven regression tests and complete behavior/storage/verification instructions are documented above. All 82 tenant tests and production build passed, plus isolated browser checks for company filtering, deactivation, persistence and historical preservation. Frontend only; no backend or dependency changes, commit or push.

### 2026-12-11 — Remove IFSC example placeholder

Removed the e.g. HDFC0001278 placeholder from the Step 4 Add bank account IFSC input in src/TenantOnboarding.jsx so the field is visually blank. Updated the current form instructions above. Verified the field definition no longer supplies a placeholder and git diff --check passes. Tests/build were not rerun for this text-only input hint removal. Required-field and IFSC format validation, saved accounts and all other work remain unchanged. Frontend only; no commit or push.

### 2026-12-11 — Open Add bank account without sample values

Removed HDFC Bank/Ooty defaults from new bank accounts and replaced the implicit Salary choice with a required Select account purpose placeholder. Documented affected fields, reopen behavior and unchanged account storage. Production build and browser checks of empty fields, masked inputs and cancel/reopen passed; no existing account was changed, and no new test/full-suite run was needed for these form defaults. No backend changes, commit or push.

### 2026-12-11 — Dynamic registration renewals with local owners

Added company-scoped expiry alerts with overdue/today/30/60-day states and strict ISO/legacy-date parsing. Added setup-user owner selection, reassignment, clearing and tenant/company-isolated local storage with visible persistence errors. Retained the hardcoded Hotel Vivek banner as a labelled frontend example with its fake assignment disabled. Scoped responsive styles keep alert text and actions readable on phones. Detailed behavior, storage, files, testing and backend dependencies are documented at the top of this README. All 75 tenant tests and the production build passed; isolated browser checks covered date edits, overdue, company filtering, owner reload/clear and 390 px controls. No backend changes, dependency changes, commit or push.

### 2026-12-11 — PEAKHRMS-232 role guards and PEAKHRMS-224 login message

Implemented the shared role/module policy, Master admin preview, role-filtered menus in both shells, guarded direct destinations and history, visible Not allowed state, and employee-only HR import. Employee mobile navigation retains appropriate links. Attendance/leave adds Master admin management support without bypassing its saved approval stages; its data contract/storage and existing HR flows remain unchanged. A login-endpoint 401 now explains incorrect credentials while protected-request 401s still identify expired/missing sessions.

Added five access-policy tests and one API-error regression test. Validation: all 68 tenant tests, the tenant production build and git diff --check passed. The existing lazy-loaded Excel bundle size warning remains. Browser evidence and real-backend limitations are described above. No backend edits, new dependencies, Jira writes, commit, push or QA/main changes.

### 2026-12-10 — Preserve local frontend work and include Aryu's integration

Backed up all 26 changed/new files, retained a safety stash, fetched only Aryu's integration ref and fast-forwarded codex/attendance-leave-frontend to existing commit 63db025. Restoring the stash auto-merged root README.md and TenantOnboarding.jsx; no unresolved conflicts remain. Reviewed the combined API panel/imports, masked account fields/eye controls, review action CSS and Attendance & Leave routing/storage. No backend source edits or additional integration code were necessary. Root README, this README and ATTENDANCE_LEAVE_HANDOFF.md distinguish optional company APIs from the local attendance/leave module and record the new baseline and tests.

Validation: 62 tenant tests, 26 admin tests, both builds and diff checks passed. Browser flows covered integrated server-panel state transitions using a temporary synthetic API, actual mobile action wrapping, attendance import/export, policy creation, employee request, approval/balance, reload persistence and eye controls. No real backend/database run was possible on the existing local ports. No new project commit or push; QA/main refs unchanged. The remaining wrong-password bug is preserved for a separate fix.

### 2026-12-10 — PEAKHRMS-224: wrap review actions within phone cards

Added scoped review-action rules in src/onboarding.css: flex-wrap, constrained/shrinkable widths, multiline labels, visible overflow instead of the mobile horizontal strip, and padding for the integrated direct-child action row. Only these CSS rules and this README were changed in this task. Existing bank-number masking/eye controls and Attendance & Leave modifications were preserved.

Browser verification reproduced the reported clipping using the integrated panel's classes and labels, then verified all three actions fit at 390/320 px and retain a single desktop row at 1280 px. The current local preview review screen fits at 390 px as well. Temporary fixture removed; browser viewport reset. The integrated authenticated flow is not installed or run here, and its wrong-password message is not changed. The tenant production build and git diff --check passed; the pre-existing lazy Excel chunk warning remains. No new automated test was added or unit suite rerun for this CSS-only change.

### 2026-12-10 — PEAKHRMS-224 follow-up: account-number visibility buttons

Added independent eye/EyeOff controls to both bank account input fields in src/TenantOnboarding.jsx, using existing Lucide icons and local component state. Each control is a non-submit button with an accessible Show/Hide name, pressed state and controlled-input reference. src/onboarding.css reserves input space for the icon and provides hover/focus styling. Visibility is never persisted. No new dependency or data-contract change.

Local browser checks passed: both inputs start masked, each can reveal/hide independently without submitting or losing its value, Space toggles the focused eye button, existing mismatch validation still refuses unequal values, and Cancel/reopen clears values and resets masking. No test account was saved. The tenant production build and git diff --check passed; the pre-existing lazy Excel chunk warning remains. No new unit test was added for this small UI change; the existing unit suite was not rerun. Attendance & Leave files remain untouched by this follow-up.

### 2026-12-10 — PEAKHRMS-224: mask confirmation during bank account entry

Changed only the Confirm account number field type in src/TenantOnboarding.jsx from the default text input to password. Browser verification on local port 5173 confirmed both account inputs are password fields and display masked dots; synthetic mismatching values still show the existing error. The test was cancelled without saving an account. The tenant production build and git diff --check passed. The existing lazy Excel chunk warning belongs to Attendance & Leave. No new automated test was added and the unit suite was not rerun for this single input-type change; earlier Attendance & Leave test results belong to that separate work.

### 2026-12-10 — Local WIP only: Attendance & Leave workflows with local JSON

Implemented the approved attendance import/sync-placeholder/exception-review, detailed HR leave policy, employee application and approval flows. The new shared module works in Hotel Vivek and independent groups, with scoped people, date/outlet/department/status filters, actual saved totals, immutable policy/application snapshots, retained correction/decision history and group-isolated local storage. The missed-punch concept is removed from active module/status/previews rather than replaced with a synonym. Company setup and backend APIs are not changed.

Final form actions are Download JSON and save local data before exporting. The fixed .xlsx template/parser handles current-day employee records, text/Excel dates, overnight times, blocking errors and explicit duplicate skip/replace. Sync only toasts. Added pinned ExcelJS 4.4.0; module/Excel runtime are lazy-loaded. Existing locked versions did not change. App/GroupWorkspace/TenantLogin route the shared module and identity previews; data/workflow/chat previews remove retired wording. The admin invitation UI uses Continue and neutral sign-in wording. Root/admin READMEs and ATTENDANCE_LEAVE_HANDOFF.md document the contract, limitations and future authenticated API integration.

Browser verification covered Excel download/invalid+valid import, JSON exports, policy review and revision, employee application and reserved balance, HR approval, attendance conflict/correction, persistence after reload, new-group isolation, and mobile/tablet layouts. Navigation/default-submit and native date-input issues found during verification were corrected before handoff. Final validation: **58 tenant tests (21 new attendance/leave/XLSX cases), 26 admin tests, both production builds and git diff --check passed**. The lazy Excel runtime produces a large-chunk build warning; it is loaded only for Excel actions. No commit, push, merge or hosted deployment.


### 2026-12-10 — Step 10 connected to the HRMS API (Save to server, read back, save again adds only what is new)

**What changed.** Step 10 (Review & go live) gets a **"Save to the HRMS server"** panel when the API is switched on
(`VITE_HRMS_API=on` in `.env.local`, or `window.__PEAK_TENANT_CONFIG__.hrmsApi = { enabled: true, baseUrl }` in `public/config.js`).
Off by default, so the hosted S3 demo is unchanged. Files: `src/hrmsApi.js` (API client: sign-in stand-in for Cognito, wizard
submit, go-live, health, review and audit read-back, error-step mapping), `src/BackendSetupPanel.jsx` (the panel),
`src/TenantOnboarding.jsx` (renders the panel in step 10; the local "Go live" button is disabled while connected),
`src/onboarding.css` (panel styles), `vite.config.js` (`/api` proxy target from `VITE_API_PROXY_TARGET`, default
`http://localhost:8000`), `.env.example`, `tests/hrms-api.test.mjs`.

**Flow.** The wizard still keeps every step in the browser (agreed 3-Dec: one request at the last step). In step 10: sign in →
**Check with server** (`POST /api/setup/wizard/submit?dry_run=true`, nothing saved; shows problems with *Fix now*, server go-live
blockers, and what is left for the client) → **Save N new to server** (`dry_run=false`, one transaction, all or nothing) →
**Show what the server has** (reads the saved tree, counts and latest audit entries back from the server's database) →
**Go live on server** (`POST /api/setup/go-live`). After the first save, adding e.g. a company with *Add company below* and
saving again adds only that company: the server reuses records it already has (same code) and never duplicates. A change to an
already-saved record (e.g. a renamed short name) is saved as a new version from today, with history and an audit entry (PEAKHRMS-230).

**Data handling.** The token is kept in `sessionStorage` only (this tab). Nothing new is written to `localStorage`.
Bank accounts: the screen still keeps only the last 4 digits, so the server lists them for the client to enter.

**Validation actually performed (2026-12-10).** `npm test`: 42 tests passed (37 existing + 5 in `tests/hrms-api.test.mjs`).
The changed `.jsx/.js` files parse (esbuild transform). **`npm run build` was not run here** (package registry unreachable from the
build environment); run `bash scripts/check-local.sh` before pushing. No browser test was run here.

**Limitations.** Loading saved server data back into the wizard's forms after a refresh is not done (the panel shows it read-only).
The Users & roles step is ignored by the server (Cognito, decision 0009). Companies/outlets have no Remove action in the forms.

### 2026-12-09 — Authorized draft PR delivery after latest QA sync

Fetched latest origin/qa 7af4b6764ecf2647758aeaadb4640bffa9402203 and incorporated its history into codex/admin-tenant-demo-handoff (d14d440). QA matched the source tree used to implement this change. The user authorized the feature-branch commit/push and draft PR with detailed runtime/deployment instructions; no direct QA/main commit, merge into QA/main, automerge or deployment. Both frontend README change entries, deployment instructions, PR rationale and detailed ten-step handoff are included. Application code did not change during this synchronization; the previously recorded passing tests/builds and local browser verification still apply.

### 2026-12-09 — Deployment-time trusted admin URL for workspace handoff

Added public/config.js (window.__PEAK_TENANT_CONFIG__.adminPortalUrl) and src/runtimeConfig.js; index.html loads this public config before the app module. Runtime settings override the existing VITE_ADMIN_PORTAL_URL build fallback. src/useDemoWorkspace.js now resolves the configured portal inside the handoff flow, reports missing/invalid configuration without crashing the whole app, and gives exact-origin recovery guidance. Both independent demoWorkspaceProtocol.js copies resolve local defaults only on local pages, validate peer URL shape/HTTPS and retain all existing origin/window/protocol/request/tenant checks. The local Hotel Vivek handoff and role picker still work; no server authentication is implied.

Added tests/workspace-config.test.mjs for runtime precedence, local versus hosted configuration and invalid URLs. **All 37 tenant tests and the production build passed; the admin's 26 tests and build passed.** Browser testing verified local admin-to-tenant handoff; hosted deployment and the hosted-to-local cross-origin browser retest require the correct runtime config. No live S3 upload was run for this fix.

See [Ranjit's deployment handoff](../../peak/frontend/docs/HOSTED_WORKSPACE_DEPLOYMENT.md) for actual URLs, two-service deployment, config.js caching and controlled hosted-to-local testing. The tenant .env.example and shared demo guide are updated. The admin's separate branding UI now limits logos to 128 KB against the existing 256 KB JSON limit; no tenant company-setup fields or backend files changed. The detailed ten-step documentation is preserved and included in the authorized handoff. On 2026-12-09 the user authorized commit, feature-branch push and a draft PR to QA after synchronising latest QA 7af4b67 into the feature branch. No QA/main merge or deployment is included.


### 2026-12-09 — Expand the dedicated ten-step GUI and backend handoff

- Rewrote COMPANY_SETUP_10_STEP_HANDOFF.md to cover only the in-app company wizard. Removed unrelated onboarding/deployment material.
- Added one detailed section for each of the ten screens: navigation, captured fields/keys, required inputs, options, buttons, current validation/state updates and backend integration responsibilities. Included exact local Step 10 blocker rules and JSON-export behavior.
- Documented implementation gaps visible in the handlers: Save & continue only navigates, bank save discards the full account number, invitations/resends are local previews, holiday coverage is a boolean, Copy last year copies loaded rows forward, and sidebar/review completion can differ.
- Added the Masters drawer, source map, per-resource versus aggregate save choice, identity/RID/error/history/approval rules and a backend acceptance checklist.
- Validation: inspected the actual form/action/helper source; verified ten ordered step sections and every relative source link; checked the guide contains no unrelated onboarding flow; git diff --check passed. Documentation only: no application tests/build/server or live API verification was run. No backend/application change, commit, push, PR update or merge.


### 2026-12-09 — Focused ten-step company setup handoff

- Added COMPANY_SETUP_10_STEP_HANDOFF.md for the backend teammate, separating the ten-step tenant wizard from six-step admin configuration/S3 upload and first-run.
- Documented all ten screens/collections, source files, preview persistence/export, parent-ID-to-RID mapping, employee integration, candidate API paths, bulk-submit contract, review/go-live behavior and outstanding effective-date/history/masking work. Endpoint availability must be verified against the target backend OpenAPI.
- Updated this README's current scope/persistence notes to distinguish the separate admin S3 upload from unconnected company setup; recorded the existing draft PR without merging or updating it.
- Validation: inspected wizard/bootstrap/export/employee/hierarchy code and prior handoffs; found no API calls in the reviewed wizard/helper files; verified 11 local source references and four document links; git diff --check passed. No tests/build/server/live API calls were run because this task changes documentation only.
- No frontend behavior, backend, database, infrastructure, QA/main, commit, push, PR update or merge changes.


### 2026-12-07 — Keep all client navigation inside its workspace

- Removed Back to Peak admin from TenantLogin.jsx, the Hotel Vivek AppShell in App.jsx, GroupWorkspace.jsx and the handoff recovery screen. Removed the related onBack/onPlatform callbacks and cross-origin navigation function, rather than hiding buttons with CSS.
- Removed the new-group Customize workspace shortcut and module configuration redirect because they also led clients to the platform admin portal. Disabled modules now show a disabled Not enabled action; company setup remains available inside the client workspace.
- Switch role / sign out continues to clear only the preview role session and show the same client's branded login. Selected branding and in-memory new-group setup remain in that tab. The portal URL is retained privately in useDemoWorkspace.js only for validating the inbound demo message origin; it is not a client navigation destination.
- Updated this README, the root README, the admin README and DEMO_WORKSPACE_HANDOFF.md to document the one-way operator launch and client-only navigation. Platform operators use their original 5174 tab. The 5174 Open workspace handoff remains available.
- Validation: 34 existing tenant tests passed. The production build passed. Browser checks verified Hotel Vivek and Meridian login/workspaces expose no Peak admin links, Meridian exposes no Customize workspace control, disabled modules stay disabled, and sign-out returns to the same branded client login. The 5174 Open workspace handoff still worked. No new tests were added for this navigation-only UI removal.
- Frontend only on codex/admin-tenant-demo-handoff. No backend/API/auth/storage contract changes, no main/QA merge or PR; AGENTS.md unchanged.

### 2026-12-07 — Remove duplicate admin console and connect the standalone portal

- Integration branch codex/admin-tenant-demo-handoff starts from 8a93a2b and restores only the independent admin frontend from features/p_admin_portal (6fad7e6). Both frontend services can run in one checkout; earlier feature branches stay intact.
- Removed src/PlatformConsole.jsx and its mounted directory/group wizard/invitation routes. App.jsx now begins with tenant role login, renders the selected GroupWorkspace or preserved Hotel Vivek sample, and navigates back to the real admin origin. TenantLogin.jsx and GroupWorkspace.jsx use Back to Peak admin. Added tenantPreviewDefaults.js and loading/recovery styling.
- Added demoWorkspaceProtocol.js and useDemoWorkspace.js for a projected configuration handoff through exact-origin/source/window/request/tenant-checked postMessage. .env.example documents the public portal URL. Per-tab sessionStorage restores only that selected configuration on reload; role/setup/module state is not made persistent. No password/JWT/setup key/employee records are transferred.
- Added five protocol tests in demo-workspace.test.mjs, updated this README, root README, archived-guide notices and the shared demo bridge documentation. Parent references, CSV/individual employee behavior and Hotel Vivek's existing local setup remain intact.
- Validation: tenant 34 tests and admin 12 tests passed; both Vite production builds passed on the final implementation. Browser verified 5174 Meridian Open workspace → branded 5173 role login → empty company setup; reload/role switching retained tenant identity; Back to Peak admin opened that tenant's details on 5174; direct 5173 showed Hotel Vivek login/tenant screens with no legacy console. Final production builds and Git whitespace checks passed. The later directory-row Hotel Vivek launch, preserved wizard and copied-link recovery were also verified in the browser.
- Still frontend only. Real Cognito login/invites, backend persistence/first-run, deployment readiness and phase 5 S3 Publish remain dependencies.

### 2026-12-07 — Phase 6 hierarchy and phase 7 employee entry on a separate QA-based branch

- Restored only services/hrms-core/frontend from the preserved a268d41 tenant checkpoint into codex/company-setup-hierarchy-employees, based on QA f1b8fce. The phases 1–4 portal branch is preserved independently. Root README and PHASE6_7_HANDOFF.md document the branch split and dependencies. AGENTS.md is restored unchanged from the preserved frontend; its instructions were not edited.
- Phase 6: added tenantHierarchy.js and HierarchyTree.jsx; extended legal-entity and outlet add/edit forms, parent-code CSV imports, full paths, search/expand/collapse and review blockers in TenantOnboarding.jsx. Stable parentEntityId/parentOutletId replace name-based nesting; old unambiguous inside names migrate safely. Cycles, orphans and cross-company outlet parents are rejected. GroupWorkspace.jsx now includes descendant companies in local company scope.
- Phase 7: added SingleEmployeeDialog.jsx and employeeOnboarding.js; both wizard step 9 and directory use the same validated record/numbering path as CSV. tenantImport.js validates optional email/phone/date and active outlet assignment. Individual entry resets dependent outlet choices; imported/manual records stay together in employeeImport.importedRecords. Reserved older workspace/sample employee numbers avoid collisions. Revalidation at save time protects pending CSV imports after a manual addition.
- App.jsx shares Hotel Vivek setup and directory data, opens the actual Add employee dialog, and routes Import to step 9 instead of its static screen. Hotel Vivek keeps its existing localStorage key; new-group setup/module data remains in React memory. Legacy fake XLS/XLSX import counters are cleared on load without dropping actual saved employee rows. Excel must be exported to CSV. Historical sample dashboards/other legacy screens remain illustrative and are not live backend metrics.
- Added responsive hierarchy/dialog styles in onboarding.css, eight behavioral tests in hierarchy-employees.test.mjs and a synthetic Hotel Vivek CSV fixture. The setup JSON format remains version 1 with additive parent fields in companySetup arrays; six-step group JSON is unchanged.
- Validation: all 29 Node tests pass, including deep (50-company) hierarchy reload, safe migration, invalid parents, employee parity/isolation, stale CSV, reserved codes and setup export. Vite production build passed. Browser verified nested company and third-level outlet creation, search retaining ancestors, individual employee numbering/directory visibility, corrected Hotel Vivek Add/Import routes, actual CSV dry run/import/re-upload (0 ready on repeat), company-dependent outlet reset, and an independent initially empty group through company/outlet/department/designation creation to directory employee creation and the shared step 9. Mobile 390×844 and tablet 834×1112 screenshots were inspected with no page horizontal overflow; desktop was also exercised. Browser error/warning logs were empty in the final checks.
- No backend/API/database/Docker changes. No first-run/Cognito/S3 integration was added. Priyanka review and real backend connection remain dependencies; phase 5 is deferred.

### 2026-12-07 — Preserve frontend work before the QA-based Peak admin service split

- Preserving the complete existing frontend, invitation preview, tests and handoff documentation on `feature/PEAKHRMS-171-frontend-wizard-ui` before creating the meeting-requested `features/p_admin_portal` branch from QA. This checkpoint retains the tenant UI and its original demo behavior for reference and recovery.
- The next implementation will introduce a separate `services/peak/admin-frontend` service on the QA-based branch, reusing selected platform screens without merging this entire frontend branch or backend changes into QA/main. Friday's phased scope is the independent portal, manual Cognito invitation UI and cross-tenant user KPI views; actual Cognito delivery, deployment readiness and live KPI data require the owners' integration contracts.
- Baseline validation: all 21 Node tests and the Vite production build passed on 2026-12-07; Git whitespace checks passed. This entry does not claim that the service split or live integrations are already complete.

### 2026-12-04 — First administrator invitation and setup preview

- Added a responsive invitation composer after six-step launch and an Admin invitation entry for existing Live preview clients. Prefills provided admin name/email, allows invitation-specific edits and optional mobile, and shows a live branded email preview with 24-hour/48-hour/7-day validity.
- Added local invitation preparation, copy-link fallback, .eml download, revocation and replacement; implemented an opaque setup-link route with prefilled readonly identity, required mobile/confirmation validation, unavailable/revoked/expired states, refresh persistence and preview completion leading to branded role login.
- Added src/AdminInvitation.jsx, src/adminInvitation.js, src/adminInvitation.css and tests/admin-invitation.test.mjs; updated src/PlatformConsole.jsx and src/App.jsx routing. Updated this README, RUN-WIREFRAMES.md and both onboarding handoffs; added FIRST_ADMIN_INVITATION_HANDOFF.md with the real delivery/first-run API integration responsibilities.
- Local demo invitations use peak-admin-invitations-v1. No email is sent; no administrator, authentication session, deployment or backend company record is created. Links resolve only in the originating browser profile/site. No setup token/password/JWT is requested or persisted, and six-step group JSON remains unchanged.
- Validation: all 21 Node tests passed, including seven invitation cases; the Vite production build passed and Git whitespace checks passed. Browser checks verified group launch/export handoff, prefilled identity, preparation, copy, email download, confirmation validation, setup completion/reload, branded-login continuation, revoke/replacement/missing-link behaviour, and desktop/tablet/mobile layouts with no horizontal overflow.
- Scope: frontend only on feature/PEAKHRMS-171-frontend-wizard-ui; backend, API contracts and databases untouched by this change. No commit, push, PR or merge performed.

### 2026-12-04 — Standalone wireframe ZIP handoff

- Added `RUN-WIREFRAMES.md` with Node/Vite requirements, locked dependency installation, Windows/macOS/Linux startup commands, expected demo screens, localStorage behavior and standalone-package limitations.
- Linked the guide here and prepared a frontend-only archive containing source, configuration, lockfile, tests and reference documents. Excluded `.git`, `node_modules`, `dist`, backend code, runtime environments, browser data and API tokens.
- Clarified that the screens require no backend and remain API-unconnected; older handoff material must be reconciled with the later PEAKHRMS-181 final-submit contract before integration. Reference generators need the full Git repository and are not required to run the ZIP.
- Validation: extracted the archive to a fresh temporary folder, installed its 47 locked packages with `npm ci`, passed all 14 Node tests and built the Vite production bundle successfully using Node 22.15.1. Verified all 48 packaged files and checked that dependency folders, build output, Git metadata, environment files and API-run reports are absent. Git whitespace check passed. No application runtime changes were made.
- Scope: frontend handoff documentation and local ZIP creation only; no backend changes, commit, push, PR or merge.

### 2026-12-03 — Frontend delivery preparation and validation

- Prepared the current frontend changes for delivery on `feature/PEAKHRMS-171-frontend-wizard-ui`: group/company mock JSON exports, six-step group browser persistence, tests, API handoffs and the updated data-model references/generators with original-format backup. Frontend instructions are included to preserve the user's dated README requirement.
- Updated both handoff guides to reference the follow-up delivery rather than describe the latest source as permanently uncommitted. Remote availability must be verified separately; the GitHub access check reports READ for the active `niraj-peakpa` account.
- Validation: reran all 14 Node tests and the Vite production build successfully; scanned changed frontend source/docs/scripts/tests for common credential/private-key signatures and checked Git whitespace. Confirmed `node_modules/` and `dist/` are ignored and are not tracked. No backend code, migrations or infrastructure are included.
- Delivery scope: feature-branch commit and push attempt only, as requested. No PR into `qa` and no merge into `main`; this entry does not claim that the remote push succeeded.

### 2026-12-03 — Detailed lifecycle stages and teammate first-run responsibility

- Expanded `GROUP_ONBOARDING_HANDOFF.md` with sections 1.1–1.4 explaining platform client provisioning, first-run administrator access and authenticated group/company hierarchy. Each stage specifies its purpose, current frontend behavior, backend support, required implementation work and evidence of completion, with a common business example and clear ownership/order.
- Added bold notices at the top and within the first-run section stating that the first-run UI is absent and must be built/connected by the integrating teammate. Explicitly distinguished the demo Primary admin capture from real user creation, preview group Live from backend company go-live, and local group/entity IDs from server identifiers.
- Added the same bold teammate-action notice to `ONBOARDING_API_HANDOFF.md` and pointed it to the detailed lifecycle sections in the primary guide.
- Validation: checked Markdown links, JSON examples, code-fence balance, all three lifecycle sections, bold responsibility notices and Git whitespace. Application tests/build and backend tests were not rerun for this documentation-only clarification.
- Scope: Markdown only; no runtime code, backend/API/database, commit, push, PR or merge changes.

### 2026-12-03 — Updated teammate handoff for backend API integration

- Updated `GROUP_ONBOARDING_HANDOFF.md` as the primary shareable guide, with a bold opening statement that six-step group onboarding, branded login and ten-step setup have no backend API connection. Distinguished existing backend APIs from missing frontend wiring and from the unsupported create-client/provisioning operation.
- Added current source/supporting-test paths, six-step exported JSON example, localStorage key/wrapper, demo persistence boundaries, separate company export, source-sharing status and the difference between local Live flags and backend activation. Documented that the current JSON/storage additions are uncommitted beyond baseline `c1485d0`, so a teammate needs the current source as well as this guide.
- Added a concrete integration sequence covering a proposed API client, explicit demo/connected boundary, missing first-run inputs, real login/password-change, API-driven permissions, branding/hierarchy adapters, async forms, company setup hydration, import and server review/go-live. Rechecked pinned first-run/auth/branding source and retained endpoint/schema caveats and acceptance checks.
- Updated `ONBOARDING_API_HANDOFF.md` to point at the primary guide and remove stale memory-only/previous-test-count statements. Updated the README link and this dated entry.
- Validation: checked Markdown local links, JSON examples, code-fence balance, key status statements and Git whitespace. Application tests/build and backend smoke tests were not rerun for this documentation-only update; earlier application verification is clearly identified as prior evidence.
- Scope: Markdown documentation only. No runtime/frontend behavior, backend/API/database, dependency, commit, push, PR or merge changes.

### 2026-12-03 — Persist six-step demo groups in browser localStorage

- Added `src/demoGroupStorage.js` to store versioned six-step group JSON under `peak-demo-groups-v1` and restore the client list on startup. Restores only the group configuration and preserves separate Hotel Vivek demo behavior; company setup and operational state are excluded.
- Updated `src/PlatformConsole.jsx` to save group drafts and launched groups before leaving the wizard, restore saved branding/settings after refresh, and show browser-storage status text. Failed writes display a retry message while retaining the open form. The existing automatic JSON download is retained.
- Added `tests/demo-group-storage.test.mjs` for a fresh-load round trip with branding/company data, multiple groups, incomplete drafts, replacing a draft with its launched record, malformed snapshots and unavailable/full storage. Updated this README and `GROUP_ONBOARDING_HANDOFF.md` to distinguish group persistence from temporary workspace data, and explain the storage key and origin boundaries.
- Validation: all 14 Node tests passed and the Vite production build passed. Browser-tested saving a new synthetic draft, refreshing, resuming its populated fields, launching it with changed branding, receiving its JSON download, refreshing again, and reopening its branded four-role login. No browser console errors were observed. Git whitespace check passed.
- Scope: frontend demo persistence and documentation only; no backend/API/database changes, first-run integration, commit, push, PR or merge.

### 2026-12-02 — Automatic JSON download from six-step group onboarding

- Updated `src/PlatformConsole.jsx` so **Go live & prepare invitation** downloads the entered six-step group configuration before opening the branded role login. Existing validation/confirmation checks run first; export failure leaves the wizard open with a retry message. The launch button's accompanying text explains the download.
- Added `src/groupOnboardingExport.js` with a versioned, detached frontend mock containing group profile, brand experience, company structure, modules/defaults, primary administrator and review/launch data. The same group ID is used for the file and opened workspace. Nested company setup and operational collections are excluded.
- Changed newly uploaded logos to embedded data URLs instead of temporary blob URLs, retaining the existing 2 MB limit, read-error feedback and an in-progress launch guard. This makes newly uploaded logo data portable in the JSON.
- Added `tests/group-onboarding-export.test.mjs` covering all six sections, non-default branding/admin choices, company/deferred-company data, group isolation, excluded operational state and detached snapshots. Added usage and format instructions here and updated the handoff demo guide. The separate Step 10 company-setup export remains available.
- Validation: all 11 Node tests and the Vite production build passed. Browser-tested all six steps with a new synthetic Meridian group, a company, custom branding and Payroll selection; unconfirmed launch stayed on the wizard. Confirmed launch downloaded the JSON and opened the matching branded four-role login. Parsed the actual download to verify six sections, chosen values, confirmation, local Live status and `backendConnected: false`. Git whitespace check passed.
- Scope: frontend and documentation only; no backend/API/database changes, first-run integration, commit, push, PR or merge.

### 2026-12-02 — Downloadable mock group and company setup JSON

- Added a **Mock setup export** action to Step 10, **Review & go live**, in `src/TenantOnboarding.jsx`. Available before/after local go-live and while blockers remain, without changing existing launch checks or setup state.
- Added `src/tenantSetupExport.js` for a detached, versioned JSON snapshot of the current group branding/profile, company-setup collections, available imported employees and review results. Whitelisted group fields exclude nested setup/operational data; raw CSV staging rows are omitted. The export explicitly identifies itself as a frontend mock and preserves record IDs/references for developer mapping.
- Added `tests/tenant-setup-export.test.mjs` to check group isolation, nested-state exclusion, company/outlet references, snapshot independence, imported-record selection, draft/live status and readiness. Updated this README with usage, file format and limitations.
- Validation: all 9 Node tests passed and Vite production build passed using direct Node invocations (the shell's bare `npm` executable resolved incorrectly). Browser-tested navigation to Step 10 and the actual JSON download; parsed the downloaded file and confirmed Hotel Vivek name/code, 2 entities, 7 outlets, 9 review checks, 3 blockers, draft status and `backendConnected: false`. Git whitespace check passed.
- Scope: frontend export and documentation only. No backend/API/database changes, first-run integration, client provisioning, commit, push, PR or merge.

### 2026-12-02 — Updated the source HTML model without changing its format

- Prepared `docs/Hotel Vivek HRMS data model (updated).html` for the user's original Downloads file, preserving the original HTML design rather than replacing it with the separately styled companion. Kept the CSS, fonts, navigation, six domain sections, Mermaid version, tables, search and copy controls.
- Replaced the earlier proposed schema definitions with the inspected backend's 40 tables and 563 stored fields, including hierarchy, employer/grouping-only entities, signatories, Person + Employment assignment, identity fields, employee salary accounts, versioning, audit, review and go-live. Logical references target the correct `id` or `rid`; no backend schema or database was altered.
- Added 25 current-frontend capture groups within the existing domain sections. Each lists captured field names and their backend mapping or pending status. Local payroll, leave, performance, exit, circular and chat collections remain identified as frontend-only rather than invented persisted tables.
- Updated the sample structure from the current frontend seed (seven outlets and entity codes SLH/HVPL). Marked these as UI samples, not confirmed client seed data. Kept the SQL section as an explicitly column-only reference rather than a migration or a claim of new physical foreign keys.
- Added `scripts/update-original-model-reference.mjs` to reproduce the original-format working copy from the untouched backup and verified model JSON. Saved the pre-edit source in `docs/source-backups/Hotel Vivek HRMS data model (original-2026-12-02).html`.
- Validation: checked the original and updated CSS blocks are identical, all 563 fields and reference targets are present, required section/control IDs remain, embedded scripts compile, and the backup matches the pre-edit source. Browser verification rendered all seven Mermaid diagrams with no diagram/console errors; schema search opened the expected company/PAN record and all 40 dictionary tables and seven sample rows were present. Application tests/build were not rerun for this reference-only update.
- Scope: HTML reference content and README documentation only; no application runtime, backend, database, Git commit, push, PR or merge changes.

### 2026-12-02 — Data model and frontend alignment reference

- Added `docs/HRMS_DATA_MODEL_FRONTEND_2026-12-02.html` as an updated companion to the original Hotel Vivek HTML model. It uses the current Manrope/white workspace styling and identifies itself as a review draft, not an approved schema migration.
- Extracted all 40 tables and 563 stored fields from the pinned phase-1 ORM model, with API field metadata from the catalogue. Distinguished 30 versioned catalogue resources from 10 fixed system tables, and documented database nullability separately from API requiredness.
- Added four interactive SVG relationship views, schema search/domain filters, expandable field dictionaries, screen-to-backend mapping, React memory collections, backend employee-import columns, source links and JSON/Mermaid/SVG export controls.
- Added `docs/hrms-data-model-2026-12-02.json`, `docs/hrms-data-model-2026-12-02.mmd`, `scripts/generate-model-reference.mjs` and `scripts/model-reference.template.html` so another developer can inspect and reproduce the reference. Logical references are not labeled as physical SQL foreign keys.
- Documented the differences between the original design, the pinned backend and our frontend: per-client deployment, group/company hierarchy, separate signatories, Person + Employment assignment, calendar JSON, local Live flags, prototype-only modules and pending API/audit/masking work.
- Validation: generator assertions checked catalogue/table coverage, unique column names, logical reference targets, versioned-table classification and required sensitive import columns. Embedded JavaScript compiled and JSON parsed. Browser checks passed for all four diagram tabs, keyboard tab navigation, record links, search, domain filtering, empty results, expand/collapse, and mobile/tablet page-width behavior; no browser console errors were observed. Application tests/build were not rerun because the running application source and dependencies were not changed.
- Scope: documentation/reference generation only. The original Downloads HTML, backend code, database schema, migrations and application behavior are unchanged. No commit, push, PR or merge was performed for this reference.

### 2026-12-02 — Group onboarding handoff and documentation requirements

- Added [GROUP_ONBOARDING_HANDOFF.md](GROUP_ONBOARDING_HANDOFF.md) so another developer can understand the six-step group onboarding prototype, identify its components, map supported fields to the verified backend phase-1 APIs, and run a repeatable demo.
- Documented the distinction between platform client creation, first-run setup for an existing deployment, and a group/company hierarchy inside a client. Client provisioning remains outside the current backend API and the platform console remains a prototype pending product confirmation.
- Included first-run/authentication sequencing, branding field and logo constraints, the transition to ten-step company setup, separate frontend/backend startup instructions, and prototype versus API-connected demo scripts. These instructions describe integration work still to be done; no API connection was implemented by adding the document.
- Updated this README to link both onboarding handoff documents.
- Added [AGENTS.md](AGENTS.md) with the user's standing requirement to update this README for every frontend file change, including the actual date, purpose, affected areas, validation and relevant limitations.
- Validation: checked local Markdown links, code-fence balance in the group onboarding guide and Git whitespace checks. Application tests/build were not rerun for these documentation-only changes. Backend code, database schema and application behavior are unchanged.
