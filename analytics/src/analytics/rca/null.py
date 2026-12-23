"""v1 null RCA — never produces results. v2 will replace with contribution-plot RCA."""
from __future__ import annotations

from analytics.interfaces import AnomalyCandidate, RCAResult


class NullRCA:
    def attribute(self, anomaly: AnomalyCandidate) -> RCAResult:
        return RCAResult(anomaly_id=-1, method="null", ranked_contributors=[])
