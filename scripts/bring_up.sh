#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ docker compose up db"
docker compose up -d db

echo "→ waiting for db ready"
for i in {1..30}; do
  if docker compose exec -T db pg_isready -U fish -d fish >/dev/null 2>&1; then
    echo "  db ready"
    break
  fi
  sleep 1
done

if [ ! -d simulator/.venv ]; then
  echo "→ creating simulator venv"
  python3 -m venv simulator/.venv
  simulator/.venv/bin/pip install --upgrade pip
  simulator/.venv/bin/pip install -e simulator
fi

if [ ! -d analytics/.venv ]; then
  echo "→ creating analytics venv"
  python3 -m venv analytics/.venv
  analytics/.venv/bin/pip install --upgrade pip
  analytics/.venv/bin/pip install -e analytics
fi

echo
echo "→ next steps (run in separate terminals):"
echo "  simulator/.venv/bin/python -m sim.main"
echo "  analytics/.venv/bin/uvicorn analytics.app:app --reload --port 8000"
echo "  cd web && npm run dev"
