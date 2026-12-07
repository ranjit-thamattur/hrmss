# Phase 6–7 tenant frontend handoff

> **Current entry flow — 2026-12-07:** The old 5173 platform console is removed on `codex/admin-tenant-demo-handoff`. Begin at the independent admin portal on 5174 and choose Open workspace for a Ready demo tenant. [Current bridge guide](../../peak/admin-frontend/docs/DEMO_WORKSPACE_HANDOFF.md) supersedes older client-list/group-launch/invitation navigation below. Earlier ZIPs and feature branches are unchanged; backend integration and S3 Publish remain pending.

Updated: **2026-12-07 (Asia/Kolkata)**. Owner: Niraj. Branch: `codex/company-setup-hierarchy-employees`.

**FRONTEND ONLY. These changes do not call backend APIs, create a client deployment, provision users, send Cognito invitations or write to a database. Aryaman/backend integration work is still required.**

## Branch and service boundaries

This is a new branch from QA `f1b8fce`. The tenant frontend was restored from preservation commit `a268d41` on `feature/PEAKHRMS-171-frontend-wizard-ui`, then extended for phases 6–7. Original source remains preserved on that branch. No backend was copied from its feature branch. No main/QA merge or PR is included.

The separately delivered Peak admin portal stays on `features/p_admin_portal` (tip `6fad7e6` when this work began), folder `services/peak/admin-frontend`. Its phases 1–4 are independent. The legacy platform and invitation screens still present in this tenant baseline are historical previews, not a replacement for the separate portal or its Cognito handoff.

**Phase 5 remains dependent on Renjith:** pre-signed S3 upload contract, allowed JSON shape, object key/version rules, errors, expiry and the provisioning consumer. JSON download/localStorage is not that bridge. No S3 request or fake successful Publish was added here.

## Phase 6: hierarchy

Screens: Company setup **1. Legal entities**, **2. Outlets**, **10. Review & go live**; group workspace company scope.

- Companies can be placed directly under the group or below another company, with no fixed layer limit. Use **Add company below**, or edit **Parent company**.
- Outlets can be directly under their owning company or inside another outlet in that same company, at any depth. Use **Add outlet below**, **Add child outlet**, or edit **Parent outlet**.
- Companies and outlets are different record types. An outlet keeps its legal owner in `entity`; nesting an outlet never changes its legal owner.
- Search retains ancestors so a deep match has context; expand/collapse uses ordinary accessible buttons and nested lists. Paths follow IDs, so renaming a parent keeps descendants attached.
- Parent pickers exclude the record and its descendants. Validation also rejects cycles, missing/ambiguous parents, repeated IDs and cross-company outlet parents. Invalid structure is shown as a review blocker. Parent deletion was not added.
- Older `inside` outlet names migrate only when exactly one same-company record matches. An ambiguous/missing name is flagged; edit its Parent outlet to repair it. Existing valid parent IDs take precedence.

Canonical frontend fields (additive to existing preview schema version 1):

```json
{
  "entities": [
    { "id": "company-a", "code": "A", "name": "Company A", "parentEntityId": "" },
    { "id": "company-b", "code": "B", "name": "Company B", "parentEntityId": "company-a" }
  ],
  "outlets": [
    { "id": "hotel", "entity": "company-b", "code": "HOT", "name": "Hotel", "parentOutletId": "", "inside": "—" },
    { "id": "cafe", "entity": "company-b", "code": "CAF", "name": "Café", "parentOutletId": "hotel", "inside": "Hotel" }
  ]
}
```

Company CSV accepts `parent_company_code`; outlet CSV accepts `parent_outlet_code`. Parent rows can appear later in the same file. References are resolved against the existing and incoming records, validated together, then saved atomically in frontend state. An invalid reference or duplicate code rejects the whole file. Legacy outlet `inside` remains supported as a migration aid. Recommended company columns: `name,short,code,state,pan,parent_company_code`; outlet template includes `name,code,category,city,parent_outlet_code`.

### Backend integration dependency

Map `parentEntityId` to `parent_legal_entity_rid`, `parentOutletId` to `parent_outlet_rid`, and outlet `entity` to the backend company reference. **Do not send frontend UUIDs as RIDs.** Create/resolve parents before children or use a backend-approved bulk reference contract, then retain a frontend-ID → RID map. Confirm GROUP/COMPANY/sub-entity semantics and allowed parent types with Priyanka/backend owner before connecting. No legal-entity levels or server-side authorization are inferred from the visual nesting.

Group workspace selecting a parent company includes its descendant companies' people and related operational records. This is a local scope preview; server permissions must still come from authentication/authorization APIs.

## Phase 7: CSV and individual employees

Screens: Company setup **9. Employees**, **Import**, and **Directory → Add employee**, for new groups and Hotel Vivek.

- **Add employee** opens one shared form. It resets the outlet choice when company changes, restricts outlets to that company and checks required master records.
- **Choose employee file** accepts CSV, validates locally, reports row problems and supports editing/revalidation. Excel must be exported to CSV first; simulated XLS/XLSX results are removed.
- Both paths use `addEmployeeRecords`, `validateEmployeeCsv` and the configured numbering series, then append to `setup.employeeImport.importedRecords`.
- Validation covers company/outlet ownership, active outlet, department/designation references, optional email/phone/joining date formats and nonnegative monthly gross. The individual form requires joining date; the existing CSV contract keeps it optional. Backend validation remains authoritative.
- Reserved legacy/workspace employee numbers are considered during numbering. Explicit conflicts cannot overwrite existing people. Repeated imports are skipped by source identity; stale ready rows are rechecked at save time, including after a manual addition.
- New records appear in the wizard's **Employees added** table and the corresponding group's directory/profile. Existing group workspace records in `workspaceData.people` remain readable for compatibility.
- Hotel Vivek's Add employee button now opens this form instead of W7 Offer agent. Its Import navigation opens step 9. Hotel setup state is shared with its directory and persisted under the existing `peak-tenant-onboarding-v3` key. Older simulated XLS/XLSX counters are cleared on load while actual saved employee rows remain.

Frontend CSV columns include `employee_number,first_name,last_name,date_of_birth,phone,email,date_of_joining,legal_entity_code,location_code,department_code,designation_code,grade_code,employment_type_code,shift_code,weekly_off_code,reports_to,monthly_gross`. Existing extra columns remain in a record, but no claim is made that every column already maps directly to the backend. This phase does not implement the separate sensitive-field/history/effective-date ticket.

**Backend connection is still Aryaman's dependency:** inspect the deployed OpenAPI/data dictionary for the accepted employee create/import schema, map code references to RIDs, reconcile `date_of_joining` with the actual backend field, dry-run import before commit, apply server permissions and show real validation/conflict responses. No create/import HTTP call was added here.

## Files and responsibilities

| Path relative to this frontend folder | Responsibility |
| --- | --- |
| `src/tenantHierarchy.js` | Normalize legacy nesting, descendants, paths, safe parent choices and hierarchy validation |
| `src/HierarchyTree.jsx` | Searchable expandable typed company/outlet structure and contextual add actions |
| `src/TenantOnboarding.jsx` | Steps 1/2/9/10, parent forms/CSV references, shared employees and review/export |
| `src/SingleEmployeeDialog.jsx` | Shared individual entry, dependent outlet options, focus/keyboard handling |
| `src/employeeOnboarding.js` | Common validated append/numbering/deduplication transaction |
| `src/tenantImport.js` | CSV parsing, validation and numbering helpers used by both paths |
| `src/GroupWorkspace.jsx` | Descendant scope, shared Add employee and group setup wiring |
| `src/App.jsx` | Hotel Vivek Add/Import fixes and shared setup/directory state |
| `src/onboarding.css` | Responsive hierarchy and employee dialog styling |
| `tests/hierarchy-employees.test.mjs` | Deep hierarchy, migration, invalid parents, employee parity/isolation/conflicts/export |

`tenantSetupExport.js` keeps its existing file format `peak-hrms.setup-preview` / `companySetup`. Parent IDs and actual employee rows are retained in the exported arrays. The six-step group JSON still excludes subsequent company setup and employee records. The older HTML model reference is dated 2026-12-02; use this handoff for these newer frontend additions, which do not change the database schema.

## Run and demonstrate

```powershell
cd D:\Apps\HRMS\services\hrms-core\frontend
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

1. Open `http://127.0.0.1:5173`. For a quick seeded preview: Hotel Vivek → Open workspace → HR Manager → Company setup.
2. Step 1: Add company below a company, then below that child. Edit Parent company and confirm self/descendants are excluded. Search the structure and collapse/expand it.
3. Step 2: create an outlet below an outlet, then another below it. Rename/reparent through Edit; the full path and review tree should follow. Company ownership stays fixed.
4. Step 9: Add employee using a valid company/outlet, department and designation. Leave employee number blank. Confirm the generated number and Employees added table.
5. Upload CSV using the same master codes. Correct an invalid row, import, then re-upload it: no duplicate people should be created. The same CSV in another group's setup must reject foreign codes.
6. Directory: find the added/imported people, open their profile, and use Add employee again. Import navigation should return to step 9, not the old static screen.
7. Review: check nested structure, blockers and downloadable setup JSON parent IDs/employee rows. This action does not activate backend go-live.
8. New groups: use their own setup/master codes and branding. Company setup and module records remain React-session data and reset on browser refresh. Saved six-step group configuration persists separately. Hotel Vivek retains its legacy localStorage setup behavior.

Only use synthetic demonstration employee data in this local preview. No new data store, API or provisioning layer was introduced.

## Verification record

See the dated README entry for the final test/build/browser results actually performed. Priyanka review, backend integration, production Cognito, S3 Publish and a manager-facing screen recording are not claimed complete by this frontend implementation.
