"""Feed-event scheduling — 3x/day per pod with jitter."""
from __future__ import annotations

import random
from datetime import datetime, timedelta
from typing import Iterable


def feed_events_for_day(pod_id: str, day_start: datetime, rng: random.Random) -> list[datetime]:
    out = []
    for base_hour in (8, 13, 18):
        jitter_min = rng.uniform(-10, 10)
        ts = day_start + timedelta(hours=base_hour, minutes=jitter_min)
        out.append(ts)
    return out


def feed_events_in_window(pod_id: str, start: datetime, end: datetime) -> list[datetime]:
    """Generate deterministic-ish feed events covering [start, end]."""
    rng = random.Random(hash((pod_id, "feed-events")))
    cursor = datetime(start.year, start.month, start.day, tzinfo=start.tzinfo)
    end_day = datetime(end.year, end.month, end.day, tzinfo=end.tzinfo) + timedelta(days=1)
    out: list[datetime] = []
    while cursor < end_day:
        out.extend(feed_events_for_day(pod_id, cursor, rng))
        cursor += timedelta(days=1)
    return [t for t in out if start <= t <= end]
