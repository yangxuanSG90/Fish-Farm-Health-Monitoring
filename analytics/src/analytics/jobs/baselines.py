"""Job A — rolling baselines per (pod, signal, window∈{1h,24h,7d})."""
from __future__ import annotations

import logging

import asyncpg

LOG = logging.getLogger("analytics.jobs.baselines")

WINDOW_TO_INTERVAL = {"1h": "1 hour", "24h": "24 hours", "7d": "7 days"}


async def recompute_baselines(pool: asyncpg.Pool) -> int:
    """Refresh pod_baseline rows from continuous aggregates / raw measurements."""
    n = 0
    async with pool.acquire() as conn:
        for window, interval in WINDOW_TO_INTERVAL.items():
            res = await conn.execute(
                f"""
                INSERT INTO pod_baseline (pod_id, signal_id, "window", mean, std, p05, p95, updated_at)
                SELECT
                  m.pod_id,
                  m.signal_id,
                  '{window}'::baseline_window,
                  avg(m.value),
                  coalesce(stddev_samp(m.value), 0),
                  percentile_cont(0.05) WITHIN GROUP (ORDER BY m.value),
                  percentile_cont(0.95) WITHIN GROUP (ORDER BY m.value),
                  now()
                FROM measurements m
                WHERE m.ts >= now() - INTERVAL '{interval}'
                GROUP BY m.pod_id, m.signal_id
                ON CONFLICT (pod_id, signal_id, "window") DO UPDATE
                  SET mean = EXCLUDED.mean,
                      std = EXCLUDED.std,
                      p05 = EXCLUDED.p05,
                      p95 = EXCLUDED.p95,
                      updated_at = EXCLUDED.updated_at
                """
            )
            n += int(res.split()[-1]) if res.startswith("INSERT") else 0
    LOG.info("recompute_baselines: upserted %d rows", n)
    return n
