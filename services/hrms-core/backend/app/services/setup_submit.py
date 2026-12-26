"""Company setup wizard: the FINAL submit (one request for the whole wizard).

The wizard keeps every step's input in the browser and sends one JSON document at the last step
(format peak-hrms.setup-preview v1, the same file the console exports). This service applies it in ONE
database transaction: all of it is saved, or none of it is.

  dry_run=True   check everything and show the result (counts, problems, review); nothing is saved
  dry_run=False  save, but only when there are no errors; any error -> nothing is saved

Saving again is safe: records an earlier submit saved (same code, or same natural key) are reused, not duplicated, and only
what is new is added (e.g. a company added under another one after the first save). A changed value of a saved record is
saved as a new version from today (history and audit log kept, PEAKHRMS-230); a record turned off in the wizard is saved
inactive (PEAKHRMS-222).

Each item still goes through the normal engine rules (codes unique, masters valid, entity tree, outlets),
so the result is the same as entering the records one by one.
Blank identifiers (PAN, registration numbers, bank accounts) are never invented: they are listed for the client.
"""
from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any, Optional

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import func, select

from .. import models as m
from ..core import access, engine
from ..core.audit import record
from ..core.context import Ctx, current
from ..core.hooks import joining_date_problem
from ..core.records import plain
from ..core.schemas import create_schema, split_create
from ..core.specs import SPECS
from . import employee_import
from . import setup_review as sr

FORMAT, VERSION = "peak-hrms.setup-preview", 1
REG_TYPES = {"pf (epfo)": "PF", "pf": "PF", "epf": "PF", "esi": "ESI", "professional tax": "PT", "pt": "PT", "labour welfare fund": "LWF",
             "lwf": "LWF", "tds": "TDS", "gst": "GST", "shops and establishments": "SHOPS", "shops & establishments": "SHOPS",
             "fssai": "FSSAI", "clra": "CLRA"}
BANK_USE = {"salary": "salary", "statutory payments": "statutory", "statutory": "statutory", "reimbursements": "other", "vendor": "vendor"}
WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
# the wizard's employee record keys -> the import's columns
EMPLOYEE_KEYS = {"date_of_joining": "joining_date", "reports_to": "reports_to_employee_number"}
EMPLOYMENT = {"permanent": "PERM", "probation": "PROB", "contract": "CON", "trainee": "TRN", "intern": "INT"}


def _blank(v: Any) -> bool:
    return v is None or v == "" or v == "—" or v == []


def _minutes(text: Any) -> int:
    hit = re.search(r"\d+", str(text or ""))
    return int(hit.group()) if hit else 0


def _code(text: str, size: int = 10) -> str:
    return re.sub(r"[^A-Z0-9]", "", text.upper())[:size] or "X"


def _ordered(items: list[dict], key: str) -> tuple[list[dict], list[tuple[dict, str]]]:
    """Parents before children, any depth. Returns (ordered, [(item, problem)]) for unknown parents and loops."""
    ids: dict[str, dict] = {}
    for it in items:
        for k in (it.get("id"), it.get("code")):
            if not _blank(k):
                ids[str(k)] = it
    out: list[dict] = []
    done: set[int] = set()
    problems: list[tuple[dict, str]] = []
    for it in items:
        chain, cur = [], it
        while cur is not None and id(cur) not in done:
            if any(c is cur for c in chain):
                problems.append((it, "its parents form a loop"))
                chain = []
                break
            chain.append(cur)
            p = cur.get(key)
            if _blank(p):
                cur = None
            elif str(p) not in ids:
                where = "" if cur is it else f" (above it: {cur.get('code') or cur.get('id')})"
                problems.append((it, f"parent '{p}' is not in the file{where}"))
                chain = []
                break
            else:
                cur = ids[str(p)]
        for c in reversed(chain):
            if id(c) not in done:
                done.add(id(c))
                out.append(c)
    return out, problems


def _good_join(r: dict) -> Optional[date]:
    """The record's joining date, or None when it is missing, unreadable or implausible (that record is refused later,
    by the employee import, with the reason; it must not move the setup's start)."""
    join = _safe_day(r.get("date_of_joining") or r.get("joining_date"))
    return None if joining_date_problem(join, _safe_day(r.get("date_of_birth"))) else join


def _safe_day(text: Any) -> Optional[date]:
    try:
        return _day(text)
    except ValueError:
        return None


def _day(text: Any) -> Optional[date]:
    """A date from the wizard: 2027-01-26, 26 Jan 2027, 26-01-2027 or 26/01/2027."""
    if _blank(text):
        return None
    t = str(text).strip()
    for fmt in ("%Y-%m-%d", "%d %b %Y", "%d %B %Y", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(t[:10] if fmt == "%Y-%m-%d" else t, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"'{t}' is not a date (use YYYY-MM-DD)")


def _normalise(cs: dict) -> None:
    """Accept the console's own keys (COMPANY_SETUP_10_STEP_HANDOFF, 9-Dec) next to the short ones."""
    for e in cs.get("entities") or []:
        e.setdefault("parent", e.get("parentEntityId"))
    for o in cs.get("outlets") or []:
        o.setdefault("parent", o.get("parentOutletId"))
    for w in cs.get("weeklyOffs") or []:
        if _blank(w.get("days")):  # "Every Sunday", "Saturday and Sunday" -> the weekdays named in the pattern
            words = re.findall(r"[a-z]+", f"{w.get('name', '')} {w.get('pattern', '')}".lower())
            w["days"] = [d for d in WEEKDAYS if d in words]


def _employee_records(cs: dict) -> list[dict]:
    imp = cs.get("employeeImport") or {}
    return list(cs.get("employees") or imp.get("importedRecords") or [])


# Records without a code: what makes two of them "the same" when the wizard is saved again.
NATURAL_KEYS = {
    "entity-signatories": ("legal_entity_rid", "name"),
    "department-entities": ("department_rid", "legal_entity_rid"),
    "statutory-registrations": ("legal_entity_rid", "type", "state_rid"),
    "bank-accounts": ("legal_entity_rid", "purpose", "ifsc"),
}


def _same(saved: Any, sent: Any) -> bool:
    if isinstance(saved, (list, dict)) or isinstance(sent, (list, dict)):
        return saved == sent
    a, b = ("" if saved is None else str(saved)).strip().lower(), ("" if sent is None else str(sent)).strip().lower()
    return a == b or (a.replace(".0", "") == b.replace(".0", ""))


class _Run:
    def __init__(self, ctx: Ctx, start: date):
        self.ctx, self.start = ctx, start
        self.errors: list[dict] = []
        self.skipped: list[dict] = []
        self.notes: list[str] = []
        self.created: dict[str, int] = {}
        self.existing: dict[str, int] = {}   # saved earlier and unchanged
        self.updated: dict[str, int] = {}    # saved earlier, changed now (new version from today)
        self.turn_off: list[tuple[str, int, date]] = []  # new records the wizard has turned off

    def finish(self) -> None:
        """New records turned off in the wizard: their first version itself is saved inactive (same transaction; audit: deactivate)."""
        for key, rid, start in self.turn_off:
            engine._apply(self.ctx, SPECS[key], rid, {}, start, "Company setup wizard: turned off", "deactivate")

    def _count(self, bucket: dict[str, int], key: str) -> None:
        bucket[key] = bucket.get(key, 0) + 1

    def find(self, key: str, body: dict) -> Optional[Any]:
        """The saved record this item stands for, if it was saved by an earlier submit (same code, or same natural key)."""
        spec = SPECS[key]
        md = m.MODELS[key]
        names = {f.name for f in spec.input_fields}
        if "code" in names and not _blank(body.get("code")):
            match = {"code": str(body["code"]).strip()}
            if key == "master-items":
                match["master_type"] = body.get("master_type")
        else:
            match = {k: body.get(k) for k in NATURAL_KEYS.get(key, ()) if k in names}
            if not match:
                return None
        # the version in force now (a saved-again change starts today), or on the start date when that is later
        q = select(md).where(md.client_id == self.ctx.client_id, current(md, max(self.start, self.ctx.today)))
        for k, v in match.items():
            col = getattr(md, k)
            q = q.where(func.upper(col) == str(v).upper()) if k == "code" else q.where(col.is_(None) if v is None else col == v)
        return self.ctx.db.scalars(q.limit(1)).first()

    def make(self, key: str, body: dict, step: str, item: str, active: bool = True) -> Optional[Any]:
        """Create one record through the normal rules. When an earlier submit already saved it (same code or natural key),
        change that record instead: only the fields that differ, as a new version from today (PEAKHRMS-230).
        active=False: the record is turned off in the wizard and is saved inactive (PEAKHRMS-222).
        Returns the row, or None (and an error) when refused."""
        spec = SPECS[key]
        clean = {k: v for k, v in body.items() if not _blank(v)}
        clean.setdefault("valid_from", self.start)
        try:
            old = self.find(key, clean)
            if old is not None:
                return self._update(key, old, clean, step, item, active)
            data, vf, vt, reason = split_create(create_schema(key).model_validate(clean).model_dump())
            row = engine.create(self.ctx, spec, data, vf, vt, reason or "Company setup wizard")
            if not active:  # turned off at the end of the submit, once the records that point to it (e.g. department links) exist
                self.turn_off.append((key, row.rid, row.valid_from))
        except ValidationError as e:
            msg = "; ".join(f"{'.'.join(str(p) for p in x['loc'])}: {x['msg']}" for x in e.errors())
            self.errors.append({"step": step, "item": item, "message": msg})
            return None
        except HTTPException as e:
            self.errors.append({"step": step, "item": item, "message": str(e.detail)})
            return None
        self._count(self.created, key)
        return row

    def _update(self, key: str, old: Any, clean: dict, step: str, item: str, active: bool) -> Any:
        spec = SPECS[key]
        secret = {f.name for f in spec.input_fields if f.kind in ("secret", "secret_json")}
        names = {f.name for f in spec.input_fields}
        cur = plain(spec, old)
        changed = {k: v for k, v in clean.items() if k in names and k not in ("valid_from", "valid_to", "change_reason")
                   and (k not in secret or _blank(cur.get(k)))  # a secret on file is never overwritten from the browser
                   and not _same(cur.get(k), v)}
        row, pending = old, None
        if changed:
            data = create_schema(key).model_validate({**{k: v for k, v in cur.items() if k in names and not _blank(v)}, **clean}).model_dump()
            row, pending = engine.change(self.ctx, spec, old.rid, {k: data[k] for k in changed}, None, "Company setup wizard (saved again)")
        if active != bool(old.is_active) and pending is None:
            row, pending = engine.set_active(self.ctx, spec, old.rid, active, None,
                                             "Company setup wizard: " + ("turned on" if active else "turned off"))
        if pending is not None:
            self.skip(step, item, "change waits for approval (it starts before today)")
        if changed or active != bool(old.is_active):
            self._count(self.updated, key)
        else:
            self._count(self.existing, key)
        return row if row is not None else old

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


class _NothingNew(Exception):
    pass


def _person_saved(ctx: Ctx, row: dict) -> Optional[int]:
    """The rid of an employee from the wizard that an earlier submit already saved (same name and the same phone or email)."""
    first, last = str(row.get("first_name") or "").strip().lower(), str(row.get("last_name") or "").strip().lower()
    phone, email = str(row.get("phone") or "").strip(), str(row.get("email") or "").strip().lower()
    if not first or not (phone or email):
        return None
    p = m.Person
    q = select(p.rid).where(p.client_id == ctx.client_id, p.is_active.is_(True), func.lower(p.first_name) == first,
                            func.lower(func.coalesce(p.last_name, "")) == last)
    q = q.where((p.phone == phone) | (func.lower(p.email) == email)) if phone and email else (
        q.where(p.phone == phone) if phone else q.where(func.lower(p.email) == email))
    return ctx.db.scalar(q.limit(1))


def _type_codes(ctx: Ctx, cs: dict) -> dict[str, str]:
    """PEAKHRMS-248: employment type name or code (lower case) -> code, from this file's Step 5 and the saved types.
    Older screens sent the name ("Permanent"); the server stores the code (PERM)."""
    out: dict[str, str] = {}
    et = m.EmploymentType
    for code, name in ctx.db.execute(select(et.code, et.name).where(et.client_id == ctx.client_id, et.valid_to.is_(None))):
        out[str(code).lower()] = code
        if name:
            out[str(name).strip().lower()] = code
    for t in cs.get("employmentTypes") or []:
        name = t if isinstance(t, str) else (t or {}).get("name", "")
        code = (t.get("code") if isinstance(t, dict) else None) or EMPLOYMENT.get(str(name).lower(), _code(str(name), 4))
        out[str(code).lower()] = str(code)
        out[str(name).strip().lower()] = str(code)
    return out


def _employment_type_again(ctx: Ctx, run: "_Run", person_rid: int, row: dict, label: str) -> None:
    """PEAKHRMS-248: an employee saved earlier whose employment type was changed or cleared in the screens.
    The current job gets the new type (or none) as a new version from today, like any other save-again change."""
    ea = m.EmploymentAssignment
    q = select(ea).where(ea.client_id == ctx.client_id, ea.person_rid == person_rid, ea.is_active.is_(True), current(ea, ctx.today))
    jobs = list(ctx.db.scalars(q.order_by(ea.is_primary.desc(), ea.rid)))
    ent_code = str(row.get("legal_entity_code") or "").strip().upper()
    if ent_code and len(jobs) > 1:
        le = m.LegalEntity
        ent = ctx.db.scalar(select(le.rid).where(le.client_id == ctx.client_id, func.upper(le.code) == ent_code, current(le, ctx.today)))
        jobs = [j for j in jobs if j.legal_entity_rid == ent] or jobs
    if not jobs:
        return
    job = jobs[0]
    code = _text_or_none(row.get("employment_type_code"))
    want = None
    if code is not None:
        et = m.EmploymentType
        want = ctx.db.scalar(select(et.rid).where(et.client_id == ctx.client_id, func.upper(et.code) == code.upper(),
                                                  et.is_active.is_(True), current(et, ctx.today)))
        if want is None:
            run.errors.append({"step": "Employees", "item": label,
                               "message": f"employment_type_code: '{code}' is not an active employment type (add it in Step 5)"})
            return
    if job.employment_type_rid == want:
        return
    try:
        _row, pending = engine.change(ctx, SPECS["employment-assignments"], job.rid, {"employment_type_rid": want}, None,
                                      "Company setup wizard: employment type " + ("cleared" if want is None else f"set to {code.upper()}"))
    except HTTPException as e:
        run.errors.append({"step": "Employees", "item": label, "message": str(e.detail)})
        return
    if pending is not None:
        run.skip("Employees", label, "employment type change waits for approval")
    else:
        run._count(run.updated, "employment-assignments")


# Setup records a new employee's job points at (directly or through a link): their start moves back to cover the
# employee's joining date, while the setup is not live yet (PEAKHRMS-248 handoff: an employee who joined before the
# employment type, department or outlet was first saved). After go-live, a backdated start goes through approval instead.
SETUP_START_KEYS = ("legal-entities", "locations", "entity-locations", "outlets", "departments", "department-entities",
                    "designations", "grades", "employment-types", "shifts", "weekly-offs", "number-series")


def _live(ctx: Ctx) -> bool:
    g = m.SetupGoLive
    return ctx.db.scalar(select(g.id).where(g.client_id == ctx.client_id, g.status == "approved").limit(1)) is not None


def _move_setup_back(ctx: Ctx, day: date) -> dict[str, int]:
    """Before go-live: every setup record whose first version starts after `day` now starts on `day`. Only the first
    version's start changes (no other value, no later version), and one audit entry lists what moved."""
    if _live(ctx):
        return {}
    moved: dict[str, list[int]] = {}
    for key in SETUP_START_KEYS:
        model = getattr(m, SPECS[key].model)
        firsts = ctx.db.execute(select(model.rid, func.min(model.valid_from)).where(model.client_id == ctx.client_id)
                                .group_by(model.rid).having(func.min(model.valid_from) > day)).all()
        for rid, first in firsts:
            row = ctx.db.scalar(select(model).where(model.client_id == ctx.client_id, model.rid == rid, model.valid_from == first))
            row.valid_from = day
            moved.setdefault(key, []).append(rid)
    if moved:
        ctx.db.flush()
        record(ctx, "change", "setup-wizard", None, None, {"start_moved_back_to": day.isoformat(), "records": moved},
               "Company setup wizard: setup starts on the earliest joining date (before go-live)")
    return {k: len(v) for k, v in moved.items()}


def _text_or_none(v: Any) -> Optional[str]:
    t = str(v).strip() if v is not None else ""
    return None if t in ("", "—") or t.lower() == "unspecified" else t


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
    if all(before.get(k) == v for k, v in want.items()):
        return
    br._put(ctx.db, {**before, **want, "updated_at": datetime.now(timezone.utc).isoformat()})
    record(ctx, "change", "branding", None, {k: before.get(k) for k in want}, want)


def submit(ctx: Ctx, doc: dict, dry_run: bool) -> dict:
    access.require(ctx, "setup", "change")
    if not isinstance(doc, dict) or doc.get("format") != FORMAT or doc.get("schemaVersion") != VERSION:
        raise HTTPException(422, f"Send the wizard's JSON: format '{FORMAT}', schemaVersion {VERSION}.")
    group, cs = doc.get("group") or {}, doc.get("companySetup") or {}
    if not isinstance(cs, dict) or not cs.get("entities"):
        raise HTTPException(422, "companySetup.entities is empty: add at least one company.")
    _normalise(cs)
    try:
        start = date.fromisoformat(cs["effectiveFrom"]) if cs.get("effectiveFrom") else None
    except ValueError as e:
        raise HTTPException(422, "companySetup.effectiveFrom must be a date (YYYY-MM-DD).") from e
    if start is None:  # no date sent: from today, or from the earliest joining date so that past joiners fit
        joins = [_good_join(r) for r in _employee_records(cs)]
        start = min([ctx.today, *[d for d in joins if d]])
    run = _Run(ctx, start)

    _branding(ctx, group, run)

    # ---- step 1: legal entities, any depth: an entity may name its parent ("parent": id or code of another entity in the file).
    # Top-level entities go under a group node when there is more than one of them and the group has a name.
    entities = cs.get("entities") or []
    first_state = next((r for r in (_state(ctx, e.get("state")) for e in entities) if r), None)  # default for anything without a state
    ordered_e, bad_e = _ordered(entities, "parent")
    for e, why in bad_e:
        run.errors.append({"step": "Legal entities", "item": str(e.get("code")), "message": why})
    # PEAKHRMS-222: a signatory's "authorised from" is kept, so new companies (and the group node above them) start no later
    # than the earliest one; everything else still starts on `start`.
    sig_from = []
    for e in entities:
        for s in e.get("signatories") or []:
            try:
                if _day(s.get("from")):
                    sig_from.append(_day(s.get("from")))
            except ValueError:
                pass
    ent_start = min([start, *sig_from])
    tops = [e for e in entities if _blank(e.get("parent"))]
    group_rid = None
    if len(tops) > 1 and not _blank(group.get("name")):
        code = f"{_code(group.get('code') or group['name'], 8)}G"
        g = run.make("legal-entities", {"valid_from": ent_start, "code": code, "registered_name": group["name"], "entity_level": "GROUP", "is_employer": False,
                                        "state_rid": first_state}, "Legal entities", code)
        group_rid = g.rid if g is not None else None
    ents: dict[str, int] = {}
    ent_state: dict[int, Optional[int]] = {}
    for e in ordered_e:
        if _blank(e.get("parent")):
            parent_rid, level = group_rid, ("COMPANY" if group_rid else None)
        else:
            parent_rid, level = ents.get(str(e["parent"])), "SUB_ENTITY"
            if parent_rid is None:
                run.skip("Legal entities", str(e.get("code")), f"its parent ({e['parent']}) was not created")
                continue
        employer = e.get("isEmployer", e.get("is_employer"))
        row = run.make("legal-entities", {"valid_from": ent_start,
            "code": e.get("code"), "registered_name": e.get("name"), "short_name": e.get("short"), "parent_legal_entity_rid": parent_rid,
            "entity_level": e.get("level") or level, "is_employer": employer, "constitution": e.get("constitution"), "pan": e.get("pan"),
            "tan": e.get("tan"), "gstin": e.get("gstin"), "cin": e.get("cin"), "state_rid": _state(ctx, e.get("state")) or first_state,
            "registered_address": e.get("address") or e.get("registered_address")},
            "Legal entities", str(e.get("code")), active=str(e.get("status", "active")).lower() != "inactive")
        if row is None:
            continue
        ents[str(e.get("id") or e.get("code"))] = ents[str(e.get("code"))] = row.rid
        ent_state[row.rid] = row.state_rid
        for s in e.get("signatories") or []:
            try:
                s_from, s_to = _day(s.get("from")), _day(s.get("to"))
            except ValueError as err:
                run.errors.append({"step": "Legal entities", "item": f"{e.get('code')} signatory {s.get('name')}", "message": str(err)})
                continue
            frm = s_from
            # Compare with the company's FIRST day on file, not with its latest version (a short-name edit saved today
            # makes a new version from today; the company still existed from its first day).
            first_day = ctx.db.scalar(select(func.min(type(row).valid_from)).where(type(row).client_id == ctx.client_id,
                                                                                    type(row).rid == row.rid)) or row.valid_from
            if s_from and s_from < first_day:  # a company saved earlier starts later: say so, never change the date silently
                frm = first_day
                run.skip("Legal entities", f"{e.get('code')} signatory {s.get('name')}",
                         f"authorised from {s_from} is before the company's start ({first_day}): saved from {first_day}")
            run.make("entity-signatories", {"legal_entity_rid": row.rid, "name": s.get("name"), "designation": s.get("designation"),
                                            "valid_from": frm, "valid_to": s_to},
                     "Legal entities", f"{e.get('code')} signatory {s.get('name')}")

    ent_label = {str(e.get("id")): str(e.get("code")) for e in entities if not _blank(e.get("id"))}

    def who(ref: Any) -> str:
        return ent_label.get(str(ref), str(ref))

    # ---- step 2a: sites (premises). Optional: several outlets - even of different companies - can share one site.
    sites: dict[str, int] = {}
    for st in cs.get("sites") or []:
        row = run.make("locations", {"code": st.get("code"), "name": st.get("name"), "address": st.get("address"), "city": st.get("city"),
                                     "pincode": st.get("pincode"), "state_rid": _state(ctx, st.get("state")) or first_state},
                       "Sites", str(st.get("code")))
        if row is not None:
            sites[str(st.get("id") or st.get("code"))] = sites[str(st.get("code"))] = row.rid

    # ---- the console's own outlet categories (Masters drawer): add the ones this deployment does not have yet
    mi = m.MasterItem
    have = {c.lower() for c in ctx.db.scalars(select(mi.code).where(mi.client_id == ctx.client_id, mi.master_type == "outlet_category"))}
    for c in cs.get("categories") or []:
        code = str((c.get("code") if isinstance(c, dict) else c) or "").upper()
        if not code or code.lower() in have or (isinstance(c, dict) and str(c.get("status", "active")).lower() in ("off", "inactive")):
            continue
        name = (c.get("name") or c.get("label")) if isinstance(c, dict) else c
        if run.make("master-items", {"master_type": "outlet_category", "code": code, "label": name}, "Masters", code) is not None:
            have.add(code.lower())

    # ---- step 2b: outlets, any depth ("parent": id or code of another outlet; the console's "inside": outlet name also works).
    # Site: the outlet's "site" if given; else its parent's site when it has no address of its own; else a new site from its address.
    outlets = cs.get("outlets") or []
    by_name = {o.get("name"): o for o in outlets}
    for o in outlets:
        if _blank(o.get("parent")) and not _blank(o.get("inside")) and o.get("inside") in by_name:
            o["parent"] = by_name[o["inside"]].get("id") or by_name[o["inside"]].get("code")
        elif _blank(o.get("parent")) and not _blank(o.get("inside")):
            run.errors.append({"step": "Outlets", "item": str(o.get("code")), "message": f"inside '{o['inside']}': no outlet with that name"})
    ordered_o, bad_o = _ordered(outlets, "parent")
    for o, why in bad_o:
        run.errors.append({"step": "Outlets", "item": str(o.get("code")), "message": why})
    made: dict[str, Any] = {}
    for o in ordered_o:
        if str(o.get("status", "active")).lower() == "inactive":
            run.skip("Outlets", str(o.get("code")), "inactive in the wizard: not created")
            continue
        ent = ents.get(str(o.get("entity")))
        if ent is None:
            run.skip("Outlets", str(o.get("code")), "its company was not created (see the errors above)")
            continue
        body = {"code": o.get("code"), "name": o.get("name"), "legal_entity_rid": ent, "category": _category(ctx, o.get("category")),
                "city": o.get("city"), "pincode": o.get("pincode"), "address": o.get("address"), "attendance_radius_m": o.get("radius")}
        parent = None
        if not _blank(o.get("parent")):
            parent = made.get(str(o["parent"]))
            if parent is None:
                run.skip("Outlets", str(o.get("code")), f"its parent outlet ({o['parent']}) was not created")
                continue
            body["parent_outlet_rid"] = parent.rid
        if not _blank(o.get("site")):
            if str(o["site"]) not in sites:
                run.errors.append({"step": "Outlets", "item": str(o.get("code")), "message": f"site '{o['site']}' is not in companySetup.sites"})
                continue
            body["location_rid"] = sites[str(o["site"])]
        elif parent is not None and _blank(o.get("address")):
            body["location_rid"] = parent.location_rid
        else:
            body["state_rid"] = _state(ctx, o.get("state")) or first_state
        row = run.make("outlets", body, "Outlets", str(o.get("code")))
        if row is not None:
            made[str(o.get("id") or o.get("code"))] = made[str(o.get("code"))] = row

    # ---- step 3: statutory registrations (numbers are never invented: an active one without a number is left for the client)
    outlet_names = {str(o.get("name")).lower() for o in outlets}
    for r in cs.get("registrations") or []:
        label = str(r.get("type") or "")
        item = f"{label} for {who(r.get('entity'))}"
        ent = ents.get(str(r.get("entity")))
        if ent is None:
            run.skip("Registrations", item, "its company was not created")
            continue
        scope = str(r.get("scope") or "Whole company")
        if scope.lower() in outlet_names:
            run.skip("Registrations", item, f"registrations for one outlet ({scope}) are saved with PEAKHRMS-182")
            continue
        status = str(r.get("status") or "active").lower()
        if status not in ("active", "exempt", "applied", "cancelled"):
            run.skip("Registrations", item, f"status '{r.get('status')}' is not Active, Exempt, Applied or Cancelled: the client sets it")
            continue
        if status == "active" and _blank(r.get("number")):
            run.skip("Registrations", item, "number is blank: the client enters it")
            continue
        typ = REG_TYPES.get(label.strip().lower(), "OTHER")
        state = None if scope.lower() in ("whole company", "") else _state(ctx, scope)
        if typ in ("PT", "LWF") and state is None:
            state = ent_state.get(ent)
        run.make("statutory-registrations", {"legal_entity_rid": ent, "type": typ, "other_name": label if typ == "OTHER" else None,
                                             "number": r.get("number"), "state_rid": state, "status": status}, "Registrations", item)
        if not _blank(r.get("expires")):
            run.skip("Registrations", item, "expiry date and renewal reminders are saved with PEAKHRMS-182")

    # ---- step 4: bank accounts (only when the full account number is sent; the console keeps it in memory, never in storage)
    for b in cs.get("banks") or []:
        item = f"{b.get('usage') or 'Salary'} account for {who(b.get('entity'))}"
        ent = ents.get(str(b.get("entity")))
        if ent is None:
            run.skip("Bank accounts", item, "its company was not created")
        elif _blank(b.get("account")) and _blank(b.get("account_number")):
            on_file = run.find("bank-accounts", {"legal_entity_rid": ent, "purpose": BANK_USE.get(str(b.get("usage") or "salary").lower(), "other"),
                                                 "ifsc": str(b.get("ifsc") or "").upper()})
            if on_file is not None:
                run._count(run.existing, "bank-accounts")
            else:
                run.skip("Bank accounts", item, "no full account number in the request (only the last 4 digits): enter it again in step 4")
        else:
            run.make("bank-accounts", {"legal_entity_rid": ent, "bank_name": b.get("bank"), "branch": b.get("branch"),
                                       "ifsc": str(b.get("ifsc") or "").upper(), "account_number": b.get("account") or b.get("account_number"),
                                       "purpose": BANK_USE.get(str(b.get("usage") or "salary").lower(), "other")}, "Bank accounts", item,
                     active=str(b.get("status", "active")).lower() != "inactive")

    # ---- step 5: departments, designations, grades, employment types
    for d in cs.get("departments") or []:
        on = d.get("active", True) is not False and str(d.get("status", "active")).lower() not in ("off", "inactive")
        dep = run.make("departments", {"code": d.get("code"), "name": d.get("name"), "default_cost_centre": d.get("cost")},
                       "Departments", str(d.get("code")), active=on)
        if dep is None:
            continue
        for ec in d.get("entities") or []:
            if str(ec) in ents:
                run.make("department-entities", {"department_rid": dep.rid, "legal_entity_rid": ents[str(ec)]}, "Departments", f"{d.get('code')} in {ec}")
    grade_rid: dict[str, int] = {}
    for g in cs.get("grades") or []:
        gr = run.make("grades", {"code": g.get("code"), "name": g.get("name"), "level": g.get("level")}, "Grades", str(g.get("code")))
        if gr is not None:
            grade_rid[str(g.get("code")).upper()] = gr.rid
    for x in cs.get("designations") or []:
        gcode = str(x.get("grade") or "").upper()
        if gcode and gcode not in grade_rid:
            run.errors.append({"step": "Designations", "item": str(x.get("code")), "message": f"grade '{x.get('grade')}' is not in step 5 grades"})
            continue
        run.make("designations", {"code": x.get("code"), "title": x.get("name"), "job_family": x.get("department"),
                                  "grade_rid": grade_rid.get(gcode)}, "Designations", str(x.get("code")))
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
    by_year: dict[int, list[dict]] = {}
    for h in cs.get("holidays") or []:
        try:
            d = _day(h.get("date"))
        except ValueError as err:
            run.errors.append({"step": "Holidays", "item": str(h.get("name")), "message": str(err)})
            continue
        if d is not None:
            kind = "optional" if str(h.get("type") or h.get("kind") or "").lower() == "optional" else "fixed"
            by_year.setdefault(d.year, []).append({"date": d.isoformat(), "name": h.get("name"), "kind": kind,
                                                   "type": str(h.get("type") or ("Optional" if kind == "optional" else "Paid"))})
    all_sites = sorted({*sites.values(), *(o.location_rid for o in made.values() if o.location_rid)})
    for year, hols in sorted(by_year.items()):
        covered = bool(cs.get("holidayCoverage")) and bool(all_sites)
        run.make("holiday-calendars", {"code": f"HOL{year}", "name": f"Holidays {year}", "year": year, "holidays": hols,
                                       "location_rids": all_sites if covered else None}, "Holidays", f"HOL{year}")
        if not covered:
            run.skip("Holidays", f"HOL{year}", "calendar saved but not applied to any site ('Apply to all outlets' was not ticked)")
    for s in cs.get("shifts") or []:
        run.make("shifts", {"code": s.get("code"), "name": s.get("name"), "start_time": s.get("start"), "end_time": s.get("end"),
                            "break_minutes": _minutes(s.get("break"))}, "Shifts", str(s.get("code")))
    for w in cs.get("weeklyOffs") or []:
        if _blank(w.get("days")):
            run.skip("Weekly offs", str(w.get("code")), "no weekday in the pattern: send 'days', e.g. [\"sunday\"]")
            continue
        run.make("weekly-offs", {"code": w.get("code"), "name": w.get("name"), "days_off": w.get("days")}, "Weekly offs", str(w.get("code")))

    # ---- step 8: users and roles live in Cognito (decision 0009)
    if cs.get("users"):
        run.skip("Users", f"{len(cs['users'])} users", "users and roles are created in Cognito (decision 0009), not from the wizard")

    # ---- step 9: employees, through the same rules as the employee import (a person is saved whole or not at all)
    records = _employee_records(cs)
    if records:
        outlet_codes = {str(o.get("code")).upper() for o in outlets}
        type_codes = _type_codes(ctx, cs)
        rows_in: list[dict] = []
        dropped: set[str] = set()
        for r in records:
            row = {}
            for k, v in r.items():
                col = EMPLOYEE_KEYS.get(k, k)
                if col == "location_code" and str(v or "").upper() in outlet_codes and _blank(r.get("outlet_code")):
                    col = "outlet_code"  # the console's "location" is an outlet code
                if col in employee_import.COLUMNS:
                    row[col] = v
                elif not _blank(v) and not str(k).startswith("_"):
                    dropped.add(k)
            if "employment_type_code" in row:  # PEAKHRMS-248: a name ("Permanent") becomes its code (PERM); Unspecified = none
                t = _text_or_none(row["employment_type_code"])
                row["employment_type_code"] = type_codes.get(t.lower(), t) if t else None
            saved_rid = _person_saved(ctx, row)
            if saved_rid:
                run.existing["employees"] = run.existing.get("employees", 0) + 1
                label = f"{row.get('first_name', '')} {row.get('last_name', '')}".strip()
                _employment_type_again(ctx, run, saved_rid, row, label)
                continue
            rows_in.append(row)
        joins = [d for d in (_good_join(r) for r in rows_in) if d]
        if joins:
            moved = _move_setup_back(ctx, min(joins))
            if moved:
                run.notes.append(f"Setup now starts on {min(joins).isoformat()}, the earliest joining date in this save "
                                 f"({sum(moved.values())} record(s) moved back; allowed before go-live).")
        headers = sorted({k for r in rows_in for k in r})
        try:
            if not rows_in:
                raise _NothingNew
            rep = employee_import.import_rows(ctx, headers, [[r.get(h) for h in headers] for r in rows_in], dry_run)
        except _NothingNew:
            rep = {"people_imported": 0, "rejected_rows": []}
        except HTTPException as e:  # e.g. a required column missing in every record
            detail = e.detail.get("message") if isinstance(e.detail, dict) else e.detail
            run.errors.append({"step": "Employees", "item": f"{len(records)} records", "message": str(detail)})
            rep = {"people_imported": 0, "rejected_rows": []}
        if rep["people_imported"]:  # PEAKHRMS-209: a save that adds nobody reports nothing for employees
            run.created["employees"] = rep["people_imported"]
        for rj in rep["rejected_rows"]:
            run.errors.append({"step": "Employees", "item": f"record {', '.join(str(n - 1) for n in rj['rows'])} ({rj['person']})",
                               "message": "; ".join(str(x) for x in rj["errors"])})
        if dropped:
            run.skip("Employees", ", ".join(sorted(dropped)), "not saved by the setup: employee numbers come from the number series; pay (monthly_gross) comes with payroll; "
                     "other keys are not employee fields")

    run.finish()

    # ---- step 10: what the review would say with this data
    rv = sr.review(ctx, None)
    review = {"can_go_live": rv["can_go_live"], "blockers": rv["blockers"], "warnings": rv["warnings"],
              "issues": [{"severity": i["severity"], "step": i["step"], "message": i["message"]} for i in rv["issues"]]}

    saved = not dry_run and not run.errors
    new_records = sum(run.created.values())
    changed = sum(run.updated.values())
    if saved:
        if new_records or changed:
            record(ctx, "create", "setup-wizard", None, None, {"created": run.created, "updated": run.updated,
                                                                "effective_from": start.isoformat()}, "Company setup wizard submit")
        ctx.db.commit()
    else:
        ctx.db.rollback()
    not_saved = len(run.skipped)
    if run.errors:
        message = f"{len(run.errors)} problem(s): fix them and submit again. Nothing was saved."
    elif not new_records and not changed:
        message = "Nothing new: everything in the wizard is already saved."
    elif dry_run:
        message = f"Check passed: {new_records} new and {changed} changed record(s) to save. Nothing was saved yet."
    else:
        message = f"Saved: {new_records} new, {changed} changed."
    if run.existing and not run.errors:
        message += f" {sum(run.existing.values())} already saved earlier."
    if not_saved and not run.errors:
        message += f" {not_saved} item(s) not saved: see the list."
    return {"dry_run": dry_run, "saved": saved, "message": message, "effective_from": start, "created": run.created,
            "updated": run.updated, "already_saved": run.existing, "not_saved": not_saved, "errors": run.errors,
            "left_for_client": run.skipped, "notes": run.notes, "review": review}
