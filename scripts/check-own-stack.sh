#!/usr/bin/env bash
# Full check on YOUR OWN test stack, with a report of the real results to paste into a handover.
# Never touches the shared Company Setup server (peak-hrms-empty, port 8001) and never wipes anything:
# each run starts a new project (= a new, empty database) with its own image and ports.
#
#   bash scripts/check-own-stack.sh                 # uses hrms-aryu-<date-time>, image peak-hrms-api:aryu-test, API port 8011
#   P=hrms-aryu-try2 API_PORT=8021 bash scripts/check-own-stack.sh
set -uo pipefail
cd "$(dirname "$0")/.."
P="${P:-hrms-aryu-$(date +%m%d-%H%M)}"
export API_IMAGE="${API_IMAGE:-peak-hrms-api:aryu-test}" API_PORT="${API_PORT:-8011}" DB_PORT="${DB_PORT:-5443}"
export COGNITO_PORT="${COGNITO_PORT:-9240}" ADMINER_PORT="${ADMINER_PORT:-8092}" SEED_DEMO=false
REPORT="check-report-$P.txt"
BASE="http://localhost:$API_PORT"

echo "== Own stack $P (image $API_IMAGE, API $BASE)"
docker compose -p "$P" --profile tools up -d --build || { echo "docker compose failed"; exit 1; }
for i in $(seq 1 60); do curl -fs "$BASE/api/health" >/dev/null && break; sleep 3; done
docker compose -p "$P" exec -T api python -m app.admin local-admin setup.admin@example.com

echo "== Backend tests (inside the API container)"
docker compose -p "$P" exec -T api sh -c "pip install -q --user pytest==8.3.4 >/dev/null 2>&1; python -m pytest -q tests" | tee .pytest.out
PYTEST=$(grep -E "passed|failed|error" .pytest.out | tail -1)

echo "== Postman Company-Setup on the fresh stack"
npx -y newman run postman/Company-Setup.postman_collection.json -e postman/company-setup-local.postman_environment.json \
  --env-var "baseUrl=$BASE" | tee .newman.out
NEWMAN=$(grep -E "│ +assertions" .newman.out | tr -s ' │' ' ' | awk '{print "assertions: " $2 " run, " $3 " failed"}')

echo "== Frontend tests and build"
npm --prefix services/hrms-core/frontend install --no-audit --no-fund >/dev/null
npm --prefix services/hrms-core/frontend test 2>&1 | tee .npmtest.out
FE_TEST=$(grep -E "^# (pass|fail)" .npmtest.out | tr '\n' ' ')
if npm --prefix services/hrms-core/frontend run build > .build.out 2>&1; then FE_BUILD="build OK"; else FE_BUILD="build FAILED (see .build.out)"; fi

{
  echo "Branch:   $(git branch --show-current)"
  echo "Commit:   $(git rev-parse --short HEAD)  $(git log -1 --format=%s)"
  echo "Checked:  $(date '+%d-%b-%Y %H:%M')  on own stack $P (image $API_IMAGE, $BASE), new empty database"
  echo "Backend tests:   $PYTEST"
  echo "Postman:         $NEWMAN"
  echo "Frontend tests:  $FE_TEST"
  echo "Frontend build:  $FE_BUILD"
} > "$REPORT"
rm -f .pytest.out .newman.out .npmtest.out
echo; echo "==== REPORT ($REPORT) ===="; cat "$REPORT"
echo; echo "The stack $P is still running for screen checks: frontend proxy -> $BASE, Adminer -> http://localhost:$ADMINER_PORT"
