"""Leave policies on the server (PEAKHRMS-254). The rules are a port of the leave screen's model.js
(policyDraft, leaveTypeDraft, policyIssues, savePolicy, approvePolicy, applicable, policiesAt,
employeePolicyAssignment, assignEmployeePolicy), so the screen and the server agree.

    HR saves a draft  ->  a Master admin who did not edit it approves it  ->  approved versions never change
    an edit of an approved policy is the next version (with a reason, effective after the previous one)
    when two approved policies fit one person, HR chooses one; until then that person's leave is refused (PEAKHRMS-253)

The policy body uses the screen's field names (camelCase), so PEAKHRMS-256 can send its draft as it is. Differences:
companies, outlets, departments, designations and employmentTypes are CODES saved on the server (not browser ids);
approvalRoles use the server's role names: "hod" (the screen's "head") and "hr".
"""
from __future__ import annotations

import re
from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from .. import models as m
from ..core import access
from ..core.access import _assignments_in_scope
from ..core.audit import record
from ..core.context import Ctx, current

P, A = m.LeavePolicyVersion, m.LeavePolicyAssignment
RES, RES_ASSIGN = "leave-policies", "leave-policy-assignments"

ROLE_NAMES = {"head": "hod", "hod": "hod", "hr": "hr"}  # the screen says head, the server says hod (one place)
NOT_YET_ROLES = {"gm": "General Manager is not a role on the server yet. Choose head or HR (decision pending with Priyanka)."}
POLICY_FIELDS = ("name", "code", "description", "effectiveFrom", "status")
RULE_DEFAULTS: dict[str, Any] = {"companies": [], "outlets": [], "departments": [], "designations": [], "employmentTypes": [],
                                 "minServiceDays": 0, "probationEligible": True, "yearStartMonth": 4, "weeklyOffDays": [0],
                                 "countHolidays": False, "countWeeklyOffs": False, "sandwich": False, "approvalRoles": ["hr"], "types": []}
TYPE_DEFAULTS: dict[str, Any] = {"code": "", "name": "", "paid": True, "annualDays": 12, "allocation": "upfront", "creditTiming": "month-start",
                                 "prorate": False, "halfDay": True, "minDays": 0.5, "maxDays": 30, "noticeDays": 0, "requireReason": True,
                                 "reasonAboveDays": 0, "sharedQuotaWith": "", "documentAfterDays": 0, "allowNegative": False,
                                 "negativeLimit": 0, "carryForward": False, "carryCap": 0, "carryExpiryMonths": 3}
NUMBERS = ("annualDays", "minDays", "maxDays", "noticeDays", "documentAfterDays", "negativeLimit", "carryCap", "carryExpiryMonths")
SHARED_FROM_OWNER = ("annualDays", "allocation", "creditTiming", "prorate", "carryForward", "carryCap", "carryExpiryMonths",
                     "allowNegative", "negativeLimit")
SCOPE_LISTS = {"companies": ("LegalEntity", "company"), "outlets": ("Outlet", "outlet"), "departments": ("Department", "department"),
               "designations": ("Designation", "designation"), "employmentTypes": ("EmploymentType", "employment type")}
UNSPECIFIED = "Unspecified"  # the screen's name for "no employment type"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _num(v: Any) -> float | None:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return n if n == n and n not in (float("inf"), float("-inf")) else None


def _half(n: float) -> bool:
    return abs(n * 2 - round(n * 2)) < 1e-9


def _day(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
        try:
            return date.fromisoformat(v)
        except ValueError:
            return None
    return None


# ---------------------------------------------------------------- checks (policyIssues in model.js)
def _codes_saved(ctx: Ctx, model_name: str, codes: list[str]) -> set[str]:
    model = getattr(m, model_name)
    return set(ctx.db.scalars(select(model.code).where(model.client_id == ctx.client_id, model.is_active.is_(True),
                                                      func.upper(model.code).in_([c.upper() for c in codes] or ["-"]))))


def issues(ctx: Ctx, draft: dict[str, Any], rules: dict[str, Any], previous: P | None, policy_id: int | None) -> list[str]:
    out: list[str] = []
    if not str(draft.get("name") or "").strip():
        out.append("Enter a policy name.")
    if not re.fullmatch(r"[A-Z][A-Z0-9_-]{1,15}", str(draft.get("code") or "")):
        out.append("Use a 2–16 character policy code starting with a letter.")
    start = _day(draft.get("effectiveFrom"))
    if start is None:
        out.append("Choose a valid effective date.")
    if draft.get("status") not in ("Active", "Inactive"):
        out.append("Choose an active or inactive status.")
    if draft.get("code"):
        used = ctx.db.scalar(select(P.policy_id).where(P.client_id == ctx.client_id, P.code == draft["code"], P.policy_id != (policy_id or -1)).limit(1))
        if used:
            out.append("This policy code is already used.")
    if previous is not None:
        if not str(draft.get("reason") or "").strip():
            out.append("Explain the reason for revising the policy.")
        if start is not None and start <= previous.effective_from:
            out.append("A revision must take effect after the previous version. Existing versions are retained.")
    msd = _num(rules.get("minServiceDays"))
    if msd is None or not float(msd).is_integer() or msd < 0 or msd > 3650:
        out.append("Minimum service must be 0–3650 days.")
    ysm = _num(rules.get("yearStartMonth"))
    if ysm is None or not float(ysm).is_integer() or ysm < 1 or ysm > 12:
        out.append("Choose a valid leave-year start month.")
    roles = rules.get("approvalRoles") or []
    for r in roles:
        if r in NOT_YET_ROLES:
            out.append(NOT_YET_ROLES[r])
    if not roles or len(roles) > 2 or any(r not in ROLE_NAMES.values() for r in roles) or len(set(roles)) != len(roles):
        out.append("Select one or two distinct approval roles (head, HR).")
    days = rules.get("weeklyOffDays")
    if not isinstance(days, list) or not all(isinstance(d, int) and not isinstance(d, bool) and 0 <= d <= 6 for d in days):
        out.append("Choose valid weekly off days.")
    for key, (model_name, label) in SCOPE_LISTS.items():
        vals = rules.get(key)
        if not isinstance(vals, list) or not all(isinstance(v, str) and v.strip() for v in vals):
            out.append(f"{key} must be a list of {label} codes.")
            continue
        want = [v for v in vals if not (key == "employmentTypes" and v == UNSPECIFIED)]
        missing = sorted({v.upper() for v in want} - {c.upper() for c in _codes_saved(ctx, model_name, want)})
        if missing:
            out.append(f"Unknown {label} code(s): {', '.join(missing)}. Use the codes saved in Company Setup.")
    types = rules.get("types")
    if not isinstance(types, list) or not types:
        out.append("Add at least one leave type.")
        types = []
    seen: set[str] = set()
    for t in types:
        if not isinstance(t, dict):
            out.append("Each leave type must be an object.")
            continue
        label = str(t.get("name") or "").strip() or "Leave type"
        code = str(t.get("code") or "")
        if not str(t.get("name") or "").strip() or not re.fullmatch(r"[A-Z][A-Z0-9_-]{0,11}", code) or code in seen:
            out.append("Each leave type needs a name and a unique 1–12 character code.")
        seen.add(code)
        if t.get("sharedQuotaWith"):
            owner = next((x for x in types if isinstance(x, dict) and x.get("code") == t["sharedQuotaWith"]), None)
            if not t.get("paid") or not owner or not owner.get("paid") or owner is t or owner.get("sharedQuotaWith"):
                out.append(f"{label}: select a paid leave type with its own quota.")
        thr = _num(t.get("reasonAboveDays", 0))
        if t.get("requireReason") and (thr is None or thr < 0 or thr > 366 or not _half(thr)):
            out.append(f"{label}: enter a reason threshold from 0 to 366 in half-day increments.")
        nums = {k: _num(t.get(k)) for k in NUMBERS}
        for k, v in nums.items():
            if v is None or v < 0:
                out.append(f"{label}: {k} must be a non-negative number.")
        if any(v is None for v in nums.values()):
            continue
        if nums["annualDays"] > 366 or nums["maxDays"] > 366 or nums["minDays"] < 0.5 or nums["maxDays"] < nums["minDays"]:
            out.append(f"{label}: use a minimum of at least 0.5 days and a maximum up to 366 days.")
        if not float(nums["noticeDays"]).is_integer():
            out.append(f"{label}: advance notice must use whole days.")
        if not (_half(nums["minDays"]) and _half(nums["maxDays"]) and _half(nums["annualDays"])):
            out.append(f"{label}: day amounts must use half-day increments.")
        if t.get("allocation") not in ("upfront", "monthly"):
            out.append(f"{label}: choose upfront or monthly allocation.")
        if t.get("creditTiming") not in ("month-start", "month-end"):
            out.append(f"{label}: choose a credit timing.")
        if t.get("carryForward") and (nums["carryCap"] > 366 or nums["carryExpiryMonths"] < 1 or nums["carryExpiryMonths"] > 12):
            out.append(f"{label}: set carry expiry to 1–12 months and a cap up to 366 days.")
    return list(dict.fromkeys(out))


def _rules_from(draft: dict[str, Any]) -> dict[str, Any]:
    """The policy's rules as saved: defaults for missing keys, roles in server names, numbers as numbers, combo leaves
    copying the quota fields of the type that owns the quota (as savePolicy does)."""
    rules = {k: draft.get(k, v) for k, v in RULE_DEFAULTS.items()}
    rules["approvalRoles"] = [ROLE_NAMES.get(str(r).lower(), str(r).lower()) for r in (rules["approvalRoles"] or [])]
    for k in ("companies", "outlets", "departments", "designations"):
        if isinstance(rules[k], list):
            rules[k] = [str(v).strip().upper() for v in rules[k]]
    if isinstance(rules["employmentTypes"], list):
        rules["employmentTypes"] = [UNSPECIFIED if str(v).strip() == UNSPECIFIED else str(v).strip().upper() for v in rules["employmentTypes"]]
    for k in ("minServiceDays", "yearStartMonth"):
        n = _num(rules[k])
        rules[k] = int(n) if n is not None and float(n).is_integer() else rules[k]
    types = []
    for t in rules["types"] if isinstance(rules["types"], list) else []:
        if not isinstance(t, dict):
            types.append(t)
            continue
        t = {k: t.get(k, v) for k, v in TYPE_DEFAULTS.items()}
        for k in NUMBERS:
            n = _num(t[k])
            t[k] = (int(n) if float(n).is_integer() else n) if n is not None else t[k]
        types.append(t)
    for t in types:
        if isinstance(t, dict) and t.get("sharedQuotaWith"):
            owner = next((x for x in types if isinstance(x, dict) and x.get("code") == t["sharedQuotaWith"]), None)
            if owner:
                for k in SHARED_FROM_OWNER:
                    t[k] = owner[k]
    rules["types"] = types
    return rules


# ---------------------------------------------------------------- reading
def out(row: P) -> dict[str, Any]:
    return {"id": row.id, "policyId": row.policy_id, "version": row.version, "code": row.code, "name": row.name,
            "description": row.description or "", "effectiveFrom": row.effective_from.isoformat(), "status": row.status,
            "approvalStatus": row.approval_status, "reason": row.reason or "", **(row.rules or {}),
            "editVersion": row.edit_version, "createdBy": row.created_by, "createdAt": row.created_at.isoformat(),
            "editedBy": row.edited_by, "editedAt": row.edited_at.isoformat(), "approvedBy": row.approved_by,
            "approvedAt": row.approved_at.isoformat() if row.approved_at else None}


def _sees_drafts(ctx: Ctx) -> bool:
    return bool(access.grant(ctx, RES, "create") or access.grant(ctx, RES, "approve"))


def list_policies(ctx: Ctx) -> list[dict[str, Any]]:
    access.require(ctx, RES, "view")
    q = select(P).where(P.client_id == ctx.client_id)
    if not _sees_drafts(ctx):
        q = q.where(P.approval_status == "Approved")
    return [out(r) for r in ctx.db.scalars(q.order_by(P.policy_id, P.version))]


def _latest_approved(ctx: Ctx, policy_id: int) -> P | None:
    return ctx.db.scalar(select(P).where(P.client_id == ctx.client_id, P.policy_id == policy_id, P.approval_status == "Approved")
                         .order_by(P.version.desc()).limit(1))


# ---------------------------------------------------------------- saving a draft (savePolicy)
def save_draft(ctx: Ctx, draft: dict[str, Any]) -> dict[str, Any]:
    policy_id = draft.get("policyId")
    if policy_id is None:
        access.require(ctx, RES, "create")
    else:
        access.require(ctx, RES, "change")
        if not isinstance(policy_id, int) or not ctx.db.scalar(select(P.id).where(P.client_id == ctx.client_id, P.policy_id == policy_id).limit(1)):
            raise HTTPException(404, "Leave policy not found.")
    editing = None
    if policy_id is not None:
        editing = ctx.db.scalar(select(P).where(P.client_id == ctx.client_id, P.policy_id == policy_id, P.approval_status == "Draft")
                                .with_for_update())
    if editing is not None:
        if draft.get("id") != editing.id:
            raise HTTPException(409, "This policy already has a draft. Open the existing draft to edit it.")
        if draft.get("editVersion") != editing.edit_version:
            raise HTTPException(409, "Someone else changed this draft since you opened it. Reload it, then save again.")
    elif draft.get("id") is not None:
        raise HTTPException(409, "This draft has already been approved and cannot change. Edit the policy to make a new version.")
    previous = _latest_approved(ctx, policy_id) if policy_id is not None else None
    rules = _rules_from(draft)
    problems = issues(ctx, draft, rules, previous, policy_id)
    if problems:
        raise HTTPException(422, {"message": problems[0], "issues": problems})
    now = _now()
    values = {"code": draft["code"], "name": str(draft["name"]).strip(), "description": str(draft.get("description") or "").strip() or None,
              "effective_from": _day(draft["effectiveFrom"]), "status": draft["status"], "rules": rules,
              "reason": str(draft.get("reason") or "").strip() or None}
    if editing is not None:
        before = out(editing)
        for k, v in values.items():
            setattr(editing, k, v)
        editing.edit_version += 1
        editing.edited_by, editing.edited_at = ctx.actor, now
        ctx.db.flush()
        record(ctx, "change", RES, editing.id, before, out(editing), values["reason"] or "Leave policy draft edited")
        return out(editing)
    if policy_id is None:
        policy_id = (ctx.db.scalar(select(func.max(P.policy_id)).where(P.client_id == ctx.client_id)) or 0) + 1
    version = (ctx.db.scalar(select(func.max(P.version)).where(P.client_id == ctx.client_id, P.policy_id == policy_id)) or 0) + 1
    row = P(client_id=ctx.client_id, policy_id=policy_id, version=version, approval_status="Draft", edit_version=1,
            created_by=ctx.actor, created_at=now, edited_by=ctx.actor, edited_at=now, **values)
    ctx.db.add(row)
    try:
        ctx.db.flush()
    except IntegrityError as e:  # two people saving the first draft of the same policy at once
        raise HTTPException(409, "Someone else saved this policy at the same moment. Reload, then save again.") from e
    record(ctx, "create", RES, row.id, None, out(row), values["reason"] or "Leave policy draft saved")
    return out(row)


# ---------------------------------------------------------------- approving (approvePolicy)
def approve(ctx: Ctx, version_id: int) -> dict[str, Any]:
    access.require(ctx, RES, "approve")
    row = ctx.db.scalar(select(P).where(P.client_id == ctx.client_id, P.id == version_id).with_for_update())
    if row is None:
        raise HTTPException(404, "Leave policy not found.")
    if row.approval_status != "Draft":
        raise HTTPException(409, "This version is already approved and cannot change.")
    if row.edited_by == ctx.actor:
        raise HTTPException(403, "No one approves their own request. Another Master admin must approve a draft you edited.")
    row.approval_status, row.approved_by, row.approved_at = "Approved", ctx.actor, _now()
    ctx.db.flush()
    record(ctx, "approve", RES, row.id, {"approvalStatus": "Draft"}, {"approvalStatus": "Approved", "version": row.version},
           "Leave policy approved", approved_by=ctx.actor)
    return out(row)


# ---------------------------------------------------------------- who a policy applies to (applicable, policiesAt)
def person_facts(ctx: Ctx, person_rid: int, on: date) -> dict[str, Any] | None:
    """The codes a policy is matched on, from the person's job on that day (primary first), and the joining date:
    the earliest start of any of their jobs (a transfer adds a newer version, so the current start is not the joining)."""
    ea = m.EmploymentAssignment
    job = ctx.db.scalar(select(ea).where(ea.client_id == ctx.client_id, ea.person_rid == person_rid, current(ea, on), ea.is_active.is_(True))
                        .order_by(ea.is_primary.desc().nulls_last(), ea.rid).limit(1))
    if job is None:
        return None
    joined = ctx.db.scalar(select(func.min(ea.valid_from)).where(ea.client_id == ctx.client_id, ea.person_rid == person_rid))

    def code(model_name: str, rid: int | None) -> str | None:
        if rid is None:
            return None
        model = getattr(m, model_name)
        row = ctx.db.scalar(select(model).where(model.client_id == ctx.client_id, model.rid == rid, current(model, on)).limit(1))
        row = row or ctx.db.scalar(select(model).where(model.client_id == ctx.client_id, model.rid == rid).order_by(model.valid_from.desc()).limit(1))
        return row.code.upper() if row is not None and row.code else None

    et = None
    if job.employment_type_rid is not None:
        et = ctx.db.scalar(select(m.EmploymentType).where(m.EmploymentType.client_id == ctx.client_id, m.EmploymentType.rid == job.employment_type_rid)
                           .order_by(m.EmploymentType.valid_from.desc()).limit(1))
    return {"person_rid": person_rid, "company": code("LegalEntity", job.legal_entity_rid), "outlet": code("Outlet", job.outlet_rid),
            "department": code("Department", job.department_rid), "designation": code("Designation", job.designation_rid),
            "employmentType": et.code.upper() if et is not None and et.code else UNSPECIFIED,
            "probation": et is not None and ((et.code or "").upper() in ("PROB", "PROBATION") or (et.name or "").strip().lower() == "probation"),
            "joined": joined}


def applicable(rules: dict[str, Any], f: dict[str, Any]) -> bool:
    def inside(key: str, val: Any) -> bool:
        vals = rules.get(key) or []
        return not vals or val in vals
    return (inside("companies", f["company"]) and inside("outlets", f["outlet"]) and inside("departments", f["department"])
            and inside("designations", f["designation"]) and inside("employmentTypes", f["employmentType"])
            and (rules.get("probationEligible", True) or not f["probation"]))


def policies_at(ctx: Ctx, on: date) -> list[P]:
    """For each policy, its latest approved version in force on that day; only Active ones."""
    latest: dict[int, P] = {}
    for p in ctx.db.scalars(select(P).where(P.client_id == ctx.client_id, P.approval_status == "Approved", P.effective_from <= on)):
        old = latest.get(p.policy_id)
        if old is None or (p.effective_from, p.version) > (old.effective_from, old.version):
            latest[p.policy_id] = p
    return [p for p in latest.values() if p.status == "Active"]


def _current_choice(ctx: Ctx, person_rid: int) -> A | None:
    return ctx.db.scalar(select(A).where(A.client_id == ctx.client_id, A.person_rid == person_rid, A.ended_at.is_(None))
                         .order_by(A.id.desc()).limit(1))


def policy_for(ctx: Ctx, person_rid: int, on: date) -> dict[str, Any]:
    """The policies that fit the person on that day, and the one that applies: the only match, or HR's choice.
    PEAKHRMS-253 refuses a leave request while `policy` is None and there is more than one match."""
    f = person_facts(ctx, person_rid, on)
    if f is None:
        return {"matches": [], "policy": None, "problem": "This person has no active job on that day."}
    matches = []
    for p in policies_at(ctx, on):
        if not applicable(p.rules or {}, f):
            continue
        msd = int((p.rules or {}).get("minServiceDays") or 0)
        if f["joined"] is None:
            if msd:
                continue
        elif (on - f["joined"]).days < msd:
            continue
        matches.append(p)
    choice = _current_choice(ctx, person_rid)
    chosen = matches[0] if len(matches) == 1 else next((p for p in matches if choice and p.policy_id == choice.policy_id), None)
    problem = None
    if not matches:
        problem = "No approved leave policy applies to this person on that day."
    elif chosen is None:
        problem = "More than one leave policy applies to this person. HR must choose one before leave can be applied."
    return {"matches": [out(p) for p in matches], "policy": out(chosen) if chosen else None, "problem": problem}


def _check_person_scope(ctx: Ctx, mode: str, person_rid: int) -> None:
    sc = access.resolve_scope(ctx, mode)
    if sc.mode == "all":
        return
    if sc.mode == "scoped":
        if sc.entities is None and sc.locations is None and sc.departments is None:
            return
        ea = m.EmploymentAssignment
        ok = ctx.db.scalar(select(ea.rid).where(ea.rid.in_(_assignments_in_scope(ctx, sc)), ea.person_rid == person_rid).limit(1))
    else:
        ok = person_rid in (sc.persons or set())
    if not ok:
        raise HTTPException(403, "This person is outside your scope.")


def policy_for_person(ctx: Ctx, person_rid: int, on: date | None) -> dict[str, Any]:
    mode = access.require(ctx, RES_ASSIGN, "view")
    _check_person_scope(ctx, mode, person_rid)
    return policy_for(ctx, person_rid, on or ctx.today)


# ---------------------------------------------------------------- HR's choice (assignEmployeePolicy)
def assign(ctx: Ctx, body: dict[str, Any]) -> dict[str, Any]:
    mode = access.require(ctx, RES_ASSIGN, "create")
    person_rid, policy_id = body.get("personRid"), body.get("policyId")
    if not isinstance(person_rid, int) or not isinstance(policy_id, int):
        raise HTTPException(422, "Send personRid and policyId (numbers).")
    _check_person_scope(ctx, mode, person_rid)
    on = _day(body.get("date")) or ctx.today
    fit = policy_for(ctx, person_rid, on)
    ids = [p["policyId"] for p in fit["matches"]]
    if len(ids) < 2 or policy_id not in ids:
        raise HTTPException(422, "Choose a policy that currently overlaps for this employee.")
    old = _current_choice(ctx, person_rid)
    now = _now()
    if old is not None:
        if old.policy_id == policy_id:
            return _assignment_out(old)
        old.ended_by, old.ended_at = ctx.actor, now
    row = A(client_id=ctx.client_id, person_rid=person_rid, policy_id=policy_id, assigned_by=ctx.actor, assigned_at=now,
            reason=str(body.get("reason") or "").strip() or None)
    ctx.db.add(row)
    ctx.db.flush()
    record(ctx, "change" if old else "create", RES_ASSIGN, person_rid, {"policyId": old.policy_id} if old else None,
           {"policyId": policy_id}, row.reason or "Leave policy chosen for an employee")
    return _assignment_out(row)


def _assignment_out(a: A) -> dict[str, Any]:
    return {"id": a.id, "personRid": a.person_rid, "policyId": a.policy_id, "assignedBy": a.assigned_by, "assignedAt": a.assigned_at.isoformat(),
            "reason": a.reason or "", "endedBy": a.ended_by, "endedAt": a.ended_at.isoformat() if a.ended_at else None}


def list_assignments(ctx: Ctx, person_rid: int | None = None, history: bool = False) -> list[dict[str, Any]]:
    mode = access.require(ctx, RES_ASSIGN, "view")
    q = select(A).where(A.client_id == ctx.client_id)
    if not history:
        q = q.where(A.ended_at.is_(None))
    if person_rid is not None:
        _check_person_scope(ctx, mode, person_rid)
        q = q.where(A.person_rid == person_rid)
    rows = list(ctx.db.scalars(q.order_by(A.id)))
    if person_rid is None and mode != "all":
        kept = []
        for r in rows:
            try:
                _check_person_scope(ctx, mode, r.person_rid)
                kept.append(r)
            except HTTPException:
                pass
        rows = kept
    return [_assignment_out(r) for r in rows]
