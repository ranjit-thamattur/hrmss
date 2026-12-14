"""Postman collection for COMPANY SETUP only (decided 4-Dec: sign-in, users and roles are Cognito's job).

    python scripts/make_wizard_postman.py
      -> postman/Company-Setup.postman_collection.json      (synthetic "Demo Coast Group" from postman/samples/demo-company-setup.json)
         postman/company-setup-local.postman_environment.json  (http://localhost:8001; change baseUrl to your own test stack)

    python scripts/make_wizard_postman.py --setup hotel-vivek.company-setup.json --out hv-company-setup.postman_collection.json
      -> the same collection with another wizard JSON as the body (keep client files OUT of the repo)

Before running it on a fresh laptop deployment, create the admin once:
    docker compose -p <your test project> exec api python -m app.admin local-admin setup.admin@example.com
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


PRINT = ("const o = pm.response.json(); console.log(o.message); console.log('created', JSON.stringify(o.created));"
         " (o.errors||[]).forEach(e => console.log('ERROR', e.step, e.item, e.message));"
         " (o.left_for_client||[]).forEach(e => console.log('later', e.step, e.item, e.message));")


def build(doc: dict, title: str) -> dict:
    cs = doc["companySetup"]
    first, first_outlet = cs["entities"][0]["code"], cs["outlets"][0]["code"]
    broken = json.loads(json.dumps(doc))
    broken["companySetup"]["outlets"][0]["category"] = "Spaceport"
    submit = "/api/setup/wizard/submit"
    return {
        "info": {"name": title, "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
                 "description": "Company setup only. Sign-in, users and roles are Cognito's job (Renjith); this collection starts with "
                                "a token.\n\nThe wizard screens keep every step in the browser and send ONE request at the last step "
                                "with the whole JSON: dry_run=true checks it, dry_run=false saves all of it or none of it. Entities and "
                                "outlets nest to any depth (field 'parent'); outlets of different companies can share a site "
                                "('sites' + 'site'). The console's own export keys (parentEntityId, parentOutletId, employeeImport) are accepted.\n\nRun on a fresh deployment. Synthetic data unless generated from a client file."},
        "variable": [{"key": "token", "value": ""}],
        "item": [
            {"name": "0. Token (laptop only)", "description":
                "In AWS the user signs in on Cognito's page and the screens get a token. On a laptop, create the admin once:\n"
                "docker compose -p <your test project> exec api python -m app.admin local-admin setup.admin@example.com", "item": [
                req("0.1 Get a token (laptop stand-in for the Cognito sign-in)", "POST", "/api/auth/login",
                    {"email": "{{adminEmail}}", "password": "{{adminPassword}}"}, auth=False,
                    tests=ev("[200]", save("token", f"{J}.token"),
                             f"pm.test('got a token (run app.admin local-admin first)', () => pm.expect({J}.token).to.be.a('string'));")),
            ]},
            {"name": "1. Company setup: the wizard's final step (ONE request)", "description":
                "Steps 1-9 on screen only keep data in the browser. Only the last step calls the server, with this body.", "item": [
                req("1.1 Check (dry_run=true): nothing saved", "POST", submit, doc, query={"dry_run": "true"},
                    tests=ev("[200]", PRINT, f"pm.test('nothing saved', () => pm.expect({J}.saved).to.eql(false));",
                             f"pm.test('no problems', () => pm.expect({J}.errors).to.eql([]));")),
                req("1.2 Check with one mistake (unknown outlet category): the error names the outlet", "POST", submit, broken,
                    query={"dry_run": "true"},
                    tests=ev("[200]", PRINT, f"pm.test('problem found', () => pm.expect({J}.errors.length).to.be.above(0));")),
                req("1.3 Submit (dry_run=false): all or nothing", "POST", submit, doc, query={"dry_run": "false"},
                    tests=ev("[200]", PRINT, f"pm.test('saved', () => pm.expect({J}.saved).to.eql(true));")),
                req("1.4 Submit again: nothing duplicated (only new records are ever added)", "POST", submit, doc, query={"dry_run": "false"},
                    tests=ev("[200]", PRINT, f"pm.test('nothing new created', () => pm.expect({J}.created).to.eql({{}}));")),
            ]},
            {"name": "2. Check the result", "item": [
                req("2.1 Review: the whole tree (any depth), blockers, warnings", "GET", "/api/setup/review"),
                req("2.2 Legal entities", "GET", "/api/setup/legal-entities", query={"size": 100}),
                req(f"2.3 One entity: {first}", "GET", "/api/setup/legal-entities", query={"code": first}),
                req("2.4 Sites (one site can hold outlets of several companies)", "GET", "/api/setup/locations", query={"size": 100}),
                req("2.5 Outlets", "GET", "/api/setup/outlets", query={"size": 100}),
                req(f"2.6 One outlet: {first_outlet}", "GET", "/api/setup/outlets", query={"code": first_outlet}),
                req("2.7 Departments", "GET", "/api/setup/departments"),
                req("2.8 Designations", "GET", "/api/setup/designations"),
                req("2.9 Shifts", "GET", "/api/hr/shifts"),
                req("2.10 Employee number series", "GET", "/api/setup/number-series"),
                req("2.11 Employees: people", "GET", "/api/setup/persons", query={"size": 100}),
                req("2.12 Employees: jobs (each placed at an outlet; the site follows)", "GET", "/api/hr/employment-assignments", query={"size": 100}),
                req("2.13 Statutory registrations", "GET", "/api/setup/statutory-registrations"),
                req("2.14 Audit: who saved what, when", "GET", "/api/setup/audit"),
            ]},
        ],
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--setup", default=str(ROOT / "postman/samples/demo-company-setup.json"))
    ap.add_argument("--out", default=str(ROOT / "postman/Company-Setup.postman_collection.json"))
    ap.add_argument("--title", default=None)
    a = ap.parse_args()
    doc = json.loads(Path(a.setup).read_text(encoding="utf-8"))
    doc = {k: v for k, v in doc.items() if not k.startswith("_")}
    title = a.title or f"Peak HRMS - company setup ({doc['group'].get('name', 'demo')})"
    Path(a.out).write_text(json.dumps(build(doc, title), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    env = {"name": "Peak HRMS company setup (localhost:8001)", "values": [
        {"key": "baseUrl", "value": "http://localhost:8001", "enabled": True},
        {"key": "adminEmail", "value": "setup.admin@example.com", "enabled": True},
        {"key": "adminPassword", "value": "Peak@12345", "enabled": True}]}
    (ROOT / "postman/company-setup-local.postman_environment.json").write_text(json.dumps(env, indent=2) + "\n", encoding="utf-8")
    print("wrote", a.out)


if __name__ == "__main__":
    main()
