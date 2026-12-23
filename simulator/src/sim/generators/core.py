"""
Core generator — combines baseline + diurnal + AR(1) noise + event responses
+ v2 contributions into a single value(t) per (pod, signal).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone

import numpy as np

from sim.contributions import registry


@dataclass(frozen=True)
class BaselineSpec:
    mean: float
    std: float
    diurnal_amp: float
    diurnal_phase_hr: float
    ar1_rho: float
    envelope_low: float
    envelope_high: float


@dataclass
class GeneratorState:
    """Per (pod, signal) state carried across simulator ticks."""
    last_value: float
    pod_bias: float
    rng: np.random.Generator = field(default_factory=lambda: np.random.default_rng())


def hours_since_epoch(ts: datetime) -> float:
    return ts.timestamp() / 3600.0


def diurnal(spec: BaselineSpec, ts: datetime) -> float:
    if spec.diurnal_amp == 0:
        return 0.0
    h = ts.astimezone(timezone.utc).hour + ts.minute / 60.0 + ts.second / 3600.0
    phase = ((h - spec.diurnal_phase_hr) / 24.0) * 2.0 * math.pi
    return spec.diurnal_amp * math.cos(phase)


def tide_component(spec: BaselineSpec, ts: datetime) -> float:
    """M2 tide on a 12.4h period."""
    h = hours_since_epoch(ts)
    return spec.diurnal_amp * math.sin((h / 12.4) * 2.0 * math.pi)


def feed_response(
    spec_signal: str,
    ts: datetime,
    feed_event_times: list[datetime],
) -> float:
    """Bell-shaped response on activity_index and feeding_response after a feed event."""
    if spec_signal not in ("activity_index", "feeding_response"):
        return 0.0
    contrib = 0.0
    for fe in feed_event_times:
        dt_min = (ts - fe).total_seconds() / 60.0
        if dt_min < 0 or dt_min > 30:
            continue
        bell = math.exp(-((dt_min - 5.0) ** 2) / (2.0 * 8.0 * 8.0))
        amp = 0.55 if spec_signal == "feeding_response" else 0.30
        contrib += amp * bell
    return contrib


def step_value(
    pod_id: str,
    signal_id: str,
    spec: BaselineSpec,
    state: GeneratorState,
    ts: datetime,
    *,
    feed_event_times: list[datetime] | None = None,
    is_tide: bool = False,
) -> float:
    """Advance one tick. Returns next value and updates state in place."""
    diur = tide_component(spec, ts) if is_tide else diurnal(spec, ts)
    target = spec.mean + state.pod_bias + diur
    gauss = state.rng.normal(0.0, 1.0)
    innovation = (1.0 - spec.ar1_rho) * (target - state.last_value)
    innovation += spec.std * math.sqrt(max(0.0, 1.0 - spec.ar1_rho ** 2)) * gauss * 0.45
    v = state.last_value + innovation

    # event responses (feed)
    if feed_event_times:
        v += feed_response(signal_id, ts, feed_event_times)

    # v2 contributions seam
    v += registry.evaluate(pod_id, signal_id, ts)

    # body length p50: monotonic slow growth
    if signal_id == "body_length_p50":
        # ignore innovation; grow slowly using ts as ramp
        # (v1: tiny linear drift around mean; v2 can be replaced)
        v = spec.mean + state.pod_bias + math.sin(hours_since_epoch(ts) / 2400.0) * 0.05 * spec.std + 0.05 * spec.std

    # soft envelope clamp
    if v < spec.envelope_low:
        v += (spec.envelope_low - v) * 0.6
    elif v > spec.envelope_high:
        v -= (v - spec.envelope_high) * 0.6

    state.last_value = v
    return v
