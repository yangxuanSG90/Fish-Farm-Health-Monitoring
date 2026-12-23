from __future__ import annotations

from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/pods")
async def list_pods(request: Request) -> list[dict]:
    pool = request.app.state.pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT
              p.pod_id, p.site_id, p.name, p.stage::text AS stage,
              p.volume_m3, p.stocking_date::text AS stocking_date,
              p.species, p.current_count,
              s.farm_type::text AS farm_type, s.name AS site_name,
              s.lat, s.lon
            FROM pods p
            JOIN sites s USING (site_id)
            ORDER BY p.pod_id
            """
        )
        health = await conn.fetch(
            """
            SELECT DISTINCT ON (pod_id) pod_id, ts, health_score, subscores
            FROM pod_health
            ORDER BY pod_id, ts DESC
            """
        )
    h_by_pod = {r["pod_id"]: r for r in health}
    out = []
    for p in rows:
        h = h_by_pod.get(p["pod_id"])
        out.append({
            "pod_id": p["pod_id"],
            "site_id": p["site_id"],
            "name": p["name"],
            "stage": p["stage"],
            "volume_m3": p["volume_m3"],
            "stocking_date": p["stocking_date"],
            "species": p["species"],
            "current_count": p["current_count"],
            "farm_type": p["farm_type"],
            "site_name": p["site_name"],
            "lat": p["lat"],
            "lon": p["lon"],
            "health": {
                "ts": h["ts"].isoformat() if h else None,
                "health_score": h["health_score"] if h else None,
                "subscores": h["subscores"] if h else None,
            } if h else None,
        })
    return out


@router.get("/pods/{pod_id}/baselines")
async def get_baselines(pod_id: str, request: Request) -> dict:
    pool = request.app.state.pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT signal_id, "window"::text, mean, std, p05, p95
            FROM pod_baseline
            WHERE pod_id = $1
            """,
            pod_id,
        )
    out: dict[str, dict[str, dict]] = {}
    for r in rows:
        out.setdefault(r["signal_id"], {})[r["window"]] = {
            "mean": r["mean"], "std": r["std"], "p05": r["p05"], "p95": r["p95"],
        }
    return {"pod_id": pod_id, "signals": out}
