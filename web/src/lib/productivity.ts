import { PODS } from "./seed";
import type { Pod, Stage } from "./types";

// ── Price & cost assumptions ────────────────────────────────────────────────────
export const PRICE_PER_KG      = 12.50; // USD — Asian seabass farm-gate
export const FEED_COST_PER_KG  =  1.40; // USD — commercial pellet
export const OPS_COST_PER_DAY  = 60;    // USD — labor + utilities + maintenance
const STOCKING_COST: Record<Stage, number> = {
  hatchery:   0.02,   // per egg/alevin
  nursery:    0.25,   // per fingerling
  growout:    1.50,   // per juvenile
  broodstock: 10.00,  // per adult broodfish
};

// ── Stage bio-parameters ───────────────────────────────────────────────────────
const BATCH_DAYS: Record<Stage, [number, number]> = {
  hatchery:   [ 40,  70],
  nursery:    [ 65, 100],
  growout:    [350, 450],
  broodstock: [600, 730],
};
const HARVEST_WEIGHT_KG: Record<Stage, [number, number]> = {
  hatchery:   [0.003, 0.010],
  nursery:    [0.12,  0.28],
  growout:    [2.8,   4.6],
  broodstock: [5.5,   11.0],
};
const FCR_RANGE: Record<Stage, [number, number]> = {
  hatchery:   [0.7, 1.3],
  nursery:    [1.1, 1.7],
  growout:    [1.3, 2.2],
  broodstock: [1.9, 3.0],
};
const MORTALITY_RANGE: Record<Stage, [number, number]> = {
  hatchery:   [12, 30],
  nursery:    [ 6, 18],
  growout:    [ 4, 14],
  broodstock: [ 1,  6],
};

// ── Helpers ─────────────────────────────────────────────────────────────────────
function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function strHash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
function lcg(seed: number) {
  let s = (seed ^ 0x12345678) >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 0x100000000; };
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ── Public types ────────────────────────────────────────────────────────────────
export interface TimePoint { t: number; v: number; } // t = day-offset from stocking

export interface BatchRecord {
  podId:            string;
  batchIdx:         number;        // 0 = oldest completed, 1 = middle, 2 = current
  label:            string;        // "Batch A" | "Batch B" | "Current"
  stockingDate:     string;
  harvestDate:      string | null; // null for current batch
  durationDays:     number;
  initialCount:     number;
  finalCount:       number;
  mortalityPct:     number;
  avgWeightKg:      number;
  medianWeightKg:   number;
  totalFeedKg:      number;
  fcr:              number;
  avgTempC:         number;
  avgDoMgl:         number;
  avgSchooling:     number;
  avgActivity:      number;
  avgGasping:       number;
  healthScoreFinal: number;
  revenueUsd:       number;
  feedCostUsd:      number;
  opsCostUsd:       number;
  stockingCostUsd:  number;
  roiUsd:           number;
  roiPct:           number;
  timeSeries: {
    temp:      TimePoint[];
    doLevel:   TimePoint[];
    schooling: TimePoint[];
    health:    TimePoint[];
  };
}

// ── Batch date layout ───────────────────────────────────────────────────────────
function batchDates(pod: Pod): { stocking: string; harvest: string | null; duration: number }[] {
  const rng = lcg(strHash(pod.pod_id) * 31);
  const [dMin, dMax] = BATCH_DAYS[pod.stage];
  const dur0 = Math.round(lerp(dMin, dMax, rng()));
  const dur1 = Math.round(lerp(dMin, dMax, rng()));
  const dur2 = Math.max(1, Math.round(
    (Date.now() - new Date(pod.stocking_date + "T00:00:00Z").getTime()) / 86400000,
  ));
  const h1 = addDays(pod.stocking_date, -20);
  const s1 = addDays(h1, -dur1);
  const h0 = addDays(s1, -15);
  const s0 = addDays(h0, -dur0);
  return [
    { stocking: s0, harvest: h0, duration: dur0 },
    { stocking: s1, harvest: h1, duration: dur1 },
    { stocking: pod.stocking_date, harvest: null, duration: dur2 },
  ];
}

// ── Core generator ──────────────────────────────────────────────────────────────
function generateBatch(pod: Pod, idx: number, dates: { stocking: string; harvest: string | null; duration: number }): BatchRecord {
  const rng = lcg(strHash(pod.pod_id) * 1000 + idx * 173 + 77777);
  const stage = pod.stage;
  const { stocking: stockingDate, harvest: harvestDate, duration: durationDays } = dates;

  // ── Practice conditions (independently varied per batch) ─────────────────────
  const tempBase     = stage === "hatchery" ? 28 : stage === "broodstock" ? 24 : 26;
  const avgTempC     = clamp(tempBase + (rng() - 0.5) * 4.5, 21, 33);
  const avgDoMgl     = clamp(7.2 + (rng() - 0.5) * 3.0, 4.5, 11.0);
  const avgSchooling = clamp(0.42 + rng() * 0.48, 0.28, 0.96);
  const avgActivity  = clamp(0.38 + rng() * 0.48, 0.22, 0.92);
  const avgGasping   = clamp(rng() * 0.28, 0.0, 0.28);

  // Composite practice score [0,1] — higher = better
  const practiceScore = clamp(
    avgSchooling * 0.30 +
    (1 - avgGasping) * 0.25 +
    (1 - Math.abs(avgTempC - tempBase) / 5) * 0.25 +
    Math.min(1, (avgDoMgl - 4.5) / 6) * 0.20,
    0, 1,
  );

  // ── Biological outcomes ──────────────────────────────────────────────────────
  const [mortMin, mortMax] = MORTALITY_RANGE[stage];
  const mortalityPct = clamp(
    lerp(mortMin, mortMax, 1 - practiceScore) * (0.80 + rng() * 0.40),
    mortMin * 0.4, mortMax * 1.3,
  );
  const initialCount   = pod.current_count;
  const finalCount     = Math.round(initialCount * (1 - mortalityPct / 100));

  const [wMin, wMax]   = HARVEST_WEIGHT_KG[stage];
  const avgWeightKg    = lerp(wMin, wMax, 0.25 + practiceScore * 0.60 + rng() * 0.15);
  const medianWeightKg = avgWeightKg * (0.84 + rng() * 0.13);

  const [fcrMin, fcrMax] = FCR_RANGE[stage];
  const fcr            = clamp(lerp(fcrMin, fcrMax, 1 - practiceScore) + (rng() - 0.5) * 0.25, fcrMin, fcrMax);
  const finalBiomass   = finalCount * avgWeightKg;
  const totalFeedKg    = finalBiomass * fcr;
  const healthScoreFinal = clamp(58 + practiceScore * 37 + (rng() - 0.5) * 9, 52, 99);

  // ── Financials ───────────────────────────────────────────────────────────────
  const revenueUsd      = finalBiomass * PRICE_PER_KG;
  const feedCostUsd     = totalFeedKg  * FEED_COST_PER_KG;
  const opsCostUsd      = durationDays * OPS_COST_PER_DAY;
  const stockingCostUsd = initialCount * STOCKING_COST[stage];
  const totalCostUsd    = feedCostUsd + opsCostUsd + stockingCostUsd;
  const roiUsd          = revenueUsd - totalCostUsd;
  const roiPct          = totalCostUsd > 0 ? (roiUsd / totalCostUsd) * 100 : 0;

  // ── Synthetic time series ────────────────────────────────────────────────────
  const tr = lcg(strHash(pod.pod_id) * 999 + idx * 251 + 33333);
  const steps = Math.min(80, durationDays);
  const temp: TimePoint[] = [], doLevel: TimePoint[] = [];
  const schooling: TimePoint[] = [], health: TimePoint[] = [];

  let tV = avgTempC + (tr() - 0.5) * 1.5;
  let dV = avgDoMgl + (tr() - 0.5) * 0.8;
  let sV = avgSchooling + (tr() - 0.5) * 0.15;
  let hV = 88 - (1 - practiceScore) * 18;

  for (let i = 0; i <= steps; i++) {
    const day = Math.round((i / steps) * durationDays);
    tV = clamp(tV + (tr() - 0.5) * 0.7  + (avgTempC    - tV) * 0.09, 19, 35);
    dV = clamp(dV + (tr() - 0.5) * 0.45 + (avgDoMgl    - dV) * 0.11, 4, 12);
    sV = clamp(sV + (tr() - 0.5) * 0.11 + (avgSchooling - sV) * 0.12, 0.1, 1);
    hV = clamp(hV + (tr() - 0.5) * 1.6  + (healthScoreFinal - hV) * 0.04, 40, 100);
    temp.push({ t: day, v: +tV.toFixed(2) });
    doLevel.push({ t: day, v: +dV.toFixed(2) });
    schooling.push({ t: day, v: +sV.toFixed(3) });
    health.push({ t: day, v: +hV.toFixed(1) });
  }

  return {
    podId: pod.pod_id, batchIdx: idx,
    label: ["Batch A", "Batch B", "Current"][idx],
    stockingDate, harvestDate, durationDays,
    initialCount, finalCount,
    mortalityPct:     +mortalityPct.toFixed(1),
    avgWeightKg:      +avgWeightKg.toFixed(3),
    medianWeightKg:   +medianWeightKg.toFixed(3),
    totalFeedKg:      +totalFeedKg.toFixed(0),
    fcr:              +fcr.toFixed(2),
    avgTempC:         +avgTempC.toFixed(1),
    avgDoMgl:         +avgDoMgl.toFixed(1),
    avgSchooling:     +avgSchooling.toFixed(3),
    avgActivity:      +avgActivity.toFixed(3),
    avgGasping:       +avgGasping.toFixed(3),
    healthScoreFinal: +healthScoreFinal.toFixed(1),
    revenueUsd:       +revenueUsd.toFixed(0),
    feedCostUsd:      +feedCostUsd.toFixed(0),
    opsCostUsd:       +opsCostUsd.toFixed(0),
    stockingCostUsd:  +stockingCostUsd.toFixed(0),
    roiUsd:           +roiUsd.toFixed(0),
    roiPct:           +roiPct.toFixed(1),
    timeSeries: { temp, doLevel, schooling, health },
  };
}

// ── Public API ──────────────────────────────────────────────────────────────────
let _cache: BatchRecord[] | null = null;
export function generateAllBatches(): BatchRecord[] {
  if (_cache) return _cache;
  const out: BatchRecord[] = [];
  for (const pod of PODS) {
    const dates = batchDates(pod);
    for (let i = 0; i < 3; i++) out.push(generateBatch(pod, i, dates[i]));
  }
  return (_cache = out);
}

export function getPodBatches(batches: BatchRecord[], podId: string): BatchRecord[] {
  return batches.filter(b => b.podId === podId).sort((a, b) => a.batchIdx - b.batchIdx);
}

export function getCurrentBatch(batches: BatchRecord[], podId: string): BatchRecord | undefined {
  return batches.find(b => b.podId === podId && b.batchIdx === 2);
}

// ── Insight generation ──────────────────────────────────────────────────────────
export interface Insight {
  text:  string;
  tone:  "good" | "warn" | "info";
  icon:  string;
}

function avg(arr: BatchRecord[], fn: (b: BatchRecord) => number): number {
  if (!arr.length) return 0;
  return arr.reduce((s, b) => s + fn(b), 0) / arr.length;
}

export function generateInsights(batches: BatchRecord[]): Insight[] {
  const cur = batches.filter(b => b.batchIdx === 2);
  const insights: Insight[] = [];
  if (cur.length < 4) return insights;

  // 1. Schooling vs mortality
  const bySchool = [...cur].sort((a, b) => a.avgSchooling - b.avgSchooling);
  const half = Math.floor(bySchool.length / 2);
  const lowSM = avg(bySchool.slice(0, half), b => b.mortalityPct);
  const hiSM  = avg(bySchool.slice(half),    b => b.mortalityPct);
  if (lowSM - hiSM > 1.5)
    insights.push({ tone: "good", icon: "↓", text: `High-schooling pods (>${bySchool[half].avgSchooling.toFixed(2)}) show ${((lowSM - hiSM) / lowSM * 100).toFixed(0)}% lower mortality — tighter schools signal lower stress.` });

  // 2. DO vs FCR
  const byDo  = [...cur].sort((a, b) => a.avgDoMgl - b.avgDoMgl);
  const lowDF = avg(byDo.slice(0, half), b => b.fcr);
  const hiDF  = avg(byDo.slice(half),    b => b.fcr);
  if (lowDF - hiDF > 0.12)
    insights.push({ tone: "good", icon: "↑", text: `Pods averaging DO >${byDo[half].avgDoMgl.toFixed(1)} mg/L achieve FCR ${(lowDF - hiDF).toFixed(2)} points better — dissolved oxygen limits metabolic efficiency.` });

  // 3. Gasping vs health score
  const byGasp = [...cur].sort((a, b) => b.avgGasping - a.avgGasping);
  const hiGH   = avg(byGasp.slice(0, half), b => b.healthScoreFinal);
  const loGH   = avg(byGasp.slice(half),    b => b.healthScoreFinal);
  if (loGH - hiGH > 3)
    insights.push({ tone: "warn", icon: "⚠", text: `Pods with gasping >0.15 end batches ${(loGH - hiGH).toFixed(0)} pts lower on health score — surface behaviour is an early warning.` });

  // 4. FCR best vs worst
  const byCur = [...cur].sort((a, b) => a.fcr - b.fcr);
  if (byCur.length >= 2) {
    const best = byCur[0], worst = byCur[byCur.length - 1];
    if (worst.fcr - best.fcr > 0.3)
      insights.push({ tone: "info", icon: "→", text: `Best FCR ${best.fcr.toFixed(2)} (${best.podId}) vs worst ${worst.fcr.toFixed(2)} (${worst.podId}) — ${((worst.fcr - best.fcr) / worst.fcr * 100).toFixed(0)}% feed cost gap across fleet.` });
  }

  return insights;
}
