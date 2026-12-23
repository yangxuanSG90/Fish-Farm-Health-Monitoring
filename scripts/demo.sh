#!/usr/bin/env bash
# One-command local demo: bootstraps Postgres / venvs / npm, picks free ports,
# runs simulator + analytics + web with merged logs, opens the browser.
# Ctrl-C stops everything cleanly.
set -euo pipefail
set -m   # job control: each `&` background job becomes its own process group,
         # so `kill -- -$pid` can reap the whole tree (npm→vite→esbuild, etc.)
cd "$(dirname "$0")/.."

# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
free_port() {
  python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()'
}

log() { printf '\033[1;34m▸\033[0m %s\n' "$*"; }

# ---------------------------------------------------------------------------
# 1. Postgres bootstrap (idempotent)
# ---------------------------------------------------------------------------
log "starting postgresql@17"
brew services start postgresql@17 >/dev/null

log "waiting for postgres to accept connections"
for _ in $(seq 1 20); do
  if pg_isready -h localhost -p 5432 >/dev/null 2>&1; then break; fi
  sleep 1
done
pg_isready -h localhost -p 5432 >/dev/null

if ! psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='fish'" | grep -q 1; then
  log "creating role fish"
  psql postgres -c "CREATE USER fish WITH PASSWORD 'fish';"
fi

if ! psql postgres -tAc "SELECT 1 FROM pg_database WHERE datname='fish'" | grep -q 1; then
  log "creating database fish"
  psql postgres -c "CREATE DATABASE fish OWNER fish;"
fi

if ! psql -U fish -d fish -tAc "SELECT to_regclass('public.signals')" | grep -q signals; then
  log "applying schema + seeds (first init)"
  # init.sql references TimescaleDB extensions not present on plain Postgres;
  # those statements fail harmlessly and required tables are still created.
  psql -U fish -d fish -f infra/db/init.sql || true
  psql -U fish -d fish -f infra/db/seed_hierarchy.sql
  psql -U fish -d fish -f infra/db/seed_baselines.sql
fi

# ---------------------------------------------------------------------------
# 2. Python venvs (idempotent)
# ---------------------------------------------------------------------------
if [ ! -d simulator/.venv ]; then
  log "creating simulator venv"
  python3 -m venv simulator/.venv
  simulator/.venv/bin/pip install --upgrade pip >/dev/null
  simulator/.venv/bin/pip install -e simulator
fi

if [ ! -d analytics/.venv ]; then
  log "creating analytics venv"
  python3 -m venv analytics/.venv
  analytics/.venv/bin/pip install --upgrade pip >/dev/null
  analytics/.venv/bin/pip install -e analytics
fi

# ---------------------------------------------------------------------------
# 3. npm install (idempotent)
# ---------------------------------------------------------------------------
if [ ! -d web/node_modules ]; then
  log "installing web dependencies"
  ( cd web && npm install )
fi

# ---------------------------------------------------------------------------
# 4. Pick free ports
# ---------------------------------------------------------------------------
WEB_PORT=$(free_port)
ANALYTICS_PORT=$(free_port)
export VITE_ANALYTICS_PROXY="http://localhost:${ANALYTICS_PORT}"

# ---------------------------------------------------------------------------
# 5. Launch with merged, prefixed logs
# ---------------------------------------------------------------------------
pids=()
cleanup() {
  trap - INT TERM EXIT
  log "shutting down"
  # Kill the whole process group of each child so uvicorn's reloader and
  # vite's node child go down with their parents.
  for pid in "${pids[@]:-}"; do
    kill -- -"$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

run() {  # run <prefix> <ansi-color> <cmd...>
  local prefix=$1 color=$2; shift 2
  local tag
  tag=$(printf '\033[%sm[%s]\033[0m ' "$color" "$prefix")
  # With `set -m`, this `&` job becomes its own process group whose pgid == $!.
  # Stdin closed so uvicorn's reloader doesn't fight for the tty.
  ( "$@" </dev/null 2>&1 | sed -u "s|^|${tag}|" ) &
  pids+=($!)
}

log "launching services"
run sim 36 simulator/.venv/bin/python -m sim.main
run api 32 analytics/.venv/bin/uvicorn analytics.app:app --reload --port "$ANALYTICS_PORT"
run web 35 npm --prefix web run dev -- --port "$WEB_PORT" --strictPort

# ---------------------------------------------------------------------------
# 6. Wait for analytics, then open browser
# ---------------------------------------------------------------------------
log "waiting for analytics on :${ANALYTICS_PORT}"
for _ in $(seq 1 30); do
  if curl -sS -o /dev/null "http://localhost:${ANALYTICS_PORT}/" 2>/dev/null; then
    break
  fi
  sleep 1
done

log "waiting for web on :${WEB_PORT}"
for _ in $(seq 1 30); do
  if curl -sS -o /dev/null "http://localhost:${WEB_PORT}/" 2>/dev/null; then
    break
  fi
  sleep 1
done

URL="http://localhost:${WEB_PORT}"
cat <<BANNER

  ┌──────────────────────────────────────────────────────────┐
  │  Fish demo ready                                         │
  │    web        ${URL}
  │    analytics  http://localhost:${ANALYTICS_PORT}
  │  Ctrl-C to stop all three processes.                     │
  └──────────────────────────────────────────────────────────┘

BANNER

if command -v open >/dev/null 2>&1; then
  open "$URL" || true
fi

wait
