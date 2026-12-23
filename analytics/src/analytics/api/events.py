from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Query, Request

router = APIRouter()


@router.get("/pods/{pod_id}/events")
async def get_events(
    pod_id: str,
    request: Request,
    from_: int = Query(..., alias="from"),
    to: int = Query(...),
) -> dict:
    fts = datetime.fromtimestamp(from_, tz=timezone.utc)
    tts = datetime.fromtimestamp(to, tz=timezone.utc)
    pool = request.app.state.pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT event_id, ts, kind::text, payload
            FROM events
            WHERE pod_id = $1 AND ts BETWEEN $2 AND $3
            ORDER BY ts
            """,
            pod_id, fts, tts,
        )
    return {
        "pod_id": pod_id,
        "events": [
            {
                "event_id": r["event_id"],
                "ts": int(r["ts"].timestamp()),
                "kind": r["kind"],
                "payload": r["payload"],
            }
            for r in rows
        ],
    }
