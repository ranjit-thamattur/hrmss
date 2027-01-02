# Attendance register on the server (PEAKHRMS-255)

For Niraj (PEAKHRMS-256, connecting the screens). Written 2-Jan-2027. The rules are a port of the attendance part of
`frontend/src/features/attendance-leave/model.js`, so the screen's checks and the server's answers agree. The server's
answer is the final one.

## How the import works

1. The browser still reads the Excel file (`excel.js`) and sends the rows as JSON. No file is uploaded.
2. `POST /api/attendance/import?dry_run=true` checks every row and saves nothing. Each row comes back as one of:
   - **new**
   - **unchanged**
   - **changed**, with the fields that differ, the saved values and a `token`
   - **blocked**, with the reasons
3. `POST /api/attendance/import?dry_run=false` with the same body saves:
   - the new rows;
   - a changed row, only if its `token` is in `confirm`, which means HR ticked "Use new values".

   If the saved record changed after the check, the old token no longer matches and that row is skipped. Check again
   in that case.
4. A file with blocked rows is refused, unless the body has `"skipBlocked": true`. Then only the valid rows are
   saved, as the screen allows today.

Importing the same file twice adds nothing: the rows come back as unchanged. The server keeps one record per job and
day, and the database refuses a second one.

## The rules

**Letter codes.** A letter code decides the status; the status the browser sends is ignored. An unknown code is
blocked, as on the screen today (question 6 for Priyanka).

| Code | Status | Notes |
|---|---|---|
| A | Non-working day | Blocked if it has a punch |
| L | Employment ended | Needs a leaving date on or before that day. The leaving date is the last day of the employee's job on the server. Otherwise the row is blocked for HR review (PEAKHRMS-259) |
| H | Half day | One real punch is kept |
| N | Not yet employed | The day must be before the joining date |
| J | Present | Saved, and listed for HR review until HR confirms or corrects it |
| X | Present | As J |

**Employee and dates.**
- The employee must have a job that is active on that day. So a row for someone who had already left is blocked,
  except an L.
- No row may be before the joining date.
- The dates must be inside the chosen period, and nothing after today. "Today" is India time, not the server's
  UTC clock. Change it with `TENANT_TIME_ZONE`.
- A duplicate employee and date in one file is blocked.

**Times.**
- Both times must be in order, or both left blank.
- The check-in must be on that day, and the total can be at most 24 hours.
- Times are sent as `YYYY-MM-DDTHH:MM`. A space instead of the T also works.
- `hours` is wall-clock time and comes back as a number (9.5, not "9.5").

**Scope.** HR sees and imports only the people in their scope. A record outside it answers 404, as if it isn't there.

## Finding the employee (not decided yet)

A row's `employeeCode` must match the **employee number saved in Company Setup** (for example DCH-0001). Case doesn't
matter. The biometric E. Code (001) is not saved anywhere yet, so a real biometric file only matches once that is
decided (question 5 for Priyanka). The lookup is one function, `_find_jobs` in `app/services/attendance.py`. It runs one
query for the whole file: 5,000 rows are checked in 0.2 s on PostgreSQL.

## Calls

| Call | Who | What |
|---|---|---|
| `POST /api/attendance/import?dry_run=true` | HR, Master admin | body `{fileName, from, to, rows: [...], confirm: [], skipBlocked}`; `to` can be left out for one day |
| `POST /api/attendance/import?dry_run=false` | HR, Master admin | saves; the answer adds `import` (inserted, replaced, unchanged, skipped) |
| `GET /api/attendance?date=YYYY-MM-DD` | HR, Master admin | the register; `?from=&to=` for a period; `?exceptions=true` for the HR review list; the answer includes `latestImport` |
| `GET /api/attendance/imports/latest` | HR, Master admin | file name, who, when and `hoursSince`; null before the first upload |
| `POST /api/attendance/{id}/correction` | HR, Master admin | `{status, checkIn, checkOut, remarks, reason, editVersion}` |
| `GET /api/attendance/{id}/history` | HR, Master admin | the values before each correction or confirmed replacement, with reason, who and when |

Each row sent: `rowNumber, employeeCode, date, status, biometricCode, checkIn, checkOut, remarks`, and optionally
`review`. `review` is the parser's own blocking message, for example an overnight pair. The server blocks a row that has
it, as the screen does.

**Corrections** follow `correctAttendance()`:
- A reason is needed.
- The status must be a supported one.
- Only Present or Half day can have times.
- Keeping the same status and times keeps the letter code.
- Each correction is saved as a new version of the record, and the old values go to the history.
- A J or X alert clears when HR saves a correction, including one with the same values plus a reason: that is "confirm".
- An out-of-date `editVersion` answers 409: reload and try again.

**Errors:**
- 403: the wrong role.
- 404: not found, outside the scope, or another client's record.
- 409: an out-of-date `editVersion`.
- 422: the checks failed. On save, `detail` carries the whole check result.

## Not yet

- "Present during approved leave" is not flagged yet, because leave requests are not on the server (PEAKHRMS-253).
- Department heads and employees have no access. Whether a head may see their team's attendance is question 7 for
  Priyanka.
- Punches after midnight. The browser blocks a time-only overnight pair, and the server refuses an OUT before the IN.
  This waits for Gerald.
- `app/rules/attendance_engine.py` is not used by these calls.

## Tables (migration 0007)

- `attendance_days`: one record per job and day. It is unique on client + job + day, which is what stops duplicates.
- `attendance_imports`: one row per saved upload.
- `attendance_corrections`: the values before each change. Rows are only ever added.

The upgrade is safe to run twice, and the downgrade drops the three tables. Tested on PostgreSQL 16 with a database
that already had Company Setup and leave policies saved: data kept, `alembic check` clean.

## Permissions (added by themselves to existing databases at the next start)

`attendance`: HR has view, import and change (scoped). Master admin has everything, through `*`.

## Proof

- `tests/test_attendance.py`: runs in its own test tenant (TM). It covers:
  - check then save, and the same file twice;
  - the tick on one change, and a stale tick;
  - every letter code, L with and without a leaving date, an unknown code and employee, a date outside the period,
    and a future date;
  - corrections: no reason, times in the wrong order, times on Absent, a stale edit, and confirming a J or X;
  - the wrong role, and another client.
- `postman/Attendance.postman_collection.json`: run after Company-Setup, with the same environment. It uses Asha
  DCH-0001 and Ravi DCF-0001. Each run picks two other past days, so it can run again on the same database.
  `scripts/check-own-stack.sh` runs it.
