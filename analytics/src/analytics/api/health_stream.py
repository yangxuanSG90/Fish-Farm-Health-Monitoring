from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

router = APIRouter()
LOG = logging.getLogger("analytics.api.health_stream")


@router.get("/health/stream")
async def health_stream(request: Request) -> StreamingResponse:
    pool = request.app.state.pool

    async def gen():
        async with pool.acquire() as conn:
            queue: asyncio.Queue[None] = asyncio.Queue()

            def on_notify(_conn, _pid, _channel, _payload):
                queue.put_nowait(None)

            await conn.add_listener("pod_health_update", on_notify)
            try:
                # initial frame
                yield ": connected\n\n"
                while True:
                    if await request.is_disconnected():
                        break
                    try:
                        await asyncio.wait_for(queue.get(), timeout=15.0)
                    except asyncio.TimeoutError:
                        yield ": ping\n\n"
                        continue
                    rows = await conn.fetch(
                        """
                        SELECT DISTINCT ON (pod_id) pod_id, ts, health_score, subscores
                        FROM pod_health
                        ORDER BY pod_id, ts DESC
                        """
                    )
                    payload = [
                        {
                            "pod_id": r["pod_id"],
                            "ts": int(r["ts"].timestamp()),
                            "health_score": r["health_score"],
                            "subscores": r["subscores"],
                        }
                        for r in rows
                    ]
                    yield f"event: health\ndata: {json.dumps(payload)}\n\n"
            finally:
                await conn.remove_listener("pod_health_update", on_notify)

    return StreamingResponse(gen(), media_type="text/event-stream")
