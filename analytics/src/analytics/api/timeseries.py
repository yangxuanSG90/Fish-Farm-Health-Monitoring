from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request

router = APIRouter()


@router.get("/pods/{pod_id}/timeseries")
async def get_timeseries(
    pod_id: str,
    request: Request,
    signals: str = Query(..., description="comma-separated signal_ids"),
    from_: int = Query(..., alias="from", description="unix seconds"),
    to: int = Query(..., description="unix seconds"),
    res: Literal["raw", "1m", "5m", "1h"] = Query("1m"),
) -> dict:
    sig_list = [s for s in signals.split(",") if s]
    if not sig_list:
        raise HTTPException(400, "no signals")
    fts = datetime.fromtimestamp(from_, tz=timezone.utc)
    tts = datetime.fromtimestamp(to, tz=timezone.utc)

    pool = request.app.state.pool
    async with pool.acquire() as conn:
        if res == "raw":
            rows = await conn.fetch(
                """
                SELECT ts, signal_id, value
                FROM measurements
                WHERE pod_id = $1 AND signal_id = ANY($2::text[])
                  AND ts BETWEEN $3 AND $4
                ORDER BY ts
                """,
                pod_id, sig_list, fts, tts,
            )
            data = {s: [] for s in sig_list}
            for r in rows:
                data[r["signal_id"]].append({"ts": int(r["ts"].timestamp()), "value": r["value"]})
        else:
            view = {"1m": "measurements_1m", "5m": "measurements_5m", "1h": "measurements_1h"}[res]
            rows = await conn.fetch(
                f"""
                SELECT bucket AS ts, signal_id, avg_value AS value
                FROM {view}
                WHERE pod_id = $1 AND signal_id = ANY($2::text[])
                  AND bucket BETWEEN $3 AND $4
                ORDER BY bucket
                """,
                pod_id, sig_list, fts, tts,
            )
            data = {s: [] for s in sig_list}
            for r in rows:
                data[r["signal_id"]].append({"ts": int(r["ts"].timestamp()), "value": r["value"]})

    return {"pod_id": pod_id, "resolution": res, "data": data}
