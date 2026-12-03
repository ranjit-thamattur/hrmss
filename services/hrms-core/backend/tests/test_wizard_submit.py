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

    again = c.post(URL, params={"dry_run": False}, json=wizard("WZ"), headers=admin)
    assert again.status_code == 422 and again.json()["saved"] is False
    assert len(_codes(c, admin, "outlets", "WZ-HOTEL")) == 1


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
