"""Company setup wizard: LOAD what is saved (PEAKHRMS-230, used by PEAKHRMS-221 and the screens card PEAKHRMS-231).

The reverse of setup_submit: reads the current version of every setup record and returns it in the wizard's own
shape (format peak-hrms.setup-preview v1, companySetup keys), so the screens show the database and not a sample.
Fields the user's role sees masked (PAN, bank account numbers) are left out: the screens show them as "on file",
and a blank value is never written back on save, so the saved value stays.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import select

from .. import models as m
from ..core import access
from ..core.context import Ctx
from ..core.records import model, plain
from ..core.specs import SPECS

REG_LABELS = {"PF": "PF (EPFO)", "ESI": "ESI", "PT": "Professional tax", "LWF": "Labour welfare fund", "TDS": "TDS", "GST": "GST",
              "SHOPS": "Shops and establishments", "FSSAI": "FSSAI", "CLRA": "CLRA"}
BANK_LABELS = {"salary": "Salary", "statutory": "Statutory payments", "other": "Reimbursements", "vendor": "Vendor"}


def _rows(ctx: Ctx, key: str) -> list[tuple[Any, dict[str, Any]]]:
    spec = SPECS[key]
    md = model(spec)
    # the version in force today (a record may have a dated change from today, so the open version is the current one)
    rows = ctx.db.scalars(select(md).where(md.client_id == ctx.client_id, md.valid_to.is_(None)).order_by(md.rid)).all()
    return [(r, plain(spec, r)) for r in rows]


def _hide(ctx: Ctx, key: str, field: str) -> bool:
    return field in access.masked_fields(ctx, key)


def load(ctx: Ctx) -> dict[str, Any]:
    access.require(ctx, "setup", "view")
    states = {r.rid: v.get("name") for r, v in _rows(ctx, "states")}
    cats = {str(v.get("code")).upper(): v.get("label") for r, v in _rows(ctx, "master-items") if v.get("master_type") == "outlet_category"}

    ents_all = _rows(ctx, "legal-entities")
    groups = {r.rid for r, v in ents_all if v.get("entity_level") == "GROUP"}
    code_of = {r.rid: v.get("code") for r, v in ents_all}
    hide_pan = _hide(ctx, "legal-entities", "pan")
    sigs: dict[int, list[dict]] = {}
    for r, v in _rows(ctx, "entity-signatories"):
        if r.is_active:
            sigs.setdefault(v["legal_entity_rid"], []).append({"name": v.get("name"), "designation": v.get("designation"),
                                                               "from": r.valid_from.isoformat(), "to": r.valid_to.isoformat() if r.valid_to else ""})
    entities = []
    for r, v in ents_all:
        if r.rid in groups:
            continue  # the group node is made by the server from the group's name
        parent = v.get("parent_legal_entity_rid")
        entities.append({
            "id": v["code"], "code": v["code"], "name": v.get("registered_name") or "", "short": v.get("short_name") or "",
            "state": states.get(v.get("state_rid")) or "", "pan": "" if hide_pan else (v.get("pan") or ""), "panOnFile": bool(v.get("pan")),
            "tan": v.get("tan") or "", "gstin": v.get("gstin") or "", "cin": v.get("cin") or "", "constitution": v.get("constitution") or "",
            "address": v.get("registered_address") or "", "parentEntityId": code_of.get(parent) if parent and parent not in groups else "",
            "status": "Active" if r.is_active else "Inactive", "signatories": sigs.get(r.rid, []), "rid": r.rid})

    outlets_all = _rows(ctx, "outlets")
    out_code = {r.rid: v.get("code") for r, v in outlets_all}
    out_name = {r.rid: v.get("name") for r, v in outlets_all}
    outlets = [{
        "id": v["code"], "entity": code_of.get(v.get("legal_entity_rid")), "code": v["code"], "name": v.get("name") or "",
        "category": cats.get(str(v.get("category") or "").upper(), v.get("category") or ""), "city": v.get("city") or "",
        "pincode": v.get("pincode") or "", "address": v.get("address") or "", "state": states.get(v.get("state_rid")) or "",
        "parentOutletId": out_code.get(v.get("parent_outlet_rid")) or "", "inside": out_name.get(v.get("parent_outlet_rid")) or "—",
        "status": "Active" if r.is_active else "Inactive", "rid": r.rid} for r, v in outlets_all]

    registrations = [{
        "id": r.rid, "entity": code_of.get(v.get("legal_entity_rid")), "type": v.get("other_name") or REG_LABELS.get(v.get("type"), v.get("type")),
        "scope": states.get(v.get("state_rid")) or "Whole company", "number": v.get("number") or "", "status": str(v.get("status") or "active").title(),
        "expires": "—"} for r, v in _rows(ctx, "statutory-registrations")]

    banks = [{
        "id": r.rid, "entity": code_of.get(v.get("legal_entity_rid")), "bank": v.get("bank_name") or "", "branch": v.get("branch") or "",
        "ifsc": v.get("ifsc") or "", "last4": str(v.get("account_number") or "")[-4:], "accountOnFile": bool(v.get("account_number")),
        "usage": BANK_LABELS.get(v.get("purpose"), "Salary"), "status": "Active" if r.is_active else "Inactive"} for r, v in _rows(ctx, "bank-accounts")]

    dep_ents: dict[int, list[str]] = {}
    for r, v in _rows(ctx, "department-entities"):
        if r.is_active and v.get("legal_entity_rid") not in groups:
            dep_ents.setdefault(v["department_rid"], []).append(code_of.get(v["legal_entity_rid"]))
    departments = [{"id": r.rid, "code": v["code"], "name": v.get("name") or "", "cost": v.get("default_cost_centre") or "",
                    "entities": dep_ents.get(r.rid, []), "active": r.is_active} for r, v in _rows(ctx, "departments")]
    grades_all = _rows(ctx, "grades")
    grade_code = {r.rid: v["code"] for r, v in grades_all}
    designations = [{"id": r.rid, "code": v["code"], "name": v.get("title") or "", "department": v.get("job_family") or "",
                     "grade": grade_code.get(v.get("grade_rid"), "")} for r, v in _rows(ctx, "designations")]
    grades = [{"code": v["code"], "name": v.get("name") or "", "level": v.get("level")} for r, v in grades_all]
    employment_types = [v.get("name") for r, v in _rows(ctx, "employment-types") if r.is_active]

    series = [(r, v) for r, v in _rows(ctx, "number-series") if v.get("object") == "employee"]
    if any(v.get("legal_entity_rid") is None for r, v in series):
        g = next(v for r, v in series if v.get("legal_entity_rid") is None)
        numbering = {"mode": "group", "groupSeries": {"prefix": g.get("prefix"), "digits": g.get("padding"), "next": g.get("start_number")}, "series": []}
    else:
        numbering = {"mode": "entity", "series": [{"entity": code_of.get(v.get("legal_entity_rid")), "prefix": v.get("prefix"),
                                                   "digits": v.get("padding"), "next": v.get("start_number")} for r, v in series]}

    holidays, coverage = [], False
    for r, v in _rows(ctx, "holiday-calendars"):
        coverage = coverage or bool(v.get("location_rids"))
        for i, h in enumerate(v.get("holidays") or []):
            holidays.append({"id": f"{r.rid}-{i}", "date": h.get("date"), "name": h.get("name"),
                             "type": h.get("type") or ("Optional" if h.get("kind") == "optional" else "Paid")})
    shifts = [{"id": r.rid, "code": v["code"], "name": v.get("name") or "", "start": str(v.get("start_time") or "")[:5],
               "end": str(v.get("end_time") or "")[:5], "break": f"{v.get('break_minutes') or 0} min", "scope": "All"} for r, v in _rows(ctx, "shifts")]
    weekly_offs = [{"id": r.rid, "code": v["code"], "name": v.get("name") or "", "days": v.get("days_off") or [], "scope": "All"}
                   for r, v in _rows(ctx, "weekly-offs")]

    gl = ctx.db.scalar(select(m.SetupGoLive).where(m.SetupGoLive.client_id == ctx.client_id).order_by(m.SetupGoLive.id.desc()).limit(1))
    saved = bool(entities)
    return {"format": "peak-hrms.setup-preview", "schemaVersion": 1, "saved": saved,
            "companySetup": {"entities": entities, "outlets": outlets, "registrations": registrations, "banks": banks, "departments": departments,
                             "designations": designations, "grades": grades, "employmentTypes": employment_types, "numbering": numbering,
                             "holidays": holidays, "holidayCoverage": coverage, "shifts": shifts, "weeklyOffs": weekly_offs,
                             "live": bool(gl is not None and gl.status == "approved"),
                             "goLiveDate": gl.go_live_date.isoformat() if gl is not None and gl.status == "approved" else ""}}
