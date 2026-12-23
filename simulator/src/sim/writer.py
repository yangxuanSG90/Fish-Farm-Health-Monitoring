"""
Batch writer for measurements, using asyncpg's COPY for throughput.
"""
from __future__ import annotations

from datetime import datetime
from typing import Iterable

import asyncpg


async def copy_measurements(
    conn: asyncpg.Connection,
    rows: Iterable[tuple[datetime, str, str, float]],
) -> int:
    rows_list = list(rows)
    if not rows_list:
        return 0
    await conn.copy_records_to_table(
        "measurements",
        records=rows_list,
        columns=("ts", "pod_id", "signal_id", "value"),
    )
    return len(rows_list)


async def insert_event(
    conn: asyncpg.Connection,
    ts: datetime,
    pod_id: str,
    kind: str,
    payload: dict,
) -> None:
    import json
    await conn.execute(
        "INSERT INTO events (ts, pod_id, kind, payload) VALUES ($1, $2, $3, $4::jsonb)",
        ts,
        pod_id,
        kind,
        json.dumps(payload),
    )
