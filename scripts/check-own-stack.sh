#!/usr/bin/env bash
# Full check on YOUR OWN test stack, with a report of the real results to paste into a handover.
# Never touches the shared Company Setup server (peak-hrms-empty, port 8001) and never wipes anything:
# each run starts a new project (= a new, empty database) with its own image and ports.
#
#   bash scripts/check-own-stack.sh                 # uses hrms-aryu-<date-time>, image peak-hrms-api:aryu-test, API port 8011
#   P=hrms-aryu-try2 API_PORT=8021 DB_PORT=5453 COGNITO_PORT=9250 ADMINER_PORT=8102 bash scripts/check-own-stack.sh
# Ports are picked automatically when API_PORT is not set. Postman leaves its demo company in this database,
# so for a browser demo start an EMPTY stack with scripts/empty-stack.sh.
set -uo pipefail
cd "$(dirname "$0")/.."
P="${P:-hrms-aryu-$(date +%m%d-%H%M%S)}"
export API_IMAGE="${API_IMAGE:-peak-hrms-api:aryu-test}" SEED_DEMO=false

# Ports: the first free set of 8011/5443/9240/8092, +10, +20 ... (older test stacks keep running untouched).
in_use() { (echo > "/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1; }
if [ -z "${API_PORT:-}" ]; then
  for o in 0 10 20 30 40 50 60 70 80 90; do
    if ! in_use $((8011+o)) && ! in_use $((5443+o)) && ! in_use $((9240+o)) && ! in_use $((8092+o)); then
      API_PORT=$((8011+o)) DB_PORT=$((5443+o)) COGNITO_PORT=$((9240+o)) ADMINER_PORT=$((8092+o)); break
    fi
  done
fi
export API_PORT DB_PORT="${DB_PORT:-5443}" COGNITO_PORT="${COGNITO_PORT:-9240}" ADMINER_PORT="${ADMINER_PORT:-8092}"
[ -n "${API_PORT:-}" ] || { echo "No free ports found: list your stacks with  docker ps  and stop an old test stack of yours."; exit 1; }
REPORT="check-report-$P.txt"
BASE="http://localhost:$API_PORT"

echo "== Own stack $P (image $API_IMAGE, API $BASE)"
docker compose -p "$P" --profile tools up -d --build || { echo "docker compose failed"; exit 1; }
for i in $(seq 1 60); do curl -fs "$BASE/api/health" >/dev/null && break; sleep 3; done
docker compose -p "$P" exec -T api python -m app.admin local-admin setup.admin@example.com

echo "== Backend tests (inside the API container)"
# the image leaves tests out (.dockerignore), so copy them into this test container first
docker compose -p "$P" cp services/hrms-core/backend/tests api:/app/tests
docker compose -p "$P" exec -T -e PYTHONDONTWRITEBYTECODE=1 api sh -c \
  "pip install -q --user pytest==8.3.4 >/dev/null 2>&1; python -m pytest -q -p no:cacheprovider tests" | tee .pytest.out
PYTEST=$(grep -E "[0-9]+ (passed|failed)|error" .pytest.out | tail -1)
[ -n "$PYTEST" ] || PYTEST="DID NOT RUN (see the output above)"

echo "== Postman Company-Setup on the fresh stack"
npx -y newman run postman/Company-Setup.postman_collection.json -e postman/company-setup-local.postman_environment.json \
  --env-var "baseUrl=$BASE" | tee .newman.out
NEWMAN=$(grep -E "│ +assertions" .newman.out | tr -s ' │' ' ' | awk '{print "assertions: " $2 " run, " $3 " failed"}')
[ -n "$NEWMAN" ] || NEWMAN="DID NOT RUN (see the output above)"

echo "== Postman Leave-Policies on the same stack (PEAKHRMS-254; needs the Company-Setup run above)"
npx -y newman run postman/Leave-Policies.postman_collection.json -e postman/company-setup-local.postman_environment.json \
  --env-var "baseUrl=$BASE" | tee .newman.out
NEWMAN_LEAVE=$(grep -E "│ +assertions" .newman.out | tr -s ' │' ' ' | awk '{print "assertions: " $2 " run, " $3 " failed"}')
[ -n "$NEWMAN_LEAVE" ] || NEWMAN_LEAVE="DID NOT RUN (see the output above)"

echo "== Postman Attendance on the same stack (PEAKHRMS-255; needs the Company-Setup run above)"
npx -y newman run postman/Attendance.postman_collection.json -e postman/company-setup-local.postman_environment.json \
  --env-var "baseUrl=$BASE" | tee .newman.out
NEWMAN_ATT=$(grep -E "│ +assertions" .newman.out | tr -s ' │' ' ' | awk '{print "assertions: " $2 " run, " $3 " failed"}')
[ -n "$NEWMAN_ATT" ] || NEWMAN_ATT="DID NOT RUN (see the output above)"

echo "== Frontend tests and build"
npm --prefix services/hrms-core/frontend install --no-audit --no-fund >/dev/null
npm --prefix services/hrms-core/frontend test 2>&1 | tee .npmtest.out
FE_TEST=$(grep -E "^# (pass|fail)" .npmtest.out | tr '\n' ' ')
[ -n "$FE_TEST" ] || FE_TEST="DID NOT RUN (see the output above)"
if npm --prefix services/hrms-core/frontend run build > .build.out 2>&1; then FE_BUILD="build OK"; else FE_BUILD="build FAILED (see .build.out)"; fi

{
  echo "Branch:   $(git branch --show-current)"
  echo "Commit:   $(git rev-parse --short HEAD)  $(git log -1 --format=%s)"
  echo "Checked:  $(date '+%d-%b-%Y %H:%M')  on own stack $P (image $API_IMAGE, $BASE), new empty database"
  echo "Backend tests:   $PYTEST"
  echo "Postman:         Company-Setup $NEWMAN"
  echo "                 Leave-Policies $NEWMAN_LEAVE"
  echo "                 Attendance $NEWMAN_ATT"
  echo "Frontend tests:  $FE_TEST"
  echo "Frontend build:  $FE_BUILD"
} > "$REPORT"
rm -f .pytest.out .newman.out .npmtest.out
echo; echo "==== REPORT ($REPORT) ===="; cat "$REPORT"
echo; echo "The stack $P is still running for screen checks: frontend proxy -> $BASE, Adminer -> http://localhost:$ADMINER_PORT"
