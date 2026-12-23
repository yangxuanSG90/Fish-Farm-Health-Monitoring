# Fish Ops — Aquaculture Monitoring, Computer Vision & Analytics Prototype

An interactive full-stack prototype for real-time aquaculture health monitoring, simulated computer-vision behavioral tracking, 3D pod visualization, and batch productivity analytics across hybrid multi-site fish farms (offshore sea cages and land-based recirculating aquaculture systems).

![Fleet Overview Dashboard](docs/screenshots/01-fleet-overview.png)

## Why I Built This

Managing fish health across multi-stage aquaculture operations requires correlating continuous water-chemistry telemetry (dissolved oxygen, temperature, pH, ammonia, salinity, tide) with behavioral cues from underwater cameras and batch-level economic outcomes (FCR, mortality, ROI). This personal prototype explores how an end-to-end operator console can unify live fleet triage, synchronized multi-signal time-series exploration, 3D spatial tracking, and historical batch analytics into a single responsive interface.

---

## Feature Walkthrough & Screenshots

### 1. Multi-Site Fleet Overview & Live Camera Wall
The landing console tracks **18 pods** across **3 sites** (Sea Cages & RAS) and **4 lifecycle stages** (*Hatchery, Nursery, Grow-out, Broodstock*). Each pod card displays a stage-weighted composite health score, subscore indicators (*water, CV, growth*), and an inline SVG sparkline. Switching to the **Cameras** tab opens a live multi-pod camera wall pairing top-down and side-view behavioral simulations (including a microscope view for hatchery incubation).

![Multi-Pod Camera Wall](docs/screenshots/02-camera-wall.png)

### 2. Pod Drill-Down — Dual CV Cameras & Synchronized Telemetry
Selecting any pod opens its diagnostic workspace:
- **Dual Synchronized Cameras**: Real-time top-down and water-column side-view boids simulations driven by synthetic CV metrics (`activity_index`, `schooling_tightness`, `surface_gasping`, `feeding_response`), complete with detection bounding boxes, confidence scores, density heatmap overlay, and freeze-frame inspection.
- **Synchronized Time-Series Panels**: High-density `uPlot` charts grouped by Water Quality, Computer Vision, and Environment with rolling baseline envelopes, feed/mortality event markers, range presets (`1H` to `300D`), and toggleable statistical overlays (`MA`, `Median`, `±σ`, `Trend`).

![Pod Drill-Down Dual CV Cameras](docs/screenshots/03-pod-drilldown-cameras.png)

![Pod Drill-Down Synchronized Time-Series](docs/screenshots/04-pod-drilldown-timeline.png)

### 3. Multi-Axis Signal Analysis
The **Analyze** view lets operators overlay up to **5 signals** on a single multi-axis chart (and stack multiple comparison panels), toggle between raw engineering units and normalized `% of baseline`, and inspect moving averages, ±2σ bands, and OLS linear trends to spot cross-variable correlations.

![Multi-Axis Data Analysis](docs/screenshots/05-data-analysis.png)

### 4. Interactive 3D Pod Visualization
Built with Three.js and React Three Fiber, the **3D Viz** view renders each pod's geometry (cylindrical sea-cage net or rectangular RAS glass tank), dual camera frustums (`CAM-A` top-down, `CAM-B` side view), a bottom density heatmap, and an animated 3D fish school. Hovering or freezing lets operators inspect individual tracked fish (length, estimated weight, speed, depth band, health score, and camera visibility) and filter by movement, health, depth, or camera coverage.

![Interactive 3D Pod Visualization](docs/screenshots/06-3d-pod-visualization.png)

### 5. Batch Productivity, FCR & ROI Explorer
The **Productivity** workspace connects operational conditions to commercial outcomes across current and historical batches:
- **Fleet KPI Bar & Sortable Leaderboard**: Ranks all 18 pods by ROI, feed conversion ratio (FCR), mortality, or average harvest weight, with stage and farm-type filters.
- **Practice vs. Outcome Scatter Explorer & Fleet Insights**: Plots operational drivers (e.g., dissolved oxygen, temperature, schooling tightness) against outcomes (ROI, FCR, mortality) across batches alongside auto-generated fleet insights.

![Batch Productivity & ROI Leaderboard](docs/screenshots/07-productivity-leaderboard.png)

![Practice Explorer & Fleet Insights](docs/screenshots/08-productivity-explorer.png)

---

## Architecture

```
┌───────────────────┐     asyncpg COPY     ┌─────────────────────────┐
│  Python Simulator │ ───────────────────► │  PostgreSQL / Timescale │
│ (diurnal + AR(1)) │                      │  hypertables & rollups  │
└───────────────────┘                      └────────────┬────────────┘
                                                        │
                                                        ▼
┌───────────────────┐     REST + SSE       ┌─────────────────────────┐
│  React + Vite UI  │ ◄──────────────────► │  FastAPI + APScheduler  │
│ (uPlot + Three.js)│                      │  baselines & health API │
└───────────────────┘                      └─────────────────────────┘
        │
        └── Built-in client-side simulator fallback (zero-backend demo mode)
```

### Key Technical Highlights
- **Zero-Backend Fallback Mode**: The frontend detects whether the FastAPI backend is reachable over `/api` and automatically falls back to a deterministic TypeScript simulator (`web/src/lib/simulator.ts`), making it effortless to preview locally with just Node.js.
- **Custom Canvas & WebGL Visuals**: Hand-rolled HTML5 `<canvas>` boids and egg-viability simulations throttled via a shared `requestAnimationFrame` scheduler with `IntersectionObserver` pausing, paired with a Three.js / React Three Fiber 3D pod scene.
- **Lightweight Charting & Styling**: High-throughput `uPlot` time-series charts, inline SVG sparklines, and a dark/light CSS custom-property theme with zero heavy UI framework overhead.
- **Extensible Analytics & RCA Seam**: The FastAPI service defines clean Python `Protocol` interfaces (`AnomalyDetector`, `RootCauseAnalyzer` in [`analytics/src/analytics/interfaces.py`](analytics/src/analytics/interfaces.py)) and a pluggable simulator contribution registry (`simulator/src/sim/contributions.py`) ready for multivariate anomaly injection and contribution-plot attribution.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, React Router, vanilla CSS (custom properties, dark/light themes) |
| **Visualization** | uPlot (time-series), Three.js / `@react-three/fiber` / `@react-three/drei` (3D), HTML5 Canvas 2D, inline SVG |
| **Analytics API** | Python 3.11+, FastAPI, Uvicorn, APScheduler, NumPy, asyncpg, Server-Sent Events (SSE) |
| **Signal Simulator** | Python asyncio service modeling diurnal cycles, M2 tides, feed-event responses, and AR(1) noise |
| **Storage** | PostgreSQL + TimescaleDB hypertables and continuous aggregates |

---

## Quickstart

### Option A — Instant Frontend Preview (No Docker / Database Required)

The web app includes a built-in client-side simulator, so you can explore every page immediately:

```sh
cd web
npm install
npm run dev
```

Open [http://localhost:8888](http://localhost:8888).

### Option B — Full-Stack Mode (Docker + Python Services)

```sh
# 1. Start TimescaleDB (automatically runs schema + hierarchy + baseline seeds)
docker compose up -d

# 2. Start the signal simulator (backfills 7 days on first boot, then runs live)
cd simulator && pip install -e . && python -m sim.main

# 3. Start the FastAPI analytics + SSE server (port 8000)
cd analytics && pip install -e . && uvicorn analytics.app:app --reload

# 4. Start the web console (port 8888, proxies /api -> localhost:8000)
cd web && npm install && npm run dev
```

For running the full stack locally with Homebrew PostgreSQL instead of Docker, see [`LOCAL_DEV.md`](LOCAL_DEV.md).

---

## Repository Structure

```text
.
├── web/                  # React + TypeScript + Vite console (uPlot, Three.js, Canvas CV)
├── analytics/            # FastAPI service, APScheduler jobs, REST + SSE API, RCA interfaces
├── simulator/            # Async Python time-series & event simulator
├── infra/db/             # TimescaleDB schema, site/pod hierarchy, and baseline seed SQL
├── scripts/              # Convenience startup and time-acceleration demo scripts
├── docs/screenshots/     # Portfolio screenshots embedded in this README
└── docker-compose.yml    # Local TimescaleDB container definition
```
