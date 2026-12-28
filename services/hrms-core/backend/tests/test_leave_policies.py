"""PEAKHRMS-254: leave policies on the server. HR saves a draft, a Master admin approves it, approved versions never
change, every rule of PEAKHRMS-237 is kept, combo leaves share one quota, a policy is assigned by designation, and HR
chooses when two policies fit one person."""
from __future__ import annotations

from datetime import date, timedelta

import pytest

from .conftest import make_user, token
from .test_wizard_submit import URL, _codes, _typed

TODAY = date.today()
P = "/api/leave/policies"


def policy(code: str, **over) -> dict:
    d = {"name": f"Policy {code}", "code": code, "description": "", "effectiveFrom": (TODAY - timedelta(days=30)).isoformat(),
         "status": "Active", "reason": "", "companies": ["LPA"], "outlets": [], "departments": [], "designations": [],
         "employmentTypes": [], "minServiceDays": 0, "probationEligible": True, "yearStartMonth": 4, "weeklyOffDays": [0],
         "countHolidays": False, "countWeeklyOffs": True, "sandwich": False, "approvalRoles": ["head", "hr"],
         "types": [{"code": "CL", "name": "Casual leave", "paid": True, "annualDays": 12, "allocation": "monthly", "creditTiming": "month-start",
                    "prorate": True, "halfDay": True, "minDays": 0.5, "maxDays": 3, "noticeDays": 1, "requireReason": True,
                    "reasonAboveDays": 2, "sharedQuotaWith": "", "documentAfterDays": 0, "allowNegative": True, "negativeLimit": 2,
                    "carryForward": True, "carryCap": 6, "carryExpiryMonths": 3}]}
    d.update(over)
    return d


def _tenant(code: str, yaml_name: str) -> None:
    from sqlalchemy import select

    from app import models as m
    from app.config import load_client_yaml
    from app.core.bootstrap import bootstrap_client
    from app.db import SessionLocal

    from .conftest import HERE

    with SessionLocal() as db:
        if db.scalar(select(m.Tenant).where(m.Tenant.code == code)) is None:
            from app.core.masters import sync

            client = bootstrap_client(db, load_client_yaml(str(HERE / "clients" / yaml_name)))
            db.commit()
            sync(db, client)  # the masters pack, as startup loads it
            db.commit()


@pytest.fixture(scope="module")
def lp(app_client, admin):
    """Its own tenant (TL): the other tests' tenant TA stays as they expect it."""
    c = app_client
    _tenant("TL", "client_leave.yaml")
    make_user("admin@leave.test", ["master_admin"], client_code="TL")
    make_user("admin2@leave.test", ["master_admin"], client_code="TL")
    admin, admin2 = token(c, "admin@leave.test"), token(c, "admin2@leave.test")
    r = c.post(URL, params={"dry_run": False}, json=_typed("LP", "PERM", last_name="Leave", phone="9000000111"), headers=admin)
    assert r.status_code == 200 and r.json()["errors"] == [], r.text
    cart = _codes(c, admin, "outlets", "LP-C")[0]
    person = c.get("/api/hr/employment-assignments", params={"outlet_rid": cart["rid"]}, headers=admin).json()["items"][0]["person_rid"]
    make_user("hr@leave.test", ["hr"], client_code="TL")
    make_user("emp@leave.test", ["employee"], client_code="TL", person_rid=person)
    return {"person": person, "hr": token(c, "hr@leave.test"), "emp": token(c, "emp@leave.test"), "admin": admin, "admin2": admin2,
            "other_client": token(c, "admin@a.test")}


def _draft(c, h, body):
    r = c.post(f"{P}/draft", json=body, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def test_hr_drafts_master_admin_approves_and_everyone_sees_the_same(app_client, lp):
    c = app_client
    d = _draft(c, lp["hr"], policy("LPONE"))
    assert d["approvalStatus"] == "Draft" and d["version"] == 1 and d["approvalRoles"] == ["hod", "hr"]
    assert d["types"][0]["allocation"] == "monthly" and d["types"][0]["carryCap"] == 6 and d["countWeeklyOffs"] is True
    assert all(p["id"] != d["id"] for p in c.get(P, headers=lp["emp"]).json())  # an employee never sees drafts
    assert c.post(f"{P}/{d['id']}/approve", headers=lp["hr"]).status_code == 403  # HR cannot approve
    r = c.post(f"{P}/{d['id']}/approve", headers=lp["admin"])
    assert r.status_code == 200 and r.json()["approvalStatus"] == "Approved", r.text
    for h in (lp["hr"], lp["admin2"], lp["emp"]):  # "another laptop": another sign-in reads the same version from the server
        mine = [p for p in c.get(P, headers=h).json() if p["policyId"] == d["policyId"]]
        assert [(p["version"], p["approvalStatus"]) for p in mine] == [(1, "Approved")]
    audit = c.get("/api/setup/audit", params={"resource": "leave-policies", "rid": d["id"]}, headers=lp["admin"]).json()["items"]
    assert {a["action"] for a in audit} == {"create", "approve"}


def test_approved_versions_never_change_and_an_edit_is_the_next_version(app_client, lp):
    c = app_client
    v1 = _draft(c, lp["hr"], policy("LPTWO"))
    assert c.post(f"{P}/{v1['id']}/approve", headers=lp["admin"]).status_code == 200
    assert c.post(f"{P}/{v1['id']}/approve", headers=lp["admin2"]).status_code == 409
    again = c.post(f"{P}/draft", json={**policy("LPTWO"), "policyId": v1["policyId"], "id": v1["id"], "editVersion": 1}, headers=lp["hr"])
    assert again.status_code == 409 and "already been approved" in again.text
    later = (TODAY + timedelta(days=10)).isoformat()
    r = c.post(f"{P}/draft", json={**policy("LPTWO"), "policyId": v1["policyId"], "effectiveFrom": later}, headers=lp["hr"])
    assert r.status_code == 422 and "reason" in r.text
    r = c.post(f"{P}/draft", json={**policy("LPTWO"), "policyId": v1["policyId"], "reason": "More CL", "effectiveFrom": v1["effectiveFrom"]},
               headers=lp["hr"])
    assert r.status_code == 422 and "after the previous version" in r.text
    v2 = _draft(c, lp["hr"], {**policy("LPTWO"), "policyId": v1["policyId"], "reason": "More CL", "effectiveFrom": later})
    assert v2["version"] == 2 and v2["policyId"] == v1["policyId"]
    stale = c.post(f"{P}/draft", json={**policy("LPTWO"), "policyId": v1["policyId"], "id": v2["id"], "editVersion": 99,
                                       "reason": "More CL", "effectiveFrom": later}, headers=lp["hr"])
    assert stale.status_code == 409 and "Reload" in stale.text
    v2b = _draft(c, lp["hr"], {**policy("LPTWO"), "policyId": v1["policyId"], "id": v2["id"], "editVersion": v2["editVersion"],
                                "reason": "More CL", "effectiveFrom": later, "name": "Policy LPTWO revised"})
    assert v2b["id"] == v2["id"] and v2b["editVersion"] == v2["editVersion"] + 1
    v1_now = next(p for p in c.get(P, headers=lp["admin"]).json() if p["id"] == v1["id"])
    assert v1_now["name"] == "Policy LPTWO" and v1_now["approvalStatus"] == "Approved"  # version 1 untouched
    assert c.post(f"{P}/{v2['id']}/approve", headers=lp["admin"]).status_code == 200


def test_no_one_approves_a_draft_they_edited(app_client, lp):
    c = app_client
    d = _draft(c, lp["admin"], policy("LPOWN"))
    r = c.post(f"{P}/{d['id']}/approve", headers=lp["admin"])
    assert r.status_code == 403 and "own" in r.text
    assert c.post(f"{P}/{d['id']}/approve", headers=lp["admin2"]).status_code == 200


def test_every_rule_is_checked(app_client, lp):
    c = app_client
    bad = {
        "outlets": (["NOPE-1"], "Unknown outlet code"),
        "designations": (["NOPEDES"], "Unknown designation code"),
        "approvalRoles": (["gm"], "General Manager is not a role on the server"),
        "yearStartMonth": (13, "leave-year start month"),
        "weeklyOffDays": ([7], "weekly off days"),
        "types": ([], "Add at least one leave type"),
    }
    for key, (value, text) in bad.items():
        r = c.post(f"{P}/draft", json=policy("LPBAD", **{key: value}), headers=lp["hr"])
        assert r.status_code == 422 and text in r.text, (key, r.text)
    t = policy("LPBAD")["types"][0]
    for change, text in (({"minDays": 0.25}, "half-day"), ({"noticeDays": 1.5}, "whole days"), ({"allocation": "weekly"}, "upfront or monthly"),
                         ({"carryExpiryMonths": 0}, "carry expiry"), ({"reasonAboveDays": 0.3}, "reason threshold")):
        r = c.post(f"{P}/draft", json=policy("LPBAD", types=[{**t, **change}]), headers=lp["hr"])
        assert r.status_code == 422 and text in r.text, (change, r.text)
    assert c.post(f"{P}/draft", json=policy("LPBAD"), headers=lp["emp"]).status_code == 403
    dup = c.post(f"{P}/draft", json=policy("LPONE"), headers=lp["hr"])
    assert dup.status_code == 422 and "already used" in dup.text


def test_combo_leaves_share_one_quota(app_client, lp):
    c = app_client
    cl = policy("LPBAD")["types"][0]
    combo = {**cl, "code": "CO", "name": "Comp off", "annualDays": 99, "allocation": "upfront", "carryCap": 0, "sharedQuotaWith": "CL"}
    d = _draft(c, lp["hr"], policy("LPCOMBO", types=[cl, combo]))
    co = next(t for t in d["types"] if t["code"] == "CO")
    assert (co["annualDays"], co["allocation"], co["carryCap"]) == (12, "monthly", 6)  # copied from the type that owns the quota
    unpaid = {**combo, "paid": False}
    r = c.post(f"{P}/draft", json=policy("LPCOMB2", types=[cl, unpaid]), headers=lp["hr"])
    assert r.status_code == 422 and "paid leave type with its own quota" in r.text


def test_assigned_by_designation_and_hr_chooses_between_two(app_client, lp):
    c = app_client
    person = lp["person"]
    other = _draft(c, lp["hr"], policy("LPDESX", companies=[], designations=["LPFOE"], employmentTypes=["CON"]))
    c.post(f"{P}/{other['id']}/approve", headers=lp["admin"])
    fit = c.get(f"{P}/for-person/{person}", headers=lp["hr"]).json()
    assert other["policyId"] not in [p["policyId"] for p in fit["matches"]]  # a contract-only policy does not fit a PERM employee
    des = _draft(c, lp["hr"], policy("LPDES", companies=[], designations=["LPFOE"]))
    c.post(f"{P}/{des['id']}/approve", headers=lp["admin"])
    fit = c.get(f"{P}/for-person/{person}", headers=lp["emp"]).json()  # the employee may read their own
    ids = {p["policyId"] for p in fit["matches"]}
    assert des["policyId"] in ids and len(ids) >= 2 and fit["policy"] is None and "HR must choose" in fit["problem"]
    r = c.post("/api/leave/policy-assignments", json={"personRid": person, "policyId": des["policyId"]}, headers=lp["emp"])
    assert r.status_code == 403  # an employee cannot choose
    r = c.post("/api/leave/policy-assignments", json={"personRid": person, "policyId": 999999}, headers=lp["hr"])
    assert r.status_code == 422
    r = c.post("/api/leave/policy-assignments", json={"personRid": person, "policyId": des["policyId"], "reason": "Front office"}, headers=lp["hr"])
    assert r.status_code == 200, r.text
    fit = c.get(f"{P}/for-person/{person}", headers=lp["hr"]).json()
    assert fit["policy"]["policyId"] == des["policyId"] and fit["problem"] is None
    first = next(iter(ids - {des["policyId"]}))
    assert c.post("/api/leave/policy-assignments", json={"personRid": person, "policyId": first}, headers=lp["hr"]).status_code == 200
    hist = c.get("/api/leave/policy-assignments", params={"person_rid": person, "history": True}, headers=lp["hr"]).json()
    assert [(h["policyId"], h["endedAt"] is None) for h in hist] == [(des["policyId"], False), (first, True)]  # the old choice is kept


def test_another_client_sees_nothing(app_client, lp):
    b = lp["other_client"]
    assert all(p["code"] not in ("LPONE", "LPTWO") for p in app_client.get(P, headers=b).json())
    one = next(p for p in app_client.get(P, headers=lp["admin"]).json() if p["code"] == "LPONE")
    assert app_client.post(f"{P}/{one['id']}/approve", headers=b).status_code == 404
    assert app_client.get(f"{P}/for-person/{lp['person']}", headers=b).json()["matches"] == []
