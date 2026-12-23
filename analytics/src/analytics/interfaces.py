"""
v2 plug-in seam.

Anomaly detection and root-cause analysis are defined as Protocols. v1 ships
NullDetector + NullRCA. v2 swaps in PCA-T²/SPE detection + contribution-plot RCA
without touching the rest of the service.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass
class AnomalyCandidate:
    pod_id: str
    ts_start: datetime
    ts_end: datetime | None
    severity: float
    signals: list[str]


@dataclass
class RankedContributor:
    signal_id: str
    contribution_pct: float
    evidence_window_start: datetime
    evidence_window_end: datetime


@dataclass
class RCAResult:
    anomaly_id: int
    method: str
    ranked_contributors: list[RankedContributor]


class AnomalyDetector(Protocol):
    def detect(self, pod_id: str, window_end: datetime) -> list[AnomalyCandidate]: ...


class RootCauseAnalyzer(Protocol):
    def attribute(self, anomaly: AnomalyCandidate) -> RCAResult: ...
