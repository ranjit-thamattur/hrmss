#!/usr/bin/env python3
"""Load the platform console's onboarding JSON into a running HRMS deployment.

Neeraj's console exports two files (no backend needed to make them):
  <code>-group-onboarding-*.json   format peak-hrms.group-onboarding-preview  (six-step group wizard)
  <code>-company-setup-*.json      format peak-hrms.setup-preview             (ten-step company setup)

This script turns them into the backend calls, in order:
  0. prints the client.yaml block the deployment must have (the console does NOT create a deployment:
     each client is its own database + AWS account, provisioned by infrastructure; first-run then hands
     it to the client's first admin)
  1. PUT  /api/setup/branding
  2. POST /api/setup/legal-entities   group node (GROUP, not an employer), then each company under it
  3. POST /api/setup/outlets          top-level outlets first (each gets its own site), then outlets inside them
  4. POST /api/setup/departments, department-entities, designations, grades, employment-types,
          shifts, weekly-offs, number-series
  5. GET  /api/setup/review           prints what still blocks go-live

Blank identifiers (PAN, GSTIN, registration numbers, bank accounts) are skipped, never invented: they are
entered in QA by the client. Codes that already exist (409) are looked up and reused, so a re-run is safe.

Usage (standard library only):
  python scripts/apply_onboarding_json.py --setup hv-company-setup.json --group hv-group-onboarding.json            # dry run
  python scripts/apply_onboarding_json.py --setup ... --group ... --base-url http://localhost:8001 --token "$TOKEN"  # apply
The token is the admin's bearer token (POST /api/auth/login after first-run).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

CATEGORY = {"hotel": "HOTEL", "restaurant": "REST", "bar and restaurant": "BAR", "café": "CAFE", "cafe": "CAFE",
            "catering": "CATER", "banquet": "BANQ", "production (b2b)": "PROD", "head office": "HO"}
EMPLOYMENT = {"permanent": "PERM", "probation": "PROB", "contract": "CON", "trainee": "TRN", "intern": "INT"}
COUNTRY = {"india": "IN"}
MONTH = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                      "september", "october", "november", "december"], 1)}


class Api:
    def __init__(self, base: str | None, token: str | None):
        self.base, self.token, self.fake_rid = (base or "").rstrip("/"), token, 1000
        self.dry = not (base and token)

    def call(self, method: str, path: str, body: dict | None = None, ok_409: bool = False) -> dict:
        shown = json.dumps(body, ensure_ascii=False) if body is not None else ""
        print(f"  {method:4} {path} {shown}")
        if self.dry:
            self.fake_rid += 1
            return {"rid": self.fake_rid, "location_rid": self.fake_rid + 500, "items": [{"rid": 31}]}
        req = urllib.request.Request(self.base + path, method=method,
                                     data=json.dumps(body).encode() if body is not None else None,
                                     headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            text = e.read().decode(errors="replace")
            if e.code == 409 and ok_409:
                print("       already there, reusing it")
                return {"_exists": True}
            if e.code == 202:
                return json.loads(text or "{}")
            sys.exit(f"\nStopped: {method} {path} returned {e.code}: {text}")

    def find(self, resource: str, **filters) -> dict:
        res = self.call("GET", f"/api/setup/{resource}?" + urllib.parse.urlencode(filters))
        items = res.get("items") or []
        if not items:
            sys.exit(f"\nStopped: no {resource} matching {filters}")
        return items[0]

    def make(self, resource: str, body: dict, code: str | None = None) -> int:
        body = {k: v for k, v in body.items() if v not in (None, "", [], "—")}
        res = self.call("POST", f"/api/setup/{resource}", body, ok_409=True)
        if res.get("_exists"):
            res = self.find(resource, code=code or body["code"])
        return res["rid"]


def client_yaml(group: dict) -> str:
    country = COUNTRY.get(str(group.get("country", "")).lower(), group.get("country", ""))
    fy = MONTH.get(str(group.get("fiscal", "april")).lower(), 4)
    return (f"client:\n  code: {group.get('code')}\n  name: {group.get('name')}\n  country: {country}\n"
            f"  default_currency: {group.get('currency', 'INR')}\n  financial_year_start_month: {fy}\n"
            f"  industry: {group.get('industry', '')}\n  time_zone: {group.get('timezone', 'Asia/Kolkata')}\n")


def minutes(text) -> int:
    m = re.search(r"\d+", str(text or ""))
    return int(m.group()) if m else 0


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--setup", required=True, help="company setup JSON (peak-hrms.setup-preview)")
    ap.add_argument("--group", help="group onboarding JSON (peak-hrms.group-onboarding-preview); optional")
    ap.add_argument("--base-url", help="e.g. http://localhost:8001 (omit for a dry run)")
    ap.add_argument("--token", help="admin bearer token (omit for a dry run)")
    ap.add_argument("--from", dest="valid_from", help="start date for every record (default: effectiveFrom in the file)")
    a = ap.parse_args()

    setup_doc = json.load(open(a.setup, encoding="utf-8"))
    if setup_doc.get("format") != "peak-hrms.setup-preview" or setup_doc.get("schemaVersion") != 1:
        sys.exit("--setup is not a peak-hrms.setup-preview v1 file")
    group = dict(setup_doc.get("group") or {})
    if a.group:
        g = json.load(open(a.group, encoding="utf-8"))
        if g.get("format") != "peak-hrms.group-onboarding-preview" or g.get("schemaVersion") != 1:
            sys.exit("--group is not a peak-hrms.group-onboarding-preview v1 file")
        for key in ("groupProfile", "brandExperience", "modulesDefaults"):  # not primaryAdmin: its "name" is a person
            group.update({k: v for k, v in g["steps"].get(key, {}).items() if not isinstance(v, (list, dict))})
    cs = setup_doc["companySetup"]
    start = a.valid_from or cs.get("effectiveFrom") or "2026-04-01"
    api = Api(a.base_url, a.token)
    print("DRY RUN (no --base-url/--token): nothing is sent.\n" if api.dry else f"Applying to {api.base}\n")

    print("0. client.yaml for this deployment (infrastructure sets it; check it matches POST /api/first-run/verify):")
    print("   " + client_yaml(group).replace("\n", "\n   "))

    print("1. Branding")
    api.call("PUT", "/api/setup/branding", {k: v for k, v in {"display_name": group.get("appName"), "tagline": group.get("welcome"),
                                                               "accent_colour": group.get("accent")}.items() if v})

    print("\n2. Entity tree")
    states: dict[str, int] = {}

    def state(name: str) -> int:
        if name not in states:
            states[name] = api.find("states", name=name)["rid"]
        return states[name]

    first_state = cs["entities"][0]["state"] if cs.get("entities") else "Tamil Nadu"
    group_code = f"{group.get('code', 'GRP')}G"
    group_rid = api.make("legal-entities", {"code": group_code, "registered_name": group.get("name"), "entity_level": "GROUP",
                                            "is_employer": False, "state_rid": state(first_state), "valid_from": start})
    ents: dict[str, int] = {}
    for e in cs.get("entities", []):
        ents[e["id"]] = api.make("legal-entities", {
            "code": e["code"], "registered_name": e["name"], "short_name": e.get("short"), "parent_legal_entity_rid": group_rid,
            "entity_level": "COMPANY", "constitution": e.get("constitution"), "pan": e.get("pan"), "tan": e.get("tan"),
            "gstin": e.get("gstin"), "cin": e.get("cin"), "state_rid": state(e.get("state") or first_state), "valid_from": start})
    code_to_ent = {e["code"]: ents[e["id"]] for e in cs.get("entities", [])}

    print("\n3. Outlets (top-level first; an outlet inside another shares its site)")
    outs: dict[str, dict] = {}
    by_name = {o["name"]: o for o in cs.get("outlets", [])}
    ordered = sorted(cs.get("outlets", []), key=lambda o: o.get("inside", "—") not in ("—", "", None))
    for o in ordered:
        cat = CATEGORY.get(o.get("category", "").lower())
        if not cat:
            sys.exit(f"Outlet {o['code']}: category '{o.get('category')}' is not in the masters list")
        body = {"code": o["code"], "name": o["name"], "legal_entity_rid": ents[o["entity"]], "category": cat,
                "city": o.get("city"), "pincode": o.get("pincode"), "valid_from": start}
        parent = by_name.get(o.get("inside"))
        if parent:
            body.update(parent_outlet_rid=outs[parent["id"]]["rid"], location_rid=outs[parent["id"]]["location_rid"])
        else:
            body["state_rid"] = state(o.get("state") or first_state)
        res_rid = api.make("outlets", body)
        rec = api.call("GET", f"/api/setup/outlets/{res_rid}") if not api.dry else {"rid": res_rid, "location_rid": res_rid + 500}
        outs[o["id"]] = {"rid": res_rid, "location_rid": rec.get("location_rid")}

    print("\n4. Organisation")
    deps = {}
    for d in cs.get("departments", []):
        deps[d["code"]] = api.make("departments", {"code": d["code"], "name": d["name"], "valid_from": start})
        for ec in d.get("entities", []):
            if ec in code_to_ent:
                api.call("POST", "/api/setup/department-entities",
                         {"department_rid": deps[d["code"]], "legal_entity_rid": code_to_ent[ec], "valid_from": start}, ok_409=True)
    for g in cs.get("grades", []):
        api.make("grades", {"code": g["code"], "name": g["name"], "level": g.get("level"), "valid_from": start})
    for x in cs.get("designations", []):
        api.make("designations", {"code": x["code"], "title": x["name"], "job_family": x.get("department"), "valid_from": start})
    for t in cs.get("employmentTypes", []):
        name = t if isinstance(t, str) else t["name"]
        api.make("employment-types", {"code": EMPLOYMENT.get(name.lower(), name[:4].upper()), "name": name, "valid_from": start})
    for s in cs.get("shifts", []):
        api.make("shifts", {"code": s["code"], "name": s["name"], "start_time": s["start"], "end_time": s["end"],
                            "break_minutes": minutes(s.get("break")), "valid_from": start})
    for w in cs.get("weeklyOffs", []):
        if not w.get("days"):
            print(f"  skip weekly off {w['code']}: no 'days' in the file")
            continue
        api.make("weekly-offs", {"code": w["code"], "name": w["name"], "days_off": w["days"], "valid_from": start})
    num = cs.get("numbering") or {}
    if num.get("mode") == "group":
        gs = num.get("groupSeries") or {"prefix": f"{group.get('code', 'HV')}-", "digits": 5, "next": 1}
        api.make("number-series", {"code": "EMP", "object": "employee", "prefix": gs["prefix"], "padding": gs["digits"],
                                   "start_number": gs["next"], "valid_from": start})
    else:
        for s in num.get("series", []):
            api.make("number-series", {"code": f"EMP-{s['prefix'].rstrip('-')}", "object": "employee", "legal_entity_rid": ents[s["entity"]],
                                       "prefix": s["prefix"], "padding": s["digits"], "start_number": s["next"], "valid_from": start})

    todo = [f"{r['type']} for {r['entity'].upper()}" for r in cs.get("registrations", []) if not r.get("number")]
    todo += [f"{b['usage']} bank account for {b['entity'].upper()}" for b in cs.get("banks", []) if not b.get("ifsc")]
    todo += [f"PAN for {e['code']}" for e in cs.get("entities", []) if not e.get("pan")]
    if todo:
        print("\nLeft for the client to enter in QA (blank in the file, never invented):\n  - " + "\n  - ".join(todo))

    print("\n5. Review")
    review = api.call("GET", "/api/setup/review")
    if not api.dry:
        print(f"  can_go_live: {review.get('can_go_live')}")
        for i in review.get("issues", []):
            print(f"  - [{i.get('severity', '')}] step {i.get('step', '')}: {i.get('message') or i.get('issue_code')}")


if __name__ == "__main__":
    main()
