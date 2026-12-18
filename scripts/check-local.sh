#!/usr/bin/env bash
# Checks to run on your laptop before pushing (no GitHub workflow in this repo: decided with Renjith).
#   bash scripts/check-local.sh              backend (lint, models, tests) + frontend (tests, build)
#   bash scripts/check-local.sh backend      backend only
#   bash scripts/check-local.sh frontend     frontend only
# Backend: uses ruff/pytest if installed, otherwise runs inside a throwaway python:3.12 Docker container (nothing to install).
set -euo pipefail
[[ "${1:-}" == "--inside" ]] || cd "$(dirname "$0")/.."   # inside Docker the script comes on stdin and /src is already the repo
what="${1:-all}"

backend_here() {
  ( cd services/hrms-core/backend && ruff check . && python scripts/gen_models.py --check && pytest -q )
  ( cd services/hotel_vivek_backend && ruff check . && pytest -q -p no:cacheprovider )
  if grep -rniE "hotel ?vivek" services/hrms-core/backend --include=*.py; then echo "Client names belong in the client's YAML/package."; exit 1; fi
}

if [[ "$what" == "--inside" ]]; then backend_here; exit 0; fi

if [[ "$what" == "all" || "$what" == "backend" ]]; then
  echo "== Backend: lint, generated models, tests"
  if command -v ruff >/dev/null && command -v pytest >/dev/null; then
    backend_here
  else
    echo "(ruff/pytest not installed here: running in Docker, first run downloads packages ~1-2 min)"
    src="$(pwd -W 2>/dev/null || pwd)"   # Windows path in Git Bash, normal path elsewhere
    MSYS_NO_PATHCONV=1 docker run --rm -v "$src:/src" -w /src python:3.12-slim bash -c \
      "pip install -q --root-user-action=ignore -r services/hrms-core/backend/requirements-dev.txt && sed 's/\r\$//' scripts/check-local.sh | bash -s -- --inside"
  fi
fi

if [[ "$what" == "all" || "$what" == "frontend" ]]; then
  echo "== Frontend: tests and build"
  [[ -d services/hrms-core/frontend/node_modules ]] || npm --prefix services/hrms-core/frontend install
  npm --prefix services/hrms-core/frontend test
  npm --prefix services/hrms-core/frontend run build
fi
echo "ALL CHECKS PASSED"
