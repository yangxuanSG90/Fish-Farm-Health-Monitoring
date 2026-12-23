from __future__ import annotations

import os
from typing import Any

import asyncpg


def dsn() -> str:
    return (
        f"postgres://{os.environ.get('POSTGRES_USER', 'fish')}:"
        f"{os.environ.get('POSTGRES_PASSWORD', 'fish')}@"
        f"{os.environ.get('POSTGRES_HOST', 'localhost')}:"
        f"{os.environ.get('POSTGRES_PORT', '5432')}/"
        f"{os.environ.get('POSTGRES_DB', 'fish')}"
    )


async def connect_pool(min_size: int = 1, max_size: int = 4) -> asyncpg.Pool:
    return await asyncpg.create_pool(dsn=dsn(), min_size=min_size, max_size=max_size)


async def fetch_pods_with_farm(pool: asyncpg.Pool) -> list[dict[str, Any]]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT p.pod_id, p.site_id, p.stage::text, s.farm_type::text
            FROM pods p
            JOIN sites s USING (site_id)
            ORDER BY p.pod_id
            """
        )
    return [dict(r) for r in rows]


async def fetch_baseline_specs(pool: asyncpg.Pool) -> list[dict[str, Any]]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT stage::text, farm_type::text, signal_id, mean, std,
                   diurnal_amp, diurnal_phase_hr, ar1_rho, envelope_low, envelope_high
            FROM baseline_spec
            """
        )
    return [dict(r) for r in rows]
