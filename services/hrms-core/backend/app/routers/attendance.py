"""Attendance register on the server (PEAKHRMS-255).

  POST /api/attendance/import?dry_run=true    HR: check the rows read from the Excel file (nothing saved)
  POST /api/attendance/import?dry_run=false   HR: save new rows, and the changed rows HR ticked
  GET  /api/attendance?date=YYYY-MM-DD        the register for a date (or ?from=&to=; ?exceptions=true for HR review)
  GET  /api/attendance/imports/latest         the last upload: time, file name, who
  POST /api/attendance/{id}/correction        HR: correct one record, with a reason (the old values are kept)
  GET  /api/attendance/{id}/history           the values before each correction or replacement

The service holds the rules; this router only commits.
"""
from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Body, Query

from ..core.audit import jsonable
from ..deps import C
from ..services import attendance as att

router = APIRouter(prefix="/api/attendance", tags=["Attendance"])

IMPORT_EXAMPLE = {
    "fileName": "biometric-december.xlsx", "from": "2026-12-28", "to": "2026-12-28", "skipBlocked": False, "confirm": [],
    "rows": [{"rowNumber": 7, "employeeCode": "DCH-0001", "date": "2026-12-28", "status": "Present", "biometricCode": None,
              "checkIn": "2026-12-28T09:02", "checkOut": "2026-12-28T18:10", "remarks": ""},
             {"rowNumber": 8, "employeeCode": "DCF-0001", "date": "2026-12-28", "biometricCode": "X", "checkIn": "", "checkOut": "2026-12-28T04:37"}],
}


@router.post("/import", summary="HR: check (dry_run=true) or save (dry_run=false) attendance rows read from the Excel file")
def import_rows(ctx: C, dry_run: bool = Query(True), body: dict[str, Any] = Body(..., examples=[IMPORT_EXAMPLE])) -> Any:
    if dry_run:
        return jsonable({**att.check(ctx, body), "saved": False})
    out = att.save(ctx, body)
    ctx.db.commit()
    return jsonable(out)


@router.get("", summary="The attendance register for a date or a period, for the people in your scope")
def register(ctx: C, date_: date | None = Query(None, alias="date"), from_: date | None = Query(None, alias="from"),
             to: date | None = None, exceptions: bool = False) -> Any:
    return jsonable(att.register(ctx, date_, from_, to, exceptions))


@router.get("/imports/latest", summary="The last attendance upload (null before the first one)")
def latest(ctx: C) -> Any:
    return jsonable(att.latest_import(ctx))


@router.post("/{attendance_id}/correction", summary="HR: correct a record with a reason (send the editVersion you read)")
def correct(ctx: C, attendance_id: int, body: dict[str, Any] = Body(..., examples=[
        {"status": "Present", "checkIn": "2026-12-28T09:00", "checkOut": "2026-12-28T17:30", "remarks": "", "reason": "Punch missed at the gate",
         "editVersion": 1}])) -> Any:
    out = att.correct(ctx, attendance_id, body)
    ctx.db.commit()
    return jsonable(out)


@router.get("/{attendance_id}/history", summary="The values before each correction or confirmed replacement")
def history(ctx: C, attendance_id: int) -> Any:
    return jsonable(att.history(ctx, attendance_id))
