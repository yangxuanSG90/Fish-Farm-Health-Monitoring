"""
v2 plug-in seam — list of contributions added to value(t) on top of the baseline.

In v1 this is empty. v2 will populate it from `injection_spec` rows so that
failure scenarios (DO crash, biofilter drift, feed-response drop, etc.) can be
scripted without touching the generator code path.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Callable

Contribution = Callable[[str, str, datetime], float]
"""Returns an additive value to inject into (pod_id, signal_id, ts)."""


@dataclass
class ContributionRegistry:
    contributions: list[Contribution]

    def add(self, c: Contribution) -> None:
        self.contributions.append(c)

    def evaluate(self, pod_id: str, signal_id: str, ts: datetime) -> float:
        return sum(c(pod_id, signal_id, ts) for c in self.contributions)


# Single global registry, empty in v1.
registry = ContributionRegistry(contributions=[])
