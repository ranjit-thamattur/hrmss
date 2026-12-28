"""Wizard final submit: the whole company setup in one request, all or nothing. Synthetic data only."""
from datetime import date, timedelta

from .conftest import make_user, token

START = (date.today() - timedelta(days=60)).isoformat()
URL = "/api/setup/wizard/submit"


def wizard(prefix: str = "WZ", category: str = "Hotel") -> dict:
    a, b = f"{prefix}A", f"{prefix}B"
    return {
        "format": "peak-hrms.setup-preview", "schemaVersion": 1,
        "group": {"name": f"{prefix} Demo Group", "code": prefix, "appName": "Demo People", "accent": "#5148e5", "welcome": "Hello"},
        "companySetup": {
            "effectiveFrom": START,
            "entities": [
                {"id": "a", "code": a, "name": f"{prefix} Alpha Hotels Pvt Ltd", "short": "Alpha", "state": "Tamil Nadu", "constitution": "PVT_LTD",
                 "pan": "", "signatories": [{"name": "Demo Signatory", "designation": "Director"}]},
                {"id": "b", "code": b, "name": f"{prefix} Beta Foods LLP", "state": "TN", "constitution": "LLP"},
            ],
            "outlets": [
                {"id": "cafe", "entity": "a", "code": f"{prefix}-CAFE", "name": f"{prefix} Cafe", "category": "Café", "city": "Ooty",
                 "inside": f"{prefix} Hill Hotel"},
                {"id": "hotel", "entity": "a", "code": f"{prefix}-HOTEL", "name": f"{prefix} Hill Hotel", "category": category, "city": "Ooty",
                 "pincode": "643001", "inside": "—"},
                {"id": "kitchen", "entity": "b", "code": f"{prefix}-KIT", "name": f"{prefix} Kitchen", "category": "Catering", "city": "Coonoor",
                 "pincode": "643101", "inside": "—"},
            ],
            "registrations": [{"entity": "a", "type": "PF (EPFO)", "number": ""}],
            "banks": [{"entity": "a", "usage": "Salary", "ifsc": "", "last4": ""}],
            "departments": [{"code": f"{prefix}FO", "name": "Front Office", "entities": [a, b]}],
            "designations": [{"code": f"{prefix}FOE", "name": "Front Office Executive", "department": "Front Office"}],
            "grades": [{"code": f"{prefix}G1", "name": "Staff", "level": 1}],
            "employmentTypes": [{"code": f"{prefix}PERM", "name": "Permanent"}],
            "numbering": {"mode": "entity", "series": [{"entity": "a", "prefix": f"{prefix}A-", "digits": 4, "next": 1}]},
            "shifts": [{"code": f"{prefix}NGT", "name": "Night", "start": "22:00", "end": "06:00", "break": "30 min"}],
            "weeklyOffs": [{"code": f"{prefix}SUN", "name": "Every Sunday", "days": ["sunday"]}, {"code": f"{prefix}ROT", "name": "Rotating"}],
            "holidays": [{"date": "26 Jan 2027", "name": "Republic Day"}],
        },
    }


def _codes(c, admin, resource: str, code: str) -> list:
    from app.core.specs import SPECS  # each resource has its own address (shifts: /api/hr/shifts) - PEAKHRMS-209

    return c.get(SPECS[resource].path, params={"code": code}, headers=admin).json()["items"]


def test_dry_run_checks_everything_and_saves_nothing(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": True}, json=wizard("WZ"), headers=admin)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["saved"] is False and out["errors"] == [], out["errors"]
    assert out["created"]["legal-entities"] == 3 and out["created"]["outlets"] == 3
    assert {i["step"] for i in out["left_for_client"]} >= {"Registrations", "Bank accounts", "Holidays", "Weekly offs"}
    assert out["review"]["can_go_live"] is False  # no PAN yet
    assert _codes(c, admin, "legal-entities", "WZA") == []


def test_submit_saves_the_whole_tree_in_one_go(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": False}, json=wizard("WZ"), headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["saved"] is True
    group = _codes(c, admin, "legal-entities", "WZG")[0]
    alpha = _codes(c, admin, "legal-entities", "WZA")[0]
    assert group["entity_level"] == "GROUP" and group["is_employer"] is False
    assert alpha["parent_legal_entity_rid"] == group["rid"]
    hotel, cafe = _codes(c, admin, "outlets", "WZ-HOTEL")[0], _codes(c, admin, "outlets", "WZ-CAFE")[0]
    assert hotel["category"] == "HOTEL" and cafe["category"] == "CAFE"
    assert cafe["parent_outlet_rid"] == hotel["rid"] and cafe["location_rid"] == hotel["location_rid"]
    assert _codes(c, admin, "shifts", "WZNGT")[0]["crosses_midnight"] is True
    assert _codes(c, admin, "weekly-offs", "WZROT") == []  # skipped: no days given
    assert c.get("/api/branding").json()["display_name"] == "Demo People"

    again = c.post(URL, params={"dry_run": False}, json=wizard("WZ"), headers=admin)
    assert again.status_code == 200, again.text
    out = again.json()
    assert out["saved"] is True and out["created"] == {} and out["already_saved"]["outlets"] == 3
    assert out["message"].startswith("Nothing new")
    assert len(_codes(c, admin, "outlets", "WZ-HOTEL")) == 1

    # Add one company under Alpha (as on the console's "Add company below") and save again: only that one is added.
    doc = wizard("WZ")
    doc["companySetup"]["entities"].append({"id": "acc", "code": "WZACC", "name": "WZ Accounts Pvt Ltd", "parent": "a"})
    doc["companySetup"]["entities"][0]["short"] = "Alpha renamed"
    third = c.post(URL, params={"dry_run": False}, json=doc, headers=admin).json()
    assert third["saved"] is True and third["created"] == {"legal-entities": 1}, third
    acc = _codes(c, admin, "legal-entities", "WZACC")[0]
    assert acc["parent_legal_entity_rid"] == alpha["rid"] and acc["entity_level"] == "SUB_ENTITY"
    # PEAKHRMS-230: a changed value is saved as a new version from today (history kept), not just listed
    assert third["updated"] == {"legal-entities": 1}, third
    assert _codes(c, admin, "legal-entities", "WZA")[0]["short_name"] == "Alpha renamed"
    hist = c.get(f"/api/setup/legal-entities/{alpha['rid']}/history", headers=admin)
    assert hist.status_code == 200 and len(hist.json()) >= 2, hist.text


def test_one_bad_item_means_nothing_is_saved(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": False}, json=wizard("WY", category="Spaceport"), headers=admin)
    assert r.status_code == 422
    out = r.json()
    assert out["saved"] is False and any(e["item"] == "WY-HOTEL" for e in out["errors"])
    assert _codes(c, admin, "legal-entities", "WYA") == []  # the good parts were not kept either


def test_wrong_document_and_no_permission_are_refused(app_client, admin):
    c = app_client
    assert c.post(URL, json={"format": "something-else"}, headers=admin).status_code == 422
    make_user("hr.wizard@a.test", ["hr"])
    assert c.post(URL, json=wizard("WX"), headers=token(c, "hr.wizard@a.test")).status_code == 403


def nlayer(prefix: str = "NL") -> dict:
    """Taj-style example from 4-Dec: company -> sub-entity -> division; hotel -> cafe -> mini cafe -> kiosk; one shared site."""
    return {
        "format": "peak-hrms.setup-preview", "schemaVersion": 1, "group": {"name": f"{prefix} Group", "code": prefix},
        "companySetup": {
            "effectiveFrom": START,
            "entities": [
                {"id": "div", "code": f"{prefix}DIV", "name": f"{prefix} Division", "parent": "sub", "level": "DIVISION", "isEmployer": False},
                {"id": "top", "code": f"{prefix}TOP", "name": f"{prefix} Hotels Pvt Ltd", "state": "TN", "constitution": "PVT_LTD"},
                {"id": "sub", "code": f"{prefix}SUB", "name": f"{prefix} Ernakulam Pvt Ltd", "parent": "top"},
            ],
            "sites": [{"code": f"{prefix}-PREM", "name": f"{prefix} Main Premises", "address": "1 Demo Road", "city": "Coonoor", "pincode": "643101"}],
            "outlets": [
                {"id": "kiosk", "entity": "sub", "code": f"{prefix}-KIOSK", "name": "Kiosk", "category": "CAFE", "parent": "mini",
                 "address": "2 Other Road", "city": "Coonoor", "pincode": "643101"},
                {"id": "mini", "entity": "sub", "code": f"{prefix}-MINI", "name": "Mini Cafe", "category": "CAFE", "parent": "cafe"},
                {"id": "hotel", "entity": "top", "code": f"{prefix}-HOTEL", "name": "Hotel", "category": "HOTEL", "site": f"{prefix}-PREM"},
                {"id": "cafe", "entity": "top", "code": f"{prefix}-CAFE", "name": "Cafe", "category": "CAFE", "parent": "hotel"},
                {"id": "rest", "entity": "sub", "code": f"{prefix}-REST", "name": "Restaurant", "category": "REST", "site": f"{prefix}-PREM"},
            ],
        },
    }


def test_n_layer_entities_outlets_and_shared_sites(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": False}, json=nlayer("NL"), headers=admin)
    assert r.status_code == 200, r.text
    assert _codes(c, admin, "legal-entities", "NLG") == []  # one top-level company: no group node
    top, sub, div = (_codes(c, admin, "legal-entities", f"NL{x}")[0] for x in ("TOP", "SUB", "DIV"))
    assert sub["parent_legal_entity_rid"] == top["rid"] and sub["entity_level"] == "SUB_ENTITY"
    assert div["parent_legal_entity_rid"] == sub["rid"] and div["entity_level"] == "DIVISION" and div["is_employer"] is False
    o = {x: _codes(c, admin, "outlets", f"NL-{x}")[0] for x in ("HOTEL", "CAFE", "MINI", "KIOSK", "REST")}
    assert o["CAFE"]["parent_outlet_rid"] == o["HOTEL"]["rid"] and o["MINI"]["parent_outlet_rid"] == o["CAFE"]["rid"]
    assert o["KIOSK"]["parent_outlet_rid"] == o["MINI"]["rid"]
    site = _codes(c, admin, "locations", "NL-PREM")[0]["rid"]
    assert o["HOTEL"]["location_rid"] == o["CAFE"]["location_rid"] == o["MINI"]["location_rid"] == site
    assert o["REST"]["location_rid"] == site  # another company on the same premises
    assert o["KIOSK"]["location_rid"] != site  # its own address -> its own site

    tree = c.get("/api/setup/review", headers=admin).json()["structure"]["legal_entities"]
    top_node = next(e for e in tree if e["code"] == "NLTOP")
    assert top_node["entities"][0]["code"] == "NLSUB" and top_node["entities"][0]["entities"][0]["code"] == "NLDIV"
    hotel = next(x for x in top_node["outlets"] if x["code"] == "NL-HOTEL")
    assert hotel["site"] == "NL-PREM"
    assert hotel["inside"][0]["inside"][0]["inside"][0]["code"] == "NL-KIOSK"  # four levels deep


def test_parent_loops_and_unknown_parents_are_refused(app_client, admin):
    doc = nlayer("NM")
    doc["companySetup"]["outlets"][2]["parent"] = "kiosk"  # hotel -> kiosk -> mini -> cafe -> hotel
    doc["companySetup"]["entities"][0]["parent"] = "nobody"
    r = app_client.post(URL, params={"dry_run": False}, json=doc, headers=admin)
    assert r.status_code == 422
    msgs = " ".join(e["message"] for e in r.json()["errors"])
    assert "loop" in msgs and "'nobody' is not in the file" in msgs
    assert _codes(app_client, admin, "legal-entities", "NMTOP") == []


def console_export(prefix: str = "NX") -> dict:
    """The console's own export shape (COMPANY_SETUP_10_STEP_HANDOFF, 9-Dec): parentEntityId / parentOutletId, registrations,
    a bank account with the full number, holidays as '26 Jan YYYY', a weekly-off pattern without days, custom categories, employees."""
    year = date.today().year
    a, b = f"{prefix}A", f"{prefix}B"
    return {
        "format": "peak-hrms.setup-preview", "schemaVersion": 1, "mode": "frontend-mock", "backendConnected": False,
        "group": {"name": f"{prefix} Group", "code": prefix},
        "companySetup": {
            "entities": [
                {"id": "u-1", "code": a, "name": f"{prefix} Hotels Pvt Ltd", "short": "Hotels", "state": "Tamil Nadu", "pan": "",
                 "address": "1 Demo Road, Coonoor", "parentEntityId": None,
                 "signatories": [{"name": "Demo Director", "designation": "Director", "from": f"{year - 1}-01-01"}]},
                {"id": "u-2", "code": b, "name": f"{prefix} Foods LLP", "short": "Foods", "state": "Tamil Nadu", "parentEntityId": "u-1"},
            ],
            "categories": [{"name": "Kiosk cart", "code": f"{prefix}CART", "status": "Active"}],
            "outlets": [
                {"id": "o-1", "entity": "u-1", "code": f"{prefix}-H", "name": f"{prefix} Hotel", "category": "Hotel", "city": "Coonoor",
                 "radius": 150, "parentOutletId": None},
                {"id": "o-2", "entity": "u-1", "code": f"{prefix}-C", "name": f"{prefix} Cart", "category": "Kiosk cart", "city": "Coonoor",
                 "parentOutletId": "o-1"},
                {"id": "o-3", "entity": "u-1", "code": f"{prefix}-X", "name": f"{prefix} Closed", "category": "Hotel", "city": "Coonoor",
                 "status": "Inactive"},
            ],
            "registrations": [
                {"entity": "u-1", "type": "PF (EPFO)", "scope": "Whole company", "number": "TNMAS0012345000", "status": "Active", "expires": "—"},
                {"entity": "u-1", "type": "Professional tax", "scope": "Whole company", "number": "PT-1", "status": "Active"},
                {"entity": "u-1", "type": "GST", "scope": "Tamil Nadu", "number": "", "status": "Applied"},
                {"entity": "u-1", "type": "FSSAI", "scope": f"{prefix} Hotel", "number": "F-1", "status": "Active"},
                {"entity": "u-1", "type": "ESI", "scope": "Whole company", "number": "", "status": "Active"},
            ],
            "banks": [{"entity": "u-1", "bank": "Demo Bank", "branch": "Coonoor", "ifsc": "DEMO0001234", "account": "123456789012",
                       "usage": "Salary"},
                      {"entity": "u-2", "bank": "Demo Bank", "ifsc": "DEMO0001234", "last4": "9012", "usage": "Salary"}],
            "departments": [{"code": f"{prefix}FO", "name": "Front Office", "entities": [a, b]}],
            "designations": [{"code": f"{prefix}FOE", "name": "Front Office Executive", "department": "Front Office"}],
            "employmentTypes": ["Permanent"],
            "numbering": {"mode": "entity", "series": [{"entity": "u-1", "prefix": f"{prefix}A-", "digits": 4, "next": 1}]},
            "holidays": [{"date": f"26 Jan {year + 2}", "name": "Republic Day", "type": "National"},
                         {"date": f"{year + 2}-08-15", "name": "Independence Day", "type": "National"}],
            "holidayCoverage": True,
            "weeklyOffs": [{"code": f"{prefix}SUN", "name": "Every Sunday", "scope": "All"}],
            "employeeImport": {"importedRecords": [
                {"employee_number": "X-1", "first_name": "Demo", "last_name": "Cart", "date_of_birth": "1995-05-05" if prefix == "NX" else "1996-06-06", "gender": "female",
                 "date_of_joining": START, "legal_entity_code": a,
                 "location_code": f"{prefix}-C", "department_code": f"{prefix}FO", "designation_code": f"{prefix}FOE", "monthly_gross": 20000},
            ]},
        },
    }


def test_console_export_shape_is_accepted(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": False}, json=console_export("NX"), headers=admin)
    assert r.status_code == 200, r.text
    out = r.json()
    later = {(i["step"], i["item"].split(" for ")[0]) for i in out["left_for_client"]}
    assert ("Registrations", "ESI") in later and ("Registrations", "FSSAI") in later  # no number / one outlet: later
    assert ("Outlets", "NX-X") in later and any(i["step"] == "Bank accounts" for i in out["left_for_client"])
    top, sub = _codes(c, admin, "legal-entities", "NXA")[0], _codes(c, admin, "legal-entities", "NXB")[0]
    assert sub["parent_legal_entity_rid"] == top["rid"]
    assert _codes(c, admin, "legal-entities", "NXG") == []  # one top-level entity: no group node
    hotel, cart = _codes(c, admin, "outlets", "NX-H")[0], _codes(c, admin, "outlets", "NX-C")[0]
    assert cart["parent_outlet_rid"] == hotel["rid"] and cart["category"] == "NXCART"
    regs = c.get("/api/setup/statutory-registrations", params={"legal_entity_rid": top["rid"]}, headers=admin).json()["items"]
    assert {x["type"] for x in regs} == {"PF", "PT", "GST"}
    assert c.get("/api/setup/bank-accounts", params={"legal_entity_rid": top["rid"]}, headers=admin).json()["items"][0]["bank_name"] == "Demo Bank"
    cal = _codes(c, admin, "holiday-calendars", f"HOL{date.today().year + 2}")[0]
    assert len(cal["holidays"]) == 2 and hotel["location_rid"] in cal["location_rids"]
    assert _codes(c, admin, "weekly-offs", "NXSUN")[0]["days_off"] == ["sunday"]
    assert out["created"]["employees"] == 1
    jobs = c.get("/api/hr/employment-assignments", params={"outlet_rid": cart["rid"]}, headers=admin).json()["items"]
    assert len(jobs) == 1 and jobs[0]["location_rid"] == cart["location_rid"]  # the site follows from the outlet


def test_job_outlet_must_belong_to_the_entity(app_client, admin):
    doc = console_export("NY")
    doc["companySetup"]["employeeImport"]["importedRecords"][0]["legal_entity_code"] = "NYB"  # the cart belongs to NYA
    r = app_client.post(URL, params={"dry_run": True}, json=doc, headers=admin)
    assert r.status_code == 200
    errs = [e for e in r.json()["errors"] if e["step"] == "Employees"]
    assert errs and "belongs to legal entity" in errs[0]["message"]


def test_load_returns_what_is_saved_and_every_value_survives(app_client, admin):
    """PEAKHRMS-230 load, PEAKHRMS-228 values kept, PEAKHRMS-222 nothing changed silently."""
    c = app_client
    doc = wizard("LV")
    cs = doc["companySetup"]
    cs["entities"][0]["signatories"][0]["from"] = (date.today() - timedelta(days=200)).isoformat()
    cs["departments"] = [{"code": "LVFO", "name": "Front Office", "cost": "CC-FO-01", "entities": ["LVA"]},
                         {"code": "LVLN", "name": "Laundry", "cost": "CC-LN-02", "entities": ["LVA"], "active": False}]
    cs["grades"] = [{"code": "LVG2", "name": "Associate"}]
    cs["designations"] = [{"code": "LVGRA", "name": "Guest Relations Associate", "department": "Front Office", "grade": "LVG2"}]
    cs["holidays"] = [{"date": "26 Jan 2027", "name": "Republic Day", "type": "National"}, {"date": "2027-04-14", "name": "Vishu", "type": "Optional"}]
    cs["banks"] = [{"entity": "a", "usage": "Salary", "bank": "Demo Bank", "branch": "Ooty", "ifsc": "DEMO0001234", "account": "112201000456"}]
    r = c.post(URL, params={"dry_run": False}, json=doc, headers=admin)
    assert r.status_code == 200 and r.json()["saved"], r.text

    got = c.get("/api/setup/wizard", headers=admin)
    assert got.status_code == 200, got.text
    w = got.json()["companySetup"]
    deps = {d["code"]: d for d in w["departments"]}
    assert deps["LVFO"]["cost"] == "CC-FO-01" and deps["LVFO"]["active"] is True
    assert deps["LVLN"]["active"] is False  # turned off in the wizard -> saved inactive
    assert next(x for x in w["designations"] if x["code"] == "LVGRA")["grade"] == "LVG2"
    types = {h["name"]: h["type"] for h in w["holidays"]}
    assert types["Republic Day"] == "National" and types["Vishu"] == "Optional"
    alpha = next(e for e in w["entities"] if e["code"] == "LVA")
    assert alpha["signatories"][0]["from"] == cs["entities"][0]["signatories"][0]["from"]  # "authorised from" kept
    bank = next(b for b in w["banks"] if b["entity"] == "LVA")
    assert bank["last4"] == "0456" and bank["accountOnFile"] is True and "112201000456" not in got.text

    # saved again from what the screens loaded (no full account number any more): nothing new, nothing lost
    again = c.post(URL, params={"dry_run": False}, json=doc | {"companySetup": {**cs, "banks": [{**cs["banks"][0], "account": ""}]}},
                   headers=admin).json()
    assert again["saved"] and again["created"] == {} and again.get("updated", {}) == {}, again
    assert not any(i["step"] == "Bank accounts" for i in again["left_for_client"]), again["left_for_client"]

    # turn Laundry back on and change Front Office's cost centre: only those two records change
    cs2 = {**cs, "departments": [{**cs["departments"][0], "cost": "CC-FO-09"}, {**cs["departments"][1], "active": True}]}
    third = c.post(URL, params={"dry_run": False}, json=doc | {"companySetup": cs2}, headers=admin).json()
    assert third["saved"] and third["updated"] == {"departments": 2}, third
    deps = {d["code"]: d for d in c.get("/api/setup/wizard", headers=admin).json()["companySetup"]["departments"]}
    assert deps["LVFO"]["cost"] == "CC-FO-09" and deps["LVLN"]["active"] is True

    # rename the company (a new version from today): the signatory is NOT reported as "before the company's start"
    cs3 = {**cs2, "entities": [{**cs["entities"][0], "short": "LV renamed"}, *cs["entities"][1:]]}
    fourth = c.post(URL, params={"dry_run": False}, json=doc | {"companySetup": cs3}, headers=admin).json()
    assert fourth["saved"] and fourth["updated"] == {"legal-entities": 1}, fourth
    assert not any("signatory" in i["item"] for i in fourth["left_for_client"]), fourth["left_for_client"]


def test_load_needs_sign_in(app_client):
    assert app_client.get("/api/setup/wizard").status_code == 401


def _typed(prefix: str, etype=None, **person) -> dict:
    """console_export with one employee carrying an employment type as the screens send it (PEAKHRMS-248)."""
    d = console_export(prefix)
    d["companySetup"]["employmentTypes"] = ["Permanent", "Contract"]
    rec = d["companySetup"]["employeeImport"]["importedRecords"][0]
    rec.update({"first_name": "Typed", "last_name": f"Person {prefix}", "date_of_birth": "1990-01-02", "phone": "9000000077", **person})
    if etype is not None:
        rec["employment_type_code"] = etype
    return d


def _job_type(c, admin, outlet_code: str):
    cart = _codes(c, admin, "outlets", outlet_code)[0]
    jobs = c.get("/api/hr/employment-assignments", params={"outlet_rid": cart["rid"]}, headers=admin).json()["items"]
    assert len(jobs) == 1
    rid = jobs[0]["employment_type_rid"]
    if rid is None:
        return None
    return c.get(f"/api/hr/employment-types/{rid}", headers=admin).json()["code"]


def test_peakhrms_248_employment_type_by_name_change_and_clear(app_client, admin):
    c = app_client
    r = c.post(URL, params={"dry_run": False}, json=_typed("ET", "Permanent"), headers=admin)  # older screens sent the name
    assert r.status_code == 200, r.text
    assert _job_type(c, admin, "ET-C") == "PERM"

    r = c.post(URL, params={"dry_run": False}, json=_typed("ET", "CON"), headers=admin)  # changed in Step 9, saved again
    assert r.status_code == 200, r.text
    assert r.json()["updated"].get("employment-assignments") == 1 and "employees" not in r.json()["created"]
    assert _job_type(c, admin, "ET-C") == "CON"

    r = c.post(URL, params={"dry_run": False}, json=_typed("ET"), headers=admin)  # cleared: the screens omit the field
    assert r.status_code == 200, r.text
    assert _job_type(c, admin, "ET-C") is None

    r = c.post(URL, params={"dry_run": False}, json=_typed("ET", "Unspecified"), headers=admin)  # already none: nothing changes
    assert r.status_code == 200 and "employment-assignments" not in r.json()["updated"]

    r = c.post(URL, params={"dry_run": True}, json=_typed("ET", "NOPE"), headers=admin)
    assert any("employment_type_code: 'NOPE'" in e["message"] for e in r.json()["errors"])


def test_peakhrms_249_date_of_birth_in_the_future_is_refused(app_client, admin):
    c = app_client
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    r = c.post(URL, params={"dry_run": True}, json=_typed("FD", date_of_birth=tomorrow, last_name="Future"), headers=admin)
    assert any(e["step"] == "Employees" and "in the future" in e["message"] for e in r.json()["errors"]), r.json()["errors"]
    r = c.post("/api/setup/persons", json={"first_name": "Future", "last_name": "Born", "date_of_birth": tomorrow, "valid_from": START},
               headers=admin)
    assert r.status_code == 422 and "in the future" in r.text
    r = c.post("/api/setup/persons", json={"first_name": "Very", "last_name": "Old", "date_of_birth": "1850-01-01", "valid_from": START},
               headers=admin)
    assert r.status_code == 422 and "before 1900" in r.text


def test_peakhrms_248_employee_who_joined_before_the_setup_was_saved(app_client, admin):
    """First save without employees (setup starts today); a later save adds someone who joined 60 days ago.
    Before go-live the setup records move back to that joining date, so the job can point at the type, outlet and department."""
    c = app_client
    d = _typed("PB", "PERM", last_name="Probe", phone="9000000088", date_of_birth="1991-03-04")
    employees = d["companySetup"]["employeeImport"]
    d["companySetup"]["employeeImport"] = {"importedRecords": []}
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    assert r.status_code == 200, r.text
    d["companySetup"]["employeeImport"] = employees
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["created"]["employees"] == 1 and out["errors"] == []
    assert any(f"starts on {START}" in n for n in out["notes"])
    assert _job_type(c, admin, "PB-C") == "PERM"
    assert _codes(c, admin, "departments", "PBFO")[0]["valid_from"] == START



def test_peakhrms_248_joining_date_typo_does_not_move_the_setup(app_client, admin):
    """Priyanka 26-Dec: what if someone types 1920? That employee is refused with the reason; the setup stays where it was."""
    c = app_client
    d = _typed("JT", "PERM", last_name="Typo", phone="9000000099", date_of_birth="1991-03-04")
    rec = d["companySetup"]["employeeImport"]["importedRecords"][0]
    rec["joining_date"] = "1920-06-01"
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    assert r.status_code == 422, r.text  # a problem anywhere: nothing is saved, the reason names the employee
    out = r.json()
    assert out["saved"] is False and out["effective_from"] > "1950-01-01" and not out["notes"]
    assert [e["message"] for e in out["errors"]] == ["joining_date: Joining date 1920-06-01 is before 1950. Check the date."]
    assert _codes(c, admin, "departments", "JTFO") == []
    rec["joining_date"] = "2005-06-01"  # 14 years old on that date (PEAKHRMS-212: the minimum is 18)
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    out = r.json()
    assert any("before this person turned 18" in e["message"] for e in out["errors"]), out["errors"]
    rec["joining_date"] = START  # corrected: saved, and the setup moves back only to the real date
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    out = r.json()
    assert out["created"]["employees"] == 1 and out["errors"] == [], out
    assert _codes(c, admin, "departments", "JTFO")[0]["valid_from"] == START



def test_peakhrms_248_joining_date_rule():
    from datetime import date as d

    from app.core.hooks import joining_date_problem as p

    assert p(d(1920, 6, 1), None).startswith("Joining date 1920-06-01 is before 1950")
    assert "turned 18" in p(d(2009, 3, 3), d(1991, 3, 4))
    assert p(d(2009, 3, 4), d(1991, 3, 4)) is None and p(d(2014, 3, 1), d(1996, 2, 29)) is None and p(None, None) is None


def test_peakhrms_212_under_18_is_refused(app_client, admin):
    from datetime import date as d

    c = app_client
    t = d.today()
    young = t.replace(year=t.year - 17).isoformat() if not (t.month == 2 and t.day == 29) else d(t.year - 17, 2, 28).isoformat()
    r = c.post("/api/setup/persons", json={"first_name": "Too", "last_name": "Young", "date_of_birth": young, "valid_from": START}, headers=admin)
    assert r.status_code == 422 and "under 18" in r.text, r.text
    r = c.post(URL, params={"dry_run": True}, json=_typed("UY", date_of_birth=young, last_name="Young"), headers=admin)
    assert any("under 18" in e["message"] for e in r.json()["errors"]), r.json()["errors"]
    adult = d(t.year - 18, t.month, 1).isoformat()  # turned 18 this month at the latest
    r = c.post("/api/setup/persons", json={"first_name": "Just", "last_name": "Adult", "date_of_birth": adult, "valid_from": START}, headers=admin)
    assert r.status_code in (200, 201), r.text

