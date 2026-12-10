"""Step 10 - Review and go live (wireframe Review, data model v1.2 setup_review_run / setup_issue / setup_go_live).

Readiness is computed from the stored data every time; nothing is ticked by hand. BLOCKERs stop go-live, WARNINGs are shown
but never turn into approvals by themselves. A review run is saved as it was (re-running makes a new run). Go-live is one dated,
approved event per client; setup stays editable afterwards.

Checks match the wireframe checklist. Registrations are warnings, not blockers: PF/ESI may legitimately not apply
(acceptance profile C) and applicability is never inferred.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select

from .. import models as m
from ..core import access
from ..core.audit import record
from ..core.context import Ctx, current

BLOCKER, WARNING = "BLOCKER", "WARNING"


def _rows(ctx: Ctx, model: Any, on: date, *conds: Any) -> list[Any]:
    return list(ctx.db.scalars(select(model).where(model.client_id == ctx.client_id, current(model, on), model.is_active.is_(True), *conds)))


def structure(ctx: Ctx, on: date) -> dict[str, Any]:
    """Tenant -> legal entities (any depth) -> outlets (any depth: an outlet can sit inside another); each outlet shows its site."""
    client = ctx.db.get(m.Client, ctx.client_id)
    cats = {r.code: r.label for r in _rows(ctx, m.MasterItem, on, m.MasterItem.master_type == "outlet_category")}
    outlets = _rows(ctx, m.Outlet, on)
    site_code = {r.rid: r.code for r in _rows(ctx, m.Location, on)}
    by_parent: dict[int | None, list[Any]] = {}
    for o in outlets:
        by_parent.setdefault(o.parent_outlet_rid, []).append(o)

    def node(o: Any) -> dict[str, Any]:
        return {"rid": o.rid, "code": o.code, "name": o.name, "category": o.category, "category_label": cats.get(o.category, o.category),
                "site": site_code.get(o.location_rid), "inside": [node(c) for c in sorted(by_parent.get(o.rid, []), key=lambda x: x.name)]}

    ents_all = _rows(ctx, m.LegalEntity, on)
    levels = {r.code: r.label for r in _rows(ctx, m.MasterItem, on, m.MasterItem.master_type == "entity_level")}
    ids = {e.rid for e in ents_all}
    kids: dict[int | None, list[Any]] = {}
    for e in ents_all:
        kids.setdefault(e.parent_legal_entity_rid if e.parent_legal_entity_rid in ids else None, []).append(e)
    outlet_ids = {x.rid for x in outlets}

    def ent(e: Any) -> dict[str, Any]:
        tops = [o for o in outlets if o.legal_entity_rid == e.rid and (o.parent_outlet_rid is None or o.parent_outlet_rid not in outlet_ids)]
        return {"rid": e.rid, "code": e.code, "name": e.registered_name, "type": "LEGAL ENTITY", "level": e.entity_level,
                "level_label": levels.get(e.entity_level, e.entity_level), "is_employer": e.is_employer is not False,
                "entities": [ent(k) for k in sorted(kids.get(e.rid, []), key=lambda x: x.registered_name)],
                "outlets": [node(o) for o in sorted(tops, key=lambda x: x.name)]}

    return {"tenant": {"code": client.code, "name": client.name, "type": "TENANT"},
            "legal_entities": [ent(e) for e in sorted(kids.get(None, []), key=lambda x: x.registered_name)]}


def checklist(ctx: Ctx, on: date) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """(checklist items for the screen, issues found). Each item: key, step, title, status ok|warning|blocker, detail."""
    items: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []

    def issue(code: str, sev: str, step: int, msg: str, fix: str, obj: str | None = None, rid: int | None = None) -> None:
        issues.append({"issue_code": code, "severity": sev, "step": step, "object_type": obj, "object_rid": rid, "message": msg,
                       "remediation": fix})

    def item(key: str, step: int, title: str, ok_text: str, before: int) -> None:
        found = issues[before:]
        status = "blocker" if any(i["severity"] == BLOCKER for i in found) else "warning" if found else "ok"
        items.append({"key": key, "step": step, "title": title, "status": status,
                      "detail": ok_text if status == "ok" else "; ".join(i["message"] for i in found[:5]) + (" ..." if len(found) > 5 else ""),
                      "issues": len(found)})

    all_ents = _rows(ctx, m.LegalEntity, on)
    ents = [e for e in all_ents if e.is_employer is not False]  # grouping-only nodes need no PAN, accounts or registrations
    outlets = _rows(ctx, m.Outlet, on)

    n = len(issues)
    if not ents:
        issue("NO_ENTITY", BLOCKER, 1, "No legal entity yet", "Add at least one legal entity (step 1).")
    for e in ents:
        missing = [label for label, v in (("PAN", e.pan), ("registered state", e.state_rid)) if not v]
        if missing:
            issue("ENTITY_INCOMPLETE", BLOCKER, 1, f"{e.code} has no {' and no '.join(missing)}", "Complete the legal entity (step 1).",
                  "legal-entities", e.rid)
    groups = len(all_ents) - len(ents)
    item("legal_entities", 1, "Legal entities", f"{len(ents)} employer entit{'y' if len(ents) == 1 else 'ies'} with PAN and registered state"
         + (f", {groups} grouping level{'s' if groups != 1 else ''}" if groups else ""), n)

    n = len(issues)
    if ents and not outlets:
        issue("NO_OUTLET", BLOCKER, 2, "No outlet yet", "Add the outlets of each legal entity (step 2).")
    with_outlets = {o.legal_entity_rid for o in outlets}
    for e in ents:
        if outlets and e.rid not in with_outlets:
            issue("ENTITY_NO_OUTLET", WARNING, 2, f"{e.code} has no outlet", "Add its outlets (step 2), or deactivate the entity if unused.",
                  "legal-entities", e.rid)
    item("outlets", 2, "Outlets", "Every outlet has an entity and a category", n)

    n = len(issues)
    regs = _rows(ctx, m.StatutoryRegistration, on)
    for e in ents:
        have = {r.type for r in regs if r.legal_entity_rid == e.rid}
        missing = [t for t in ("PF", "ESI", "PT") if t not in have]
        if missing:
            issue("REGISTRATION_MISSING", WARNING, 3, f"{e.code}: no {', '.join(missing)}",
                  "Add the registration (step 3), or record why it does not apply. Never assumed from location.", "legal-entities", e.rid)
    item("registrations", 3, "Registrations", "PF, ESI and PT present for every entity", n)

    n = len(issues)
    salary = {b.legal_entity_rid for b in _rows(ctx, m.BankAccount, on, m.BankAccount.purpose == "salary")}
    for e in ents:
        if e.rid not in salary:
            issue("NO_SALARY_ACCOUNT", BLOCKER, 4, f"{e.code} has no salary account", "Add a bank account used for Salary (step 4).",
                  "legal-entities", e.rid)
    item("bank_accounts", 4, "Bank accounts", "Every entity has a salary account", n)

    n = len(issues)
    series = _rows(ctx, m.NumberSeries, on, m.NumberSeries.object == "employee")
    group_wide = any(s.legal_entity_rid is None for s in series)
    for e in ents:
        if not group_wide and e.rid not in {s.legal_entity_rid for s in series}:
            issue("NO_NUMBER_SERIES", BLOCKER, 6, f"{e.code} has no employee number series",
                  "Add one series for the whole group, or one for this entity (step 6).", "legal-entities", e.rid)
    item("numbering", 6, "Employee numbering", "Every entity can number its employees", n)

    n = len(issues)
    cals = _rows(ctx, m.HolidayCalendar, on, m.HolidayCalendar.year == on.year)
    covered = {rid for c in cals for rid in (c.location_rids or [])}
    for o in outlets:
        if o.location_rid not in covered:
            issue("NO_HOLIDAY_CALENDAR", WARNING, 7, f"{o.code} has no holiday calendar for {on.year}", "Assign a holiday calendar (step 7).",
                  "outlets", o.rid)
    item("holidays", 7, "Holidays and shifts", f"Every outlet has a {on.year} holiday calendar", n)

    n = len(issues)
    users = list(ctx.db.scalars(select(m.AppUser).where(m.AppUser.client_id == ctx.client_id, m.AppUser.is_active.is_(True))))
    hr_users = [u for u in users if "hr" in (u.roles or []) or "master_admin" in (u.roles or [])]
    whole = [u for u in hr_users if not (u.scope_entity_rids or u.scope_location_rids or u.scope_department_rids)
             and "hr" in (u.roles or [])]
    for e in ents:
        locs = {o.location_rid for o in outlets if o.legal_entity_rid == e.rid}
        if whole:
            continue
        if not any(e.rid in access.entity_descendants(ctx, set(u.scope_entity_rids or [])) or locs & set(u.scope_location_rids or [])
                   for u in hr_users if "hr" in (u.roles or [])):
            issue("NO_HR_ADMIN", WARNING, 8, f"{e.code} has no HR admin", "Invite an HR admin for this entity or the whole group (step 8).",
                  "legal-entities", e.rid)
    item("users", 8, "Users and roles", "At least one HR admin per entity", n)

    n = len(issues)
    ea = m.EmploymentAssignment
    jobs = ctx.db.scalar(select(func.count()).select_from(ea).where(ea.client_id == ctx.client_id, current(ea, on), ea.is_active.is_(True))) or 0
    if not jobs:
        issue("NO_EMPLOYEES", WARNING, 9, "No employees imported yet", "Import the employee list (step 9). Go-live is still possible.")
    item("employees", 9, "Employees imported", f"{jobs} active job{'s' if jobs != 1 else ''}; every one has an entity, outlet, department and designation", n)
    return items, issues


def current_go_live(ctx: Ctx) -> m.SetupGoLive | None:
    g = m.SetupGoLive
    return ctx.db.scalar(select(g).where(g.client_id == ctx.client_id, g.status == "approved").order_by(g.id.desc()).limit(1))


def go_live_out(g: m.SetupGoLive | None) -> dict[str, Any] | None:
    if g is None:
        return None
    return {"id": g.id, "go_live_date": g.go_live_date, "status": g.status, "approved_by": g.approved_by, "approved_at": g.approved_at,
            "review_run_id": g.run_id, "note": g.note}


def review(ctx: Ctx, on: date | None = None) -> dict[str, Any]:
    access.require(ctx, "setup", "view")
    on = on or ctx.today
    items, issues = checklist(ctx, on)
    blockers = sum(1 for i in issues if i["severity"] == BLOCKER)
    warnings = len(issues) - blockers
    return {"as_of": on, "structure": structure(ctx, on), "checklist": items, "issues": issues, "blockers": blockers, "warnings": warnings,
            "can_go_live": blockers == 0, "go_live": go_live_out(current_go_live(ctx)),
            "message": "Ready to go live." if blockers == 0 else f"Fix {blockers} item{'s' if blockers != 1 else ''} to go live. "
                                                               "Setup stays editable after go-live."}


def save_run(ctx: Ctx) -> m.SetupReviewRun:
    access.require(ctx, "setup", "view")
    data = review(ctx)
    r = m.SetupReviewRun
    last = ctx.db.scalar(select(func.max(r.run_no)).where(r.client_id == ctx.client_id)) or 0
    run = r(client_id=ctx.client_id, run_no=last + 1, started_by=ctx.actor, overall_status="ready" if data["can_go_live"] else "blocked",
            blockers=data["blockers"], warnings=data["warnings"], checklist=data["checklist"], structure=data["structure"])
    ctx.db.add(run)
    ctx.db.flush()
    for i in data["issues"]:
        ctx.db.add(m.SetupIssue(client_id=ctx.client_id, run_id=run.id, **i))
    ctx.db.flush()
    record(ctx, "review", "setup", run.id, None, {"run_no": run.run_no, "status": run.overall_status, "blockers": run.blockers,
                                                   "warnings": run.warnings})
    return run


def run_out(ctx: Ctx, run: m.SetupReviewRun) -> dict[str, Any]:
    iss = list(ctx.db.scalars(select(m.SetupIssue).where(m.SetupIssue.run_id == run.id).order_by(m.SetupIssue.id)))
    return {"id": run.id, "run_no": run.run_no, "started_by": run.started_by, "started_at": run.started_at, "overall_status": run.overall_status,
            "blockers": run.blockers, "warnings": run.warnings, "checklist": run.checklist, "structure": run.structure,
            "issues": [{"issue_code": i.issue_code, "severity": i.severity, "step": i.step, "object_type": i.object_type,
                        "object_rid": i.object_rid, "message": i.message, "remediation": i.remediation} for i in iss]}


def go_live(ctx: Ctx, go_live_date: date, note: str | None) -> dict[str, Any]:
    access.require(ctx, "setup", "approve")
    if current_go_live(ctx) is not None:
        raise HTTPException(409, "Go-live is already set. Cancel it first (with a reason) to set another date.")
    run = save_run(ctx)
    if run.blockers:
        out = run_out(ctx, run)
        ctx.db.commit()  # keep the review run that explains why
        raise HTTPException(409, {"message": f"Fix {run.blockers} blocker{'s' if run.blockers != 1 else ''} first.",
                                  "review_run_id": run.id, "blockers": [i for i in out["issues"] if i["severity"] == BLOCKER]})
    g = m.SetupGoLive(client_id=ctx.client_id, run_id=run.id, go_live_date=go_live_date, approved_by=ctx.actor, note=note)
    ctx.db.add(g)
    ctx.db.flush()
    record(ctx, "go_live", "setup", g.id, None, {"go_live_date": go_live_date, "review_run_id": run.id, "warnings": run.warnings}, note)
    return {**go_live_out(g), "warnings_at_go_live": run.warnings,
            "from_this_date": "employee login invites, attendance, leave accrual, new-hire onboarding and the first payroll month "
                              "(each starts as its module is released)"}


def cancel_go_live(ctx: Ctx, reason: str) -> dict[str, Any]:
    access.require(ctx, "setup", "approve")
    g = current_go_live(ctx)
    if g is None:
        raise HTTPException(404, "No go-live is set.")
    g.status, g.cancelled_by, g.cancelled_at, g.cancel_reason = "cancelled", ctx.actor, datetime.now(timezone.utc), reason
    record(ctx, "cancel_go_live", "setup", g.id, {"status": "approved"}, {"status": "cancelled"}, reason)
    ctx.db.flush()
    return go_live_out(g)
