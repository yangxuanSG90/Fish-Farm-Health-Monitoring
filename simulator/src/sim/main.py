"""
Main simulator loop.

Reads pod hierarchy + baseline specs from the database, generates believable
healthy-state signals at 1 Hz simulated (configurable via SIM_TIME_FACTOR),
and writes batched 1-minute samples into `measurements` plus feed events into
`events`.

On startup, optionally backfills SIM_BACKFILL_DAYS days at high time-factor.
"""
from __future__ import annotations

import asyncio
import logging
import os
import random
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import numpy as np

from sim.db import connect_pool, fetch_baseline_specs, fetch_pods_with_farm
from sim.generators.core import BaselineSpec, GeneratorState, step_value
from sim.generators.feed import feed_events_in_window
from sim.writer import copy_measurements, insert_event

LOG = logging.getLogger("sim")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")

STEP_SECONDS = 60  # 1 sample per simulated minute (water-quality cadence)
CV_STEP_SECONDS = 30  # CV signals — 1 sample / 30s


@dataclass
class PodCtx:
    pod_id: str
    site_id: str
    stage: str
    farm_type: str
    states: dict[str, GeneratorState]
    specs: dict[str, BaselineSpec]
    feed_events: list[datetime]


def to_specs(rows: list[dict]) -> dict[tuple[str, str, str], BaselineSpec]:
    out = {}
    for r in rows:
        key = (r["stage"], r["farm_type"], r["signal_id"])
        out[key] = BaselineSpec(
            mean=r["mean"],
            std=r["std"],
            diurnal_amp=r["diurnal_amp"],
            diurnal_phase_hr=r["diurnal_phase_hr"],
            ar1_rho=r["ar1_rho"],
            envelope_low=r["envelope_low"],
            envelope_high=r["envelope_high"],
        )
    return out


def init_pod(pod: dict, all_specs: dict, window_start: datetime, window_end: datetime) -> PodCtx:
    pod_specs: dict[str, BaselineSpec] = {}
    for (stage, farm, sig), spec in all_specs.items():
        if stage == pod["stage"] and farm == pod["farm_type"]:
            pod_specs[sig] = spec

    rng = np.random.default_rng(abs(hash(pod["pod_id"])) % (2**32))
    states: dict[str, GeneratorState] = {}
    for sig, spec in pod_specs.items():
        bias = (rng.random() - 0.5) * 0.4 * spec.std
        states[sig] = GeneratorState(
            last_value=spec.mean + bias,
            pod_bias=bias,
            rng=np.random.default_rng(rng.integers(0, 2**32)),
        )

    feed_events = feed_events_in_window(pod["pod_id"], window_start, window_end)
    return PodCtx(
        pod_id=pod["pod_id"],
        site_id=pod["site_id"],
        stage=pod["stage"],
        farm_type=pod["farm_type"],
        states=states,
        specs=pod_specs,
        feed_events=feed_events,
    )


def signals_for_step(ctx: PodCtx, ts: datetime) -> list[tuple[datetime, str, str, float]]:
    """Generate one tick per signal for this pod."""
    out: list[tuple[datetime, str, str, float]] = []
    # window of feed events relevant to this tick (±30 min)
    feed_window = [t for t in ctx.feed_events if abs((ts - t).total_seconds()) <= 60 * 60]
    for sig, spec in ctx.specs.items():
        is_tide = sig == "tide_height"
        v = step_value(
            ctx.pod_id,
            sig,
            spec,
            ctx.states[sig],
            ts,
            feed_event_times=feed_window if sig in ("activity_index", "feeding_response") else None,
            is_tide=is_tide,
        )
        out.append((ts, ctx.pod_id, sig, v))
    return out


async def backfill(pool, pods: list[PodCtx], days: int) -> None:
    LOG.info("backfilling %d days for %d pods", days, len(pods))
    end = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    start = end - timedelta(days=days)
    cur = start
    batch: list[tuple] = []
    BATCH = 50_000

    async with pool.acquire() as conn:
        while cur <= end:
            for pod in pods:
                batch.extend(signals_for_step(pod, cur))
            if len(batch) >= BATCH:
                await copy_measurements(conn, batch)
                batch.clear()
            cur += timedelta(seconds=STEP_SECONDS)
        if batch:
            await copy_measurements(conn, batch)
            batch.clear()

        # write feed events into events table
        for pod in pods:
            for fe in pod.feed_events:
                if start <= fe <= end:
                    await insert_event(conn, fe, pod.pod_id, "feed", {"ration_kg": 8 + (hash((pod.pod_id, fe)) % 5)})

        # mortality events: 0–1/day per pod
        rng = random.Random(0xfeed)
        d = start
        while d <= end:
            for pod in pods:
                if rng.random() < 0.35:
                    ts = d + timedelta(seconds=rng.randint(0, 86400))
                    if ts <= end:
                        await insert_event(conn, ts, pod.pod_id, "mortality", {"count": 1})
            d += timedelta(days=1)
    LOG.info("backfill complete: %s → %s", start.isoformat(), end.isoformat())


async def live_loop(pool, pods: list[PodCtx], time_factor: float) -> None:
    """Tick at STEP_SECONDS / time_factor wall-clock seconds."""
    interval = max(0.05, STEP_SECONDS / max(0.1, time_factor))
    LOG.info("live loop started (interval=%.2fs, time_factor=%.1fx)", interval, time_factor)
    while True:
        ts = datetime.now(timezone.utc).replace(second=0, microsecond=0)
        rows: list[tuple] = []
        for pod in pods:
            rows.extend(signals_for_step(pod, ts))
        async with pool.acquire() as conn:
            try:
                await copy_measurements(conn, rows)
            except Exception:
                LOG.exception("write failed at %s", ts)
        await asyncio.sleep(interval)


async def amain() -> None:
    pool = await connect_pool()
    try:
        pod_rows = await fetch_pods_with_farm(pool)
        spec_rows = await fetch_baseline_specs(pool)
        all_specs = to_specs(spec_rows)

        end = datetime.now(timezone.utc).replace(second=0, microsecond=0)
        backfill_days = int(os.environ.get("SIM_BACKFILL_DAYS", "7"))
        start = end - timedelta(days=max(1, backfill_days) + 1)
        pods = [init_pod(p, all_specs, start, end + timedelta(days=1)) for p in pod_rows]
        LOG.info("loaded %d pods, %d signal specs", len(pods), len(all_specs))

        # Backfill only if measurements is empty
        async with pool.acquire() as conn:
            count = await conn.fetchval("SELECT count(*) FROM measurements")
        if count == 0 and backfill_days > 0:
            await backfill(pool, pods, backfill_days)
        else:
            LOG.info("skipping backfill (existing rows=%d)", count)

        await live_loop(pool, pods, float(os.environ.get("SIM_TIME_FACTOR", "1")))
    finally:
        await pool.close()


def run() -> None:
    asyncio.run(amain())


if __name__ == "__main__":
    run()
