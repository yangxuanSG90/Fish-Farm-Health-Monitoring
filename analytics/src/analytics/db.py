from __future__ import annotations

import os

import asyncpg


def dsn() -> str:
    return (
        f"postgres://{os.environ.get('POSTGRES_USER', 'fish')}:"
        f"{os.environ.get('POSTGRES_PASSWORD', 'fish')}@"
        f"{os.environ.get('POSTGRES_HOST', 'localhost')}:"
        f"{os.environ.get('POSTGRES_PORT', '5432')}/"
        f"{os.environ.get('POSTGRES_DB', 'fish')}"
    )


async def open_pool(min_size: int = 1, max_size: int = 8) -> asyncpg.Pool:
    return await asyncpg.create_pool(dsn=dsn(), min_size=min_size, max_size=max_size)
