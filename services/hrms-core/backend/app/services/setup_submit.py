"""Company setup wizard: the FINAL submit (one request for the whole wizard).

The wizard keeps every step's input in the browser and sends one JSON document at the last step
(format peak-hrms.setup-preview v1, the same file the console exports). This service applies it in ONE
database transaction: all of it is saved, or none of it is.

  dry_run=True   check everything and show the result (counts, problems, review); nothing is saved
  dry_run=False  save, but only when there are no errors; any error -> nothing is saved

Each item still goes through the normal engine rules (codes unique, masters valid, entity tree, outlets),
so the result is the same as entering the records one by one.
Blank identifiers (PAN, registration numbers, bank accounts) are never invented: they are listed for the client.
"""
from __future__ import annotations

import re
from datetime import date
from typing import Any, Optional

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import func, select

from .. import models as m
from ..core import access, engine
from ..core.audit import record
from ..core.context import Ctx
from ..core.schemas import create_schema, split_create
from ..core.specs import SPECS
from . import setup_review as sr

FORMAT, VERSION = "peak-hrms.setup-preview", 1
EMPLOYMENT = {"permanent": "PERM", "probation": "PROB", "contract": "CON", "trainee": "TRN", "intern": "INT"}


def _blank(v: Any) -> bool:
    return v is None or v == "" or v == "—" or v == []


def _minutes(text: Any) -> int:
    hit = re.search(r"\d+", str(text or ""))
    return int(hit.group()) if hit else 0


def _code(text: str, size: int = 10) -> str:
    return re.sub(r"[^A-Z0-9]", "", text.upper())[:size] or "X"


class _Run:
    def __init__(self, ctx: Ctx, start: date):
        self.ctx, self.start = ctx, start
        self.errors: list[dict] = []
        self.skipped: list[dict] = []
        self.created: dict[str, int] = {}

    def make(self, key: str, body: dict, step: str, item: str) -> Optional[Any]:
        """Create one record through the normal rules. Returns the row, or None (and an error) when refused."""
        clean = {k: v for k, v in body.items() if not _blank(v)}
        clean.setdefault("valid_from", self.start)
        try:
            data, vf, vt, reason = split_create(create_schema(key).model_validate(clean).model_dump())
            row = engine.create(self.ctx, SPECS[key], data, vf, vt, reason or "Company setup wizard")
        except ValidationError as e:
            msg = "; ".join(f"{'.'.join(str(p) for p in x['loc'])}: {x['msg']}" for x in e.errors())
            self.errors.append({"step": step, "item": item, "message": msg})
            return None
        except HTTPException as e:
            self.errors.append({"step": step, "item": item, "message": str(e.detail)})
            return None
        self.created[key] = self.created.get(key, 0) + 1
        return row

    def skip(self, step: str, item: str, why: str) -> None:
        self.skipped.append({"step": step, "item": item, "message": why})


def _state(ctx: Ctx, name: Optional[str]) -> Optional[int]:
    if _blank(name):
        return None
    s = m.State
    n = str(name).strip().lower()
    return ctx.db.scalar(select(s.rid).where(s.client_id == ctx.client_id, s.is_active.is_(True),
                                             (func.lower(s.name) == n) | (func.lower(s.code) == n)).limit(1))


def _category(ctx: Ctx, text: Optional[str]) -> Optional[str]:
    if _blank(text):
        return None
    mi = m.MasterItem
    n = str(text).strip().lower()
    code = ctx.db.scalar(select(mi.code).where(mi.client_id == ctx.client_id, mi.master_type == "outlet_category", mi.is_active.is_(True),
                                               (func.lower(mi.label) == n) | (func.lower(mi.code) == n)).limit(1))
    return code or str(text)  # unknown -> the engine refuses it with a readable message


def _branding(ctx: Ctx, group: dict, run: _Run) -> None:
    from datetime import datetime, timezone

    from ..routers import branding as br

    want = {"display_name": group.get("appName"), "tagline": group.get("welcome"), "accent_colour": group.get("accent")}
    want = {k: v for k, v in want.items() if not _blank(v)}
    if not want:
        return
    try:
        want = br.BrandingIn.model_validate(want).model_dump(exclude_unset=True)
    except ValidationError as e:
        run.errors.append({"step": "Brand", "item": "branding", "message": str(e.errors()[0]["msg"])})
        return
    before = br._get(ctx.db)
    br._put(ctx.db, {**before, **want, "updated_at": datetime.now(timezone.utc).isoformat()})
    record(ctx, "change", "branding", None, {k: before.get(k) for k in want}, want)


def submit(ctx: Ctx, doc: dict, dry_run: bool) -> dict:
    access.require(ctx, "setup", "change")
    if not isinstance(doc, dict) or doc.get("format") != FORMAT or doc.get("schemaVersion") != VERSION:
        raise HTTPException(422, f"Send the wizard's JSON: format '{FORMAT}', schemaVersion {VERSION}.")
    group, cs = doc.get("group") or {}, doc.get("companySetup") or {}
    if not isinstance(cs, dict) or not cs.get("entities"):
        raise HTTPException(422, "companySetup.entities is empty: add at least one company.")
    try:
        start = date.fromisoformat(cs["effectiveFrom"]) if cs.get("effectiveFrom") else ctx.today
    except ValueError as e:
        raise HTTPException(422, "companySetup.effectiveFrom must be a date (YYYY-MM-DD).") from e
    run = _Run(ctx, start)

    _branding(ctx, group, run)

    # ---- step 1: legal entities (a group node on top when there is more than one company)
    entities = cs.get("entities") or []
    first_state = _state(ctx, entities[0].get("state"))
    parent_rid = None
    if len(entities) > 1 and not _blank(group.get("name")):
        code = f"{_code(group.get('code') or group['name'], 8)}G"
        g = run.make("legal-entities", {"code": code, "registered_name": group["name"], "entity_level": "GROUP", "is_employer": False,
                                        "state_rid": first_state}, "Legal entities", code)
        parent_rid = g.rid if g is not None else None
    ents: dict[str, int] = {}
    for e in entities:
        row = run.make("legal-entities", {
            "code": e.get("code"), "registered_name": e.get("name"), "short_name": e.get("short"), "parent_legal_entity_rid": parent_rid,
            "entity_level": "COMPANY" if parent_rid else None, "constitution": e.get("constitution"), "pan": e.get("pan"), "tan": e.get("tan"),
            "gstin": e.get("gstin"), "cin": e.get("cin"), "state_rid": _state(ctx, e.get("state")) or first_state},
            "Legal entities", str(e.get("code")))
        if row is None:
            continue
        ents[str(e.get("id") or e.get("code"))] = ents[str(e.get("code"))] = row.rid
        for s in e.get("signatories") or []:
            run.make("entity-signatories", {"legal_entity_rid": row.rid, "name": s.get("name"), "designation": s.get("designation")},
                     "Legal entities", f"{e.get('code')} signatory")

    # ---- step 2: outlets (top-level first; an outlet inside another uses the same site)
    outlets = cs.get("outlets") or []
    by_name = {o.get("name"): o for o in outlets}
    made: dict[str, Any] = {}
    for o in sorted(outlets, key=lambda o: not _blank(o.get("inside"))):
        ent = ents.get(str(o.get("entity")))
        if ent is None:
            run.skip("Outlets", str(o.get("code")), "its company was not created (see the errors above)")
            continue
        body = {"code": o.get("code"), "name": o.get("name"), "legal_entity_rid": ent, "category": _category(ctx, o.get("category")),
                "city": o.get("city"), "pincode": o.get("pincode"), "address": o.get("address"), "attendance_radius_m": o.get("radius")}
        parent = by_name.get(o.get("inside")) if not _blank(o.get("inside")) else None
        if parent is not None:
            p = made.get(str(parent.get("id") or parent.get("code")))
            if p is None:
                run.skip("Outlets", str(o.get("code")), f"the outlet it is inside ({o.get('inside')}) was not created")
                continue
            body.update(parent_outlet_rid=p.rid, location_rid=p.location_rid)
        else:
            body["state_rid"] = _state(ctx, o.get("state")) or first_state
        row = run.make("outlets", body, "Outlets", str(o.get("code")))
        if row is not None:
            made[str(o.get("id") or o.get("code"))] = row

    # ---- steps 3-4: registrations and bank accounts are entered by the client (identifiers are never invented)
    for r in cs.get("registrations") or []:
        if _blank(r.get("number")):
            run.skip("Registrations", f"{r.get('type')} for {str(r.get('entity')).upper()}", "number is blank: the client enters it")
        else:
            run.skip("Registrations", f"{r.get('type')} for {str(r.get('entity')).upper()}", "registrations are saved in PEAKHRMS-182")
    for b in cs.get("banks") or []:
        run.skip("Bank accounts", f"{b.get('usage')} account for {str(b.get('entity')).upper()}",
                 "the full account number is entered by the client (the wizard keeps only the last 4 digits)")

    # ---- step 5: departments, designations, grades, employment types
    for d in cs.get("departments") or []:
        dep = run.make("departments", {"code": d.get("code"), "name": d.get("name")}, "Departments", str(d.get("code")))
        if dep is None:
            continue
        for ec in d.get("entities") or []:
            if str(ec) in ents:
                run.make("department-entities", {"department_rid": dep.rid, "legal_entity_rid": ents[str(ec)]}, "Departments", f"{d.get('code')} in {ec}")
    for g in cs.get("grades") or []:
        run.make("grades", {"code": g.get("code"), "name": g.get("name"), "level": g.get("level")}, "Grades", str(g.get("code")))
    for x in cs.get("designations") or []:
        run.make("designations", {"code": x.get("code"), "title": x.get("name"), "job_family": x.get("department")}, "Designations", str(x.get("code")))
    for t in cs.get("employmentTypes") or []:
        name = t if isinstance(t, str) else (t or {}).get("name", "")
        code = (t.get("code") if isinstance(t, dict) else None) or EMPLOYMENT.get(str(name).lower(), _code(str(name), 4))
        run.make("employment-types", {"code": code, "name": name}, "Employment types", code)

    # ---- step 6: employee numbering
    num = cs.get("numbering") or {}
    if num.get("mode") == "group":
        gs = num.get("groupSeries") or {"prefix": f"{_code(group.get('code') or 'EMP', 8)}-", "digits": 5, "next": 1}
        run.make("number-series", {"code": "EMP", "object": "employee", "prefix": gs.get("prefix"), "padding": gs.get("digits"),
                                   "start_number": gs.get("next")}, "Numbering", "EMP")
    else:
        for s in num.get("series") or []:
            ent = ents.get(str(s.get("entity")))
            code = f"EMP-{_code(str(s.get('prefix') or s.get('entity')), 20)}"
            if ent is None:
                run.skip("Numbering", code, "its company was not created")
                continue
            run.make("number-series", {"code": code, "object": "employee", "legal_entity_rid": ent, "prefix": s.get("prefix"),
                                       "padding": s.get("digits"), "start_number": s.get("next")}, "Numbering", code)

    # ---- steps 7-8: holidays (by state, PEAKHRMS-184), shifts and weekly offs
    if cs.get("holidays"):
        run.skip("Holidays", f"{len(cs['holidays'])} holidays", "holiday calendars by state come with PEAKHRMS-184")
    for s in cs.get("shifts") or []:
        run.make("shifts", {"code": s.get("code"), "name": s.get("name"), "start_time": s.get("start"), "end_time": s.get("end"),
                            "break_minutes": _minutes(s.get("break"))}, "Shifts", str(s.get("code")))
    for w in cs.get("weeklyOffs") or []:
        if _blank(w.get("days")):
            run.skip("Weekly offs", str(w.get("code")), "no days given (field 'days', e.g. [\"sunday\"])")
            continue
        run.make("weekly-offs", {"code": w.get("code"), "name": w.get("name"), "days_off": w.get("days")}, "Weekly offs", str(w.get("code")))

    # ---- step 9: users are invited after go-live; the first admin came from first-run
    if cs.get("users"):
        run.skip("Users", f"{len(cs['users'])} users", "logins are created from the user screen / employee onboarding, not from the wizard JSON")

    # ---- step 10: what the review would say with this data
    rv = sr.review(ctx, None)
    review = {"can_go_live": rv["can_go_live"], "blockers": rv["blockers"], "warnings": rv["warnings"],
              "issues": [{"severity": i["severity"], "step": i["step"], "message": i["message"]} for i in rv["issues"]]}

    saved = not dry_run and not run.errors
    if saved:
        record(ctx, "create", "setup-wizard", None, None, {"created": run.created, "effective_from": start.isoformat()}, "Company setup wizard submit")
        ctx.db.commit()
    else:
        ctx.db.rollback()
    if run.errors:
        message = f"{len(run.errors)} problem(s): fix them and submit again. Nothing was saved."
    elif dry_run:
        message = "Check passed. Nothing was saved (dry run): submit with dry_run=false to save."
    else:
        message = "Saved."
    return {"dry_run": dry_run, "saved": saved, "message": message, "effective_from": start, "created": run.created,
            "errors": run.errors, "left_for_client": run.skipped, "review": review}
