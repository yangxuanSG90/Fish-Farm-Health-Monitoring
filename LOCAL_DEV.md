# Running Fish Locally (no Docker)

These instructions use Homebrew PostgreSQL 17 instead of Docker/TimescaleDB.
Run each section in a separate Terminal tab so all processes stay visible.

## Prerequisites

- Homebrew
- PostgreSQL 17 via Homebrew (`brew install postgresql@17`)
- Python 3.11+ (`brew install python`)
- Node.js + npm (`brew install node`)

---

## 1 — Database (one-time setup)

```sh
# Start Postgres
brew services start postgresql@17

# Create the user and database (skip if already done)
psql postgres -c "CREATE USER fish WITH PASSWORD 'fish';"
psql postgres -c "CREATE DATABASE fish OWNER fish;"

# Apply schema and seed data (run from the repo root)
psql -U fish -d fish -f infra/db/init.sql
psql -U fish -d fish -f infra/db/seed_hierarchy.sql
psql -U fish -d fish -f infra/db/seed_baselines.sql
```

> The `init.sql` references TimescaleDB extensions that are not available in plain
> Postgres. The errors about `create_hypertable` and continuous aggregates are
> expected and safe to ignore — all required tables are still created.

---

## 2 — Python packages (one-time setup)

```sh
pip3 install --break-system-packages \
  -e simulator \
  -e analytics
```

---

## 3 — Simulator (Tab 2)

```sh
cd simulator
python3 src/sim/main.py
```

On first run it backfills 7 days of signal data, then continues at real time.

---

## 4 — Analytics API (Tab 3)

```sh
cd analytics
uvicorn analytics.app:app --reload
```

Runs on `http://localhost:8000`. Reloads automatically when Python files change.

---

## 5 — Web frontend (Tab 4)

```sh
cd web
npm install
npm run dev
```

Open **http://localhost:8888**.

---

## Subsequent starts

After the one-time setup, you only need to restart the three processes:

```sh
# Tab 1 — ensure Postgres is running
brew services start postgresql@17

# Tab 2
cd simulator && python3 src/sim/main.py

# Tab 3
cd analytics && uvicorn analytics.app:app --reload

# Tab 4
cd web && npm run dev
```

---

## Stopping everything

```sh
# Kill the three foreground processes with Ctrl-C in each tab, then:
brew services stop postgresql@17
```
