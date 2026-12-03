"""Postman collection that shows how Neeraj's wizard screens talk to the API: one final submit, not a POST per step.

    python scripts/make_wizard_postman.py
      -> postman/Wizard-Final-Submit.postman_collection.json   (synthetic "Demo Coast Group" from postman/samples/demo-company-setup.json)
         postman/wizard-local.postman_environment.json         (http://localhost:8001, the empty deployment)

    python scripts/make_wizard_postman.py --setup hotel-vivek.company-setup.json --out hv-wizard.postman_collection.json
      -> the same collection with another wizard JSON as the body (keep client files OUT of the repo)

Run it on a fresh deployment (first-run needed). Each request saves what the next one needs, so the demo is "Send, read".
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
J = "pm.response.json()"


def ev(codes: str, *lines: str) -> list[dict]:
    return [{"listen": "test", "script": {"type": "text/javascript", "exec": [
        f"pm.test('status {codes}', () => pm.expect({codes}).to.include(pm.response.code));", *lines]}}]


def save(var: str, expr: str) -> str:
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
        r["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2, ensure_ascii=False), "options": {"raw": {"language": "json"}}}
    return {"name": name, "request": r, "event": tests or ev("[200]")}


def build(doc: dict, title: str) -> dict:
    cs = doc["companySetup"]
    first = cs["entities"][0]["code"]
    first_outlet = next(o["code"] for o in cs["outlets"] if o.get("inside") in (None, "", "—"))
    printout = ("const o = pm.response.json(); console.log(o.message); console.log('created', JSON.stringify(o.created));"
                " (o.errors||[]).forEach(e => console.log('ERROR', e.step, e.item, e.message));"
                " (o.left_for_client||[]).forEach(e => console.log('later', e.step, e.item, e.message));")
    return {
        "info": {"name": title, "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
                 "description": "How the wizard screens use the API.\n\n"
                                "1. Platform console (Peak AWS): the six-step group wizard produces the group JSON; it is stored (S3) and "
                                "infrastructure provisions the client's own deployment from it. No client API is called here.\n"
                                "2. First-run on the client's deployment: setup token -> first admin -> sign in.\n"
                                "3. Company setup wizard: the screens keep every step in the browser; at the LAST step they send ONE "
                                "request with the whole JSON. dry_run=true checks it, dry_run=false saves all of it or none of it.\n"
                                "4. Check the result.\n\nRun on a fresh deployment. All data synthetic unless you generated it from a client file."},
        "variable": [{"key": k, "value": ""} for k in ("tempPassword", "session", "token")],
        "item": [
            {"name": "1. Platform console (Peak AWS) - no client API", "description":
                "The six-step group wizard (group profile, brand, company structure, modules, primary admin, review) saves the "
                "group JSON (peak-hrms.group-onboarding-preview). It is stored in Peak's AWS (S3) and used to provision the client's "
                "own deployment (client.yaml + database + AWS account). Provisioning is infrastructure work (Renjith).", "item": [
                req("Branding before anyone signs in (public)", "GET", "/api/branding", auth=False)]},
            {"name": "2. First-run (client deployment)", "item": [
                req("2.1 Is first-run needed?", "GET", "/api/first-run", auth=False,
                    tests=ev("[200]", f"pm.test('fresh deployment', () => pm.expect({J}.needed).to.eql(true));")),
                req("2.2 Verify the setup token -> deployment details from client.yaml", "POST", "/api/first-run/verify",
                    {"token": "{{setupToken}}"}, auth=False),
                req("2.3 Create the first admin (temporary password shown once)", "POST", "/api/first-run/admin",
                    {"token": "{{setupToken}}", "details_confirmed": True, "full_name": "Demo Admin", "email": "{{adminEmail}}",
                     "mobile": "+91 90000 00001"}, auth=False, tests=ev("[201]", save("tempPassword", f"{J}.temporary_password"))),
                req("2.4 Sign in -> asked for a new password", "POST", "/api/auth/login",
                    {"email": "{{adminEmail}}", "password": "{{tempPassword}}"}, auth=False,
                    tests=ev("[200]", save("session", f"{J}.session"))),
                req("2.5 Set own password -> signed in", "POST", "/api/auth/new-password",
                    {"email": "{{adminEmail}}", "new_password": "{{newPassword}}", "session": "{{session}}"}, auth=False,
                    tests=ev("[200]", save("token", f"{J}.token"))),
            ]},
            {"name": "3. Company setup wizard - final step (ONE request)", "description":
                "Steps 1-9 on screen only keep data in the browser. Only the last step calls the server, with this body.", "item": [
                req("3.1 Final step: check (dry_run=true) - nothing saved", "POST", "/api/setup/wizard/submit", doc,
                    query={"dry_run": "true"}, tests=ev("[200]", printout,
                    f"pm.test('nothing saved', () => pm.expect({J}.saved).to.eql(false));",
                    f"pm.test('no problems', () => pm.expect({J}.errors).to.eql([]));")),
                req("3.2 Final step: submit (dry_run=false) - all or nothing", "POST", "/api/setup/wizard/submit", doc,
                    query={"dry_run": "false"}, tests=ev("[200]", printout, f"pm.test('saved', () => pm.expect({J}.saved).to.eql(true));")),
                req("3.3 Submit again -> refused, nothing duplicated (422)", "POST", "/api/setup/wizard/submit", doc,
                    query={"dry_run": "false"}, tests=ev("[422]", f"pm.test('not saved', () => pm.expect({J}.saved).to.eql(false));")),
            ]},
            {"name": "4. Check the result", "item": [
                req("4.1 Review: tree, blockers (PAN, salary account: entered by the client)", "GET", "/api/setup/review"),
                req("4.2 Companies (with the group on top)", "GET", "/api/setup/legal-entities"),
                req(f"4.3 One company: {first}", "GET", "/api/setup/legal-entities", query={"code": first}),
                req("4.4 Outlets (an outlet inside another shares its site)", "GET", "/api/setup/outlets", query={"size": 100}),
                req(f"4.5 One outlet: {first_outlet}", "GET", "/api/setup/outlets", query={"code": first_outlet}),
                req("4.6 Departments", "GET", "/api/setup/departments"),
                req("4.7 Shifts", "GET", "/api/setup/shifts"),
                req("4.8 Audit: who saved what, when", "GET", "/api/setup/audit"),
            ]},
        ],
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--setup", default=str(ROOT / "postman/samples/demo-company-setup.json"))
    ap.add_argument("--out", default=str(ROOT / "postman/Wizard-Final-Submit.postman_collection.json"))
    ap.add_argument("--title", default=None)
    a = ap.parse_args()
    doc = json.loads(Path(a.setup).read_text(encoding="utf-8"))
    doc = {k: v for k, v in doc.items() if not k.startswith("_")}
    title = a.title or f"Peak HRMS - wizard final submit ({doc['group'].get('name', 'demo')})"
    Path(a.out).write_text(json.dumps(build(doc, title), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    env = {"name": "Peak HRMS wizard (localhost:8001)", "values": [
        {"key": "baseUrl", "value": "http://localhost:8001", "enabled": True},
        {"key": "setupToken", "value": "local-setup-token", "enabled": True},
        {"key": "adminEmail", "value": "demo.admin@example.com", "enabled": True},
        {"key": "newPassword", "value": "Demo@2026xy", "enabled": True}]}
    (ROOT / "postman/wizard-local.postman_environment.json").write_text(json.dumps(env, indent=2) + "\n", encoding="utf-8")
    print("wrote", a.out)


if __name__ == "__main__":
    main()
