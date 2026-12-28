# Leave policies on the server (PEAKHRMS-254)

For Niraj (PEAKHRMS-256, connecting the screens) and for PEAKHRMS-253 (leave requests). Written 28-Dec.

## What the server does

- HR saves a draft. A Master admin approves it. The Master admin must not be the person who last edited it.
- An approved version never changes. Editing an approved policy makes the next version. It needs a reason, and its
  effective date must be after the previous version's. Older versions stay, with who edited and approved each one.
- A draft can be edited until it is approved. The edit must send the `editVersion` it read. If someone else saved in
  between, the answer is 409 and the screen should reload.
- The checks are the screen's `policyIssues()` from model.js, plus: the company, outlet, department, designation and
  employment type codes must exist in Company Setup.
- Combo leave: a type with `sharedQuotaWith` takes the quota fields from the type that owns the quota (annual days,
  allocation, credit timing, prorate, carry forward and its cap and expiry, negative balance and its limit), as
  `savePolicy()` does.
- When two approved policies fit one person, none applies until HR chooses one. PEAKHRMS-253 will refuse a leave
  request with that message until then. A new choice ends the old one, and the old one is kept.

## Calls

| Call | Who | What |
|---|---|---|
| `GET /api/leave/policies` | everyone signed in | all versions, oldest first; drafts only for HR and Master admin |
| `POST /api/leave/policies/draft` | HR (Master admin too) | new policy (no `policyId`), edit of its draft (`policyId`, `id`, `editVersion`), or the next version (`policyId`, no `id`) |
| `POST /api/leave/policies/{id}/approve` | Master admin | approve a draft version |
| `GET /api/leave/policies/for-person/{person_rid}?on=YYYY-MM-DD` | HR (scoped), head (team), employee (self) | `matches`, the `policy` that applies (or null) and a `problem` |
| `GET /api/leave/policy-assignments?person_rid=&history=true` | as above | HR's choices |
| `POST /api/leave/policy-assignments` | HR, Master admin | `{personRid, policyId, reason}`: only when two or more fit |

Errors: 403 wrong role or person outside the user's scope; 404 not found (also another client's policy);
409 already approved, an out-of-date `editVersion`, or a second draft; 422 checks failed. A 422 has
`detail.message` (the first problem) and `detail.issues` (all of them).

## Body: the screen's policy, with three differences

The body uses the screen's field names from `policyDraft()` and `leaveTypeDraft()`, so the draft can be sent as it is,
except:

1. `companies`, `outlets`, `departments`, `designations` and `employmentTypes` are **codes saved on the server**
   (DCH, BAYC, FO, STW, PERM), not browser ids. `"Unspecified"` in employmentTypes still means "no employment type".
2. `approvalRoles` come back in server names: `hod` (the screen's `head`) and `hr`. The server accepts `head` or `hod`.
   It refuses `gm`: the server has no General Manager role yet (a question for Priyanka).
3. The answer adds `id`, `policyId`, `version`, `approvalStatus`, `editVersion`, `createdBy`, `createdAt`, `editedBy`,
   `editedAt`, `approvedBy` and `approvedAt`. Days stay numbers (0.5 stays 0.5).

How a person is matched (`for-person`): the codes of their job on that day (primary first), and the joining date. The
joining date is the earliest start of any of their jobs, so a transfer does not reset it. "Probation" is an employment
type with code PROB or PROBATION, or the name Probation.

## Tables (migration 0006)

- `leave_policy_versions`: one row per version. Unique on client + policy id + version. The rules are JSON.
- `leave_policy_assignments`: HR's choices. The current one has no `ended_at`.

The upgrade is safe to run twice, and the downgrade drops both tables.

## Permissions (added by themselves to existing databases at the next start)

- `leave-policies`: HR has view, create and change (no approve). Payroll, finance, head, outlet manager and employee
  have view.
- `leave-policy-assignments`: HR has view, create and change (scoped). Head has view (team). Employee has view (self).
- Master admin has everything, through `*`.

## Proof

- `tests/test_leave_policies.py`: runs in its own test tenant (TL). It covers the wrong role, another client's data,
  saving twice, approving your own draft, versions and every check.
- `postman/Leave-Policies.postman_collection.json`: run after Company-Setup, with the same environment. It creates an
  HR login, a second Master admin and Asha's employee login. `scripts/check-own-stack.sh` runs it.
