"""PEAKHRMS-255: attendance register on the server. The same file twice adds no duplicates; a changed record changes
only when HR ticks it; the letter codes; L needs a leaving date; corrections need a reason and keep the old values;
the wrong role, another client and a stale edit are refused."""
from __future__ import annotations

from datetime import date, timedelta

import pytest

from .conftest import make_user, token
from .test_leave_policies import _tenant
from .test_wizard_submit import URL, _codes, _typed

TODAY = date.today()
D1, D2 = (TODAY - timedelta(days=2)).isoformat(), (TODAY - timedelta(days=1)).isoformat()
IMP = "/api/attendance/import"


@pytest.fixture(scope="module")
def at(app_client, admin):  # admin: makes the TA login used as "another client"
    """Its own tenant (TM), two employees: Asha stays, Ravi's job ends today."""
    c = app_client
    _tenant("TM", "client_attendance.yaml")
    make_user("admin@att.test", ["master_admin"], client_code="TM")
    admin = token(c, "admin@att.test")  # this tenant's Master admin from here on
    d = _typed("AT", "PERM", first_name="Asha", last_name="Att", phone="9000000201")
    recs = d["companySetup"]["employeeImport"]["importedRecords"]
    recs.append({**recs[0], "employee_number": "X-2", "first_name": "Ravi", "last_name": "Att", "phone": "9000000202"})
    r = c.post(URL, params={"dry_run": False}, json=d, headers=admin)
    assert r.status_code == 200 and r.json()["errors"] == [], r.text
    cart = _codes(c, admin, "outlets", "AT-C")[0]
    jobs = c.get("/api/hr/employment-assignments", params={"outlet_rid": cart["rid"]}, headers=admin).json()["items"]
    persons = {p["rid"]: p["first_name"] for p in c.get("/api/setup/persons", params={"size": 100}, headers=admin).json()["items"]}
    by = {persons[j["person_rid"]]: j for j in jobs}
    asha, ravi = by["Asha"], by["Ravi"]
    e = c.post(f"/api/hr/employment-assignments/{ravi['rid']}/end", json={"end_date": TODAY.isoformat(), "change_reason": "Resigned"}, headers=admin)
    assert e.status_code == 200, e.text
    make_user("hr@att.test", ["hr"], client_code="TM")
    make_user("emp@att.test", ["employee"], client_code="TM", person_rid=asha["person_rid"])
    make_user("hod@att.test", ["hod"], client_code="TM")
    return {"admin": admin, "hr": token(c, "hr@att.test"), "emp": token(c, "emp@att.test"), "hod": token(c, "hod@att.test"),
            "other_client": token(c, "admin@a.test"), "asha": asha["employee_number"], "ravi": ravi["employee_number"]}


def _rows(at, **over):
    a, r = at["asha"], at["ravi"]
    base = [
        {"rowNumber": 2, "employeeCode": a, "date": D1, "status": "Present", "checkIn": f"{D1}T09:00", "checkOut": f"{D1}T18:00"},
        {"rowNumber": 3, "employeeCode": r, "date": D1, "status": "Present", "checkIn": f"{D1} 09:30", "checkOut": f"{D1} 17:30"},
        {"rowNumber": 4, "employeeCode": a, "date": D2, "biometricCode": "X", "status": "Absent", "checkOut": f"{D2}T04:37"},
        {"rowNumber": 5, "employeeCode": r, "date": D2, "biometricCode": "H"},
    ]
    return {"fileName": "test.xlsx", "from": D1, "to": D2, "rows": base, **over}


def test_check_then_save_then_the_same_file_again(app_client, at):
    c = app_client
    chk = c.post(IMP, params={"dry_run": True}, json=_rows(at), headers=at["hr"])
    assert chk.status_code == 200, chk.text
    out = chk.json()
    assert out["saved"] is False and out["counts"] == {"new": 4, "unchanged": 0, "changed": 0, "blocked": 0}, out
    x = next(r for r in out["rows"] if r["rowNumber"] == 4)
    assert x["incoming"]["status"] == "Present" and x["incoming"]["checkIn"] is None  # the letter decides the status, one punch kept
    assert next(r for r in out["rows"] if r["rowNumber"] == 2)["incoming"]["hours"] == 9.0  # a number, not text
    assert c.get("/api/attendance", params={"from": D1, "to": D2}, headers=at["hr"]).json()["rows"] == []  # nothing saved
    s = c.post(IMP, params={"dry_run": False}, json=_rows(at), headers=at["hr"])
    assert s.status_code == 200, s.text
    assert s.json()["import"]["inserted"] == 4
    again = c.post(IMP, params={"dry_run": False}, json=_rows(at), headers=at["hr"]).json()
    assert again["import"]["inserted"] == 0 and again["import"]["unchanged"] == 4  # no duplicates
    reg = c.get("/api/attendance", params={"from": D1, "to": D2}, headers=at["admin"]).json()  # "another laptop": another sign-in
    assert len(reg["rows"]) == 4 and reg["latestImport"]["fileName"] == "test.xlsx" and reg["latestImport"]["importedBy"] == "hr@att.test"
    xrow = next(r for r in reg["rows"] if r["biometricCode"] == "X")
    assert "X · Missing biometric record" in xrow["issues"]  # goes to HR review
    exc = c.get("/api/attendance", params={"from": D1, "to": D2, "exceptions": True}, headers=at["hr"]).json()["rows"]
    assert [r["id"] for r in exc] == [xrow["id"]]
    latest = c.get("/api/attendance/imports/latest", headers=at["hr"]).json()
    assert latest["fileName"] == "test.xlsx" and latest["hoursSince"] == 0


def test_a_changed_row_changes_only_when_hr_ticks_it(app_client, at):
    c = app_client
    body = _rows(at)
    body["rows"][0] = {**body["rows"][0], "checkOut": f"{D1}T19:00"}
    body["rows"][1] = {**body["rows"][1], "remarks": "Late bus"}
    chk = c.post(IMP, params={"dry_run": True}, json=body, headers=at["hr"]).json()
    changed = [r for r in chk["rows"] if r["result"] == "changed"]
    assert [(r["rowNumber"], r["fields"]) for r in changed] == [(2, ["checkOut"]), (3, ["remarks"])]
    assert changed[0]["saved"]["checkOut"] == f"{D1}T18:00"  # HR sees saved and incoming values
    s = c.post(IMP, params={"dry_run": False}, json={**body, "confirm": [changed[0]["token"]]}, headers=at["hr"]).json()
    assert (s["import"]["replaced"], s["import"]["skipped"]) == (1, 1)
    reg = {r["employeeCode"] + r["date"]: r for r in c.get("/api/attendance", params={"date": D1}, headers=at["hr"]).json()["rows"]}
    asha, ravi = reg[at["asha"] + D1], reg[at["ravi"] + D1]
    assert asha["checkOut"] == f"{D1}T19:00" and asha["hours"] == 10.0 and asha["editVersion"] == 2
    assert ravi["remarks"] is None  # not ticked: kept
    hist = c.get(f"/api/attendance/{asha['id']}/history", headers=at["hr"]).json()
    assert hist[0]["kind"] == "import" and hist[0]["before"]["checkOut"] == f"{D1}T18:00"
    stale = c.post(IMP, params={"dry_run": False}, json={**body, "confirm": [changed[0]["token"]]}, headers=at["hr"]).json()
    assert stale["import"]["replaced"] == 0  # an old tick does not apply to the new saved values


def test_letter_codes_and_the_leaving_date(app_client, at):
    c = app_client
    today = TODAY.isoformat()
    rows = [
        {"rowNumber": 2, "employeeCode": at["ravi"], "date": today, "biometricCode": "L"},  # his job ends today: allowed
        {"rowNumber": 3, "employeeCode": at["asha"], "date": today, "biometricCode": "L"},  # still employed: HR review
        {"rowNumber": 4, "employeeCode": at["asha"], "date": today, "biometricCode": "Q"},  # unknown code (and a duplicate)
        {"rowNumber": 5, "employeeCode": "NOBODY-9", "date": today, "status": "Present"},
        {"rowNumber": 6, "employeeCode": at["asha"], "date": D1, "biometricCode": "A", "checkIn": f"{D1}T09:00"},
        {"rowNumber": 7, "employeeCode": at["asha"], "date": "2000-01-01", "status": "Present"},
    ]
    out = c.post(IMP, params={"dry_run": True}, json={"from": D1, "to": today, "rows": rows}, headers=at["hr"]).json()
    res = {r["rowNumber"]: r for r in out["rows"]}
    assert res[2]["result"] == "new" and res[2]["incoming"]["status"] == "Employment ended"
    assert "L requires a leaving date" in " ".join(res[3]["issues"])
    assert "Unknown biometric code Q." in res[4]["issues"] and "Duplicate employee/date in this file" in res[4]["issues"]
    assert "Unknown employee code" in res[5]["issues"][0]
    assert "A conflicts with a recorded punch" in res[6]["issues"]
    assert any("selected date range" in i for i in res[7]["issues"])
    refused = c.post(IMP, params={"dry_run": False}, json={"from": D1, "to": today, "rows": rows}, headers=at["hr"])
    assert refused.status_code == 422 and "blocked" in refused.text
    ok = c.post(IMP, params={"dry_run": False}, json={"from": D1, "to": today, "rows": rows, "skipBlocked": True}, headers=at["hr"]).json()
    assert ok["import"]["inserted"] == 1 and ok["import"]["skipped"] == 5
    tomorrow = (TODAY + timedelta(days=2)).isoformat()
    r = c.post(IMP, params={"dry_run": True}, json={"from": tomorrow, "rows": rows}, headers=at["hr"])
    assert r.status_code == 422 and "future" in r.text
    job_gone = c.post(IMP, params={"dry_run": True}, json={"from": D1, "to": D1, "rows": [
        {"employeeCode": at["ravi"], "date": D1, "biometricCode": "N"}]}, headers=at["hr"]).json()["rows"][0]
    assert "N conflicts with the recorded joining date" in job_gone["issues"]


def test_hr_correction_needs_a_reason_and_keeps_the_old_values(app_client, at):
    c = app_client
    reg = c.get("/api/attendance", params={"date": D2}, headers=at["hr"]).json()["rows"]
    x = next(r for r in reg if r["biometricCode"] == "X")
    url = f"/api/attendance/{x['id']}/correction"
    for body, text in (({"status": "Present", "reason": ""}, "reason"),
                       ({"status": "Present", "checkIn": f"{D2}T10:00", "checkOut": f"{D2}T09:00", "reason": "r"}, "valid times in order"),
                       ({"status": "Absent", "checkIn": f"{D2}T09:00", "checkOut": f"{D2}T17:00", "reason": "r"}, "Only Present or Half day"),
                       ({"status": "Sleeping", "reason": "r"}, "supported attendance status")):
        r = c.post(url, json={**body, "editVersion": x["editVersion"]}, headers=at["hr"])
        assert r.status_code == 422 and text in r.text, (body, r.text)
    assert c.post(url, json={"status": "Present", "reason": "r", "editVersion": 99}, headers=at["hr"]).status_code == 409
    keep = c.post(url, json={"status": "Present", "checkOut": f"{D2}T04:37", "reason": "Checked CCTV: was at work", "editVersion": x["editVersion"]},
                  headers=at["hr"])
    assert keep.status_code == 200, keep.text
    k = keep.json()
    assert k["biometricCode"] == "X" and k["issues"] == [] and k["reviewedBy"] == "hr@att.test"  # HR's decision clears the alert
    fix = c.post(url, json={"status": "Present", "checkIn": f"{D2}T08:00", "checkOut": f"{D2}T16:30", "reason": "Gate register",
                            "editVersion": k["editVersion"]}, headers=at["hr"]).json()
    assert fix["hours"] == 8.5 and fix["biometricCode"] is None and fix["source"] == "HR correction"
    hist = c.get(f"/api/attendance/{x['id']}/history", headers=at["hr"]).json()
    assert [h["reason"] for h in hist] == ["Checked CCTV: was at work", "Gate register"] and hist[1]["before"]["biometricCode"] == "X"
    audit = c.get("/api/setup/audit", params={"resource": "attendance", "rid": x["id"]}, headers=at["admin"]).json()["items"]
    assert len([a for a in audit if a["action"] == "change"]) == 2
    old = c.post(IMP, params={"dry_run": True}, json=_rows(at), headers=at["hr"]).json()
    row = next(r for r in old["rows"] if r["rowNumber"] == 4)
    assert row["result"] == "changed"  # the old file shows the corrected record as changed; it stays unless HR ticks it


def test_the_wrong_role_and_another_client(app_client, at):
    c = app_client
    for who in ("emp", "hod"):
        assert c.post(IMP, params={"dry_run": True}, json=_rows(at), headers=at[who]).status_code == 403
        assert c.get("/api/attendance", params={"date": D1}, headers=at[who]).status_code == 403
    one = c.get("/api/attendance", params={"date": D1}, headers=at["hr"]).json()["rows"][0]
    assert c.post(f"/api/attendance/{one['id']}/correction", json={"status": "Absent", "reason": "x", "editVersion": one["editVersion"]},
                  headers=at["emp"]).status_code == 403
    b = at["other_client"]
    assert c.get("/api/attendance", params={"date": D1}, headers=b).json()["rows"] == []
    assert c.get(f"/api/attendance/{one['id']}/history", headers=b).status_code == 404
    assert c.post(f"/api/attendance/{one['id']}/correction", json={"status": "Absent", "reason": "x", "editVersion": one["editVersion"]},
                  headers=b).status_code == 404
    found = c.post(IMP, params={"dry_run": True}, json=_rows(at), headers=b).json()["rows"]
    assert all("Unknown employee code" in r["issues"][0] for r in found)  # another client's employees are not found
