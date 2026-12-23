"""Job B — per-pod health-score computation.

Mirrors the formula in web/src/lib/simulator.ts so the client-side mock and the
real backend produce comparable scores.
"""
from __future__ import annotations

import json
import logging
import math
from typing import Iterable

import asyncpg

LOG = logging.getLogger("analytics.jobs.health")

PER_SIGNAL_TOL = {
    "do": 1.6, "temp": 1.8, "ph": 2.0, "salinity": 2.0,
    "ammonia": 2.2, "nitrite": 2.2, "orp": 2.5, "turbidity": 3.0,
    "activity_index": 2.5, "schooling_tightness": 2.5,
    "surface_gasping": 2.0, "feeding_response": 3.0,
    "body_length_p50": 4.0,
}

SUBSCORE_GROUP = {
    "do": "water", "temp": "water", "ph": "water", "salinity": "water",
    "ammonia": "water", "nitrite": "water", "orp": "water", "turbidity": "water",
    "activity_index": "cv", "schooling_tightness": "cv",
    "surface_gasping": "cv", "feeding_response": "cv",
    "body_length_p50": "growth",
}

STAGE_WEIGHTS = {
    "hatchery":   {"water": 0.70, "cv": 0.10, "growth": 0.20},
    "nursery":    {"water": 0.50, "cv": 0.30, "growth": 0.20},
    "growout":    {"water": 0.40, "cv": 0.40, "growth": 0.20},
    "broodstock": {"water": 0.55, "cv": 0.30, "growth": 0.15},
}


def _signal_score(z: float, k: float) -> float:
    z = min(abs(z), 4.0)
    return math.exp(-0.5 * z * z / (k * k))


def _geom_mean(xs: Iterable[float]) -> float:
    xs = list(xs)
    if not xs:
        return 1.0
    return math.exp(sum(math.log(max(x, 1e-3)) for x in xs) / len(xs))


async def compute_health_for_all_pods(pool: asyncpg.Pool) -> int:
    """For each pod, derive a fresh pod_health row from the latest measurement
    z-scored against the 24h pod_baseline."""
    async with pool.acquire() as conn:
        pods = await conn.fetch("SELECT pod_id, stage::text FROM pods")
        baselines = await conn.fetch(
            "SELECT pod_id, signal_id, mean, std FROM pod_baseline WHERE \"window\" = '24h'"
        )
        latest = await conn.fetch(
            """
            SELECT DISTINCT ON (pod_id, signal_id) pod_id, signal_id, value, ts
            FROM measurements
            WHERE ts >= now() - INTERVAL '10 minutes'
            ORDER BY pod_id, signal_id, ts DESC
            """
        )

        b: dict[tuple[str, str], tuple[float, float]] = {}
        for r in baselines:
            b[(r["pod_id"], r["signal_id"])] = (r["mean"], r["std"])
        l: dict[tuple[str, str], float] = {}
        for r in latest:
            l[(r["pod_id"], r["signal_id"])] = r["value"]

        rows = []
        for p in pods:
            pod_id, stage = p["pod_id"], p["stage"]
            groups = {"water": [], "cv": [], "growth": []}
            for (pid, sig), val in l.items():
                if pid != pod_id:
                    continue
                grp = SUBSCORE_GROUP.get(sig)
                if not grp:
                    continue
                base = b.get((pod_id, sig))
                if not base:
                    continue
                mean, std = base
                if not std or std == 0:
                    continue
                z = (val - mean) / std
                k = PER_SIGNAL_TOL.get(sig, 2.0)
                groups[grp].append(_signal_score(z, k))

            water = _geom_mean(groups["water"])
            cv = _geom_mean(groups["cv"])
            growth = _geom_mean(groups["growth"])
            w = STAGE_WEIGHTS.get(stage, STAGE_WEIGHTS["growout"])
            wsum = (
                w["water"] * math.log(max(water, 1e-3))
                + w["cv"] * math.log(max(cv, 1e-3))
                + w["growth"] * math.log(max(growth, 1e-3))
            )
            overall = math.exp(wsum / (w["water"] + w["cv"] + w["growth"]))
            rows.append((
                pod_id,
                round(overall * 1000) / 10,
                json.dumps({
                    "water": round(water * 1000) / 10,
                    "cv": round(cv * 1000) / 10,
                    "growth": round(growth * 1000) / 10,
                }),
            ))

        if not rows:
            return 0
        await conn.executemany(
            """
            INSERT INTO pod_health (ts, pod_id, health_score, subscores)
            VALUES (now(), $1, $2, $3::jsonb)
            ON CONFLICT (pod_id, ts) DO UPDATE
              SET health_score = EXCLUDED.health_score,
                  subscores    = EXCLUDED.subscores
            """,
            rows,
        )
        # NOTIFY for SSE listeners
        await conn.execute("NOTIFY pod_health_update")
    LOG.info("computed health for %d pods", len(rows))
    return len(rows)
