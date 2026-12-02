# 0008 - Company setup decisions of 2-Dec (pay, headcount, IFSC, holiday/shift scope, entity tree, encryption)

Status: accepted · 2026-12-02 (Priyanka; split pay from Gerald; item 5 to be confirmed by Renjith in his review)
Jira: PEAKHRMS-181 (wizard phase 1), PEAKHRMS-182 (phase 2), PEAKHRMS-183, PEAKHRMS-184, PEAKHRMS-188
Answers feasibility note B1-B10 where marked; see docs/design/v1.2-feasibility-note.md.

| # | Decision | What it means in the backend | Ticket |
|---|---|---|---|
| 1 | **Split pay:** one payslip under one employee ID; the **parent (employing) entity pays** salary, PF and ESI. Cost is split across entities **after** payroll, as percentages by cost centre. | One employment per person, paid by one legal entity. **No pay allocation**; a **cost allocation** (cost centre + %, dated, totals 100%) instead. The `pay_share` on employment assignments is replaced by the cost allocation when 188 is built; until then it is not used to split pay. | 188 (cost split), 183 |
| 1a | **PF / ESI are not for everyone** | Per-employee on/off for PF and ESI (dated), plus the PF member number; parents' names; date of birth optional (today it is a required onboarding field for Hotel Vivek in client.yaml) | 183 |
| 2 | **Headcount = actual**, counted from employee records; planned headcount later | Review shows active headcount by department (and entity / outlet) from employment records; no planned-headcount field now | 182 |
| 3 | **IFSC validated against RBI's official IFSC list**; bank and branch filled in automatically | Bank and branch directory loaded from the RBI list (admin command / upload, refreshed regularly), `GET /api/setup/ifsc/{code}`; an IFSC not in the list is refused | 182 |
| 4 | **Holidays by state** (Tamil Nadu for now), **an outlet can override**; **shifts and weekly offs by outlet**, **a department can override** | Holiday calendar assigned to a state with outlet overrides (outlet wins); shift / weekly-off assigned to outlets with department overrides (department wins) | 184 |
| 5 | **A sub-entity with its own PAN is a legal entity; a unit without one is an outlet** | As built in 181 (entity tree + outlets); Renjith to confirm | 181 |
| 6 | **Encrypt TAN, CIN and GSTIN** like PAN | Stored encrypted with a keyed hash for duplicate checks; shown in full only to roles without masking; migration encrypts existing values | 182 |

Payslip reference (from Gerald, a previous employer's format - kept outside the repo, personal data): Emp ID, name, date of joining,
designation, branch, bank name, account number, UAN, ESI number, pay days; earnings with earned and fixed value (Basic, HRA, other
allowance), gross; deductions (professional tax, provident fund); net pay in figures and words. Every header field already exists in
the model (person, employment, outlet = branch, employee salary account, UAN / ESIC number); the earnings / deductions lines come with payroll.
