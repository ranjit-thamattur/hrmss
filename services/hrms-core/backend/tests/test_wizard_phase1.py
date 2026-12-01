"""Company setup wizard, phase 1: first-run (0), masters (0A), legal entities + signatories (1), outlets (2), review and go-live (10).
Synthetic data only."""
from datetime import date, timedelta

import pytest
from sqlalchemy import select

from .conftest import make_user, token

TODAY = date.today()


@pytest.fixture(scope="module")
def tn(app_client, admin):
    return app_client.get("/api/setup/states", params={"code": "TN"}, headers=admin).json()["items"][0]


# ---------------------------------------------------------------- 0 first-run
def test_first_run_only_until_a_master_admin_exists(app_client, admin):
    from app import models as m
    from app.config import get_settings
    from app.db import SessionLocal

    c = app_client
    assert c.get("/api/first-run").json() == {"needed": False}
    assert c.post("/api/first-run/verify", json={"token": "x"}).status_code == 409
    # simulate a brand-new deployment: no active master admin, token set by infrastructure
    with SessionLocal() as db:
        admins = [u for u in db.scalars(select(m.AppUser)) if "master_admin" in (u.roles or []) and u.is_active]
        for u in admins:
            u.is_active = False
        db.commit()
        ids = [u.id for u in admins]
    s = get_settings()
    old = s.setup_token
    s.setup_token = "first-run-test-token-0123456789"
    try:
        assert c.get("/api/first-run").json() == {"needed": True}
        assert c.post("/api/first-run/verify", json={"token": "wrong"}).status_code == 403
        ok = c.post("/api/first-run/verify", json={"token": s.setup_token}).json()
        assert ok["deployment"]["tenant_code"] == "TA" and ok["deployment"]["masters_pack"]["version"]
        body = {"token": s.setup_token, "details_confirmed": False, "full_name": "First Admin", "email": "first@a.test", "mobile": "+91 90000 00001"}
        assert c.post("/api/first-run/admin", json=body).status_code == 422
        r = c.post("/api/first-run/admin", json={**body, "details_confirmed": True})
        assert r.status_code == 201, r.text
        assert r.json()["temporary_password"]
        assert c.get("/api/first-run").json() == {"needed": False}
        assert c.post("/api/first-run/admin", json={**body, "details_confirmed": True, "email": "second@a.test"}).status_code == 409
    finally:
        s.setup_token = old
        with SessionLocal() as db:
            for u in db.scalars(select(m.AppUser).where(m.AppUser.id.in_(ids))):
                u.is_active = True
            db.commit()


# ---------------------------------------------------------------- 0A masters
def test_masters_pack_loaded_and_customisable(app_client, admin, tn):
    c = app_client
    assert tn["gst_code"] == "33"
    cats = c.get("/api/setup/master-items", headers=admin, params={"master_type": "outlet_category", "size": 100}).json()["items"]
    assert {"HOTEL", "REST", "CAFE"} <= {x["code"] for x in cats} and all(x["source"] == "platform" for x in cats)
    hotel = next(x for x in cats if x["code"] == "HOTEL")
    # platform rows are updated by releases: edit only after customising
    assert c.put(f"/api/setup/master-items/{hotel['rid']}", headers=admin, json={"label": "Hotel (ours)"}).status_code == 409
    assert c.post(f"/api/setup/master-items/{hotel['rid']}/customise", headers=admin).json()["is_customised"] is True
    assert c.put(f"/api/setup/master-items/{hotel['rid']}", headers=admin, json={"label": "Hotel (ours)"}).json()["label"] == "Hotel (ours)"
    back = c.post(f"/api/setup/master-items/{hotel['rid']}/reset", headers=admin).json()
    assert back["label"] == "Hotel" and back["is_customised"] is False
    own = c.post("/api/setup/master-items", headers=admin, json={"master_type": "outlet_category", "code": "bakery", "label": "Bakery"})
    assert own.status_code == 201 and own.json()["code"] == "BAKERY" and own.json()["source"] == "own"
    dup = c.post("/api/setup/master-items", headers=admin, json={"master_type": "outlet_category", "code": "BAKERY", "label": "Again"})
    assert dup.status_code == 409
    regs = c.get("/api/setup/master-items", headers=admin, params={"master_type": "registration_type", "size": 100}).json()["items"]
    assert {r["code"]: r["attributes"]["owner_level"] for r in regs}["FSSAI"] == "OUTLET"


# ---------------------------------------------------------------- 1 legal entities + signatories
def test_entity_constitution_and_signatories(app_client, admin, tn):
    c = app_client
    bad = c.post("/api/setup/legal-entities", headers=admin, json={"code": "W1", "registered_name": "Wizard One Pvt Ltd", "constitution": "XYZ"})
    assert bad.status_code == 422 and "Masters" in bad.text
    e = c.post("/api/setup/legal-entities", headers=admin, json={"code": "W1", "registered_name": "Wizard One Pvt Ltd", "short_name": "Wizard One",
                                                                   "constitution": "pvt_ltd", "incorporation_date": "2015-04-01",
                                                                   "pan": "AAACW1111W", "state_rid": tn["rid"], "valid_from": "2024-04-01"})
    assert e.status_code == 201, e.text
    assert e.json()["constitution"] == "PVT_LTD"
    s = c.post("/api/setup/entity-signatories", headers=admin, json={"legal_entity_rid": e.json()["rid"], "name": "Synthetic Director",
                                                                       "designation": "Managing Director", "valid_from": "2024-04-01"})
    assert s.status_code == 201, s.text
    lst = c.get("/api/setup/entity-signatories", headers=admin, params={"legal_entity_rid": e.json()["rid"]}).json()
    assert lst["total"] == 1
    ended = c.post(f"/api/setup/entity-signatories/{s.json()['rid']}/end", headers=admin, json={"end_date": TODAY.isoformat()})
    assert ended.status_code == 200


# ---------------------------------------------------------------- 2 outlets
def test_outlets_sites_and_nesting(app_client, admin, tn):
    c = app_client
    w1 = c.get("/api/setup/legal-entities", headers=admin, params={"code": "W1"}).json()["items"][0]["rid"]
    w2 = c.post("/api/setup/legal-entities", headers=admin, json={"code": "W2", "registered_name": "Wizard Two LLP", "constitution": "LLP",
                                                                    "pan": "AAFFW2222W", "state_rid": tn["rid"], "valid_from": "2024-04-01"}).json()["rid"]
    # outlet with an address and no site: the site (location) and the entity-at-location link are created
    h = c.post("/api/setup/outlets", headers=admin, json={"code": "WHOT", "name": "Wizard Hotel", "legal_entity_rid": w1, "category": "hotel",
                                                          "state_rid": tn["rid"], "city": "Coonoor", "pincode": "643101", "attendance_radius_m": 200,
                                                          "valid_from": "2024-04-01"})
    assert h.status_code == 201, h.text
    hot = h.json()
    assert hot["location_rid"] and hot["category"] == "HOTEL"
    links = c.get("/api/setup/entity-locations", headers=admin, params={"legal_entity_rid": w1, "location_rid": hot["location_rid"]}).json()
    assert links["total"] == 1
    # a second company's outlet on the same premises, and a cafe inside the hotel
    r = c.post("/api/setup/outlets", headers=admin, json={"code": "WRES", "name": "Wizard Restaurant", "legal_entity_rid": w2, "category": "REST",
                                                          "location_rid": hot["location_rid"], "valid_from": "2024-04-01"})
    assert r.status_code == 201, r.text
    assert r.json()["state_rid"] == tn["rid"]
    cafe = c.post("/api/setup/outlets", headers=admin, json={"code": "WCAF", "name": "Wizard Cafe", "legal_entity_rid": w1, "category": "CAFE",
                                                             "location_rid": hot["location_rid"], "parent_outlet_rid": hot["rid"],
                                                             "valid_from": "2024-04-01"})
    assert cafe.status_code == 201, cafe.text
    loop = c.put(f"/api/setup/outlets/{hot['rid']}", headers=admin, json={"parent_outlet_rid": cafe.json()["rid"]})
    assert loop.status_code == 422 and "loop" in loop.text
    assert c.post("/api/setup/outlets", headers=admin, json={"code": "WX", "name": "X", "legal_entity_rid": w1, "category": "NOPE",
                                                             "state_rid": tn["rid"]}).status_code == 422
    assert c.post("/api/setup/outlets", headers=admin, json={"code": "WY", "name": "Y", "legal_entity_rid": w1, "category": "REST"}).status_code == 422
    assert c.delete(f"/api/setup/outlets/{hot['rid']}", headers=admin).status_code == 405


# ---------------------------------------------------------------- 10 review and go-live
def test_review_blocks_go_live_until_fixed(app_client, admin):
    c = app_client
    rv = c.get("/api/setup/review", headers=admin).json()
    assert {i["key"] for i in rv["checklist"]} >= {"legal_entities", "outlets", "registrations", "bank_accounts", "numbering", "holidays", "users", "employees"}
    w1 = next(e for e in rv["structure"]["legal_entities"] if e["code"] == "W1")
    hotel = next(o for o in w1["outlets"] if o["code"] == "WHOT")
    assert [x["code"] for x in hotel["inside"]] == ["WCAF"]
    assert rv["blockers"] > 0 and rv["can_go_live"] is False
    blocked = c.post("/api/setup/go-live", headers=admin, json={"go_live_date": (TODAY + timedelta(days=30)).isoformat()})
    assert blocked.status_code == 409 and blocked.json()["detail"]["blockers"]
    # fix every blocker the way the 'Fix' buttons would
    for i in rv["issues"]:
        if i["severity"] != "BLOCKER":
            continue
        if i["issue_code"] == "NO_SALARY_ACCOUNT":
            assert c.post("/api/setup/bank-accounts", headers=admin, json={"legal_entity_rid": i["object_rid"], "bank_name": "Demo Bank",
                                                                            "ifsc": "DEMO0001111", "account_number": "123456789012",
                                                                            "purpose": "salary"}).status_code == 201
        elif i["issue_code"] == "NO_NUMBER_SERIES":
            c.post("/api/setup/number-series", headers=admin, json={"code": "EMP-ALL", "object": "employee", "prefix": "TA-", "padding": 5,
                                                                     "start_number": 1})
        else:
            pytest.fail(f"unexpected blocker {i}")
    again = c.get("/api/setup/review", headers=admin).json()
    assert again["blockers"] == 0, again["issues"]
    runs = c.post("/api/setup/review/runs", headers=admin).json()
    assert runs["overall_status"] == "ready" and runs["run_no"] >= 1
    g = c.post("/api/setup/go-live", headers=admin, json={"go_live_date": (TODAY + timedelta(days=30)).isoformat(), "note": "test"})
    assert g.status_code == 201, g.text
    assert c.post("/api/setup/go-live", headers=admin, json={"go_live_date": TODAY.isoformat()}).status_code == 409
    assert c.get("/api/setup/go-live", headers=admin).json()["go_live"]["status"] == "approved"
    assert c.post("/api/setup/go-live/cancel", headers=admin, json={"reason": "test cancel"}).json()["status"] == "cancelled"
    # HR can see the review but not approve go-live
    make_user("hr.review@a.test", ["hr"])
    hr = token(c, "hr.review@a.test")
    assert c.get("/api/setup/review", headers=hr).status_code == 200
    assert c.post("/api/setup/go-live", headers=hr, json={"go_live_date": TODAY.isoformat()}).status_code == 403


# ---------------------------------------------------------------- completeness check 1-Dec: entity tree (H1)
def test_entity_tree_any_depth(app_client, admin, tn):
    c = app_client
    g = c.post("/api/setup/legal-entities", headers=admin, json={"code": "GRP", "registered_name": "Wizard Group", "entity_level": "group",
                                                                   "is_employer": False, "valid_from": "2024-04-01"})
    assert g.status_code == 201, g.text  # a grouping level needs no PAN
    grp = g.json()["rid"]
    w1 = c.get("/api/setup/legal-entities", headers=admin, params={"code": "W1"}).json()["items"][0]["rid"]
    sub = c.post("/api/setup/legal-entities", headers=admin, json={"code": "W1S", "registered_name": "Wizard One Sub Pvt Ltd", "entity_level": "SUB_ENTITY",
                                                                     "parent_legal_entity_rid": w1, "pan": "AAACW3333W", "state_rid": tn["rid"],
                                                                     "valid_from": "2024-04-01"})
    assert sub.status_code == 201, sub.text
    assert c.put(f"/api/setup/legal-entities/{w1}", headers=admin, json={"parent_legal_entity_rid": grp}).status_code == 200
    loop = c.put(f"/api/setup/legal-entities/{grp}", headers=admin, json={"parent_legal_entity_rid": sub.json()["rid"]})
    assert loop.status_code == 422 and "loop" in loop.text
    # a grouping level cannot have outlets or employees
    no = c.post("/api/setup/outlets", headers=admin, json={"code": "GOUT", "name": "Group outlet", "legal_entity_rid": grp, "category": "HO",
                                                           "state_rid": tn["rid"]})
    assert no.status_code == 422 and "groups other entities" in no.text
    # an entity that employs people cannot become a grouping level
    assert c.put(f"/api/setup/legal-entities/{w1}", headers=admin, json={"is_employer": False}).status_code == 409
    # access to the group covers everything below it, however deep
    make_user("hr.group@a.test", ["hr"], scope_entity_rids=[grp])
    hr = token(c, "hr.group@a.test")
    seen = {e["code"] for e in c.get("/api/setup/legal-entities", headers=hr, params={"size": 100}).json()["items"]}
    assert {"GRP", "W1", "W1S"} <= seen and "E1" not in seen
    tree = c.get("/api/setup/review", headers=admin).json()["structure"]["legal_entities"]
    top = next(e for e in tree if e["code"] == "GRP")
    w1n = next(e for e in top["entities"] if e["code"] == "W1")
    assert [e["code"] for e in w1n["entities"]] == ["W1S"] and top["is_employer"] is False


# ---------------------------------------------------------------- employee identifiers and salary account (H2, H3)
def test_employee_ids_and_salary_account(app_client, admin):
    c = app_client
    p = c.post("/api/setup/persons", headers=admin, json={"first_name": "Bank", "last_name": "Holder", "date_of_birth": "1990-05-05",
                                                          "uan": "100200300400", "esic_number": "3100000001", "valid_from": "2024-04-01"})
    assert p.status_code == 201, p.text
    assert p.json()["uan"] == "100200300400"  # stored encrypted; masked for roles whose permission lists it (e.g. hod)
    assert c.post("/api/setup/persons", headers=admin, json={"first_name": "Bad", "uan": "123"}).status_code == 422
    acct = {"person_rid": p.json()["rid"], "account_holder_name": "Bank Holder", "bank_name": "Demo Bank", "ifsc": "demo0002222",
            "account_number": "555566667777", "valid_from": "2024-04-01"}
    a = c.post("/api/hr/employee-bank-accounts", headers=admin, json=acct)
    assert a.status_code == 201, a.text
    assert a.json()["account_number"] == "555566667777" and a.json()["ifsc"] == "DEMO0002222"
    assert c.post("/api/hr/employee-bank-accounts", headers=admin, json=acct).status_code == 409  # one salary account at a time
    later = (TODAY + timedelta(days=5)).isoformat()
    sw = c.put(f"/api/hr/employee-bank-accounts/{a.json()['rid']}", headers=admin, json={"account_number": "999988887777", "effective_from": later})
    assert sw.status_code == 200
    assert len(c.get(f"/api/hr/employee-bank-accounts/{a.json()['rid']}/history", headers=admin).json()) == 2


# ---------------------------------------------------------------- branding (M8)
def test_branding(app_client, admin):
    c = app_client
    pub = c.get("/api/branding").json()
    assert pub["display_name"] == "Test Client A" and pub["logo_url"] is None
    assert c.put("/api/setup/branding", headers=admin, json={"primary_colour": "red"}).status_code == 422
    r = c.put("/api/setup/branding", headers=admin, json={"display_name": "Client A Hotels", "primary_colour": "#123456", "theme": "dark"})
    assert r.json()["display_name"] == "Client A Hotels" and r.json()["theme"] == "dark"
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    up = c.post("/api/setup/branding/logo", headers=admin, files={"file": ("logo.png", png, "image/png")})
    assert up.status_code == 200 and up.json()["logo_url"] == "/api/branding/logo"
    assert c.get("/api/branding/logo").content == png
    svg = c.post("/api/setup/branding/logo", headers=admin, files={"file": ("x.svg", b"<svg/>", "image/svg+xml")})
    assert svg.status_code == 422
    make_user("hr.brand@a.test", ["hr"])
    assert c.put("/api/setup/branding", headers=token(c, "hr.brand@a.test"), json={"theme": "light"}).status_code == 403
