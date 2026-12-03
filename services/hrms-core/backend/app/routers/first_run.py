"""First-run setup (wireframe step 0, data model v1.2 "0 First-run setup"). Shown only while the client has no master admin.

  GET  /api/first-run            {needed}: is first-run still open? (nothing else is shown before the token)
  POST /api/first-run/verify     setup token -> the deployment details read from client.yaml, the app and masters pack versions
  POST /api/first-run/admin      setup token + confirmation + name/email/mobile -> the first master admin (temporary password)

The one-time token comes from the client's Secrets Manager (SETUP_TOKEN, injected by infrastructure). It stops working as soon
as a master admin exists. Wrong tokens are counted; after 10 in 15 minutes the endpoints refuse for 15 minutes.
Without browser access: python -m app.admin create-admin EMAIL "Name".
"""
from __future__ import annotations

import hmac
import time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import get_settings
from ..core.audit import record
from ..core.context import system_ctx
from ..core.masters import pack_info
from ..db import get_db
from ..services import users

router = APIRouter(prefix="/api/first-run", tags=["00 First-run setup"])
DB = Annotated[Session, Depends(get_db)]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
_FAILS: list[float] = []
WINDOW, LIMIT = 15 * 60, 10


class TokenIn(BaseModel):
    token: str = Field(..., min_length=1, max_length=500)


class AdminIn(TokenIn):
    details_confirmed: bool = Field(..., description="'These details are correct' ticked on screen 2")
    full_name: str = Field(..., min_length=2, max_length=200)
    email: str = Field(..., max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    mobile: str = Field(..., pattern=r"^\+?[0-9][0-9 ]{6,19}$")


def _client(db: Session) -> m.Client:
    code = str((get_settings().client.get("client") or {}).get("code", "")).upper()
    c = db.scalar(select(m.Client).where(m.Client.code == code))
    if c is None:
        raise HTTPException(503, "The client is not set up in this database yet; the API is still starting.")
    return c


def _needed(db: Session, client: m.Client) -> bool:
    for u in db.scalars(select(m.AppUser).where(m.AppUser.client_id == client.id, m.AppUser.is_active.is_(True))):
        if "master_admin" in (u.roles or []):
            return False
    return True


def _check_token(token: str) -> None:
    now = time.monotonic()
    _FAILS[:] = [t for t in _FAILS if now - t < WINDOW]
    if len(_FAILS) >= LIMIT:
        raise HTTPException(429, "Too many wrong setup tokens. Wait 15 minutes, then try again.")
    expected = get_settings().setup_token
    if not expected:
        raise HTTPException(403, "First-run from the browser is switched off (no setup token on this deployment). "
                                 "Ask your infrastructure team to run: python -m app.admin create-admin EMAIL \"Name\".")
    if not hmac.compare_digest(token.strip().encode(), expected.strip().encode()):
        _FAILS.append(now)
        raise HTTPException(403, "That setup token is not correct.")


def _details(db: Session, client: m.Client) -> dict[str, Any]:
    s = get_settings()
    conf = s.client
    pack = pack_info(db)
    mi = m.MasterItem
    rows = db.execute(select(mi.master_type, mi.code).where(mi.client_id == client.id, mi.is_active.is_(True), mi.source == "platform")).all()
    contents: dict[str, int] = {}
    for t, _ in rows:
        contents[t] = contents.get(t, 0) + 1
    states = db.scalar(select(m.State.rid).where(m.State.client_id == client.id, m.State.gst_code.isnot(None)).limit(1))
    return {
        "tenant_code": client.code, "tenant_name": client.name, "industry": (client.settings or {}).get("industry"),
        "country": client.country, "currency": client.default_currency,
        "financial_year_starts": MONTHS[(client.fy_start_month or 4) - 1], "time_zone": (client.settings or {}).get("time_zone"),
        "domain": client.domain or conf.get("domain"), "app_version": s.version, "environment": s.environment,
        "masters_pack": {"version": pack.get("version"), "loaded_at": pack.get("loaded_at"),
                         "contents": {"states_and_gst_codes": bool(states), **contents}},
    }


@router.get("", summary="Is first-run still open? (true until a master admin exists)")
def status(db: DB) -> dict:
    return {"needed": _needed(db, _client(db))}


@router.post("/verify", summary="Check the one-time setup token; returns the deployment details to confirm")
def verify(body: TokenIn, db: DB) -> dict:
    client = _client(db)
    if not _needed(db, client):
        raise HTTPException(409, "This HRMS is already set up. Sign in instead.")
    _check_token(body.token)
    return {"token_valid": True, "deployment": _details(db, client)}


@router.post("/admin", status_code=201, summary="Create the first master admin (then the token stops working)")
def create_admin(body: AdminIn, db: DB) -> dict:
    client = _client(db)
    if not _needed(db, client):
        raise HTTPException(409, "This HRMS is already set up. Sign in instead.")
    _check_token(body.token)
    if not body.details_confirmed:
        raise HTTPException(422, "Confirm the deployment details first. If anything is wrong, stop and ask your vendor to correct client.yaml.")
    ctx = system_ctx(db, client.id, "first-run")
    u, pw = users.create_user(ctx, str(body.email), body.full_name, ["master_admin"], None, {})
    u.phone = body.mobile.strip()
    record(ctx, "first_run_admin", "users", u.id, None, {"email": u.email, "roles": ["master_admin"]}, "First-run setup")
    db.commit()
    return {"user_id": u.id, "email": u.email, "roles": u.roles, "temporary_password": pw,
            "next": "Sign in with this temporary password, set your own, then open Company setup (step 1: legal entities).",
            "note": "Shown once. The setup token no longer works."}
