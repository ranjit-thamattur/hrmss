"""Masters pack (wireframe "Masters", data model v1.2 step 0A): reference lists bundled with each release and loaded at
every start-up. No screen is needed to load them.

- Platform rows are created or updated from the pack file (app/masters/pack_<country>.yaml).
- A client's own rows, and platform rows it has customised, are never overwritten.
- Customise = the client takes ownership of a platform row; reset = hand it back to the release.
- Role permissions for resources added in a release are topped up (rows the client already has are never touched).
"""
from __future__ import annotations

import json
from datetime import date, datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from . import engine
from .context import Ctx, current, system_ctx
from .defaults import INDIA_STATES, default_permissions
from .specs import SPECS

PACK_DIR = Path(__file__).resolve().parents[1] / "masters"
START = date(2000, 1, 1)  # platform rows apply from a fixed early date, like the states, so as_of reads of old dates see them
MI = SPECS["master-items"]
SETTING = "masters_pack"


@lru_cache
def load_pack(country: str) -> dict[str, Any] | None:
    path = PACK_DIR / f"pack_{country.lower()}.yaml"
    if not path.exists():
        return None
    pack = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if not pack.get("version"):
        raise ValueError(f"{path.name}: version is missing")
    return pack


def pack_states(country: str) -> list[tuple[str, str, str | None]]:
    """(code, name, gst_code) for a new client; falls back to the built-in list."""
    pack = load_pack(country)
    if pack and pack.get("states"):
        return [(str(c), str(n), str(g) if g is not None else None) for c, n, g in pack["states"]]
    return [(c, n, None) for c, n in INDIA_STATES] if country == "IN" else []


def _current_item(ctx: Ctx, master_type: str, code: str) -> m.MasterItem | None:
    mi = m.MasterItem
    return ctx.db.scalar(select(mi).where(mi.client_id == ctx.client_id, mi.master_type == master_type, mi.code == code,
                                          current(mi, ctx.today)).limit(1))


def sync(db: Session, client: m.Client) -> dict[str, Any]:
    """Create/update platform rows from the pack. Returns counts; records the pack version in app_settings."""
    pack = load_pack(client.country or "IN")
    out = {"version": None, "created": 0, "updated": 0, "kept_client_rows": 0}
    if pack is None:
        return out
    ctx = system_ctx(db, client.id, "masters-pack")
    version = str(pack["version"])
    out["version"] = version
    for master_type, items in (pack.get("items") or {}).items():
        for n, item in enumerate(items or []):
            code = str(item["code"]).strip().upper()
            want = {"label": item["label"], "attributes": item.get("attributes"), "sort_order": item.get("sort_order", n * 10)}
            row = _current_item(ctx, master_type, code)
            if row is None:
                engine.create(ctx, MI, {"master_type": master_type, "code": code, **want}, START, None, f"Masters pack {version}",
                              system_values={"source": "platform", "is_customised": False, "pack_version": version})
                out["created"] += 1
            elif row.source != "platform" or row.is_customised:
                out["kept_client_rows"] += 1
            elif any(getattr(row, k) != v for k, v in want.items()) or row.pack_version != version:
                engine._apply(ctx, MI, row.rid, {**want, "pack_version": version}, ctx.today, f"Masters pack {version}", "change")
                out["updated"] += 1
    # GST state codes for states that do not have one yet (states loaded before the pack carried them)
    st = m.State
    for code, name, gst in pack_states(client.country or "IN"):
        row = db.scalar(select(st).where(st.client_id == client.id, st.code == code, current(st, ctx.today)).limit(1))
        if row is None:
            engine.create(ctx, SPECS["states"], {"country": client.country or "IN", "code": code, "name": name, "gst_code": gst},
                          ctx.today, None, f"Masters pack {version}")
            out["created"] += 1
        elif gst and not row.gst_code:
            engine._apply(ctx, SPECS["states"], row.rid, {"gst_code": gst}, ctx.today, f"Masters pack {version}: GST state code", "change")
            out["updated"] += 1
    top_up_permissions(db, client)
    setting = db.get(m.AppSetting, SETTING)
    value = json.dumps({"version": version, "loaded_at": datetime.now(timezone.utc).isoformat()})
    if setting is None:
        db.add(m.AppSetting(key=SETTING, value=value))
    else:
        setting.value = value
    db.flush()
    return out


def pack_info(db: Session) -> dict[str, Any]:
    setting = db.get(m.AppSetting, SETTING)
    return json.loads(setting.value) if setting else {"version": None, "loaded_at": None}


def top_up_permissions(db: Session, client: m.Client) -> int:
    """Default permissions for (role, resource) pairs the client has never had - i.e. resources added by a newer release.
    Any row the client has (active, changed or deactivated) is left alone."""
    ctx = system_ctx(db, client.id, "release-defaults")
    rp = m.RolePermission
    have = {(r, s) for r, s in db.execute(select(rp.role, rp.resource).where(rp.client_id == client.id))}
    roles = {r for r, _ in have}
    added = 0
    for p in default_permissions():
        if (p["role"], p["resource"]) in have:
            continue
        if p["role"] not in roles and p["role"] != "outlet_manager":
            continue  # a role the client removed or never had
        if p["role"] == "master_admin" and p["resource"] == "*":
            continue
        engine.create(ctx, SPECS["role-permissions"], {"role": p["role"], "resource": p["resource"], "actions": list(p["actions"]),
                                                       "scope": p.get("scope", "scoped"), "masked_fields": list(p.get("masked_fields") or [])},
                      ctx.today, None, "Permission for a resource added in this release")
        have.add((p["role"], p["resource"]))
        added += 1
    return added


def customise(ctx: Ctx, rid: int) -> Any:
    """Take ownership of a platform row: later releases stop changing it."""
    from fastapi import HTTPException

    from . import access
    from .records import at

    access.require(ctx, MI.key, "change")
    row = at(ctx, MI, rid, ctx.today)
    if row is None:
        raise HTTPException(404, f"Master item {rid} has no version in force today.")
    if row.source != "platform" or row.is_customised:
        raise HTTPException(409, "This row is already your own.")
    return engine._apply(ctx, MI, rid, {"is_customised": True}, ctx.today, "Customised: releases no longer change this row", "change")


def reset(ctx: Ctx, rid: int) -> Any:
    """Hand a customised platform row back to the release: the pack's values apply again."""
    from fastapi import HTTPException

    from . import access
    from .records import at

    access.require(ctx, MI.key, "change")
    row = at(ctx, MI, rid, ctx.today)
    if row is None:
        raise HTTPException(404, f"Master item {rid} has no version in force today.")
    if row.source != "platform" or not row.is_customised:
        raise HTTPException(409, "Only customised platform rows can be reset.")
    client = ctx.db.get(m.Client, ctx.client_id)
    pack = load_pack(client.country or "IN") or {}
    items = (pack.get("items") or {}).get(row.master_type) or []
    item = next((i for i in items if str(i["code"]).upper() == row.code), None)
    updates: dict[str, Any] = {"is_customised": False}
    if item is not None:
        updates.update(label=item["label"], attributes=item.get("attributes"), pack_version=str(pack["version"]))
    sys_ctx = system_ctx(ctx.db, ctx.client_id, ctx.actor)
    return engine._apply(sys_ctx, MI, rid, updates, ctx.today, "Reset to platform", "change")
