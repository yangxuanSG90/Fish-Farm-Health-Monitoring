from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

router = APIRouter()


@router.get("/anomalies")
async def list_anomalies(request: Request, status: str = "open") -> list[dict]:
    pool = request.app.state.pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT anomaly_id, pod_id, ts_start, ts_end, severity, signals, status
            FROM anomalies
            WHERE status = $1
            ORDER BY ts_start DESC
            """,
            status,
        )
    return [
        {
            "anomaly_id": r["anomaly_id"],
            "pod_id": r["pod_id"],
            "ts_start": r["ts_start"].isoformat(),
            "ts_end": r["ts_end"].isoformat() if r["ts_end"] else None,
            "severity": r["severity"],
            "signals": r["signals"],
            "status": r["status"],
        }
        for r in rows
    ]


@router.get("/anomalies/{anomaly_id}/rca")
async def get_rca(anomaly_id: int, request: Request) -> dict:
    pool = request.app.state.pool
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT anomaly_id, ranked_contributors, method, computed_at FROM rca_results WHERE anomaly_id = $1",
            anomaly_id,
        )
    if not row:
        raise HTTPException(404, "no RCA result for this anomaly")
    return {
        "anomaly_id": row["anomaly_id"],
        "method": row["method"],
        "ranked_contributors": row["ranked_contributors"],
        "computed_at": row["computed_at"].isoformat(),
    }
