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
    return c.get(f"/api/setup/{resource}", params={"code": code}, headers=admin).json()["items"]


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

    # PEAKHRMS-221: saving the same setup again is accepted, creates nothing and changes nothing
    again = c.post(URL, params={"dry_run": False}, json=wizard("WZ"), headers=admin)
    assert again.status_code == 200 and again.json()["saved"] is True, again.text
    assert again.json()["created"] == {} and again.json()["updated"] == {}
    assert len(_codes(c, admin, "outlets", "WZ-HOTEL")) == 1


def test_saved_setup_loads_back_and_can_be_edited(app_client, admin):
    """PEAKHRMS-221: the screens read the saved setup and save their edits over it."""
    c = app_client
    shape = c.get("/api/setup/wizard", headers=admin).json()  # the test database is shared, so it may hold earlier tests' setups
    assert shape["format"] == "peak-hrms.setup-preview" and isinstance(shape["companySetup"]["entities"], list)
    assert c.post(URL, params={"dry_run": False}, json=wizard("WL"), headers=admin).json()["saved"] is True
    doc = c.get("/api/setup/wizard", headers=admin).json()
    cs = doc["companySetup"]
    assert doc["saved"] is True
    assert {e["code"] for e in cs["entities"]} >= {"WLA"} and "WLG" not in {e["code"] for e in cs["entities"]}  # group node is the server's
    cafe = next(o for o in cs["outlets"] if o["code"] == "WL-CAFE")
    assert cafe["parentOutletId"] == "WL-HOTEL"
    hotel = next(o for o in cs["outlets"] if o["code"] == "WL-HOTEL")
    hotel["name"] = "Renamed hotel"
    again = c.post(URL, params={"dry_run": False}, json={**doc, "group": wizard("WL")["group"]}, headers=admin)
    assert again.status_code == 200 and again.json()["saved"] is True, again.text
    # one outlet renamed; nothing new (the shared test database holds other tests' setups too, so only these are checked)
    assert again.json()["updated"].get("outlets") == 1
    assert not {"legal-entities", "outlets", "departments", "employment-types", "holiday-calendars"} & set(again.json()["created"])
    assert _codes(c, admin, "outlets", "WL-HOTEL")[0]["name"] == "Renamed hotel"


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
                {"employee_number": "X-1", "first_name": "Demo", "last_name": "Cart", "date_of_joining": START, "legal_entity_code": a,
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
