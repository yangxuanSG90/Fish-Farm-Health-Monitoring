"""v1 null detector — never fires. v2 will replace with PCA-T²/SPE."""
from __future__ import annotations

from datetime import datetime

from analytics.interfaces import AnomalyCandidate


class NullDetector:
    def detect(self, pod_id: str, window_end: datetime) -> list[AnomalyCandidate]:
        return []
