import { lookupBaseline, applicableSignals } from "./baselines";
import { POD_BY_ID, SITE_BY_ID } from "./seed";
import type { Pod, PodEvent, SeriesPoint, Stage } from "./types";

/**
 * Asian seabass age at the moment a pod is "stocked" — a transferred batch
 * isn't fresh-hatched. Used to derive true biological age from a pod's
 * stocking_date.
 */
function ageAtStockingDays(stage: Stage): number {
  switch (stage) {
    case "hatchery":   return 0;    // newly fertilized / hatched
    case "nursery":    return 25;   // post-larval transfer
    case "growout":    return 80;   // ~3–4 cm fingerling transfer
    case "broodstock": return 365;  // mature transfer
  }
}

function fishAgeDays(pod: Pod, atMs: number): number {
  const stockMs = new Date(pod.stocking_date).getTime();
  return ageAtStockingDays(pod.stage) + Math.max(0, (atMs - stockMs) / 86400000);
}

/**
 * Median body length (cm) for an Asian seabass aged `t` days since hatch.
 * Piecewise curve approximating typical aquaculture growth: slow yolk-sac
 * phase, fast juvenile growth, deceleration in late grow-out, plateau in
 * broodstock. Smooth, monotonic, no noise.
 */
export function bodyLengthCm(t: number): number {
  if (t <= 0) return 0.4;
  if (t < 3)   return 0.4 + (t / 3) * 0.15;
  if (t < 30)  return 0.55 + ((t - 3) / 27) * 0.95;     // → 1.5 cm
  if (t < 90)  return 1.5  + ((t - 30) / 60) * 4.5;     // → 6 cm
  if (t < 200) return 6    + ((t - 90) / 110) * 12;     // → 18 cm
  if (t < 365) return 18   + ((t - 200) / 165) * 12;    // → 30 cm
  if (t < 730) return 30   + ((t - 365) / 365) * 20;    // → 50 cm
  return 50 + 15 * (1 - Math.exp(-(t - 730) / 730));    // asymptote toward 65 cm
}

/**
 * Deterministic-ish client-side simulator.
 *
 * For each (pod, signal) we generate an AR(1) noise process around a baseline
 * with a diurnal sinusoid. Feed events spike activity_index and feeding_response
 * for ~15 minutes. Tide is a 12.4h M2 sinusoid for sea cages.
 *
 * Signals are pre-computed at 1-minute resolution for `historyHours`,
 * with `getSeries` returning slices for a [from, to] window.
 */

interface PodSeries {
  // signal_id -> array of values at 1-minute resolution
  signals: Record<string, number[]>;
  // ts at index 0
  startMs: number;
  // 1-minute step
  stepMs: number;
  events: PodEvent[];
}

const HISTORY_HOURS = 24 * 7; // 7 days backfill
const STEP_MS = 60_000; // 1 minute

let _cache: Record<string, PodSeries> | null = null;

function rand(seed: number) {
  // deterministic PRNG (mulberry32)
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function ensureCache(): Record<string, PodSeries> {
  if (_cache) return _cache;
  _cache = {};
  const nowMs = Date.now();
  const startMs = nowMs - HISTORY_HOURS * 3600 * 1000;
  const N = HISTORY_HOURS * 60;

  for (const pod of Object.values(POD_BY_ID)) {
    const farm = SITE_BY_ID[pod.site_id].farm_type;
    const signals = applicableSignals(pod.stage, farm);
    const series: Record<string, number[]> = {};
    const podRand = rand(hashStr(pod.pod_id));
    const events: PodEvent[] = [];

    // sparse mortality events (0-1/day)
    for (let day = -7; day <= 0; day++) {
      if (podRand() < 0.35) {
        const ts = nowMs + day * 86400000 + Math.floor(podRand() * 86400000);
        if (ts >= startMs && ts < nowMs) {
          events.push({ ts: Math.round(ts / 1000), kind: "mortality", payload: { count: 1 } });
        }
      }
    }
    events.sort((a, b) => a.ts - b.ts);

    for (const sig of signals) {
      const b = lookupBaseline(pod.stage, farm, sig)!;
      const arr = new Float32Array(N);
      // pod-specific baseline jitter so pods aren't identical
      const podBias = (podRand() - 0.5) * 0.4 * b.std;
      const sigRand = rand(hashStr(pod.pod_id + ":" + sig));
      let prev = b.mean + podBias;

      for (let i = 0; i < N; i++) {
        const t = (startMs + i * STEP_MS) / 3600000; // hours
        const hourOfDay = ((t % 24) + 24) % 24;
        const phase = ((hourOfDay - b.diurnal_phase_hr) / 24) * 2 * Math.PI;
        const diurnal = b.diurnal_amp * Math.cos(phase);

        // tide is a 12.4h sinusoid, not a 24h one — special-case
        let envSpecific = 0;
        if (sig === "tide_height") {
          envSpecific = b.diurnal_amp * Math.sin((t / 12.4) * 2 * Math.PI);
        }

        // gauss-like noise from two uniforms (Box-Muller-lite)
        const u1 = sigRand() || 1e-9;
        const u2 = sigRand();
        const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

        const target = b.mean + podBias + diurnal + envSpecific;
        const innovation = (1 - b.ar1_rho) * (target - prev) + b.std * (1 - b.ar1_rho ** 2) ** 0.5 * gauss * 0.45;
        let v = prev + innovation;

        // body_length_p50: smooth age-driven growth curve, ignore AR noise.
        if (sig === "body_length_p50") {
          const atMs = startMs + i * STEP_MS;
          v = bodyLengthCm(fishAgeDays(pod, atMs));
        } else {
          // soft clamp into envelope
          if (v < b.envelope_low) v = v + (b.envelope_low - v) * 0.6;
          if (v > b.envelope_high) v = v - (v - b.envelope_high) * 0.6;
        }

        arr[i] = v;
        prev = v;
      }

      // store as plain arrays for ease of slicing
      series[sig] = Array.from(arr);
    }

    _cache[pod.pod_id] = { signals: series, startMs, stepMs: STEP_MS, events };
  }
  return _cache;
}

export function getSeries(podId: string, signalId: string, fromMs: number, toMs: number, resolution: "1m" | "5m" | "1h" | "6h" | "1d" = "1m"): SeriesPoint[] {
  const cache = ensureCache();
  const ps = cache[podId];
  if (!ps || !ps.signals[signalId]) return [];

  // Long ranges (any portion outside the 7-day cache) use the synthesizer.
  if (fromMs < ps.startMs) {
    return synthesizeLongRange(podId, signalId, fromMs, toMs, resolution);
  }

  const arr = ps.signals[signalId];
  const startIdx = Math.max(0, Math.floor((fromMs - ps.startMs) / ps.stepMs));
  const endIdx = Math.min(arr.length - 1, Math.floor((toMs - ps.startMs) / ps.stepMs));
  if (endIdx < startIdx) return [];
  const stride = strideForResolution(resolution);
  const out: SeriesPoint[] = [];
  for (let i = startIdx; i <= endIdx; i += stride) {
    let acc = 0;
    let n = 0;
    for (let j = i; j < Math.min(i + stride, endIdx + 1); j++) {
      acc += arr[j];
      n++;
    }
    out.push({ ts: Math.round((ps.startMs + i * ps.stepMs) / 1000), value: acc / Math.max(1, n) });
  }
  return out;
}

function strideForResolution(res: string): number {
  switch (res) {
    case "1m": return 1;
    case "5m": return 5;
    case "1h": return 60;
    case "6h": return 360;
    case "1d": return 1440;
    default:   return 1;
  }
}

/**
 * Long-range synthesizer — deterministic, stateless. Given (pod, signal, ts),
 * compute baseline + diurnal/tide + low-frequency hash-noise, no AR(1) walk.
 * Used for ranges beyond the 7-day cache (30D / 100D / 300D).
 */
function synthesizeLongRange(podId: string, signalId: string, fromMs: number, toMs: number, resolution: string): SeriesPoint[] {
  const pod = POD_BY_ID[podId];
  if (!pod) return [];
  const farm = SITE_BY_ID[pod.site_id].farm_type;
  const b = lookupBaseline(pod.stage, farm, signalId);
  if (!b) return [];
  const stepMin = strideForResolution(resolution);
  const stepMs = stepMin * 60_000;
  const podHash = hashStr(podId);
  const sigHash = hashStr(podId + ":" + signalId);
  const out: SeriesPoint[] = [];
  for (let ms = fromMs; ms <= toMs; ms += stepMs) {
    const t = ms / 3600000;
    let v: number;
    if (signalId === "tide_height") {
      v = b.mean + b.diurnal_amp * Math.sin((t / 12.4) * 2 * Math.PI);
    } else if (signalId === "body_length_p50") {
      // Age-driven growth — same function used by the cache, so the chart is
      // continuous across the 7-day cache → long-range synthesizer boundary.
      v = bodyLengthCm(fishAgeDays(pod, ms));
    } else {
      const hourOfDay = ((t % 24) + 24) % 24;
      const phase = ((hourOfDay - b.diurnal_phase_hr) / 24) * 2 * Math.PI;
      v = b.mean + b.diurnal_amp * Math.cos(phase);
    }
    if (signalId !== "body_length_p50") {
      // smooth multi-octave hash-noise so other long-range charts don't look flat
      const noise =
        Math.sin(t * 0.013 + (sigHash % 1000) / 100) * 0.45 +
        Math.sin(t * 0.057 + (podHash % 1000) / 100) * 0.30 +
        Math.sin(t * 0.21 + (sigHash % 500) / 50) * 0.18;
      v += noise * b.std * 0.5;
      // soft envelope clamp (skip for body length — growth is monotonic, no envelope)
      if (v < b.envelope_low) v = b.envelope_low + (v - b.envelope_low) * 0.3;
      if (v > b.envelope_high) v = b.envelope_high + (v - b.envelope_high) * 0.3;
    }
    out.push({ ts: Math.round(ms / 1000), value: v });
  }
  return out;
}

export function getCurrentValue(podId: string, signalId: string): number | undefined {
  const ps = ensureCache()[podId];
  if (!ps || !ps.signals[signalId]) return undefined;
  const arr = ps.signals[signalId];
  return arr[arr.length - 1];
}

export function getEvents(podId: string, fromMs: number, toMs: number): PodEvent[] {
  const ps = ensureCache()[podId];
  if (!ps) return [];
  return ps.events.filter(e => e.ts * 1000 >= fromMs && e.ts * 1000 <= toMs);
}

export function listEvents(podId: string): PodEvent[] {
  return ensureCache()[podId]?.events ?? [];
}

// Health score computation — mirror analytics service Job B.
const PER_SIGNAL_TOL: Record<string, number> = {
  do: 1.6,
  temp: 1.8,
  ph: 2.0,
  salinity: 2.0,
  ammonia: 2.2,
  nitrite: 2.2,
  orp: 2.5,
  turbidity: 3.0,
  activity_index: 2.5,
  schooling_tightness: 2.5,
  surface_gasping: 2.0,
  feeding_response: 3.0,
  body_length_p50: 4.0,
};

const SUBSCORE_GROUP: Record<string, "water" | "cv" | "growth"> = {
  do: "water", temp: "water", ph: "water", salinity: "water", ammonia: "water",
  nitrite: "water", orp: "water", turbidity: "water",
  activity_index: "cv", schooling_tightness: "cv", surface_gasping: "cv", feeding_response: "cv",
  body_length_p50: "growth",
};

const STAGE_WEIGHTS: Record<Stage, { water: number; cv: number; growth: number }> = {
  hatchery:   { water: 0.70, cv: 0.10, growth: 0.20 },
  nursery:    { water: 0.50, cv: 0.30, growth: 0.20 },
  growout:    { water: 0.40, cv: 0.40, growth: 0.20 },
  broodstock: { water: 0.55, cv: 0.30, growth: 0.15 },
};

export function computePodHealth(podId: string): { health_score: number; subscores: { water: number; cv: number; growth: number } } {
  const pod = POD_BY_ID[podId];
  const farm = SITE_BY_ID[pod.site_id].farm_type;
  const sigs = applicableSignals(pod.stage, farm);

  const groupVals: Record<"water" | "cv" | "growth", number[]> = { water: [], cv: [], growth: [] };
  for (const sig of sigs) {
    const grp = SUBSCORE_GROUP[sig];
    if (!grp) continue;
    const cur = getCurrentValue(podId, sig);
    const b = lookupBaseline(pod.stage, farm, sig)!;
    if (cur == null) continue;
    const z = (cur - b.mean) / b.std;
    const k = PER_SIGNAL_TOL[sig] ?? 2.0;
    const s = Math.exp(-0.5 * Math.min(Math.abs(z), 4) ** 2 / (k * k));
    groupVals[grp].push(s);
  }
  const water = geom(groupVals.water);
  const cv = geom(groupVals.cv);
  const growth = geom(groupVals.growth);

  const w = STAGE_WEIGHTS[pod.stage];
  const totalW = w.water + w.cv + w.growth;
  const wsum = w.water * Math.log(Math.max(water, 1e-3)) + w.cv * Math.log(Math.max(cv, 1e-3)) + w.growth * Math.log(Math.max(growth, 1e-3));
  const overall = Math.exp(wsum / totalW);
  return { health_score: Math.round(overall * 1000) / 10, subscores: { water: Math.round(water * 1000) / 10, cv: Math.round(cv * 1000) / 10, growth: Math.round(growth * 1000) / 10 } };
}

function geom(xs: number[]): number {
  if (xs.length === 0) return 1;
  let s = 0;
  for (const x of xs) s += Math.log(Math.max(x, 1e-3));
  return Math.exp(s / xs.length);
}

export function healthHistory(podId: string, hours = 1): number[] {
  // sample one point per minute over the last `hours`
  const out: number[] = [];
  for (let i = 0; i < hours * 60; i++) {
    // perturb the score slightly to give a sparkline visible jitter
    const { health_score } = computePodHealth(podId);
    const jitter = (Math.sin((Date.now() / 60000 + i) * 0.7) + Math.cos((i + hashStr(podId)) * 0.3)) * 0.6;
    out.push(Math.max(70, Math.min(100, health_score + jitter)));
  }
  return out;
}
