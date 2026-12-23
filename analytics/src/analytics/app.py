"""FastAPI application — analytics + REST + SSE."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from analytics.api import anomalies, events, health_stream, pods, timeseries
from analytics.db import open_pool
from analytics.jobs.anomaly_stub import run_detector
from analytics.jobs.baselines import recompute_baselines
from analytics.jobs.health import compute_health_for_all_pods

LOG = logging.getLogger("analytics.app")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    pool = await open_pool()
    app.state.pool = pool
    sched = AsyncIOScheduler()
    sched.add_job(recompute_baselines, "interval", seconds=60, args=[pool], id="baselines",
                  next_run_time=None, max_instances=1)
    sched.add_job(compute_health_for_all_pods, "interval", seconds=60, args=[pool], id="health",
                  next_run_time=None, max_instances=1)
    sched.add_job(run_detector, "interval", seconds=60, args=[pool], id="anomaly_stub",
                  next_run_time=None, max_instances=1)
    sched.start()
    LOG.info("analytics started")
    try:
        # kick once on boot
        try:
            await recompute_baselines(pool)
            await compute_health_for_all_pods(pool)
        except Exception:
            LOG.exception("initial job run failed")
        yield
    finally:
        sched.shutdown(wait=False)
        await pool.close()
        LOG.info("analytics stopped")


app = FastAPI(title="Fish Analytics", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/healthz")
async def healthz() -> dict:
    return {"ok": True}


app.include_router(pods.router, prefix="/api")
app.include_router(timeseries.router, prefix="/api")
app.include_router(events.router, prefix="/api")
app.include_router(anomalies.router, prefix="/api")
app.include_router(health_stream.router, prefix="/api")
