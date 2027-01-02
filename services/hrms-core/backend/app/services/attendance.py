"""Attendance register on the server (PEAKHRMS-255). A port of the attendance rules in the screen's model.js
(BIOMETRIC_CODES, punchProblem, validateAttendanceRows, attendanceChange, importAttendance, attendanceIssues,
correctAttendance), so the screen and the server agree. The server's answer is the final one.

    the browser reads the Excel file and sends the rows as JSON
    POST /import?dry_run=true   each row: new | unchanged | changed | blocked, nothing saved
    POST /import?dry_run=false  new rows saved; a changed row only when HR ticked that exact change (its token)
    a correction needs a reason and keeps the old values; the latest upload time is on the register

Not decided yet (so kept in one place each, easy to change):
  - how a row finds its employee: `_find_jobs` matches the file's code to the employee number saved in Company Setup
  - an unknown letter code is blocked, as in the screen today
  - punches after midnight: the browser blocks a time-only overnight pair; the server refuses an OUT before the IN
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select

from .. import models as m
from ..core import access
from ..core.access import Scope
from ..core.audit import record
from ..core.context import Ctx

RES = "attendance"
MAX_ROWS = 5000
MAX_DAYS = 366
BIOMETRIC_CODES: dict[str, dict[str, str | None]] = {
    "A": {"status": "Non-working day", "review": None},
    "L": {"status": "Employment ended", "review": None},
    "H": {"status": "Half day", "review": None},
    "N": {"status": "Not yet employed", "review": None},
    "J": {"status": "Present", "review": "Worked before biometric registration"},
    "X": {"status": "Present", "review": "Missing biometric record"},
}
STATUSES = list(dict.fromkeys(["Present", "Absent", "On leave", "Weekly off", "Holiday", *[c["status"] for c in BIOMETRIC_CODES.values()]]))
FIELDS = ("status", "biometricCode", "checkIn", "checkOut", "remarks")  # attendanceFields in model.js
LEAVING_DATE_REVIEW = "HR review: L requires a leaving date on or before the attendance date."
TIME = re.compile(r"^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$")


def _worked(status: str) -> bool:
    return status in ("Present", "Half day")


def local_today() -> date:
    """Today in the tenant's time zone (India by default): the server's clock may be UTC, where it is still yesterday
    until 5:30 AM in India."""
    return datetime.now(ZoneInfo(os.getenv("TENANT_TIME_ZONE", "Asia/Kolkata"))).date()


def _day(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip()):
        try:
            return date.fromisoformat(v.strip())
        except ValueError:
            return None
    return None


def _valid_time(v: str) -> bool:
    mt = TIME.match(v or "")
    return bool(mt) and _day(mt.group(1)) is not None and int(mt.group(2)) < 24 and int(mt.group(3)) < 60


def _minutes(v: str) -> int:
    d, t = v.split("T")
    return (date.fromisoformat(d) - date(2000, 1, 1)).days * 1440 + int(t[:2]) * 60 + int(t[3:5])


def duration_hours(check_in: str, check_out: str) -> float:
    """Wall-clock elapsed hours, not paid or overtime hours (no shift, break or payroll assumption)."""
    return round((_minutes(check_out) - _minutes(check_in)) / 60, 2)


def punch_problem(status: str, day: str, check_in: str, check_out: str, code: str | None) -> str:
    if not check_in and not check_out:
        return ""
    if not _worked(status):
        return f"{code} conflicts with a recorded punch" if code else "Only Present or Half day records can contain working times."
    if not check_in or not check_out:
        punch = check_in or check_out  # one real punch is kept only beside a recognised working mark
        if code in BIOMETRIC_CODES and BIOMETRIC_CODES[code]["status"] == status and _valid_time(punch) and punch[:10] == day:
            return ""
        return "Enter both valid times in order, or leave both blank."
    if not _valid_time(check_in) or not _valid_time(check_out) or check_out <= check_in:
        return "Enter both valid times in order, or leave both blank."
    if check_in[:10] != day:
        return "Check-in must belong to the attendance date."
    if duration_hours(check_in, check_out) > 24:
        return "Attendance duration cannot exceed 24 hours."
    return ""


# ---------------------------------------------------------------- who a row belongs to
@dataclass
class Job:
    rid: int
    person_rid: int
    number: str
    versions: list[Any] = field(default_factory=list)  # oldest first
    name: str = ""

    @property
    def joined(self) -> date:
        return self.versions[0].valid_from

    @property
    def last_day(self) -> date | None:
        """The last working day: None while an active version is open-ended (still employed)."""
        live = [v for v in self.versions if v.is_active]
        if not live or any(v.valid_to is None for v in live):
            return None
        return max(v.valid_to for v in live)

    def on(self, day: date) -> Any | None:
        return next((v for v in self.versions if v.valid_from <= day and (v.valid_to is None or v.valid_to >= day)), None)

    def active_on(self, day: date) -> bool:
        v = self.on(day)
        return v is not None and v.is_active


def _find_jobs(ctx: Ctx, codes: set[str]) -> dict[str, list[Job]]:
    """The jobs whose employee number (saved in Company Setup) is one of the codes, ignoring case. One query for the
    whole file. How a biometric E. Code finds its employee is not decided yet (PEAKHRMS-255 question 5): change it here."""
    ea = m.EmploymentAssignment
    if not codes:
        return {}
    rows = list(ctx.db.scalars(select(ea).where(ea.client_id == ctx.client_id, func.upper(ea.employee_number).in_(sorted(codes)))))
    jobs: dict[int, Job] = {}
    for v in rows:
        jobs.setdefault(v.rid, Job(v.rid, v.person_rid, (v.employee_number or "").upper()))
    if jobs:  # every version of those jobs, also ones saved before the number was set
        for v in ctx.db.scalars(select(ea).where(ea.client_id == ctx.client_id, ea.rid.in_(list(jobs))).order_by(ea.valid_from, ea.id)):
            jobs[v.rid].versions.append(v)
        _name(ctx, list(jobs.values()))
    out: dict[str, list[Job]] = {}
    for j in jobs.values():
        out.setdefault(j.number, []).append(j)
    return out


def _name(ctx: Ctx, jobs: list[Job]) -> None:
    p = m.Person
    names: dict[int, str] = {}
    for rid, first, last in ctx.db.execute(select(p.rid, p.first_name, p.last_name).where(
            p.client_id == ctx.client_id, p.rid.in_([j.person_rid for j in jobs])).order_by(p.valid_from)):
        names[rid] = " ".join(x for x in (first, last) if x)
    for j in jobs:
        j.name = names.get(j.person_rid, "")


def _inside(sc: Scope, version: Any) -> bool:
    if sc.mode == "all":
        return True
    if sc.mode == "scoped":
        return all(allowed is None or getattr(version, col) in allowed
                   for col, allowed in (("legal_entity_rid", sc.entities), ("location_rid", sc.locations), ("department_rid", sc.departments)))
    return version.person_rid in (sc.persons or set())


# ---------------------------------------------------------------- checking a file (validateAttendanceRows)
def _clean(raw: dict[str, Any]) -> dict[str, Any]:
    code = str(raw.get("biometricCode") or "").strip().upper()
    status = str(raw.get("status") or "").strip()
    if code in BIOMETRIC_CODES:
        status = BIOMETRIC_CODES[code]["status"]  # the letter decides the status, not what the browser sent
    return {"rowNumber": raw.get("rowNumber"), "employeeCode": str(raw.get("employeeCode") or "").strip(),
            "date": str(raw.get("date") or "").strip(), "status": status, "biometricCode": code or None,
            "checkIn": str(raw.get("checkIn") or "").strip().replace(" ", "T"),
            "checkOut": str(raw.get("checkOut") or "").strip().replace(" ", "T"),
            "remarks": str(raw.get("remarks") or "").strip()[:1000] or None,
            "review": str(raw.get("review") or "").strip() or None}


def _period(body: dict[str, Any], today: date) -> tuple[date, date]:
    start = _day(body.get("from") or body.get("date"))
    end = _day(body.get("to")) or start
    if start is None or end is None or end < start:
        raise HTTPException(422, "Choose a valid date, or a From date on or before the To date.")
    if (end - start).days + 1 > MAX_DAYS:
        raise HTTPException(422, f"Choose at most {MAX_DAYS} days in one import.")
    if end > today:
        raise HTTPException(422, f"Attendance can't be imported for a future date (today is {today.isoformat()}).")
    return start, end


def _saved_values(r: m.AttendanceDay) -> dict[str, Any]:
    return {"status": r.status, "biometricCode": r.biometric_code, "checkIn": r.check_in, "checkOut": r.check_out,
            "hours": float(r.hours) if r.hours is not None else None, "remarks": r.remarks}


def _token(saved: m.AttendanceDay, incoming: dict[str, Any]) -> str:
    """HR's tick applies to this exact change only: the saved record as it was checked, and the incoming values."""
    raw = json.dumps([saved.id, saved.edit_version, *[[_saved_values(saved).get(f) or "", incoming.get(f) or ""] for f in FIELDS]])
    return hashlib.sha256(raw.encode()).hexdigest()[:24]


def check(ctx: Ctx, body: dict[str, Any]) -> dict[str, Any]:
    """Every row with its result and reasons. Saves nothing."""
    sc = access.resolve_scope(ctx, access.require(ctx, RES, "import"))
    rows_in = body.get("rows")
    if not isinstance(rows_in, list) or not rows_in:
        raise HTTPException(422, "There are no attendance rows to import.")
    if len(rows_in) > MAX_ROWS:
        raise HTTPException(422, f"Import at most {MAX_ROWS} employee/date records at once.")
    start, end = _period(body, local_today())
    rows = [_clean(r if isinstance(r, dict) else {}) for r in rows_in]
    jobs = _find_jobs(ctx, {r["employeeCode"].upper() for r in rows if r["employeeCode"]})
    ad = m.AttendanceDay
    rids = [j.rid for js in jobs.values() for j in js]
    saved = {(r.assignment_rid, r.day): r for r in ctx.db.scalars(select(ad).where(
        ad.client_id == ctx.client_id, ad.assignment_rid.in_(rids or [-1]), ad.day >= start, ad.day <= end))}
    seen: set[tuple[str, str]] = set()
    out = []
    for i, r in enumerate(rows):
        issues: list[str] = []
        day = _day(r["date"])
        found = jobs.get(r["employeeCode"].upper(), [])
        job = found[0] if len(found) == 1 else None
        ended = r["status"] == "Employment ended"
        if not r["employeeCode"] or not found:
            issues.append("Unknown employee code. It must match the employee number saved in Company Setup.")
        elif len(found) > 1:
            issues.append("This employee code belongs to more than one job. Fix the employee numbers in Company Setup.")
        if day is None or day < start or day > end:
            issues.append("Attendance date must match the selected date" + (f" ({start})" if start == end else f" range ({start} to {end})"))
        if r["biometricCode"] and r["biometricCode"] not in BIOMETRIC_CODES:
            issues.append(f"Unknown biometric code {r['biometricCode']}.")
        elif not r["review"] and r["status"] not in STATUSES:
            issues.append("Unsupported attendance status")
        if job is not None and day is not None:
            version = job.on(day) or job.versions[-1]
            if not _inside(sc, version):
                issues.append("This employee is outside your scope.")
            if ended:
                if job.last_day is None or job.last_day > day:
                    issues.append(LEAVING_DATE_REVIEW)
            elif r["status"] == "Not yet employed":
                if day >= job.joined:
                    issues.append("N conflicts with the recorded joining date")
            elif day < job.joined:
                issues.append("Attendance is before the joining date")
            elif not job.active_on(day):
                issues.append("This employee is not employed on this date (inactive or left).")
        key = (r["employeeCode"].upper(), r["date"])
        if key in seen:
            issues.append("Duplicate employee/date in this file")
        seen.add(key)
        problem = r["review"] or punch_problem(r["status"], r["date"], r["checkIn"], r["checkOut"], r["biometricCode"])
        if problem:
            issues.append(problem)
        issues = list(dict.fromkeys(issues))
        incoming = {"status": r["status"], "biometricCode": r["biometricCode"], "checkIn": r["checkIn"] or None,
                    "checkOut": r["checkOut"] or None, "remarks": r["remarks"],
                    "hours": duration_hours(r["checkIn"], r["checkOut"]) if r["checkIn"] and r["checkOut"] and not issues else None}
        row = {"rowNumber": r["rowNumber"] or i + 2, "employeeCode": r["employeeCode"], "date": r["date"],
               "personRid": job.person_rid if job else None, "assignmentRid": job.rid if job else None, "name": job.name if job else "",
               "incoming": incoming, "issues": issues}
        if issues:
            row["result"] = "blocked"
        else:
            old = saved.get((job.rid, day))
            if old is None:
                row["result"] = "new"
            else:
                diff = [f for f in FIELDS if (_saved_values(old).get(f) or "") != (incoming.get(f) or "")]
                row.update({"attendanceId": old.id, "saved": _saved_values(old)})
                if diff:
                    row.update({"result": "changed", "fields": diff, "token": _token(old, incoming)})
                else:
                    row["result"] = "unchanged"
        out.append(row)
    counts = {k: sum(1 for r in out if r["result"] == k) for k in ("new", "unchanged", "changed", "blocked")}
    return {"dateFrom": start.isoformat(), "dateTo": end.isoformat(), "counts": counts, "rows": out}


# ---------------------------------------------------------------- saving (importAttendance)
def save(ctx: Ctx, body: dict[str, Any]) -> dict[str, Any]:
    result = check(ctx, body)
    rows = result["rows"]
    blocked = [r for r in rows if r["result"] == "blocked"]
    if blocked and not body.get("skipBlocked"):
        raise HTTPException(422, {"message": f"{len(blocked)} row(s) are blocked. Fix them and check again, or choose to skip blocked rows.",
                                  **result})
    if len(blocked) == len(rows):
        raise HTTPException(422, {"message": "Every row is blocked: nothing to save.", **result})
    confirm = set(body.get("confirm") or [])
    now = datetime.now(timezone.utc)
    imp = m.AttendanceImport(client_id=ctx.client_id, file_name=str(body.get("fileName") or "")[:255] or None,
                             date_from=_day(result["dateFrom"]), date_to=_day(result["dateTo"]), imported_by=ctx.actor, imported_at=now,
                             inserted=0, replaced=0, unchanged=0, skipped=len(blocked))
    ctx.db.add(imp)
    ctx.db.flush()
    ad = m.AttendanceDay
    for r in rows:
        inc = r["incoming"]
        if r["result"] == "unchanged":
            imp.unchanged += 1
            continue
        if r["result"] == "changed":
            old = ctx.db.scalar(select(ad).where(ad.client_id == ctx.client_id, ad.id == r["attendanceId"]).with_for_update())
            if r["token"] not in confirm or old is None or _token(old, inc) != r["token"]:
                imp.skipped += 1
                r["result"] = "skipped"
                continue
            before = _saved_values(old)
            _apply(old, inc)
            old.source, old.import_id, old.edit_version = "Excel import", imp.id, old.edit_version + 1
            old.reviewed_by = old.reviewed_at = None  # new values: a J or X needs HR's review again
            old.updated_by, old.updated_at = ctx.actor, now
            ctx.db.add(m.AttendanceCorrection(client_id=ctx.client_id, attendance_id=old.id, kind="import", before=before,
                                              after=_saved_values(old), reason="Explicit replacement during Excel import", actor=ctx.actor, at=now))
            imp.replaced += 1
            r["result"] = "replaced"
        elif r["result"] == "new":
            row = ad(client_id=ctx.client_id, assignment_rid=r["assignmentRid"], person_rid=r["personRid"], employee_code=r["employeeCode"],
                     day=_day(r["date"]), source="Excel import", import_id=imp.id, edit_version=1, created_by=ctx.actor, created_at=now,
                     updated_by=ctx.actor, updated_at=now)
            _apply(row, inc)
            ctx.db.add(row)
            imp.inserted += 1
            r["result"] = "inserted"
    ctx.db.flush()
    counts = {"inserted": imp.inserted, "replaced": imp.replaced, "unchanged": imp.unchanged, "skipped": imp.skipped}
    record(ctx, "import", RES, imp.id, None, {"file": imp.file_name, "from": result["dateFrom"], "to": result["dateTo"], **counts},
           "Attendance import")
    return {**result, "saved": True, "import": _import_out(imp), "counts": {**result["counts"], **counts}}


def _apply(row: m.AttendanceDay, inc: dict[str, Any]) -> None:
    row.status, row.biometric_code = inc["status"], inc["biometricCode"]
    row.check_in, row.check_out, row.remarks = inc["checkIn"], inc["checkOut"], inc["remarks"]
    row.hours = Decimal(str(inc["hours"])) if inc.get("hours") is not None else None


def _import_out(imp: m.AttendanceImport | None) -> dict[str, Any] | None:
    if imp is None:
        return None
    hours = int((datetime.now(timezone.utc) - imp.imported_at.replace(tzinfo=imp.imported_at.tzinfo or timezone.utc)).total_seconds() // 3600)
    return {"id": imp.id, "fileName": imp.file_name, "dateFrom": imp.date_from.isoformat(), "dateTo": imp.date_to.isoformat(),
            "importedBy": imp.imported_by, "importedAt": imp.imported_at.isoformat(), "hoursSince": max(0, hours),
            "inserted": imp.inserted, "replaced": imp.replaced, "unchanged": imp.unchanged, "skipped": imp.skipped}


def latest_import(ctx: Ctx) -> dict[str, Any] | None:
    access.require(ctx, RES, "view")
    ai = m.AttendanceImport
    return _import_out(ctx.db.scalar(select(ai).where(ai.client_id == ctx.client_id).order_by(ai.imported_at.desc(), ai.id.desc()).limit(1)))


# ---------------------------------------------------------------- the register (attendanceIssues)
def _jobs_by_rid(ctx: Ctx, rids: set[int]) -> dict[int, Job]:
    ea = m.EmploymentAssignment
    jobs: dict[int, Job] = {}
    for v in ctx.db.scalars(select(ea).where(ea.client_id == ctx.client_id, ea.rid.in_(sorted(rids) or [-1])).order_by(ea.valid_from, ea.id)):
        jobs.setdefault(v.rid, Job(v.rid, v.person_rid, (v.employee_number or "").upper())).versions.append(v)
    _name(ctx, list(jobs.values()))
    return jobs


def _issues(r: m.AttendanceDay, job: Job | None) -> list[str]:
    out = []
    if r.status == "Employment ended":
        if job is None or job.last_day is None or job.last_day > r.day:
            out.append(LEAVING_DATE_REVIEW)
    elif job is None or not job.active_on(r.day):
        out.append("Employee record needs review")
    review = BIOMETRIC_CODES.get(r.biometric_code or "", {}).get("review")
    if review and r.source == "Excel import" and r.reviewed_at is None:
        out.append(f"{r.biometric_code} · {review}")
    if r.check_in and r.check_out and r.check_out <= r.check_in:
        out.append("Invalid attendance time sequence")
    return out  # "Present during approved leave" follows with leave requests (PEAKHRMS-253)


def _row_out(r: m.AttendanceDay, job: Job | None, corrections: int = 0) -> dict[str, Any]:
    return {"id": r.id, "personRid": r.person_rid, "assignmentRid": r.assignment_rid, "employeeCode": r.employee_code,
            "name": job.name if job else "", "date": r.day.isoformat(), **_saved_values(r), "source": r.source, "importId": r.import_id,
            "editVersion": r.edit_version, "reviewedBy": r.reviewed_by, "reviewedAt": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "corrections": corrections, "issues": _issues(r, job)}


def register(ctx: Ctx, on: date | None, start: date | None, end: date | None, exceptions_only: bool = False) -> dict[str, Any]:
    sc = access.resolve_scope(ctx, access.require(ctx, RES, "view"))
    start = start or on or local_today()
    end = end or on or start
    if end < start or (end - start).days + 1 > MAX_DAYS:
        raise HTTPException(422, f"Choose a valid period of at most {MAX_DAYS} days.")
    ad, ac = m.AttendanceDay, m.AttendanceCorrection
    rows = list(ctx.db.scalars(select(ad).where(ad.client_id == ctx.client_id, ad.day >= start, ad.day <= end).order_by(ad.day, ad.employee_code)))
    jobs = _jobs_by_rid(ctx, {r.assignment_rid for r in rows})
    counts = dict(ctx.db.execute(select(ac.attendance_id, func.count()).where(
        ac.client_id == ctx.client_id, ac.attendance_id.in_([r.id for r in rows] or [-1])).group_by(ac.attendance_id)).all())
    out = []
    for r in rows:
        job = jobs.get(r.assignment_rid)
        version = (job.on(r.day) or job.versions[-1]) if job else None
        if version is None or not _inside(sc, version):
            continue
        item = _row_out(r, job, counts.get(r.id, 0))
        if exceptions_only and not item["issues"]:
            continue
        out.append(item)
    return {"dateFrom": start.isoformat(), "dateTo": end.isoformat(), "rows": out, "latestImport": latest_import(ctx)}


# ---------------------------------------------------------------- HR correction (correctAttendance)
def _one(ctx: Ctx, attendance_id: int, mode: str, lock: bool = False) -> tuple[m.AttendanceDay, Job | None]:
    ad = m.AttendanceDay
    q = select(ad).where(ad.client_id == ctx.client_id, ad.id == attendance_id)
    row = ctx.db.scalar(q.with_for_update() if lock else q)
    if row is None:
        raise HTTPException(404, "Attendance record not found.")
    job = _jobs_by_rid(ctx, {row.assignment_rid}).get(row.assignment_rid)
    version = (job.on(row.day) or job.versions[-1]) if job else None
    if version is None or not _inside(access.resolve_scope(ctx, mode), version):
        raise HTTPException(404, "Attendance record not found.")  # outside the scope looks like not there
    return row, job


def correct(ctx: Ctx, attendance_id: int, body: dict[str, Any]) -> dict[str, Any]:
    mode = access.require(ctx, RES, "change")
    row, job = _one(ctx, attendance_id, mode, lock=True)
    if body.get("editVersion") != row.edit_version:
        raise HTTPException(409, "This record changed since you opened it. Reload it, then correct it again.")
    reason = str(body.get("reason") or "").strip()
    if not reason:
        raise HTTPException(422, "Enter a correction reason.")
    status = str(body.get("status") or "").strip()
    if status not in STATUSES:
        raise HTTPException(422, "Choose a supported attendance status.")
    check_in = str(body.get("checkIn") or "").strip().replace(" ", "T")
    check_out = str(body.get("checkOut") or "").strip().replace(" ", "T")
    keep_mark = bool(row.biometric_code) and row.status == status and check_in == (row.check_in or "") and check_out == (row.check_out or "")
    problem = punch_problem(status, row.day.isoformat(), check_in, check_out, row.biometric_code if keep_mark else None)
    if problem:
        raise HTTPException(422, problem)
    before = _saved_values(row)
    now = datetime.now(timezone.utc)
    _apply(row, {"status": status, "biometricCode": row.biometric_code if keep_mark else None, "checkIn": check_in or None,
                 "checkOut": check_out or None, "remarks": str(body.get("remarks") or "").strip()[:1000] or None,
                 "hours": duration_hours(check_in, check_out) if check_in and check_out else None})
    row.source, row.edit_version = "HR correction", row.edit_version + 1
    row.reviewed_by, row.reviewed_at = ctx.actor, now  # HR's decision clears a J or X alert
    row.updated_by, row.updated_at = ctx.actor, now
    ctx.db.add(m.AttendanceCorrection(client_id=ctx.client_id, attendance_id=row.id, kind="correction", before=before,
                                      after=_saved_values(row), reason=reason, actor=ctx.actor, at=now))
    ctx.db.flush()
    record(ctx, "change", RES, row.id, before, _saved_values(row), reason)
    return _row_out(row, job, len(history(ctx, row.id, mode)))


def history(ctx: Ctx, attendance_id: int, mode: str | None = None) -> list[dict[str, Any]]:
    mode = mode or access.require(ctx, RES, "view")
    _one(ctx, attendance_id, mode)
    ac = m.AttendanceCorrection
    return [{"kind": c.kind, "before": c.before, "after": c.after, "reason": c.reason, "actor": c.actor, "at": c.at.isoformat()}
            for c in ctx.db.scalars(select(ac).where(ac.client_id == ctx.client_id, ac.attendance_id == attendance_id).order_by(ac.id))]

