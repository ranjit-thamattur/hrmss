# Attendance & Leave — frontend handoff

Updated **2026-12-17 (Asia/Kolkata)**. Branch: **codex/attendance-leave-frontend**, originally created from QA **a91136e44d67bf58da8d654409ae192be81f2cf3**. The frontend checkpoint includes single-day and date-range imports. See the Excel contract below for range selection, record matching and exported batch fields.

## Acceptance walkthrough for Aryu

Use `codex/attendance-leave-frontend`. From the repository root, run `npm ci --prefix services/hrms-core/frontend` and `npm --prefix services/hrms-core/frontend run dev`. Open [the tenant frontend](http://127.0.0.1:5173/) and use the same browser, origin and tenant when switching roles. A fresh browser has its own employee and policy records. The December dates below reproduce the reported case. For a demo on a later day, use today and tomorrow in the tenant timezone.

### 1. Add an employee or correct an existing record

1. As Master admin, open **Company setup → Step 5 → Organisation**. Configure the departments and designations you intend to use. The test case used Front Office / FOE for Asha and HR / HRM for Sam.
2. Open **Step 9 → Employees → Add employee**, or use **Employee directory → Add employee** as HR. The shared form now includes **Employment type**. Choose the employee's actual category. Configure categories such as Permanent or Contract in Step 5 first. Tenant-defined types also appear in the policy coverage picker.
3. For someone already in the directory, click the person's row, choose **Edit employment type**, select the value and **Save**. Reopen the row to check it. This works for both imported records and workspace employees and preserves the employee number and HR link. Leaving the category blank keeps the employee **Unspecified**. A policy limited to Permanent employees will exclude that record.
4. As Master admin, open **Step 8 → Users & roles → HR Manager employee link**, select Sam and save. On the HR Manager session the sidebar should now say Sam. **Apply for my leave** opens Sam’s record. **Apply on behalf of an employee** lets HR choose another employee in scope.

**Data contract.** Step 9 and directory additions write the Step 5 code (for example, PERM for Permanent) to `companySetup.employeeImport.importedRecords[].employment_type_code` in the setup export. The directory resolves the code to its display name for leave coverage and supports earlier `employment_type` values. Clear with **Unspecified** in Step 9 → Edit details or in the directory. See the [mapping and server checks](README.md#employee-employment-types). Legacy workspace employees use `employmentType`. Employee profile corrections are saved locally. The backend handoff needs to preserve the category and stable employee identity across save and reload.

### 2. Save a draft, review it and check the leave types

1. As HR Manager, open **Leave → Create leave policy**. Choose the effective date and coverage, add a paid leave type such as Casual leave (`CL`), then choose **Save draft & download JSON**. The exported operation is `leave-policy-draft`. A draft alone grants no leave.
2. As Master admin, open **Leave → Leave policies → Review for approval** on the draft row. Review the policy, then choose **Approve policy & download JSON**. The export records `leave-policy-approved`, the approver and the version. For corrections, contact HR, leave the draft pending, and review again after HR edits and saves it. Approved entries remain available under **Review & history**.
3. As the employee, open **Apply for leave**. The start date and saved employee profile determine the policy. Check company, outlet, department, designation, employment type, probation eligibility and joining/service dates if the type dropdown is empty. If two different policies qualify, HR resolves the overlapping assignment. Versions of the same policy are selected by effective date.
4. Submit a request with **Download JSON**. The request keeps its policy version, snapshot and chargeable dates. The approver specified for that request can then record a decision and note under **Approvals**. A request awaiting HR approval can still have a policy that was approved by Master admin.

### 3. Reproduce the balance across versions

Use the same policy and paid quota in the same leave year. In this example v2 is effective on 17 December, v3 on 18 December, and each allows 12 Casual leave days upfront. Both employees meet the coverage rules and have no earlier usage. Run the check as of 17 December.

| Action | Expected result |
| --- | --- |
| Asha selects 17 December, then 18 December | **Available now** stays at 12. The second selection uses v3 for the request and the balance already earned under v2. |
| Asha submits two chargeable days under v3 | The exported request identifies v3. Asha has 10 available and 2 pending. Sam still has 12. |
| The assigned approver approves Asha’s request | Those two days move from pending to used. Asha still has 10 available. |
| Sam uses **Apply for my leave** and submits two days | Sam now has 10 available. Asha’s balance stays at 10. |

The calculation uses today's earned allowance for the same policy, quota and leave year. A future increase or a future leave year's allowance does not become spendable early. The same calculation drives the displayed balance and submission validation. No local data migration is required.

### 4. Check a repeated biometric import

In **Attendance → Import attendance**, use **Single day** for the selected register date or **Date range** for one inclusive period. Choose the Excel file once. Each preview row represents one employee on one date. A blank day stays empty. **Rows needing review** counts validation problems. **Review changed records** is a separate decision about valid incoming rows that differ from saved attendance.

For example, five valid dates with two existing records can produce one changed row. If the 15 December saved remark is “test attendance” and the incoming remark is blank, **Use new values for … on 2026-12-15** authorises clearing that remark. Leave the box unchecked to keep it. In either case **Download JSON** saves the three new employee/date pairs and skips the identical pair. A multi-day export contains the selected range and inserted/replaced records. Saving again without changes leaves attendance unduplicated.

### Verification and open dependencies

- Run `npm --prefix services/hrms-core/frontend test` and `npm --prefix services/hrms-core/frontend run build`. At this checkpoint all **123 tenant tests passed** and Vite built successfully, with its existing ExcelJS chunk-size warning. Isolated browser checks exercised Add employee, editing existing employee types, HR identity, read-only policy approval and both personal leave flows using the approved v2/v3 exports.
- Storage and exports are frontend previews. Server authentication, authoritative role checks, attendance/leave persistence, and device sync are integration work. The later sections describe the records and the separate company-setup API.
- Gerald confirmed six biometric marks. See the [code table and HR review steps](README.md#biometric-codes-and-hr-review). Time-only overnight pairs still await his confirmation and stay blocked.

## 2026-12-14 — Aryu setup load/save integration

**Later real-stack check on the same day:** Docker Desktop is now installed; isolated project `peak-hrms-niraj-integration-20261214` serves the real API on 8014, with tenant dev server 5173 proxying to it. All **82 backend tests passed** using their own temporary SQLite DB; real API health/login and saved-setup GET through the frontend proxy passed, with zero saved companies/outlets. Browser Step 10 showed the real connection. No company setup save or Postman run has populated this PostgreSQL stack yet; those remain the user's guided acceptance test. No attendance/leave API was connected. See the tenant README's **Real local stack started later on 2026-12-14** section for exact ports, commands and boundaries. The initial Docker-unavailable note below records the earlier integration pass only.

The local branch now contains Aryu's existing `feature/PEAKHRMS-230-setup-load-and-save-again` head **44cdd0ef14225ee412f36447251fa42767a18e13**. Our 11-Dec setup commit is its ancestor; the seven incoming commits were applied by fast-forward, without a new merge/project commit. All attendance/leave code, ExcelJS dependency, tests, directory fallback and admin copy drafts were restored from backup/stash without conflicts. They remain uncommitted. QA/main and the remote Codex branch were not changed or pushed.

The setup loader now retains matching local company/outlet IDs while accepting the server's values. This keeps existing leave-policy company/outlet coverage, employee links and historical requests usable after **Load saved setup into the screens**. All affected hierarchy and company references are translated consistently. An empty server leaves the local setup intact, and a successful Load clears a previous dry-run result. There is no attendance/leave storage migration or history rewrite.

**Still pending:** attendance/leave APIs and biometric sync; employee/user reload from the API (PEAKHRMS-231); outlet-level FSSAI; registration expiry/renewal-owner server round-trip. Same-browser setup users and imported employee records are kept locally, not restored from a new browser. Do not present the combined frontend as a complete cross-browser operational resume solution.

Validation this task: **107 tenant tests and 26 admin tests passed; tenant production build passed** (existing large lazy ExcelJS chunk notice). Three new resume tests cover preserved coverage/IDs, server department status and persisted attendance/application/approval state. An isolated browser with simulated API responses verified Step 10 load/blockers, empty-server safety, company-scoped attendance, policy coverage, employee application, HR approval, reload persistence and restricted HR menus. **No real Docker/Postman/database check was run; Docker CLI is unavailable here.** See the [tenant README](README.md) for the exact runbook, validation boundaries and recovery backup/stash.

The integration-specific edits are frontend `serverSetup.js`, `BackendSetupPanel.jsx`, the new resume test and documentation. Aryu's backend/migration/scripts are included without edits. No new commit or push.

Integration update on 2026-12-10: the branch was fast-forwarded to Aryu's existing **63db025415dae51f7e30df87e248b871bd3866ce**, then all uncommitted Attendance & Leave and PEAKHRMS-224 work was restored. His optional company-setup Step 10 API panel is now included; it remains off unless configured and does not connect this attendance/leave module to APIs. See the tenant README and [company-setup integration runbook](../../../docs/integration/RUN-FRONTEND-WITH-BACKEND.md). His backend files are included without local edits. No new project commit or push was created.

Attendance and leave currently use browser storage and JSON exports. Admin configuration uploads to S3 use the separate admin portal flow.

**2026-12-11 role update:** Master admin is now the only tenant preview role that can open Company setup. HR retains attendance/leave and an employee-only import screen. The shared access policy guards direct destinations and both desktop/mobile menus. Master admin can also manage attendance/leave, but a request assigned to HR/head/GM still needs that exact approval role. Existing storage keys, policy/request snapshots, balances, Excel rules and saved records are unchanged. See the tenant README for the complete preview permission matrix and validation. No real role/JWT grant or backend permission change is included.

**2026-12-11 blank Hotel Vivek update:** Hotel Vivek now uses the same empty GroupWorkspace flow as other tenants. Its setup/employees and local attendance/leave test records are cleared on the first load of this version after a scoped recoverable archive. Attendance/leave code and other tenant records are preserved. The new Hotel workspace persists entered data; Master admin has Reset/Undo controls. This does not reset Docker/database/Cognito first-run state. See the tenant README for exact storage keys and restore behavior.

**2026-12-11 employee personal details:** New manual/CSV employees now require first_name, last_name, date_of_birth, gender and phone. DOB is stored as YYYY-MM-DD; gender is exactly female/male/other. These fields stay on companySetup.employeeImport.importedRecords[] and the directory projection carries them into the attendance/leave directory snapshot. Existing attendance/leave calculations and saved histories are unchanged. Old employee personal fields are not fabricated; Step 9 Edit details allows correction and Step 10 reports missing values. See the tenant README for CSV examples and checks.

For the latest PEAKHRMS-237 walkthrough, see the tenant README change log for 2026-12-16. Leave policies now support designation coverage, draft and approval stages, shared quotas and a reason threshold based on chargeable days. Opening carry is recorded once per quota per employee and leave year. Draft edits and approvals generate separate local JSON operations.

## Delivered screens and entry points

- Tenant port 5173: W10 Attendance, W11 Leave and W26 Leave approvals share the same module in Hotel Vivek and new-group workspaces. Employee self-service links directly into Apply for leave.
- Attendance: group-timezone date, real saved counts, employee/outlet/department/status filters, selected-date biometric report import with row validation, per-record discrepancy confirmation, exceptions, record history and HR corrections.
- Leave: Requests, Balances, Calendar, Leave policies and Approvals. Policy creation/revision uses five sections: Identity; Coverage & eligibility; Leave types; Calendar & approval; Review.
- Employee preview is limited to its selected employee; department-head preview uses a selected department. HR manages imports/policies/corrections; HR, department head and GM can decide the stage assigned to their role. This is frontend presentation/validation, not server-side access control.
- Admin port 5174: user-facing invitation text and the Continue button no longer mention the identity-provider vendor. No authentication behaviour changed.

The missed-punch concept is removed from active attendance statuses, cards, request flows, sample activity, seeded chat content and payroll policy preview. There is no renamed incomplete-attendance substitute. The old built-in chat ID is filtered when loading saved sample conversations; it is only a compatibility marker. Other historical user messages are not rewritten.

## Excel contract

Open **Import attendance**. **Single day** uses the register date. **Date range** accepts an inclusive start and end date up to today in the workspace timezone. Select the original biometric export once. The supplied .xls uses OOXML internally and has monthly date columns with paired IN/OUT cells. The reader discovers each matching worksheet by its SNo and E. Code headers. The name-only summary sheet has no directory keys and is excluded.

The workbook stays local. E. Code must match an active employee code in scope exactly. Complete increasing time pairs become Present. Both blanks are ignored. Legacy six-column Attendance workbooks are also accepted. Range imports group validated employee/date records in one local batch and JSON download. `batch.dateFrom` and `batch.dateTo` describe the selected period, and `batch.dates` lists the submitted dates. Single-day imports use `batch.date`. Missing days create no rows.

**PEAKHRMS-259 and the PEAKHRMS-255 server import** — Verify L against the recorded last working day for each employee and attendance date. Require a non-cancelled leaving date on or before the row date, including settled exits. An active employee with no such date gets a blocking HR review item in single-day and range previews. Exclude blocked records from writes. J and X remain saveable review alerts. The frontend uses the workspace exit record and keeps the date in its browser directory snapshot. The server must verify its own employee data when the import endpoint is implemented.

For PEAKHRMS-238, each marked record carries an optional `biometricCode` (A, L, H, N, J or X), a readable `status` and `hours: null`. H, J and X retain any real single punch. J and X use Present with separate code-based review alerts. Use the code when comparing records, even if the status is unchanged. A correction that changes the status or punches retains the original mark in `corrections[].before.biometricCode`. No employee or pay data is changed.

- Limit: 5 MB / 5000 records. The preview displays the first 100 rows but validates all rows.
- Text, native Excel date cells and numeric Excel date serials are normalised. Formula, hyperlink and rich-text cell objects are rejected; plain values are required.
- Blocking checks include unknown or inactive employees, mismatched dates, joining-date conflicts, duplicate employee/date pairs, unsupported marks, contradictory punches, incomplete unmarked pairs, inverted times and durations over 24 hours. N is allowed before joining and blocked on or after a known joining date.
- Both times can be blank for a status-only record. Only Present and Half day may contain working times. Elapsed hours require a complete pair. No payroll or standard half-day duration is inferred.
- Missing employees are not automatically marked absent. On leave in an import does not create a leave application.
- Identical rows are skipped. HR compares changed fields side by side and approves individual employee/date replacements. A replacement keeps the record ID and records prior values. The register shows local import time, elapsed hours and a 24-hour warning. Repeated imports do not duplicate daily attendance rows.
- The file is parsed in the browser. ExcelJS 4.4.0 is pinned and loaded only when Excel is used. Its browser bundle is relatively large; the module and Excel runtime are separate lazy-loaded chunks. The build warning for the large Excel chunk is informational, not hidden by increasing warning thresholds.

## Sync and exceptions

**Sync today's attendance** only shows a toast explaining that the integration is unavailable and directing HR to Excel import. It does not fetch a vendor API, alter records or claim success.

**View exceptions** lists imported J and X marks until HR confirms or corrects them with a reason. It also flags Present or Half day during approved leave, unavailable employees and conflicting stored times. File errors and unknown codes stay in the import preview.

Review -> record details -> HR changes status/times/remarks, enters a reason, and chooses **Download JSON**. Prior values, actor, reason and timestamp remain in record history. Approved leave does not silently overwrite an imported Present row; HR resolves the conflict explicitly. A corrected On leave row clears the conflict.

## Policy fields and behaviour

| Section | Fields |
| --- | --- |
| Identity/version | Name, immutable policy code, description, effective date, Active/Inactive status, notes/revision reason, policy ID, version ID, version number, creator/time |
| Coverage | Company IDs, outlet IDs, department codes, employment categories; an empty selection means all |
| Eligibility | Minimum service days after joining, include/exclude probation |
| Leave year/calendar | Start month, chosen weekly off weekdays, count/exclude holidays, count/exclude weekly offs, count intervening non-working days |
| Each leave type | Unique code/name, paid/unpaid, annual days, upfront/monthly allocation, monthly credit timing, prorating, half-day permission, minimum/maximum request duration, notice days, reason requirement, document threshold, negative allowance/limit, carry-forward flag/cap/expiry |
| Approval | One or two distinct roles, in order: department head, HR or GM |

Policies are empty initially; HR must create one. Form defaults are editable demonstration settings, not statutory guidance. HR must review/agree them before use.

- Initial policy code must be unique. Revision requires a reason and a date later than its previous version's effective date. Prior versions are retained. A scheduled revision leaves the old version effective until its start date. An inactive version removes that policy from new application choices once effective; existing applications retain their original policy snapshot.
- Application selects the applicable version effective on its start date. Its full policy snapshot and chargeable dates are retained; later edits do not rewrite that application.
- Allocations use the selected leave year and service eligibility. Upfront can prorate by eligible calendar days. Monthly can credit at month start/end and prorate eligible portions of a month.
- Current allocations are not a forecast of future accrual. A future leave year cannot borrow current-year allowance. Paid applications with no available allocation need the configured negative allowance; unpaid applications have no entitlement balance.
- Pending applications reserve balance. Final approval moves pending to used; rejection/withdrawal releases pending days. Used/pending remain linked to the policy ID and type across versions in the applicable leave year.
- Under **Leave → Balances → Record opening carry**, HR can enter an agreed amount once per employee, quota and leave year. An effective carry-enabled policy, days within the cap and a reason are required. Shared types use their quota owner. Download JSON saves the browser adjustment. Policy expiry still applies. No previous-year balance is inferred.
- Holiday calculations use the group setup's flat holiday list; per-outlet calendar assignment, rotational rosters and statutory validation require the future agreed backend contract.

## Application and approval

Apply for leave captures employee, policy/version, type, start/end, full/first-half/second-half duration, reason and optional document metadata. Personal applications lock the employee identity. Master admin links the HR Manager preview to an employee in Company setup → Users & roles. On Leave, HR chooses **Apply for my leave** for that employee’s own balance or **Apply on behalf of an employee** to select someone in scope.

Validation covers policy eligibility/effectivity, service dates, today-or-later starts, date order, duration up to 366 days, one leave-year boundary, configured min/max/notice, holiday/week-off rules, balance including pending reservations, document threshold and overlap. Opposite half-days on one date may coexist; duplicate halves/full-day overlaps are blocked.

Only file name, MIME type and size are stored for a supporting document (PDF/PNG/JPG up to 5 MB). **The actual file is neither retained nor delivered.** Real attachment upload/verification is a backend dependency.

Approvers see pending applications for their current policy stage. Each decision requires a note. A two-stage approval stays Pending until the second stage succeeds. Repeated decisions on a completed request are refused. HR or the selected employee can withdraw a Pending request with a reason. Approved leave cancellation, delegation/escalation, notifications and genuine maker/checker identity enforcement are not implemented by the role preview.

## JSON and local storage

Storage key: **peak-attendance-leave-v1:<URL-encoded tenant ID>** in the tenant frontend origin's localStorage. It contains format/schema version, tenant ID, revision, update timestamp, a minimal directory snapshot, attendance, import summaries, policy versions, applications, opening carry entries and event history.

Final **Download JSON** in a data-changing form validates -> saves local state -> downloads the operation payload. Navigation/filter changes do not append records or trigger downloads. Sync is a toast-only placeholder. Failed validation/storage does not claim success. If download fails after a successful save, **Download last JSON** retries without applying the operation twice. HR can also download a workspace snapshot.

Each export includes:

~~~json
{
  "format": "peak-hrms.attendance-leave-preview",
  "schemaVersion": 1,
  "exportedAt": "ISO timestamp",
  "mode": "frontend-mock",
  "backendConnected": false,
  "tenantId": "hotel-vivek",
  "revision": 1,
  "operation": "attendance-import",
  "context": { "groupName": "Hotel Vivek Group", "timezone": "Asia/Kolkata", "actor": "HR preview", "role": "hr" },
  "payload": { "batch": {}, "records": [], "skippedEmployeeCodes": [] }
}
~~~

Operations include `attendance-import`, `attendance-correction`, `leave-policy-draft`, `leave-policy-approved`, `employee-leave-policy-assigned`, `leave-application`, `leave-approved`, `leave-rejected`, `leave-withdrawn`, `opening-carry` and `workspace-snapshot`. The operation identifies the action and schemaVersion identifies the preview format.

- Minimal directory snapshot retains ID/code/name/company/outlet/department/joining/status/category so a new group's module can reopen after its older React-only employee list disappears on reload. It is a last-known preview, not authoritative employee synchronisation. No salary, PAN, Aadhaar, bank, password or token fields are copied into it.
- Local storage is specific to browser/profile AND origin. Local 5173, hosted tenant and other browsers have separate records. This data is not automatically uploaded to S3 or shared with the admin portal.
- Other groups are not seeded with Hotel Vivek's attendance or policy records. Missing/corrupt/incompatible storage is not overwritten; mutation is blocked. Another-tab revision changes require reloading rather than overwriting newer changes. Browser quotas/private mode can prevent saving.
- This is not durable server storage or a tamper-proof audit log. Use synthetic demo data. Do not treat browser role selection as actual authentication.

## Source map

- src/features/attendance-leave/AttendanceLeave.jsx: shared screens, dialogs, filters, five-section policy editor, application, approvals, history and JSON actions.
- src/features/attendance-leave/attendanceLeave.css: scoped styles, desktop/tablet/mobile layouts, keyboard focus and reduced motion.
- src/features/attendance-leave/model.js: date/rule validation, allocation/duration/balance calculations, immutable operations, revision storage and export envelopes.
- src/features/attendance-leave/excel.js: real .xlsx template/read/normalisation and download helpers.
- src/features/attendance-leave/useAttendanceLeave.js: storage loading, writes and cross-tab refresh.
- src/features/attendance-leave/adapters.js: compatibility helper returning entered/imported employees only; the Hotel Vivek sample employee injection is removed.
- src/features/attendance-leave/index.jsx: lazy-loaded module boundary.
- src/App.jsx and src/GroupWorkspace.jsx: attach shared state/screens to Hotel Vivek and new groups; role navigation and local counters.
- src/TenantLogin.jsx: employee/team preview selectors and saved minimal-directory fallback.
- src/data.js, src/PeakBrain.jsx, src/workflowScreens.jsx: remove retired concept from active previews; direct employee Apply for leave entry.
- services/peak/frontend/src/InvitationPage.jsx and MetricsPanel.jsx: customer-facing invitation language only.
- tests/attendance-leave.test.mjs and attendance-excel.test.mjs: business transitions, isolation and actual workbook tests.

## Backend handoff dependencies

Agree endpoints and RID mapping before replacing the mock store. The backend must revalidate scope, dates, policies, balances and state transitions; provide authenticated employee/approver identities, effective-date/history rules and concurrency. Attendance device/vendor sync is deliberately unconnected. Real document storage, employee directory synchronisation, approved-leave cancellation, notification delivery, per-outlet calendar/roster rules, payroll and statutory handling remain integration work. No API path has been invented or claimed to be connected.

## Validation and demo

Recorded on 2026-12-10:

- After including Aryu's integration: **62 tenant tests and 26 admin tests passed**, both builds passed, and the combined browser check repeated real XLSX import/export, policy creation, employee application, HR approval, 11/12 remaining balance, reload persistence and bank masking/eye controls. The actual integrated action row fits at 390 px; server-panel state transitions were exercised against a temporary synthetic API only. No real backend/database run is claimed. Earlier feature-specific checks below remain valid.
- **58 tenant tests (including 21 new attendance/leave/actual-XLSX cases), 26 admin tests and git diff --check passed** after final implementation changes.
- Both production builds passed. Excel is a lazy-loaded large chunk; existing admin runtime config.js bundling notice is expected.
- Browser: actual Excel template downloaded; invalid employee blocked; valid import saved and exported; sync toast; five-section policy editor/review and versioned revision; employee request (balance 12 -> 11 pending); HR approval; approved-leave attendance conflict -> correction/history; reload retained the records.
- Browser: Meridian has its own empty attendance/leave data; mobile 393x852 and tablet 834x1112 fit the viewport with horizontal table scrolling. No hosted deployment or backend calls were performed.

Start with the [acceptance walkthrough](#acceptance-walkthrough-for-aryu) for the current HR, Master admin and employee steps. Browser checks use isolated demo records.
