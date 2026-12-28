"""Leave on the server. PEAKHRMS-254: leave policies (draft -> approve -> versions) and HR's choice of policy.

  GET  /api/leave/policies                          every version; drafts only for HR and Master admin
  POST /api/leave/policies/draft                    HR: a new policy, an edit of its draft, or the next version
  POST /api/leave/policies/{id}/approve             Master admin who did not edit it: approve a draft version
  GET  /api/leave/policies/for-person/{person_rid}  the policies that fit a person on a day, and the one that applies
  GET  /api/leave/policy-assignments                HR's current choices (?person_rid=, ?history=true)
  POST /api/leave/policy-assignments                HR: choose the policy when two fit the same person

The service holds the rules; this router only commits.
"""
from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Body

from ..core.audit import jsonable
from ..deps import C
from ..services import leave_policies as lp

router = APIRouter(prefix="/api/leave", tags=["Leave"])

DRAFT_EXAMPLE = {
    "name": "Hotel staff leave", "code": "HOTEL", "description": "", "effectiveFrom": "2027-04-01", "status": "Active", "reason": "",
    "companies": ["DH"], "outlets": [], "departments": [], "designations": ["FOE"], "employmentTypes": ["PERM"],
    "minServiceDays": 0, "probationEligible": True, "yearStartMonth": 4, "weeklyOffDays": [0],
    "countHolidays": False, "countWeeklyOffs": False, "sandwich": False, "approvalRoles": ["hod", "hr"],
    "types": [{"code": "CL", "name": "Casual leave", "paid": True, "annualDays": 12, "allocation": "monthly", "creditTiming": "month-start",
               "prorate": True, "halfDay": True, "minDays": 0.5, "maxDays": 3, "noticeDays": 1, "requireReason": True, "reasonAboveDays": 2,
               "sharedQuotaWith": "", "documentAfterDays": 0, "allowNegative": False, "negativeLimit": 0, "carryForward": True,
               "carryCap": 6, "carryExpiryMonths": 3}],
}


@router.get("/policies", summary="Leave policies and their versions (drafts only for HR and Master admin)")
def policies(ctx: C) -> Any:
    return jsonable(lp.list_policies(ctx))


@router.post("/policies/draft", summary="HR: save a policy draft (new policy, edit of its draft, or the next version)")
def save_draft(ctx: C, draft: dict[str, Any] = Body(..., examples=[DRAFT_EXAMPLE])) -> Any:
    out = lp.save_draft(ctx, draft)
    ctx.db.commit()
    return jsonable(out)


@router.post("/policies/{version_id}/approve", summary="Master admin: approve a draft (not one you edited)")
def approve(ctx: C, version_id: int) -> Any:
    out = lp.approve(ctx, version_id)
    ctx.db.commit()
    return jsonable(out)


@router.get("/policies/for-person/{person_rid}", summary="The policies that fit a person on a day, and the one that applies")
def for_person(ctx: C, person_rid: int, on: date | None = None) -> Any:
    return jsonable(lp.policy_for_person(ctx, person_rid, on))


@router.get("/policy-assignments", summary="HR's choices of policy (current ones; ?history=true for all)")
def assignments(ctx: C, person_rid: int | None = None, history: bool = False) -> Any:
    return jsonable(lp.list_assignments(ctx, person_rid, history))


@router.post("/policy-assignments", summary="HR: choose the policy when two fit the same person")
def assign(ctx: C, body: dict[str, Any] = Body(..., examples=[{"personRid": 1, "policyId": 2, "reason": "Works mainly at the hotel"}])) -> Any:
    out = lp.assign(ctx, body)
    ctx.db.commit()
    return jsonable(out)
