"""Job C — anomaly detector (stub). v1 disabled; v2 plugs in here."""
from __future__ import annotations

import logging
from datetime import datetime

import asyncpg

from analytics.detectors.null import NullDetector
from analytics.interfaces import AnomalyDetector

LOG = logging.getLogger("analytics.jobs.anomaly_stub")

DETECTOR: AnomalyDetector = NullDetector()


async def run_detector(pool: asyncpg.Pool) -> int:
    """v1: no-op. Wired so v2 can plug in without touching the scheduler."""
    async with pool.acquire() as conn:
        pods = await conn.fetch("SELECT pod_id FROM pods")
    n = 0
    for p in pods:
        anomalies = DETECTOR.detect(p["pod_id"], datetime.now())
        n += len(anomalies)
    if n:
        LOG.info("anomaly stub yielded %d candidates", n)
    return n
