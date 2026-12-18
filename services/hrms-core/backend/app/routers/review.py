"""Step 10 - Review and go live.

  GET  /api/setup/review                 structure tree + checklist + blockers/warnings, computed now (as_of optional)
  POST /api/setup/review/runs            save a review run (kept as it was; re-run = new run)
  GET  /api/setup/review/runs            saved runs, newest first
  GET  /api/setup/review/runs/{id}       one run with its issues
  GET  /api/setup/go-live                the go-live decision, if any
  POST /api/setup/go-live                set the go-live date (refused while blockers remain)
  POST /api/setup/go-live/cancel         cancel it, with a reason (audited)
"""
from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from .. import models as m
from ..core import access
from ..core.audit import jsonable
from ..deps import C
from ..services import setup_review as sr

router = APIRouter(tags=["10 Review and go live"])


class GoLiveIn(BaseModel):
    go_live_date: date
    note: Optional[str] = Field(None, max_length=500)


class CancelIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


@router.get("/api/setup/review", summary="Structure, checklist and blockers, computed from the stored data")
def review(ctx: C, as_of: Optional[date] = None) -> dict:
    return jsonable(sr.review(ctx, as_of))


@router.post("/api/setup/review/runs", status_code=201, summary="Save a review run")
def save_run(ctx: C) -> dict:
    run = sr.save_run(ctx)
    out = sr.run_out(ctx, run)
    ctx.db.commit()
    return jsonable(out)


@router.get("/api/setup/review/runs", summary="Saved review runs, newest first")
def runs(ctx: C) -> list:
    access.require(ctx, "setup", "view")
    r = m.SetupReviewRun
    return jsonable([{"id": x.id, "run_no": x.run_no, "started_by": x.started_by, "started_at": x.started_at, "overall_status": x.overall_status,
                      "blockers": x.blockers, "warnings": x.warnings}
                     for x in ctx.db.scalars(select(r).where(r.client_id == ctx.client_id).order_by(r.run_no.desc()).limit(100))])


@router.get("/api/setup/review/runs/{run_id}", summary="One saved run with its issues")
def run(run_id: int, ctx: C) -> dict:
    access.require(ctx, "setup", "view")
    x = ctx.db.scalar(select(m.SetupReviewRun).where(m.SetupReviewRun.id == run_id, m.SetupReviewRun.client_id == ctx.client_id))
    if x is None:
        raise HTTPException(404, "Review run not found.")
    return jsonable(sr.run_out(ctx, x))


@router.get("/api/setup/go-live", summary="The go-live decision, if any")
def get_go_live(ctx: C) -> dict:
    access.require(ctx, "setup", "view")
    return jsonable({"go_live": sr.go_live_out(sr.current_go_live(ctx))})


@router.post("/api/setup/go-live", status_code=201, summary="Go live from a date (a fresh review must have no blockers)")
def go_live(body: GoLiveIn, ctx: C) -> dict:
    out = sr.go_live(ctx, body.go_live_date, body.note)
    ctx.db.commit()
    return jsonable(out)


@router.post("/api/setup/go-live/cancel", summary="Cancel the go-live decision (reason required, audited)")
def cancel(body: CancelIn, ctx: C) -> dict:
    out = sr.cancel_go_live(ctx, body.reason)
    ctx.db.commit()
    return jsonable(out)
