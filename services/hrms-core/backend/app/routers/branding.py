"""Client branding (agreed 30-Nov): display name, logo, colours and theme, set from the admin panel.

  GET  /api/branding                public - the sign-in page needs it before anyone signs in
  GET  /api/branding/logo           public - the logo image
  PUT  /api/setup/branding          set name / colours / theme / tagline       (setup:change - master admin by default)
  POST /api/setup/branding/logo     upload the logo (PNG, JPEG or WebP, max 1 MB)

Stored in app_settings (one database per client), every change audited.
"""
from __future__ import annotations

import json
from typing import Annotated, Any, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import models as m
from ..core import access, storage
from ..core.audit import record
from ..db import get_db
from ..deps import C

router = APIRouter(tags=["00 Branding"])
DB = Annotated[Session, Depends(get_db)]
KEY = "branding"
COLOUR = r"^#[0-9A-Fa-f]{6}$"
LOGO_TYPES = {"image/png": b"\x89PNG", "image/jpeg": b"\xff\xd8\xff", "image/webp": b"RIFF"}
MAX_LOGO = 1024 * 1024


class BrandingIn(BaseModel):
    display_name: Optional[str] = Field(None, max_length=100)
    tagline: Optional[str] = Field(None, max_length=200)
    primary_colour: Optional[str] = Field(None, pattern=COLOUR)
    accent_colour: Optional[str] = Field(None, pattern=COLOUR)
    theme: Optional[str] = Field(None, pattern=r"^(light|dark|system)$")


def _get(db: Session) -> dict[str, Any]:
    row = db.get(m.AppSetting, KEY)
    return json.loads(row.value) if row else {}


def _put(db: Session, value: dict[str, Any]) -> None:
    row = db.get(m.AppSetting, KEY)
    if row is None:
        db.add(m.AppSetting(key=KEY, value=json.dumps(value)))
    else:
        row.value = json.dumps(value)


def _public(db: Session) -> dict[str, Any]:
    from ..config import get_settings

    b = _get(db)
    client = (get_settings().client.get("client") or {})
    return {"display_name": b.get("display_name") or client.get("name"), "tagline": b.get("tagline"),
            "primary_colour": b.get("primary_colour") or "#0F766E", "accent_colour": b.get("accent_colour") or "#F59E0B",
            "theme": b.get("theme") or "light", "logo_url": "/api/branding/logo" if b.get("logo_key") else None,
            "updated_at": b.get("updated_at")}


@router.get("/api/branding", summary="Branding for the sign-in page and the app (public)")
def get_branding(db: DB) -> dict:
    return _public(db)


@router.get("/api/branding/logo", summary="The client's logo (public)")
def logo(db: DB) -> Response:
    b = _get(db)
    if not b.get("logo_key"):
        raise HTTPException(404, "No logo uploaded.")
    return Response(storage.read(b["logo_key"]), media_type=b.get("logo_type") or "image/png",
                    headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"})


@router.put("/api/setup/branding", summary="Set display name, colours, theme and tagline")
def put_branding(body: BrandingIn, ctx: C) -> dict:
    from datetime import datetime, timezone

    access.require(ctx, "setup", "change")
    before = _get(ctx.db)
    after = {**before, **body.model_dump(exclude_unset=True), "updated_at": datetime.now(timezone.utc).isoformat()}
    _put(ctx.db, after)
    record(ctx, "change", "branding", None, {k: before.get(k) for k in body.model_dump(exclude_unset=True)}, body.model_dump(exclude_unset=True))
    ctx.db.commit()
    return _public(ctx.db)


@router.post("/api/setup/branding/logo", summary="Upload the logo (PNG, JPEG or WebP, max 1 MB)")
async def upload_logo(ctx: C, file: UploadFile = File(...)) -> dict:
    from datetime import datetime, timezone

    access.require(ctx, "setup", "change")
    data = await file.read()
    ctype = (file.content_type or "").lower()
    if ctype not in LOGO_TYPES or not data.startswith(LOGO_TYPES[ctype]):
        raise HTTPException(422, "The logo must be a PNG, JPEG or WebP image (SVG is not accepted).")
    if len(data) > MAX_LOGO:
        raise HTTPException(413, "The logo is larger than 1 MB.")
    key = storage.save(ctx.client_id, file.filename or "logo", data, ctype)
    b = _get(ctx.db)
    _put(ctx.db, {**b, "logo_key": key, "logo_type": ctype, "updated_at": datetime.now(timezone.utc).isoformat()})
    record(ctx, "change", "branding", None, {"logo": bool(b.get("logo_key"))}, {"logo": file.filename})
    ctx.db.commit()
    return _public(ctx.db)
