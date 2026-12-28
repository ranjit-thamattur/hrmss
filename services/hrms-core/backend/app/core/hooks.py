"""Validation that is specific to one entity. The generic rules (codes, references, overlaps, scope, dating)
are in engine.py; each hook adds what only its entity needs.

Signature: hook(ctx, spec, values, start, end, rid, op) -> values
    values  full plain values of the version being written (hooks may fill system fields)
    start   first day the version applies; end: last day (None = open)
    rid     the record (None while creating)        op: "create" | "change" | "reactivate"
Raise HTTPException(422 or 409) with a message a person can act on.
"""
from __future__ import annotations

from collections.abc import Callable
from datetime import date
from decimal import Decimal
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select

from .. import models as m
from . import numbering
from .context import Ctx, current, overlapping
from .records import active_at, at
from .specs import ACTIONS, EXTRA_RESOURCES, REQUEST_TYPES, SCOPE_MODES, SPECS, STATUTORY_TYPES, WEEKDAYS, Spec

Hook = Callable[[Ctx, Spec, dict[str, Any], date, "date | None", "int | None", str], dict[str, Any]]


def bad(msg: str, code: int = 422) -> HTTPException:
    return HTTPException(code, msg)


def master_value(ctx: Ctx, master_type: str, code: str | None, on: date | None = None) -> m.MasterItem | None:
    """The master item of a type with this code that is active TODAY (codes are stored upper case).
    Masters are reference lists: a record dated in the past is checked against today's list, not the list on its start date
    (the pack is loaded on the day of the release)."""
    if not code:
        return None
    mi = m.MasterItem
    return ctx.db.scalar(select(mi).where(mi.client_id == ctx.client_id, mi.master_type == master_type, mi.code == str(code).strip().upper(),
                                          current(mi, ctx.today), mi.is_active.is_(True)).limit(1))


def _need_master(ctx: Ctx, master_type: str, code: str | None, on: date, label: str) -> str | None:
    if not code:
        return None
    code = str(code).strip().upper()
    if master_value(ctx, master_type, code, on) is None:
        mi = m.MasterItem
        known = sorted(set(ctx.db.scalars(select(mi.code).where(mi.client_id == ctx.client_id, mi.master_type == master_type,
                                                                current(mi, ctx.today), mi.is_active.is_(True)))))
        raise bad(f"{label} '{code}' is not in Masters ({master_type}). Known: {', '.join(known) or 'none'}. Add it in Settings > Masters.")
    return code


def master_item(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    v["code"] = str(v.get("code") or "").strip().upper()
    mi = m.MasterItem
    clash = ctx.db.scalar(select(mi.rid).where(mi.client_id == ctx.client_id, mi.master_type == v.get("master_type"), mi.code == v["code"],
                                               mi.is_active.is_(True), mi.rid != rid if rid is not None else mi.rid.isnot(None)).limit(1))
    if clash is not None:
        raise bad(f"{v.get('master_type')} '{v['code']}' already exists (record {clash}). Codes are not case-sensitive.", 409)
    if op == "create" and not v.get("source"):
        v["source"] = "own"
    v["is_customised"] = bool(v.get("is_customised"))
    if op == "change" and not ctx.system and v.get("source") == "platform" and not v["is_customised"]:
        raise bad("This row comes with the release and is updated by it. Customise it first (POST .../customise), then edit it.", 409)
    if v.get("attributes") is not None and not isinstance(v["attributes"], dict):
        raise bad("attributes must be a JSON object.")
    return v


def legal_entity(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    v["constitution"] = _need_master(ctx, "entity_constitution", v.get("constitution"), start, "Constitution")
    v["entity_level"] = _need_master(ctx, "entity_level", v.get("entity_level") or "COMPANY", start, "Entity level")
    v["is_employer"] = True if v.get("is_employer") is None else bool(v["is_employer"])
    parent = v.get("parent_legal_entity_rid")
    if parent is not None:
        if rid is not None and parent == rid:
            raise bad("An entity cannot be under itself.")
        seen, cur = {rid}, parent
        while cur is not None:
            if cur in seen:
                raise bad("That parent would make a loop of entities under each other.")
            seen.add(cur)
            row = at(ctx, spec, cur, start)
            cur = row.parent_legal_entity_rid if row is not None else None
    if op == "change" and rid is not None and not v["is_employer"]:
        _not_employing(ctx, rid, start, _code_of(ctx, spec, rid, start))
    if v.get("incorporation_date") and v["incorporation_date"] > ctx.today:
        raise bad("Incorporation date cannot be in the future.")
    return v


def _code_of(ctx: Ctx, spec: Spec, rid: int | None, on: date) -> str:
    row = at(ctx, spec, rid, on) if rid is not None else None
    return getattr(row, spec.code_field or "rid", None) or str(rid) if row is not None else str(rid)


def _employer(ctx: Ctx, le_rid: int | None, on: date, what: str) -> None:
    le = at(ctx, SPECS["legal-entities"], le_rid, on) if le_rid is not None else None
    if le is not None and le.is_employer is False:
        raise bad(f"{le.code} only groups other entities (not an employer), so it cannot have {what}. Use an entity below it.")


def _not_employing(ctx: Ctx, rid: int, on: date, code: str) -> None:
    ea, o = m.EmploymentAssignment, m.Outlet
    if ctx.db.scalar(select(ea.rid).where(ea.client_id == ctx.client_id, ea.legal_entity_rid == rid, ea.is_active.is_(True),
                                          overlapping(ea, on, None)).limit(1)) or \
            ctx.db.scalar(select(o.rid).where(o.client_id == ctx.client_id, o.legal_entity_rid == rid, o.is_active.is_(True),
                                              overlapping(o, on, None)).limit(1)):
        raise bad(f"{code} has outlets or employees, so it must stay an employer. Move them first.", 409)


def outlet(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    """Outlet = operating unit of one legal entity at a site (location). Fills the site from the address when none is given,
    and makes sure the entity is linked to that site (entity at location) from the outlet's start date."""
    from . import engine  # engine imports hooks

    _employer(ctx, v.get("legal_entity_rid"), start, "outlets")
    v["category"] = _need_master(ctx, "outlet_category", v.get("category"), start, "Outlet category")
    parent = v.get("parent_outlet_rid")
    if parent is not None:
        if rid is not None and parent == rid:
            raise bad("An outlet cannot be inside itself.")
        seen, cur = {rid}, parent
        while cur is not None:
            if cur in seen:
                raise bad("That parent would make a loop of outlets inside each other.")
            seen.add(cur)
            row = at(ctx, spec, cur, start)
            cur = row.parent_outlet_rid if row is not None else None
    loc_rid = v.get("location_rid")
    if loc_rid is None:
        if op != "create":
            raise bad("An outlet needs a site (location_rid).")
        if not v.get("state_rid"):
            raise bad("Give the outlet's state (state_rid), or an existing site (location_rid).")
        locs = SPECS["locations"]
        lm = m.Location
        code = v["code"]
        if ctx.db.scalar(select(lm.rid).where(lm.client_id == ctx.client_id, func.lower(lm.code) == code.lower()).limit(1)) is not None:
            code = f"{code}-SITE"[:30]
        site = engine.create(ctx, locs, {"code": code, "name": v["name"], "state_rid": v["state_rid"], "city": v.get("city"),
                                         "address": v.get("address"), "pincode": v.get("pincode")}, start, None, "Site of outlet " + v["code"])
        v["location_rid"] = loc_rid = site.rid
    else:
        site = at(ctx, SPECS["locations"], loc_rid, start)
        if site is not None:
            if v.get("state_rid") and v["state_rid"] != site.state_rid:
                raise bad(f"The outlet's state differs from its site's state (site {site.code}).")
            v["state_rid"] = site.state_rid
            for k in ("city", "address", "pincode"):
                v[k] = v.get(k) or getattr(site, k)
    el = m.EntityLocation
    linked = ctx.db.scalar(select(el.rid).where(el.client_id == ctx.client_id, el.legal_entity_rid == v["legal_entity_rid"],
                                                el.location_rid == loc_rid, el.is_active.is_(True), overlapping(el, start, start)).limit(1))
    if linked is None:
        engine.create(ctx, SPECS["entity-locations"], {"legal_entity_rid": v["legal_entity_rid"], "location_rid": loc_rid}, start, None,
                      "Outlet " + v["code"])
    if v.get("attendance_radius_m") is not None and not (0 < v["attendance_radius_m"] <= 5000):
        raise bad("Attendance radius must be between 1 and 5000 metres.")
    return v


def department(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    parent = v.get("parent_rid")
    seen = {rid} if rid else set()
    hops = 0
    while parent is not None:
        if parent in seen:
            raise bad("A department cannot be its own parent, directly or through other departments.")
        seen.add(parent)
        row = at(ctx, spec, parent, start)
        parent = row.parent_rid if row is not None else None
        hops += 1
        if hops > 50:
            raise bad("The department tree is too deep (more than 50 levels).")
    return v


EARLIEST_JOINING_YEAR = 1950  # PEAKHRMS-248 follow-up: an earlier joining date is almost surely a typo (e.g. 1920)
MIN_WORKING_AGE = 18  # PEAKHRMS-212: decided by Priyanka 28-Dec


def _birthday(dob: date, years: int) -> date:
    try:
        return dob.replace(year=dob.year + years)
    except ValueError:  # 29 Feb
        return date(dob.year + years, 3, 1)


def joining_date_problem(join: date | None, dob: date | None) -> str | None:
    """Why a joining date can't be right, or None. Used by the Excel import and the wizard, so a typo
    such as 1920 is refused on that employee instead of moving the whole company setup back to 1920."""
    if join is None:
        return None
    if join.year < EARLIEST_JOINING_YEAR:
        return f"Joining date {join.isoformat()} is before {EARLIEST_JOINING_YEAR}. Check the date."
    if dob is not None and dob.year >= 1900 and _birthday(dob, MIN_WORKING_AGE) <= date.today():
        # an impossible or under-age date of birth has its own error (PEAKHRMS-249, PEAKHRMS-212)
        if join < _birthday(dob, MIN_WORKING_AGE):
            return (f"Joining date {join.isoformat()} is before this person turned {MIN_WORKING_AGE} "
                    f"(date of birth {dob.isoformat()}). Check both dates.")
    return None


def person(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    from .records import secret_hash

    p = m.Person
    dob = v.get("date_of_birth")
    if dob:  # PEAKHRMS-249: a date of birth can't be in the future (or implausibly old)
        if dob > ctx.today:
            raise bad(f"Date of birth {dob.isoformat()} is in the future.")
        if dob.year < 1900:
            raise bad(f"Date of birth {dob.isoformat()} is before 1900.")
        if _birthday(dob, MIN_WORKING_AGE) > ctx.today:  # PEAKHRMS-212
            raise bad(f"Date of birth {dob.isoformat()}: this person is under {MIN_WORKING_AGE}, the minimum working age.")
    if v.get("pan"):
        dup = ctx.db.scalar(select(p.rid).where(p.client_id == ctx.client_id, p.pan_hash == secret_hash(v["pan"]), p.rid != (rid or -1)).limit(1))
        if dup:
            raise bad(f"A person with this PAN already exists (person {dup}).", 409)
    if v.get("date_of_birth") and v.get("first_name"):
        same = select(p.rid).where(p.client_id == ctx.client_id, p.date_of_birth == v["date_of_birth"], p.rid != (rid or -1),
                                   p.first_name.ilike(v["first_name"]), p.is_active.is_(True))
        if v.get("last_name"):
            same = same.where(p.last_name.ilike(v["last_name"]))
        dup = ctx.db.scalar(same.limit(1))
        if dup:
            raise bad(f"A person with the same name and date of birth already exists (person {dup}).", 409)
    docs = v.get("identity_documents")
    if docs is not None and not all(isinstance(d, dict) and d.get("type") and d.get("number") for d in docs):
        raise bad("Identity documents must be a list of {type, number, valid_to}.")
    return v


def statutory(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    if v.get("type") == "OTHER" and not v.get("other_name"):
        raise bad("Give other_name when the type is OTHER.")
    if v.get("type") in ("PT", "LWF") and not v.get("state_rid"):
        raise bad(f"{v['type']} is a state law: give state_rid.")
    if v.get("status") == "active" and not v.get("number"):
        raise bad("An active registration needs its number (use status 'applied' or 'exempt' otherwise).")
    return v


def holiday_calendar(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    year = v.get("year")
    hols = v.get("holidays")
    if not isinstance(hols, list):
        raise bad("Holidays must be a list of {date, name, kind}.")
    seen = set()
    for h in hols:
        if not isinstance(h, dict) or not h.get("date") or not h.get("name"):
            raise bad("Each holiday needs a date and a name.")
        try:
            d = date.fromisoformat(str(h["date"]))
        except ValueError as e:
            raise bad(f"Holiday '{h.get('name')}': date must be YYYY-MM-DD.") from e
        if d.year != year:
            raise bad(f"Holiday '{h['name']}' ({d}) is not in {year}.")
        if d in seen:
            raise bad(f"{d} is listed twice.")
        seen.add(d)
        if h.get("kind", "fixed") not in ("fixed", "optional"):
            raise bad(f"Holiday '{h['name']}': kind must be fixed or optional.")
    hc = m.HolidayCalendar
    for loc in v.get("location_rids") or []:
        others = ctx.db.scalars(select(hc).where(hc.client_id == ctx.client_id, hc.year == year, hc.rid != (rid or -1), hc.is_active.is_(True),
                                                 overlapping(hc, start, end)))
        for o in others:
            if loc in (o.location_rids or []):
                raise bad(f"Location {loc} already has the {year} calendar '{o.code}'. A location has one calendar per year.", 409)
    return v


def payroll_calendar(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    if v.get("attendance_cutoff") and v.get("pay_date") and v["attendance_cutoff"] > v["pay_date"]:
        raise bad("The attendance cut-off must be on or before the pay date.")
    if rid is not None and op == "change":
        cur = at(ctx, spec, rid, start)
        if cur is not None and cur.locked:
            raise bad("This payroll period is locked; it cannot be changed.", 409)
    return v


def grade(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    lo, hi = v.get("pay_min"), v.get("pay_max")
    if lo is not None and hi is not None and Decimal(lo) > Decimal(hi):
        raise bad("pay_min must not be more than pay_max.")
    return v


def employment_type(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    st = v.get("statutory_types") or []
    if not isinstance(st, list) or not set(st) <= set(STATUTORY_TYPES):
        raise bad(f"statutory_types must be a list from {', '.join(STATUTORY_TYPES)}.")
    return v


def shift(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    v["crosses_midnight"] = v["end_time"] <= v["start_time"]
    for k in ("break_minutes", "grace_minutes", "half_day_minutes"):
        if v.get(k) is not None and v[k] < 0:
            raise bad(f"{k} cannot be negative.")
    return v


def weekly_off(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    days = v.get("days_off")
    if not isinstance(days, list) or not days or not {str(d).lower() for d in days} <= set(WEEKDAYS):
        raise bad(f"days_off must be a list of weekdays ({', '.join(WEEKDAYS)}).")
    v["days_off"] = [str(d).lower() for d in days]
    return v


def policy(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    ap = v.get("applies_to") or {}
    allowed = {"legal_entity_rids", "location_rids", "department_rids", "grade_rids"}
    if not isinstance(ap, dict) or not set(ap) <= allowed or not all(isinstance(x, list) for x in ap.values()):
        raise bad(f"applies_to must be an object with lists: {', '.join(sorted(allowed))} (empty = all).")
    return v


def number_series(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    if (v.get("padding") or 0) < 0 or (v.get("start_number") or 0) < 0:
        raise bad("padding and start_number cannot be negative.")
    return v


def approval_workflow(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    steps = v.get("steps")
    if not isinstance(steps, list) or not steps:
        raise bad("steps must be a non-empty list of {approver_type: role | reporting_level, value}.")
    for s in steps:
        t = s.get("approver_type") if isinstance(s, dict) else None
        val = s.get("value") if isinstance(s, dict) else None
        if t == "role" and (isinstance(val, str) or (isinstance(val, list) and val and all(isinstance(x, str) for x in val))):
            continue
        if t == "reporting_level" and isinstance(val, int) and val >= 1:
            continue
        raise bad("Each step is {approver_type: 'role', value: role or [roles]} or {approver_type: 'reporting_level', value: 1, 2 ...}.")
    if v.get("request_type") not in REQUEST_TYPES:
        raise bad("Unknown request_type.")
    return v


def role_permission(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    acts = v.get("actions")
    if not isinstance(acts, list) or not set(acts) <= set(ACTIONS):
        raise bad(f"actions must be a list from {', '.join(ACTIONS)}.")
    res = v.get("resource")
    if res != "*" and res not in SPECS and res not in EXTRA_RESOURCES:
        raise bad(f"Unknown resource '{res}'. Use an entity key, {', '.join(EXTRA_RESOURCES)} or *.")
    if v.get("scope") not in SCOPE_MODES:
        raise bad(f"scope must be one of {', '.join(SCOPE_MODES)}.")
    mf = v.get("masked_fields") or []
    if not isinstance(mf, list) or not all(isinstance(x, str) for x in mf):
        raise bad("masked_fields must be a list of field names.")
    return v


def assignment(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    le, loc, dep = v.get("legal_entity_rid"), v.get("location_rid"), v.get("department_rid")
    _employer(ctx, le, start, "employees")
    if v.get("outlet_rid") is not None:
        out = active_at(ctx, "outlets", v["outlet_rid"], start)
        if out is None:
            raise bad(f"Outlet {v['outlet_rid']} is not active on {start}.")
        if out.legal_entity_rid != le:
            raise bad(f"Outlet {out.code} belongs to legal entity {_code_of(ctx, SPECS['legal-entities'], out.legal_entity_rid, start)}, "
                      f"not {_code_of(ctx, SPECS['legal-entities'], le, start)}.")
        if loc is None:
            v["location_rid"] = loc = out.location_rid
        elif loc != out.location_rid:
            raise bad(f"Outlet {out.code} is at location {_code_of(ctx, SPECS['locations'], out.location_rid, start)}, "
                      f"not {_code_of(ctx, SPECS['locations'], loc, start)}. Give the outlet only; its site is filled in.")
    if loc is None:
        raise bad("Give the outlet where the person works (or at least the location).")
    el, de = m.EntityLocation, m.DepartmentEntity
    if not ctx.db.scalar(select(el.rid).where(el.client_id == ctx.client_id, current(el, start), el.is_active.is_(True),
                                              el.legal_entity_rid == le, el.location_rid == loc).limit(1)):
        raise bad(f"Legal entity {_code_of(ctx, SPECS['legal-entities'], le, start)} does not operate at location "
                  f"{_code_of(ctx, SPECS['locations'], loc, start)} on {start}. Link them first (entity at location).")
    if not ctx.db.scalar(select(de.rid).where(de.client_id == ctx.client_id, current(de, start), de.is_active.is_(True),
                                              de.department_rid == dep, de.legal_entity_rid == le).limit(1)):
        raise bad(f"Department {_code_of(ctx, SPECS['departments'], dep, start)} is not part of legal entity "
                  f"{_code_of(ctx, SPECS['legal-entities'], le, start)} on {start}. Link them first (department in entity).")
    cc = active_at(ctx, "cost-centres", v.get("cost_centre_rid"), start)
    if cc is not None and cc.legal_entity_rid != le:
        raise bad("The cost centre belongs to another legal entity.")
    sh = active_at(ctx, "shifts", v.get("shift_rid"), start)
    if sh is not None and sh.location_rid not in (None, loc):
        raise bad("The shift belongs to another location.")
    share = Decimal(str(v.get("pay_share") if v.get("pay_share") is not None else 100))
    if share < 0 or share > 100:
        raise bad("pay_share must be between 0 and 100.")
    v["pay_share"] = share
    ea = m.EmploymentAssignment
    others = list(ctx.db.scalars(select(ea).where(ea.client_id == ctx.client_id, ea.person_rid == v["person_rid"], ea.rid != (rid or -1),
                                                  ea.is_active.is_(True), overlapping(ea, start, end))))
    total = share + sum((Decimal(str(o.pay_share or 0)) for o in others), Decimal(0))
    if total > 100:
        raise bad(f"Pay shares of this person's jobs would add up to {total}%, more than 100%.", 409)
    if v.get("is_primary") and any(o.is_primary for o in others):
        raise bad("This person already has a primary job in that period. Only one job can be primary.", 409)
    if op == "create":
        v["employee_number"] = numbering.allocate(ctx, "employee", le)
    return v


def reporting_line(ctx: Ctx, spec: Spec, v: dict, start: date, end: date | None, rid: int | None, op: str) -> dict:
    job = active_at(ctx, "employment-assignments", v.get("assignment_rid"), start)
    if job is not None and job.person_rid == v.get("reports_to_person_rid"):
        raise bad("A person cannot report to themselves.")
    return v


HOOKS: dict[str, Hook] = {
    "master_item": master_item, "outlet": outlet,
    "legal_entity": legal_entity, "department": department, "person": person, "statutory": statutory,
    "holiday_calendar": holiday_calendar, "payroll_calendar": payroll_calendar, "grade": grade, "employment_type": employment_type,
    "shift": shift, "weekly_off": weekly_off, "policy": policy, "number_series": number_series, "approval_workflow": approval_workflow,
    "role_permission": role_permission, "assignment": assignment, "reporting_line": reporting_line,
}
