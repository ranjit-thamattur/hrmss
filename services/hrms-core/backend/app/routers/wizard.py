"""Company setup wizard: one final submit for the whole wizard (the screens keep each step's input until the last step).

  POST /api/setup/wizard/submit?dry_run=true    check the whole wizard JSON; nothing is saved
  POST /api/setup/wizard/submit?dry_run=false   save it in one transaction (all or nothing); 422 with the problems if any

Body: the wizard's JSON (format peak-hrms.setup-preview, schemaVersion 1), the same file the console exports.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body
from fastapi.responses import JSONResponse

from ..core.audit import jsonable
from ..deps import C
from ..services import setup_load, setup_submit

router = APIRouter(tags=["10 Review and go live"])

EXAMPLE = {
    "format": "peak-hrms.setup-preview", "schemaVersion": 1,
    "group": {"name": "Demo Group", "code": "DG", "appName": "Demo People", "accent": "#5148e5", "welcome": "Welcome"},
    "companySetup": {
        "effectiveFrom": "2026-04-01",
        "entities": [{"id": "dh", "code": "DH", "name": "Demo Hotels Pvt Ltd", "short": "Demo Hotels", "state": "Tamil Nadu", "constitution": "PVT_LTD"}],
        "outlets": [{"id": "dhc", "entity": "dh", "code": "DH-CHN", "name": "Demo Hotel Chennai", "category": "Hotel", "city": "Chennai",
                     "pincode": "600001", "inside": "—"}],
        "departments": [{"code": "FO", "name": "Front Office", "entities": ["DH"]}],
        "designations": [{"code": "FOE", "name": "Front Office Executive", "department": "Front Office"}],
        "grades": [{"code": "G1", "name": "Staff", "level": 1}],
        "employmentTypes": ["Permanent"],
        "numbering": {"mode": "entity", "series": [{"entity": "dh", "prefix": "DH-", "digits": 4, "next": 1}]},
        "shifts": [{"code": "GEN", "name": "General", "start": "09:00", "end": "18:00", "break": "30 min"}],
        "weeklyOffs": [{"code": "SUN", "name": "Every Sunday", "days": ["sunday"]}],
    },
}


@router.get("/api/setup/wizard", summary="Load the saved setup in the wizard's own shape (empty lists when nothing is saved yet)")
def load(ctx: C) -> Any:
    return jsonable(setup_load.load(ctx))


@router.post("/api/setup/wizard/submit", summary="Final step of the wizard: check (dry_run) or save the whole setup in one go")
def submit(ctx: C, dry_run: bool = True, doc: dict[str, Any] = Body(..., examples=[EXAMPLE])) -> Any:
    out = jsonable(setup_submit.submit(ctx, doc, dry_run))
    if out["errors"] and not dry_run:
        return JSONResponse(status_code=422, content=out)
    return out
