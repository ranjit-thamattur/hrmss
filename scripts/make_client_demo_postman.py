"""Generate the Postman collection for the client-onboarding demo (docs/demo/CLIENT-ONBOARDING-DEMO.md).

    python scripts/make_client_demo_postman.py
      -> postman/Client-Onboarding-Demo.postman_collection.json
         postman/client-demo-sunrise.postman_environment.json

A new client (synthetic "Sunrise Hospitality", code SUN) on its own deployment at http://localhost:8001:
first-run -> sign-in -> branding -> company setup steps 1-10 -> go-live. Every request saves the ids the next one needs,
so the demo is "click Send, read the response". Run it once per fresh database (docker compose ... down -v resets it).
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "postman"


def ev(code: str, *lines: str) -> list[dict]:
    return [{"listen": "test", "script": {"type": "text/javascript", "exec": [
        f"pm.test('status {code}', () => pm.expect({code}).to.include(pm.response.code));", *lines]}}]


def save(var: str, expr: str = "pm.response.json().rid") -> str:
    return f"if (pm.response.code < 300) pm.collectionVariables.set('{var}', {expr});"


def req(name: str, method: str, path: str, body: dict | None = None, tests: list | None = None, auth: bool = True,
        query: dict | None = None, desc: str = "") -> dict:
    raw = "{{baseUrl}}" + path + ("?" + "&".join(f"{k}={v}" for k, v in query.items()) if query else "")
    url: dict = {"raw": raw, "host": ["{{baseUrl}}"], "path": path.strip("/").split("/")}
    if query:
        url["query"] = [{"key": k, "value": str(v)} for k, v in query.items()]
    r: dict = {"method": method, "url": url, "header": [], "description": desc,
               "auth": {"type": "bearer", "bearer": [{"key": "token", "value": "{{token}}", "type": "string"}]} if auth else {"type": "noauth"}}
    if body is not None:
        r["header"].append({"key": "Content-Type", "value": "application/json"})
        r["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2), "options": {"raw": {"language": "json"}}}
    return {"name": name, "request": r, "event": tests or ev("[200]")}


def folder(name: str, desc: str, items: list) -> dict:
    return {"name": name, "description": desc, "item": items}


S, L = "/api/setup", "/api/hr"
J = "pm.response.json()"

onboard = folder("A. Onboard the client (first-run)", "The vendor has deployed Sunrise Hospitality from its client.yaml and given the "
                 "client a one-time setup token. Nothing exists yet.", [
    req("A1 Branding before anyone signs in (public)", "GET", "/api/branding", auth=False),
    req("A2 Is first-run needed?", "GET", "/api/first-run", auth=False,
        tests=ev("[200]", f"pm.test('new client: first-run needed', () => pm.expect({J}.needed).to.eql(true));")),
    req("A3 Wrong token is refused (403)", "POST", "/api/first-run/verify", {"token": "guess"}, auth=False, tests=ev("[403]")),
    req("A4 Verify the setup token -> deployment details from client.yaml", "POST", "/api/first-run/verify", {"token": "{{setupToken}}"},
        auth=False, tests=ev("[200]", f"pm.test('Sunrise', () => pm.expect({J}.deployment.tenant_code).to.eql('SUN'));")),
    req("A5 Create the first master admin (temporary password shown once)", "POST", "/api/first-run/admin",
        {"token": "{{setupToken}}", "details_confirmed": True, "full_name": "Sunrise Demo Admin", "email": "{{adminEmail}}",
         "mobile": "+91 90000 70001"}, auth=False, tests=ev("[201]", save("tempPassword", f"{J}.temporary_password"))),
    req("A6 The token no longer works (409)", "POST", "/api/first-run/verify", {"token": "{{setupToken}}"}, auth=False, tests=ev("[409]")),
    req("A7 Sign in with the temporary password -> asked for a new one", "POST", "/api/auth/login",
        {"email": "{{adminEmail}}", "password": "{{tempPassword}}"}, auth=False,
        tests=ev("[200]", f"pm.test('new password required', () => pm.expect({J}.challenge).to.eql('NEW_PASSWORD_REQUIRED'));",
                 save("session", f"{J}.session"))),
    req("A8 Set own password -> signed in", "POST", "/api/auth/new-password",
        {"email": "{{adminEmail}}", "new_password": "{{newPassword}}", "session": "{{session}}"}, auth=False,
        tests=ev("[200]", save("token", f"{J}.token"))),
    req("A9 Who am I (roles and permissions come from the server)", "GET", "/api/auth/me"),
    req("A10 Branding: name, colours, theme", "PUT", f"{S}/branding",
        {"display_name": "Sunrise People", "tagline": "Good mornings at work", "primary_colour": "#C2410C", "accent_colour": "#0F766E",
         "theme": "light"}),
    req("A11 Review now: blockers, cannot go live yet", "GET", f"{S}/review",
        tests=ev("[200]", f"pm.test('blocked', () => pm.expect({J}.can_go_live).to.eql(false));")),
])

masters = folder("0A. Masters (from the release)", "Loaded automatically; nothing to type.", [
    req("Outlet categories", "GET", f"{S}/master-items", query={"master_type": "outlet_category", "size": 100}),
    req("Entity levels (Group, Legal entity, Sub-entity, Division)", "GET", f"{S}/master-items", query={"master_type": "entity_level"}),
    req("Registration types with their level (company / state / outlet)", "GET", f"{S}/master-items", query={"master_type": "registration_type"}),
    req("Tamil Nadu (GST code 33)", "GET", f"{S}/states", query={"code": "TN"}, tests=ev("[200]", save("tn", f"{J}.items[0].rid"))),
])

ent = folder("1. Legal entities: Group > Company > Sub-entity", "Decision 0008 #5: a sub-entity with its own PAN is a legal entity.", [
    req("1.1 Group (grouping only: no PAN, cannot employ)", "POST", f"{S}/legal-entities",
        {"code": "SUNG", "registered_name": "Sunrise Group", "short_name": "Sunrise", "entity_level": "GROUP", "is_employer": False,
         "valid_from": "2025-04-01", "change_reason": "Initial structure"}, tests=ev("[201]", save("groupRid"))),
    req("1.2 Company under the group", "POST", f"{S}/legal-entities",
        {"code": "SUNH", "registered_name": "Sunrise Hotels Private Limited", "short_name": "Sunrise Hotels", "parent_legal_entity_rid": "{{groupRid}}",
         "entity_level": "COMPANY", "constitution": "PVT_LTD", "incorporation_date": "2012-06-01", "pan": "AAACS1234S", "tan": "CHES12345S",
         "gstin": "33AAACS1234S1Z5", "state_rid": "{{tn}}", "registered_address": "1 Demo Beach Road, Chennai 600001", "valid_from": "2025-04-01"},
        tests=ev("[201]", save("hotelsRid"))),
    req("1.3 Sub-entity with its own PAN, under the company", "POST", f"{S}/legal-entities",
        {"code": "SUNR", "registered_name": "Sunrise Resorts LLP", "short_name": "Sunrise Resorts", "parent_legal_entity_rid": "{{hotelsRid}}",
         "entity_level": "SUB_ENTITY", "constitution": "LLP", "pan": "AAFFS5678R", "state_rid": "{{tn}}", "valid_from": "2025-04-01"},
        tests=ev("[201]", save("resortsRid"))),
    req("1.4 Same code again is refused (409, not case-sensitive)", "POST", f"{S}/legal-entities",
        {"code": "sunh", "registered_name": "Duplicate"}, tests=ev("[409]")),
    req("1.5 Authorised signatory (dated)", "POST", f"{S}/entity-signatories",
        {"legal_entity_rid": "{{hotelsRid}}", "name": "Synthetic Director", "designation": "Managing Director", "valid_from": "2025-04-01"},
        tests=ev("[201]")),
])

out = folder("2. Outlets (units)", "An outlet belongs to one employer entity and sits on a site; the site is created from the address.", [
    req("2.1 Hotel in Chennai (site created from the address)", "POST", f"{S}/outlets",
        {"code": "SUNH-CHN", "name": "Sunrise Beach Hotel", "legal_entity_rid": "{{hotelsRid}}", "category": "HOTEL", "state_rid": "{{tn}}",
         "city": "Chennai", "address": "1 Demo Beach Road", "pincode": "600001", "attendance_radius_m": 150, "valid_from": "2025-04-01"},
        tests=ev("[201]", save("hotelOutlet"), save("chnSite", f"{J}.location_rid"))),
    req("2.2 Cafe inside the hotel", "POST", f"{S}/outlets",
        {"code": "SUNH-CAFE", "name": "Sunrise Beach Cafe", "legal_entity_rid": "{{hotelsRid}}", "category": "CAFE", "location_rid": "{{chnSite}}",
         "parent_outlet_rid": "{{hotelOutlet}}", "valid_from": "2025-04-01"}, tests=ev("[201]")),
    req("2.3 Resort in Kodaikanal (the sub-entity's outlet)", "POST", f"{S}/outlets",
        {"code": "SUNR-KOD", "name": "Sunrise Lake Resort", "legal_entity_rid": "{{resortsRid}}", "category": "HOTEL", "state_rid": "{{tn}}",
         "city": "Kodaikanal", "pincode": "624101", "attendance_radius_m": 200, "valid_from": "2025-04-01"},
        tests=ev("[201]", save("kodSite", f"{J}.location_rid"))),
    req("2.4 The group cannot have outlets (422)", "POST", f"{S}/outlets",
        {"code": "SUNG-HO", "name": "Group office", "legal_entity_rid": "{{groupRid}}", "category": "HO", "state_rid": "{{tn}}"}, tests=ev("[422]")),
])

regs = folder("3. Registrations", "Today: per company + type (+ state). Outlet-level registrations, statuses and expiry alerts: PEAKHRMS-182.", [
    req("3.1 PF for Sunrise Hotels", "POST", f"{S}/statutory-registrations",
        {"legal_entity_rid": "{{hotelsRid}}", "type": "PF", "number": "TN/MAS/0012345/000", "valid_from": "2025-04-01"}, tests=ev("[201]")),
    req("3.2 ESI for Sunrise Hotels", "POST", f"{S}/statutory-registrations",
        {"legal_entity_rid": "{{hotelsRid}}", "type": "ESI", "number": "51000123450001001", "valid_from": "2025-04-01"}, tests=ev("[201]")),
    req("3.3 Professional tax, Tamil Nadu", "POST", f"{S}/statutory-registrations",
        {"legal_entity_rid": "{{hotelsRid}}", "type": "PT", "state_rid": "{{tn}}", "number": "PT-TN-SUNH-001", "valid_from": "2025-04-01"},
        tests=ev("[201]")),
])

banks = folder("4. Bank accounts", "Salary account per employer entity. IFSC check against RBI's list: PEAKHRMS-182.", [
    req("4.1 Salary account - Sunrise Hotels", "POST", f"{S}/bank-accounts",
        {"legal_entity_rid": "{{hotelsRid}}", "bank_name": "Demo Bank", "branch": "Adyar", "ifsc": "DEMO0001234", "account_number": "100200300400",
         "purpose": "salary"}, tests=ev("[201]")),
    req("4.2 Salary account - Sunrise Resorts", "POST", f"{S}/bank-accounts",
        {"legal_entity_rid": "{{resortsRid}}", "bank_name": "Demo Bank", "branch": "Kodaikanal", "ifsc": "DEMO0005678",
         "account_number": "500600700800", "purpose": "salary"}, tests=ev("[201]")),
])

org = folder("5. Departments, designations, grades", "", [
    req("5.1 Department: Front Office", "POST", f"{S}/departments", {"code": "FO", "name": "Front Office", "valid_from": "2025-04-01"},
        tests=ev("[201]", save("foDept"))),
    req("5.2 Front Office belongs to Sunrise Hotels", "POST", f"{S}/department-entities",
        {"department_rid": "{{foDept}}", "legal_entity_rid": "{{hotelsRid}}", "valid_from": "2025-04-01"}, tests=ev("[201]")),
    req("5.3 Front Office belongs to Sunrise Resorts", "POST", f"{S}/department-entities",
        {"department_rid": "{{foDept}}", "legal_entity_rid": "{{resortsRid}}", "valid_from": "2025-04-01"}, tests=ev("[201]")),
    req("5.4 Designation: Front Office Executive", "POST", f"{S}/designations",
        {"code": "FOE", "title": "Front Office Executive", "job_family": "Front Office", "valid_from": "2025-04-01"}, tests=ev("[201]", save("foeDesg"))),
    req("5.5 Grade G1", "POST", f"{L}/grades", {"code": "G1", "name": "Staff", "level": 1, "pay_min": 15000, "pay_max": 25000, "valid_from": "2025-04-01"},
        tests=ev("[201]", save("g1"))),
    req("5.6 Employment type: Permanent", "POST", f"{L}/employment-types",
        {"code": "PERM", "name": "Permanent", "statutory_types": ["PF", "ESI", "PT"], "valid_from": "2025-04-01"}, tests=ev("[201]", save("perm"))),
    req("5.7 Cost centre: Sunrise Hotels operations", "POST", f"{S}/cost-centres",
        {"code": "SUNH-OPS", "name": "Sunrise Hotels operations", "legal_entity_rid": "{{hotelsRid}}", "valid_from": "2025-04-01"}, tests=ev("[201]")),
])

num = folder("6. Employee numbering", "", [
    req("6.1 One series for the whole group: SUN-0001, SUN-0002 ...", "POST", f"{S}/number-series",
        {"code": "EMP", "object": "employee", "prefix": "SUN-", "padding": 4, "start_number": 1}, tests=ev("[201]", save("series"))),
    req("6.2 Preview the next number (nothing is used up)", "GET", f"{S}/number-series/{{{{series}}}}/preview"),
])

time_ = folder("7. Holidays, shifts, weekly offs", "Scope by state with outlet override, shifts by outlet with department override: PEAKHRMS-184.", [
    req("7.1 Tamil Nadu holidays 2026 for both sites", "POST", f"{S}/holiday-calendars",
        {"code": "TN-2026", "name": "Tamil Nadu 2026", "year": 2026, "location_rids": ["{{chnSite}}", "{{kodSite}}"], "valid_from": "2026-01-01",
         "holidays": [{"date": "2026-01-15", "name": "Pongal", "kind": "fixed"}, {"date": "2026-01-26", "name": "Republic Day", "kind": "fixed"},
                      {"date": "2026-08-15", "name": "Independence Day", "kind": "fixed"}, {"date": "2026-10-02", "name": "Gandhi Jayanti", "kind": "fixed"}]},
        tests=ev("[201]")),
    req("7.2 Shift: Morning 06:00-14:00", "POST", f"{L}/shifts",
        {"code": "MOR", "name": "Morning", "start_time": "06:00", "end_time": "14:00", "break_minutes": 30, "valid_from": "2025-04-01"},
        tests=ev("[201]", save("morShift"))),
    req("7.3 Weekly off: Sunday", "POST", f"{L}/weekly-offs", {"code": "SUN-OFF", "name": "Sunday off", "days_off": ["sunday"], "valid_from": "2025-04-01"},
        tests=ev("[201]", save("sunOff"))),
])

users = folder("8. Users and roles", "Roles and data scope are data; access to an entity covers everything below it.", [
    req("8.1 HR admin for the whole group (temporary password shown once)", "POST", "/api/users",
        {"email": "hr@sunrise.example", "display_name": "Sunrise HR", "roles": ["hr"], "scope_entity_rids": ["{{groupRid}}"]}, tests=ev("[201]")),
    req("8.2 Role permissions of this client", "GET", f"{S}/role-permissions", query={"role": "hr", "size": 100}),
])

emp = folder("9. First employee", "Core APIs: person + job. (The bulk Excel import is a client-package API - shown on Hotel Vivek.)", [
    req("9.1 Person", "POST", f"{S}/persons",
        {"first_name": "Asha", "last_name": "Demo", "gender": "female", "phone": "+91 90000 70002", "uan": "100200300401",
         "valid_from": "2025-06-01"}, tests=ev("[201]", save("personRid"))),
    req("9.2 Job at the Chennai hotel -> employee number SUN-0001", "POST", f"{L}/employment-assignments",
        {"person_rid": "{{personRid}}", "legal_entity_rid": "{{hotelsRid}}", "location_rid": "{{chnSite}}", "department_rid": "{{foDept}}",
         "designation_rid": "{{foeDesg}}", "grade_rid": "{{g1}}", "employment_type_rid": "{{perm}}", "shift_rid": "{{morShift}}",
         "weekly_off_rid": "{{sunOff}}", "pay_share": 100, "is_primary": True, "valid_from": "2025-06-01"},
        tests=ev("[201]", f"pm.test('numbered', () => pm.expect({J}.employee_number).to.eql('SUN-0001'));")),
    req("9.3 Salary account (encrypted)", "POST", f"{L}/employee-bank-accounts",
        {"person_rid": "{{personRid}}", "account_holder_name": "Asha Demo", "bank_name": "Demo Bank", "ifsc": "DEMO0001234",
         "account_number": "900800700600", "valid_from": "2025-06-01"}, tests=ev("[201]")),
])

golive = folder("10. Review and go live", "", [
    req("10.1 Review: the structure tree and checklist (no blockers now)", "GET", f"{S}/review",
        tests=ev("[200]", f"pm.test('ready', () => pm.expect({J}.can_go_live).to.eql(true));")),
    req("10.2 Save the review run", "POST", f"{S}/review/runs", tests=ev("[201]")),
    req("10.3 Go live", "POST", f"{S}/go-live", {"go_live_date": "2026-12-15", "note": "Demo go-live"}, tests=ev("[201]")),
    req("10.4 A second go-live is refused (409)", "POST", f"{S}/go-live", {"go_live_date": "2026-12-20"}, tests=ev("[409]")),
    req("10.5 Everything we did is in the audit log", "GET", f"{S}/audit", query={"size": 50}),
])

collection = {
    "info": {"name": "Client onboarding demo - Sunrise Hospitality (synthetic)",
             "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
             "description": "Onboard a new client (its own deployment at localhost:8001) and set up its company: first-run, sign-in, branding, "
                            "steps 0A-10, go-live. Run once per fresh database. Generated by scripts/make_client_demo_postman.py."},
    "item": [onboard, masters, ent, out, regs, banks, org, num, time_, users, emp, golive],
    "variable": [{"key": k, "value": ""} for k in ("token", "tempPassword", "session", "tn", "groupRid", "hotelsRid", "resortsRid", "hotelOutlet",
                                                     "chnSite", "kodSite", "foDept", "foeDesg", "g1", "perm", "series", "morShift", "sunOff", "personRid")],
}
env = {"name": "Sunrise demo client (localhost:8001)", "values": [
    {"key": "baseUrl", "value": "http://localhost:8001", "enabled": True},
    {"key": "setupToken", "value": "local-setup-token", "type": "secret", "enabled": True},
    {"key": "adminEmail", "value": "admin@sunrise.example", "enabled": True},
    {"key": "newPassword", "value": "Sunrise@2026", "type": "secret", "enabled": True},
]}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    (OUT / "Client-Onboarding-Demo.postman_collection.json").write_text(json.dumps(collection, indent=2), encoding="utf-8")
    (OUT / "client-demo-sunrise.postman_environment.json").write_text(json.dumps(env, indent=2), encoding="utf-8")
    print("Client onboarding demo:", json.dumps(collection).count('"request": {'), "requests ->", OUT)
