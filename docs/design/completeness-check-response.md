# Response to "Company Setup v1.2 completeness check" (Priyanka, 1-Dec)

Status of each item against the code (PR #4, the employee import PR and the wizard phase 1 branch). **Fixed** = in code with tests.

## High
| # | Item | Status | Where / what |
|---|---|---|---|
| H1 | Entity under another entity (Group > Legal entity > Sub-entity > Unit) | **Fixed** | `legal-entities.parent_legal_entity_rid` (any depth, loops refused), `entity_level` (Masters: GROUP, COMPANY, SUB_ENTITY, DIVISION + own), `is_employer` (grouping-only levels need no PAN and cannot have outlets/employees). Units = outlets, which nest too. Access to an entity covers everything below it. Review shows the tree. **To confirm (Renjith):** a sub-entity with its own PAN is a legal entity; a unit without one is an outlet. |
| H2 | Employee bank accounts | **Fixed** | `/api/hr/employee-bank-accounts` (encrypted, dated, one in force at a time); in onboarding (`salary_account`) and the employee import (4 columns). |
| H3 | Employee statutory IDs | **Fixed** | Persons: `pan`, `aadhaar` (existed), `uan`, `esic_number` (new) - encrypted, masked by role; all four are import columns. |
| H4 | Split pay in the import | **Decided 2-Dec**: one payslip, parent entity pays; cost split after payroll by cost centre % (PEAKHRMS-188); PF/ESI on/off per employee (PEAKHRMS-183) | The import already takes several jobs per person (`person_ref`) with `pay_share` per entity. Paying entity vs cost allocation waits for the six cases with Gerald (feasibility note B3). |
| H5 | Dated changes on screens | Backend ready - **UI** | Every API takes `effective_from` + `change_reason`, returns 202 for backdated changes (approval) and has `/history`. The screens need the fields; or decide "setup-mode edits are undated until go-live". |
| H6 | Payroll masters not dated | **Already covered** | Shift, grade, weekly off, department and cost centre are versioned like every other entity (valid_from/valid_to, history, as_of). |
| H7 | Leave type missing in v1.2 | **Already covered** | `/api/hr/leave-types` (PEAKHRMS-164) stays in Company Setup. Opening balances: a landing table comes with the import phase (or move that sheet to the leave module - decision). |
| H8 | No link from v1.2 to built code | **Done** | Column "Existing implementation / delta (Aryu)" added to the Aryu sheet of the checklist, one line per table. |

## Medium
| # | Item | Status |
|---|---|---|
| M1 | Site auto-created for outlets; radius | **Fixed / documented**: no site given -> created from the outlet's address, and the entity is linked to it. Radius is on the outlet (outlets on one site can differ). |
| M2 | Holiday calendar per state | **Decided 2-Dec**: by state, outlet override (PEAKHRMS-184) (assignment by state / entity / outlet with priority - feasibility note B7). Today: calendar -> list of locations. |
| M3 | Shift / weekly-off scope by outlet category or department | **Decided 2-Dec**: by outlet, department override (PEAKHRMS-184). Today: shift per location or for all. |
| M4 | Several renewal alert days | **Fixed**: registration types carry `renewal_alert_days: [60, 30]`. |
| M5 | TAN entered twice | Phase 2: the TDS (TAN) registration will read the entity's TAN, one source. |
| M6 | IFSC master | **Decided 2-Dec**: RBI's official IFSC list, auto-fill bank and branch (PEAKHRMS-182). |
| M7 | Tables without a screen | APIs exist for payroll calendars, policies, approval workflows and biometric devices; screens = product decision. |
| M8 | Branding | **Fixed**: `GET /api/branding` (public), `PUT /api/setup/branding`, logo upload. |
| M9 | Field-level access | Already: masked fields per role in role permissions; sensitive fields are `secret` in the catalogue (data dictionary). UI should show PAN masked. |
| M10 | Missing gates | For Renjith's gates sheet; tests already cover no-self-approval, pay shares <= 100% and the A/B/C test clients. |
| M11 | First-run fields | **Fixed**: admin mobile (`app_users.phone`), industry and time zone (client.yaml -> client settings), domain (client). |
| M12 | Headcount by department | **Decided 2-Dec**: actual, from employee records (PEAKHRMS-182); planned later. |

## Low
L1-L3, L6-L7 and L10 are wording in the model document (for Aayush). L5: biometric device takes a location (site) today. L8: outlets
and locations have `city`. L9: **fixed** - states have `gst_code`. L4: pay schedule comes with payroll.
