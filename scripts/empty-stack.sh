#!/usr/bin/env bash
# An EMPTY company-setup server of your own, for a browser demo (screens -> API -> PostgreSQL -> Adminer).
# Own project, own image, own ports; never touches the shared server and never wipes anything.
# It also points the screens (services/hrms-core/frontend/.env.local) at this server.
#
#   bash scripts/empty-stack.sh          then start the screens:  npm --prefix services/hrms-core/frontend run dev
set -uo pipefail
cd "$(dirname "$0")/.."
P="${P:-hrms-aryu-demo-$(date +%m%d-%H%M%S)}"
export API_IMAGE="${API_IMAGE:-peak-hrms-api:aryu-test}" SEED_DEMO=false
in_use() { (echo > "/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1; }
for o in 0 10 20 30 40 50 60 70 80 90; do
  if ! in_use $((8011+o)) && ! in_use $((5443+o)) && ! in_use $((9240+o)) && ! in_use $((8092+o)); then
    export API_PORT=$((8011+o)) DB_PORT=$((5443+o)) COGNITO_PORT=$((9240+o)) ADMINER_PORT=$((8092+o)); break
  fi
done
[ -n "${API_PORT:-}" ] || { echo "No free ports found: list your stacks with  docker ps  and stop an old test stack of yours."; exit 1; }

docker compose -p "$P" --profile tools up -d --build || { echo "docker compose failed"; exit 1; }
for i in $(seq 1 60); do curl -fs "http://localhost:$API_PORT/api/health" >/dev/null && break; sleep 3; done
docker compose -p "$P" exec -T api python -m app.admin local-admin setup.admin@example.com
printf 'VITE_HRMS_API=on\nVITE_API_PROXY_TARGET=http://localhost:%s\n' "$API_PORT" > services/hrms-core/frontend/.env.local

cat <<INFO

Empty server ready: project $P
  API / Swagger : http://localhost:$API_PORT/docs
  Adminer       : http://localhost:$ADMINER_PORT   (System PostgreSQL, Server db, Username hrms, Password hrms, Database hrms_hv)
  Screens       : npm --prefix services/hrms-core/frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
                  then http://127.0.0.1:5173/?screen=W4 -> Master admin -> Company setup
                  step 10 sign-in: setup.admin@example.com / Peak@12345
  (.env.local now points the screens at this server; restart the screens if they were already running)
INFO
