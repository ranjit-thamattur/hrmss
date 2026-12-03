"""Send the console's company-setup JSON to a deployment, the way the wizard's last step does.

The wizard keeps every step in the browser and posts ONE document at the end:
  POST /api/setup/wizard/submit?dry_run=true    check only, nothing saved
  POST /api/setup/wizard/submit?dry_run=false   save all of it in one transaction (or nothing, with the problems listed)

Files (the console's own export formats):
  --setup  <code>-company-setup-*.json     peak-hrms.setup-preview           (required: this is what is posted)
  --group  <code>-group-onboarding-*.json  peak-hrms.group-onboarding-preview (optional: only used to print client.yaml;
                                            on the platform side this file is what goes to S3 for provisioning)

Usage (standard library only):
  python scripts/apply_onboarding_json.py --setup hv-company-setup.json --group hv-group.json                          # offline: client.yaml + summary
  python scripts/apply_onboarding_json.py --setup ... --base-url http://localhost:8001 --token "$TOKEN"               # dry run on the server
  python scripts/apply_onboarding_json.py --setup ... --base-url http://localhost:8001 --token "$TOKEN" --save        # save
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

COUNTRY = {"india": "IN"}
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]


def client_yaml(group: dict) -> str:
    country = COUNTRY.get(str(group.get("country", "")).lower(), group.get("country", ""))
    fiscal = str(group.get("fiscal", "april")).lower()
    fy = MONTHS.index(fiscal) + 1 if fiscal in MONTHS else 4
    return (f"client:\n  code: {group.get('code')}\n  name: {group.get('name')}\n  country: {country}\n"
            f"  default_currency: {group.get('currency', 'INR')}\n  financial_year_start_month: {fy}\n"
            f"  industry: {group.get('industry', '')}\n  time_zone: {group.get('timezone', 'Asia/Kolkata')}\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--setup", required=True)
    ap.add_argument("--group")
    ap.add_argument("--base-url")
    ap.add_argument("--token")
    ap.add_argument("--save", action="store_true", help="save (default: dry run)")
    a = ap.parse_args()

    doc = json.loads(Path(a.setup).read_text(encoding="utf-8"))
    if doc.get("format") != "peak-hrms.setup-preview" or doc.get("schemaVersion") != 1:
        sys.exit("--setup is not a peak-hrms.setup-preview v1 file")
    group = dict(doc.get("group") or {})
    if a.group:
        g = json.loads(Path(a.group).read_text(encoding="utf-8"))
        for key in ("groupProfile", "brandExperience", "modulesDefaults"):  # not primaryAdmin: its "name" is a person
            group.update({k: v for k, v in g.get("steps", {}).get(key, {}).items() if not isinstance(v, (list, dict))})

    cs = doc.get("companySetup", {})
    print("client.yaml for this deployment (set by infrastructure; must match POST /api/first-run/verify):")
    print("  " + client_yaml(group).replace("\n", "\n  "))
    print(f"In the file: {len(cs.get('entities', []))} companies, {len(cs.get('outlets', []))} outlets, "
          f"{len(cs.get('departments', []))} departments, {len(cs.get('designations', []))} designations, {len(cs.get('shifts', []))} shifts")
    if not (a.base_url and a.token):
        print("\nNo --base-url/--token: nothing sent.")
        return

    url = a.base_url.rstrip("/") + "/api/setup/wizard/submit?dry_run=" + ("false" if a.save else "true")
    req = urllib.request.Request(url, method="POST", data=json.dumps(doc).encode(),
                                 headers={"Authorization": f"Bearer {a.token}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            out, code = json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        text = e.read().decode(errors="replace")
        try:
            out, code = json.loads(text), e.code
        except ValueError:
            sys.exit(f"{e.code}: {text}")
        if "message" not in out:
            sys.exit(f"{e.code}: {text}")

    print(f"\nPOST {url} -> {code}\n{out['message']}")
    print("Created: " + ", ".join(f"{k} {v}" for k, v in out["created"].items()))
    for e in out["errors"]:
        print(f"  ERROR  [{e['step']}] {e['item']}: {e['message']}")
    for s in out["left_for_client"]:
        print(f"  later  [{s['step']}] {s['item']}: {s['message']}")
    rv = out["review"]
    print(f"Review: can_go_live={rv['can_go_live']} blockers={rv['blockers']} warnings={rv['warnings']}")
    for i in rv["issues"]:
        if i["severity"] == "blocker":
            print(f"  blocker: {i['message']}")
    sys.exit(1 if out["errors"] else 0)


if __name__ == "__main__":
    main()
