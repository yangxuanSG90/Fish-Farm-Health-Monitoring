import { useMemo, useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { PODS, POD_BY_ID, SITE_BY_ID } from "../lib/seed";
import {
  generateAllBatches, getPodBatches, getCurrentBatch, generateInsights,
  PRICE_PER_KG, FEED_COST_PER_KG, OPS_COST_PER_DAY,
  type BatchRecord, type Insight, type TimePoint,
} from "../lib/productivity";
import type { Stage } from "../lib/types";
import "../styles/productivity.css";

// ── Constants ──────────────────────────────────────────────────────────────────
const STAGE_COLOR: Record<Stage, string> = {
  hatchery:   "#b482ff",
  nursery:    "#52c7f7",
  growout:    "#3bd59d",
  broodstock: "#e5b65a",
};

const BATCH_LINE_COLORS = [
  "rgba(120,160,210,0.38)",   // Batch A
  "rgba(120,160,210,0.72)",   // Batch B
  "#52c7f7",                  // Current
];

// ── Axis option definitions ────────────────────────────────────────────────────
type PracticeKey = "avgSchooling" | "avgTempC" | "avgDoMgl" | "avgActivity" | "avgGasping";
type OutcomeKey  = "roiPct" | "mortalityPct" | "avgWeightKg" | "fcr" | "healthScoreFinal";

const PRACTICE_AXES: { key: PracticeKey; label: string; unit: string }[] = [
  { key: "avgSchooling", label: "Schooling Tightness", unit: "0–1" },
  { key: "avgTempC",     label: "Avg Temperature",     unit: "°C" },
  { key: "avgDoMgl",     label: "Avg DO",               unit: "mg/L" },
  { key: "avgActivity",  label: "Avg Activity",         unit: "0–1" },
  { key: "avgGasping",   label: "Avg Gasping",          unit: "0–1" },
];
const OUTCOME_AXES: { key: OutcomeKey; label: string; unit: string }[] = [
  { key: "roiPct",           label: "ROI",          unit: "%" },
  { key: "mortalityPct",     label: "Mortality",    unit: "%" },
  { key: "avgWeightKg",      label: "Avg Weight",   unit: "kg" },
  { key: "fcr",              label: "FCR",          unit: "" },
  { key: "healthScoreFinal", label: "Health Score", unit: "/100" },
];

type SortKey = "roi" | "fcr" | "mortality" | "weight";

// ── Formatting helpers ─────────────────────────────────────────────────────────
function fmtUsd(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000)     return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}
function scoreTone(v: number, good: number, warn: number, lowerBetter = false): "good" | "warn" | "bad" {
  if (lowerBetter) return v <= good ? "good" : v <= warn ? "warn" : "bad";
  return v >= good ? "good" : v >= warn ? "warn" : "bad";
}

// ── Fleet KPI bar ──────────────────────────────────────────────────────────────
function FleetKpiBar({ batches }: { batches: BatchRecord[] }) {
  const cur = batches.filter(b => b.batchIdx === 2);
  const n   = cur.length || 1;
  const avgFcr  = cur.reduce((s, b) => s + b.fcr, 0) / n;
  const avgMort = cur.reduce((s, b) => s + b.mortalityPct, 0) / n;
  const avgRoi  = cur.reduce((s, b) => s + b.roiPct, 0) / n;
  const atRisk  = cur.filter(b => b.healthScoreFinal < 72 || b.mortalityPct > 12).length;

  return (
    <div className="prod-kpi-bar">
      <div className={`prod-kpi-tile ${avgFcr <= 1.6 ? "good" : avgFcr <= 2.0 ? "warn" : "bad"}`}>
        <span className="prod-kpi-label">Fleet Avg FCR</span>
        <span className="prod-kpi-value">{avgFcr.toFixed(2)}</span>
        <span className="prod-kpi-sub">feed / biomass · lower = better</span>
      </div>
      <div className={`prod-kpi-tile ${avgMort <= 7 ? "good" : avgMort <= 12 ? "warn" : "bad"}`}>
        <span className="prod-kpi-label">Avg Mortality</span>
        <span className="prod-kpi-value">{avgMort.toFixed(1)}%</span>
        <span className="prod-kpi-sub">current batch · across {n} pods</span>
      </div>
      <div className={`prod-kpi-tile ${avgRoi >= 30 ? "good" : avgRoi >= 0 ? "warn" : "bad"}`}>
        <span className="prod-kpi-label">Avg Batch ROI</span>
        <span className="prod-kpi-value">{avgRoi.toFixed(1)}%</span>
        <span className="prod-kpi-sub">@${PRICE_PER_KG}/kg · ${FEED_COST_PER_KG}/kg feed · ${OPS_COST_PER_DAY}/day ops</span>
      </div>
      <div className={`prod-kpi-tile ${atRisk === 0 ? "good" : atRisk <= 2 ? "warn" : "bad"}`}>
        <span className="prod-kpi-label">Pods At-Risk</span>
        <span className="prod-kpi-value">{atRisk}</span>
        <span className="prod-kpi-sub">health &lt;72 or mortality &gt;12%</span>
      </div>
    </div>
  );
}

// ── Pod leaderboard ────────────────────────────────────────────────────────────
function PodLeaderboard({
  batches, selectedPodId, onSelect, sortBy, onSortChange,
}: {
  batches:       BatchRecord[];
  selectedPodId: string | null;
  onSelect:      (id: string) => void;
  sortBy:        SortKey;
  onSortChange:  (k: SortKey) => void;
}) {
  const [filterStage, setFilterStage] = useState<string>("all");
  const [filterFarm,  setFilterFarm]  = useState<string>("all");

  const rows = useMemo(() => {
    return PODS
      .filter(p => filterStage === "all" || p.stage === filterStage)
      .filter(p => filterFarm  === "all" || SITE_BY_ID[p.site_id].farm_type === filterFarm)
      .map(p => {
        const cur = getCurrentBatch(batches, p.pod_id);
        return { pod: p, batch: cur };
      })
      .filter(r => r.batch)
      .sort((a, b) => {
        const ba = a.batch!, bb = b.batch!;
        if (sortBy === "roi")      return bb.roiPct - ba.roiPct;
        if (sortBy === "fcr")      return ba.fcr - bb.fcr;
        if (sortBy === "mortality") return ba.mortalityPct - bb.mortalityPct;
        return bb.avgWeightKg - ba.avgWeightKg;
      });
  }, [batches, filterStage, filterFarm, sortBy]);

  const SORTS: { key: SortKey; label: string }[] = [
    { key: "roi",      label: "ROI" },
    { key: "fcr",      label: "FCR" },
    { key: "mortality",label: "Mortality" },
    { key: "weight",   label: "Weight" },
  ];

  return (
    <div className="prod-section">
      <div className="prod-lb-controls">
        <span className="prod-lb-controls-label">Sort</span>
        <div className="range-selector">
          {SORTS.map(s => (
            <button key={s.key} className={`range-selector-btn${sortBy === s.key ? " active" : ""}`} onClick={() => onSortChange(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        <span className="prod-lb-controls-label" style={{ marginLeft: 6 }}>Filter</span>
        <select className="prod-axis-select" value={filterStage} onChange={e => setFilterStage(e.target.value)}>
          <option value="all">All stages</option>
          <option value="hatchery">Hatchery</option>
          <option value="nursery">Nursery</option>
          <option value="growout">Grow-out</option>
          <option value="broodstock">Broodstock</option>
        </select>
        <select className="prod-axis-select" value={filterFarm} onChange={e => setFilterFarm(e.target.value)}>
          <option value="all">All farm types</option>
          <option value="sea_cage">Sea Cage</option>
          <option value="ras">RAS</option>
        </select>
      </div>
      <div className="prod-lb-grid">
        {rows.map(({ pod, batch }) => {
          const b = batch!;
          const morTone = scoreTone(b.mortalityPct, 7, 12, true);
          const fcrTone = scoreTone(b.fcr, 1.6, 2.0, true);
          const roiPos  = b.roiPct >= 0;
          const podBatches = getPodBatches(batches, pod.pod_id);
          return (
            <button
              key={pod.pod_id}
              className={`prod-pod-card${selectedPodId === pod.pod_id ? " selected" : ""}`}
              onClick={() => onSelect(pod.pod_id)}
            >
              <div className="prod-pod-card-head">
                <div>
                  <div className="prod-pod-card-id">{pod.pod_id}</div>
                  <div className="prod-pod-card-name">{pod.name} · {SITE_BY_ID[pod.site_id].name}</div>
                </div>
                <div className={`prod-pod-card-roi${roiPos ? "" : " neg"}`}>
                  {roiPos ? "+" : ""}{b.roiPct.toFixed(1)}%
                </div>
              </div>
              <div className="prod-pod-card-metrics">
                <div className="prod-pod-metric">
                  <span className="prod-pod-metric-label">FCR</span>
                  <span className={`prod-pod-metric-val ${fcrTone}`}>{b.fcr.toFixed(2)}</span>
                </div>
                <div className="prod-pod-metric">
                  <span className="prod-pod-metric-label">Mortality</span>
                  <span className={`prod-pod-metric-val ${morTone}`}>{b.mortalityPct.toFixed(1)}%</span>
                </div>
                <div className="prod-pod-metric">
                  <span className="prod-pod-metric-label">Avg Weight</span>
                  <span className="prod-pod-metric-val">{b.avgWeightKg < 0.1 ? `${(b.avgWeightKg * 1000).toFixed(0)}g` : `${b.avgWeightKg.toFixed(2)}kg`}</span>
                </div>
                <div className="prod-pod-metric">
                  <span className="prod-pod-metric-label">Net ROI</span>
                  <span className={`prod-pod-metric-val${roiPos ? "" : " bad"}`}>{fmtUsd(b.roiUsd)}</span>
                </div>
              </div>
              <div className="prod-pod-card-batch-bar">
                {podBatches.map((pb, i) => (
                  <div key={i} className={`prod-batch-pip ${["a","b","curr"][i]}`} title={pb.label} />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Scatter chart (SVG) ────────────────────────────────────────────────────────
const SCATTER_MARGIN = { top: 16, right: 16, bottom: 36, left: 48 };
const SCATTER_H = 260;

function ScatterChart({
  batches, xKey, yKey, selectedPodId, onSelect,
}: {
  batches:       BatchRecord[];
  xKey:          PracticeKey;
  yKey:          OutcomeKey;
  selectedPodId: string | null;
  onSelect:      (id: string) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(400);
  const [tip, setTip] = useState<{ x: number; y: number; batch: BatchRecord } | null>(null);

  useEffect(() => {
    const el = svgRef.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth - 28));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const innerW = width - SCATTER_MARGIN.left - SCATTER_MARGIN.right;
  const innerH = SCATTER_H - SCATTER_MARGIN.top - SCATTER_MARGIN.bottom;

  const xDef = PRACTICE_AXES.find(a => a.key === xKey)!;
  const yDef = OUTCOME_AXES.find(a => a.key === yKey)!;

  const xs = batches.map(b => b[xKey] as number);
  const ys = batches.map(b => b[yKey] as number);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const xPad = (xMax - xMin) * 0.08 || 0.5;
  const yPad = (yMax - yMin) * 0.08 || 1;

  function scaleX(v: number) { return ((v - (xMin - xPad)) / ((xMax + xPad) - (xMin - xPad))) * innerW; }
  function scaleY(v: number) { return innerH - ((v - (yMin - yPad)) / ((yMax + yPad) - (yMin - yPad))) * innerH; }

  // 5 ticks each axis
  function ticks(lo: number, hi: number, n = 5) {
    const step = (hi - lo) / (n - 1);
    return Array.from({ length: n }, (_, i) => lo + i * step);
  }
  const xTicks = ticks(xMin, xMax);
  const yTicks = ticks(yMin, yMax);

  return (
    <div style={{ position: "relative" }}>
      <svg
        ref={svgRef}
        className="prod-scatter-svg"
        width={width}
        height={SCATTER_H}
        onMouseLeave={() => setTip(null)}
      >
        <g transform={`translate(${SCATTER_MARGIN.left},${SCATTER_MARGIN.top})`}>
          {/* Grid lines */}
          {yTicks.map((t, i) => (
            <line key={i} x1={0} x2={innerW} y1={scaleY(t)} y2={scaleY(t)} stroke="var(--border)" strokeWidth={0.5} />
          ))}
          {xTicks.map((t, i) => (
            <line key={i} x1={scaleX(t)} x2={scaleX(t)} y1={0} y2={innerH} stroke="var(--border)" strokeWidth={0.5} />
          ))}

          {/* Dots — non-selected first, selected on top */}
          {[false, true].map(isSelected =>
            batches
              .filter(b => (b.podId === selectedPodId) === isSelected)
              .map((b, i) => {
                const pod  = POD_BY_ID[b.podId];
                const cx   = scaleX(b[xKey] as number);
                const cy   = scaleY(b[yKey] as number);
                const isCurrent = b.batchIdx === 2;
                const r    = isCurrent ? 6 : 4;
                const col  = STAGE_COLOR[pod.stage as Stage];
                const op   = b.podId === selectedPodId ? 1 : isCurrent ? 0.75 : 0.38;
                return (
                  <circle
                    key={`${b.podId}-${b.batchIdx}-${i}`}
                    className="prod-scatter-dot"
                    cx={cx} cy={cy} r={r}
                    fill={col} opacity={op}
                    stroke={b.podId === selectedPodId ? "white" : "none"}
                    strokeWidth={1.5}
                    onMouseEnter={e => {
                      const svg = svgRef.current!.getBoundingClientRect();
                      setTip({ x: e.clientX - svg.left, y: e.clientY - svg.top, batch: b });
                    }}
                    onMouseLeave={() => setTip(null)}
                    onClick={() => onSelect(b.podId)}
                  />
                );
              })
          )}

          {/* X axis */}
          <line x1={0} x2={innerW} y1={innerH} y2={innerH} stroke="var(--border-strong)" strokeWidth={1} />
          {xTicks.map((t, i) => (
            <g key={i} transform={`translate(${scaleX(t)},${innerH})`}>
              <line y1={0} y2={4} stroke="var(--border-strong)" strokeWidth={1} />
              <text y={14} textAnchor="middle" fontSize={9} fill="var(--muted)" fontFamily="var(--mono)">
                {t.toFixed(t > 10 ? 1 : 2)}
              </text>
            </g>
          ))}
          <text x={innerW / 2} y={innerH + 30} textAnchor="middle" fontSize={9} fill="var(--muted)" fontFamily="var(--mono)">
            {xDef.label} {xDef.unit ? `(${xDef.unit})` : ""}
          </text>

          {/* Y axis */}
          <line x1={0} x2={0} y1={0} y2={innerH} stroke="var(--border-strong)" strokeWidth={1} />
          {yTicks.map((t, i) => (
            <g key={i} transform={`translate(0,${scaleY(t)})`}>
              <line x1={-4} x2={0} stroke="var(--border-strong)" strokeWidth={1} />
              <text x={-6} textAnchor="end" dominantBaseline="middle" fontSize={9} fill="var(--muted)" fontFamily="var(--mono)">
                {t.toFixed(t > 10 ? 1 : 2)}
              </text>
            </g>
          ))}
          <text
            transform={`translate(${-36},${innerH / 2}) rotate(-90)`}
            textAnchor="middle" fontSize={9} fill="var(--muted)" fontFamily="var(--mono)"
          >
            {yDef.label} {yDef.unit ? `(${yDef.unit})` : ""}
          </text>
        </g>
      </svg>

      {tip && (
        <div className="prod-scatter-tooltip" style={{ left: tip.x + 12, top: tip.y - 10 }}>
          <div className="prod-scatter-tooltip-id">{tip.batch.podId} · {tip.batch.label}</div>
          <div className="prod-scatter-tooltip-row">{xDef.label}: {(tip.batch[xKey] as number).toFixed(2)} {xDef.unit}</div>
          <div className="prod-scatter-tooltip-row">{yDef.label}: {(tip.batch[yKey] as number).toFixed(2)} {yDef.unit}</div>
          <div className="prod-scatter-tooltip-row">ROI: {tip.batch.roiPct.toFixed(1)}% · {fmtUsd(tip.batch.roiUsd)}</div>
        </div>
      )}
    </div>
  );
}

// ── Swimlane chart (SVG) ───────────────────────────────────────────────────────
const SWIM_MARGIN = { left: 40, right: 12, top: 4, bottom: 4 };
const SWIM_H = 60;

interface SwimConfig {
  key:   keyof BatchRecord["timeSeries"];
  label: string;
  unit:  string;
  fmt:   (v: number) => string;
}

const SWIM_SIGNALS: SwimConfig[] = [
  { key: "temp",      label: "Temp",      unit: "°C",   fmt: v => v.toFixed(1) },
  { key: "doLevel",   label: "DO",        unit: "mg/L", fmt: v => v.toFixed(1) },
  { key: "schooling", label: "Schooling", unit: "0–1",  fmt: v => v.toFixed(2) },
  { key: "health",    label: "Health",    unit: "/100", fmt: v => v.toFixed(0) },
];

function Swimlane({ sig, podBatches, width, hoverFrac, onHoverFrac }: {
  sig: SwimConfig;
  podBatches: BatchRecord[];
  width: number;
  hoverFrac: number | null;
  onHoverFrac: (frac: number | null) => void;
}) {
  const innerW = width - SWIM_MARGIN.left - SWIM_MARGIN.right;
  const innerH = SWIM_H - SWIM_MARGIN.top - SWIM_MARGIN.bottom;

  // Gather all points to compute domain
  const allPts = podBatches.flatMap(b => b.timeSeries[sig.key]);
  if (!allPts.length) return null;

  const allV  = allPts.map(p => p.v);
  const allT  = allPts.map(p => p.t);
  const vMin  = Math.min(...allV), vMax = Math.max(...allV);
  const tMin  = 0, tMax = Math.max(...allT);
  const vPad  = (vMax - vMin) * 0.1 || 1;

  function sx(t: number) { return tMax > 0 ? (t / tMax) * innerW : 0; }
  function sy(v: number) { return innerH - ((v - (vMin - vPad)) / ((vMax + vPad) - (vMin - vPad))) * innerH; }

  function polyline(pts: TimePoint[]) {
    return pts.map(p => `${sx(p.t).toFixed(1)},${sy(p.v).toFixed(1)}`).join(" ");
  }

  const crossX = (hoverFrac !== null && innerW > 0) ? hoverFrac * innerW : null;

  return (
    <div className="prod-swimlane">
      <div className="prod-swimlane-label">
        {sig.label}
        <br />
        <span style={{ opacity: 0.55, fontWeight: 400 }}>{sig.unit}</span>
      </div>
      <svg
        className="prod-swimlane-chart"
        width={width - 70}
        height={SWIM_H}
        onMouseMove={e => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const relX = e.clientX - rect.left - SWIM_MARGIN.left;
          onHoverFrac(Math.max(0, Math.min(1, relX / innerW)));
        }}
      >
        <g transform={`translate(${SWIM_MARGIN.left},${SWIM_MARGIN.top})`}>
          {/* Y axis range labels */}
          <text x={-4} y={0}       textAnchor="end" dominantBaseline="hanging" fontSize={8} fill="var(--muted)" fontFamily="var(--mono)">{sig.fmt(vMax + vPad)}</text>
          <text x={-4} y={innerH}  textAnchor="end" dominantBaseline="auto"    fontSize={8} fill="var(--muted)" fontFamily="var(--mono)">{sig.fmt(vMin - vPad)}</text>
          {/* Lines */}
          {podBatches.map((b, i) => (
            <polyline
              key={b.batchIdx}
              points={polyline(b.timeSeries[sig.key])}
              fill="none"
              stroke={BATCH_LINE_COLORS[i]}
              strokeWidth={i === 2 ? 2 : 1.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {/* X axis line */}
          {innerW > 0 && <line x1={0} x2={innerW} y1={innerH} y2={innerH} stroke="var(--border)" strokeWidth={0.5} />}
          {/* Synchronized crosshair */}
          {crossX !== null && (
            <line
              x1={crossX} x2={crossX}
              y1={-SWIM_MARGIN.top} y2={innerH}
              stroke="var(--text)" strokeWidth={0.75}
              strokeDasharray="2,2" opacity={0.35}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>
    </div>
  );
}

const BATCH_COLORS_SOLID = ["rgba(120,160,210,0.65)", "rgba(120,160,210,0.95)", "#52c7f7"];
const TOOLTIP_W = 214;
const SWIM_LABEL_W = 70;

function BatchTimeline({ podId, batches }: { podId: string; batches: BatchRecord[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth]       = useState(600);
  const [hoverFrac, setHoverFrac] = useState<number | null>(null);
  const podBatches = useMemo(() => getPodBatches(batches, podId), [batches, podId]);
  const pod = POD_BY_ID[podId];

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cur = podBatches.find(b => b.batchIdx === 2);

  // Shared x-axis domain across all signals for consistent crosshair
  const tMax = useMemo(() => {
    const all = podBatches.flatMap(b =>
      SWIM_SIGNALS.flatMap(sig => b.timeSeries[sig.key].map(p => p.t))
    );
    return all.length ? Math.max(...all) : 1;
  }, [podBatches]);

  const hoverDay = hoverFrac !== null ? Math.round(hoverFrac * tMax) : null;

  const hoverValues = useMemo(() => {
    if (hoverDay === null) return null;
    return SWIM_SIGNALS.map(sig => ({
      sig,
      vals: podBatches.map(b => {
        const pts = b.timeSeries[sig.key];
        if (!pts.length) return null;
        return pts.reduce((a, c) => Math.abs(c.t - hoverDay) < Math.abs(a.t - hoverDay) ? c : a).v;
      }),
    }));
  }, [hoverDay, podBatches]);

  // Tooltip x within .prod-swimlane-wrap
  const swimInnerW = width - 28 - SWIM_MARGIN.left - SWIM_MARGIN.right;
  const crossX     = SWIM_LABEL_W + SWIM_MARGIN.left + (hoverFrac ?? 0) * swimInnerW;
  const tooltipLeft = hoverFrac !== null && hoverFrac > 0.55 ? crossX - TOOLTIP_W - 10 : crossX + 10;

  return (
    <div className="prod-timeline" ref={containerRef}>
      <div className="prod-timeline-header">
        <div>
          <span className="prod-timeline-pod">{podId} · {pod.name}</span>
          <span style={{ fontSize: "0.62rem", color: "var(--muted)", fontFamily: "var(--mono)", marginLeft: 10 }}>
            3-batch history
          </span>
        </div>
        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          {cur && (
            <span style={{ fontSize: "0.62rem", color: "var(--muted)", fontFamily: "var(--mono)" }}>
              Current: {cur.stockingDate} → now · {cur.durationDays}d
            </span>
          )}
          <div className="prod-timeline-legend">
            {podBatches.map((b, i) => (
              <div key={b.batchIdx} className="prod-timeline-legend-item">
                <div className="prod-timeline-legend-line" style={{ background: BATCH_LINE_COLORS[i] }} />
                {b.label}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link to={`/pod/${podId}`} className="drilldown-analyze-btn">Pod ↗</Link>
            <Link to={`/analyze/${podId}`} className="drilldown-analyze-btn">Analyze ↗</Link>
            <Link to={`/viz/${podId}`} className="drilldown-analyze-btn">3D Viz ↗</Link>
          </div>
        </div>
      </div>

      {/* Summary row for each batch */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {podBatches.map((b, i) => (
          <div key={b.batchIdx} style={{
            flex: "1 1 160px",
            background: "var(--bg)",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-sm)",
            borderLeftColor: BATCH_LINE_COLORS[i],
            borderLeftWidth: 3,
            padding: "8px 10px",
          }}>
            <div style={{ fontSize: "0.62rem", fontWeight: 700, color: "var(--text)", fontFamily: "var(--mono)", marginBottom: 4 }}>
              {b.label} {b.harvestDate ? `· harvested ${b.harvestDate}` : "· ongoing"}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 10px" }}>
              {[
                ["ROI", `${b.roiPct > 0 ? "+" : ""}${b.roiPct.toFixed(1)}%`],
                ["Net", fmtUsd(b.roiUsd)],
                ["FCR", b.fcr.toFixed(2)],
                ["Mort", `${b.mortalityPct.toFixed(1)}%`],
                ["Weight", b.avgWeightKg < 0.1 ? `${(b.avgWeightKg * 1000).toFixed(0)}g` : `${b.avgWeightKg.toFixed(2)}kg`],
                ["Health", `${b.healthScoreFinal.toFixed(0)}/100`],
              ].map(([label, val]) => (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ fontSize: "0.54rem", color: "var(--muted)", fontFamily: "var(--mono)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{label}</span>
                  <span style={{ fontSize: "0.66rem", color: "var(--text)", fontFamily: "var(--mono)", fontWeight: 600 }}>{val}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Swimlanes with synchronized crosshair */}
      <div
        className="prod-swimlane-wrap"
        style={{ position: "relative" }}
        onMouseLeave={() => setHoverFrac(null)}
      >
        {SWIM_SIGNALS.map(sig => (
          <Swimlane
            key={sig.key}
            sig={sig}
            podBatches={podBatches}
            width={width - 28}
            hoverFrac={hoverFrac}
            onHoverFrac={setHoverFrac}
          />
        ))}

        {hoverValues && hoverDay !== null && hoverFrac !== null && (
          <div className="prod-swim-tooltip" style={{ left: tooltipLeft, top: 4 }}>
            <div className="prod-swim-tooltip-day">Day {hoverDay}</div>
            <div className="prod-swim-tooltip-grid">
              <span />
              {podBatches.map((b, i) => (
                <span key={i} style={{ color: BATCH_COLORS_SOLID[i] }}>{b.label}</span>
              ))}
            </div>
            {hoverValues.map(({ sig, vals }) => (
              <div key={sig.key} className="prod-swim-tooltip-grid">
                <span className="prod-swim-tooltip-label">{sig.label}</span>
                {vals.map((v, i) => (
                  <span key={i} className="prod-swim-tooltip-val">{v !== null ? sig.fmt(v) : "—"}</span>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function Productivity() {
  const [sortBy,        setSortBy]        = useState<SortKey>("roi");
  const [selectedPodId, setSelectedPodId] = useState<string | null>(null);
  const [xAxis,         setXAxis]         = useState<PracticeKey>("avgSchooling");
  const [yAxis,         setYAxis]         = useState<OutcomeKey>("roiPct");

  const batches  = useMemo(() => generateAllBatches(), []);
  const insights = useMemo(() => generateInsights(batches), [batches]);

  return (
    <div className="prod-page">

      {/* Fleet KPIs */}
      <FleetKpiBar batches={batches} />

      {/* Leaderboard */}
      <div className="prod-section">
        <div className="prod-section-title">Pod Leaderboard — Current Batch</div>
        <PodLeaderboard
          batches={batches}
          selectedPodId={selectedPodId}
          onSelect={id => setSelectedPodId(prev => prev === id ? null : id)}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />
      </div>

      {/* Practice Explorer + Insights */}
      <div className="prod-section">
        <div className="prod-section-title">Practice Explorer — All Batches</div>
        <div className="prod-explorer">
          <div className="prod-scatter-wrap">
            <div className="prod-scatter-controls">
              <span className="prod-scatter-controls-label">X axis</span>
              <select className="prod-axis-select" value={xAxis} onChange={e => setXAxis(e.target.value as PracticeKey)}>
                {PRACTICE_AXES.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
              </select>
              <span className="prod-scatter-controls-label" style={{ marginLeft: 8 }}>Y axis</span>
              <select className="prod-axis-select" value={yAxis} onChange={e => setYAxis(e.target.value as OutcomeKey)}>
                {OUTCOME_AXES.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
              </select>
              <span style={{ marginLeft: "auto", fontSize: "0.58rem", color: "var(--muted)", fontFamily: "var(--mono)" }}>
                Click a dot to inspect batch history below
              </span>
            </div>
            <ScatterChart
              batches={batches}
              xKey={xAxis}
              yKey={yAxis}
              selectedPodId={selectedPodId}
              onSelect={id => setSelectedPodId(prev => prev === id ? null : id)}
            />
            <div className="prod-scatter-legend">
              {(Object.entries(STAGE_COLOR) as [Stage, string][]).map(([stage, color]) => (
                <div key={stage} className="prod-scatter-legend-item">
                  <div className="prod-scatter-legend-dot" style={{ background: color }} />
                  {stage}
                </div>
              ))}
              <div className="prod-scatter-legend-item" style={{ marginLeft: 8 }}>
                <svg width={16} height={10}><circle cx={8} cy={5} r={5} fill="var(--muted)" /></svg>
                Current batch
              </div>
              <div className="prod-scatter-legend-item">
                <svg width={16} height={10}><circle cx={8} cy={5} r={3} fill="var(--muted)" opacity={0.4} /></svg>
                Past batches
              </div>
            </div>
          </div>

          <div className="prod-insights">
            <div className="prod-section-title" style={{ borderBottom: "none", paddingBottom: 0 }}>Fleet Insights</div>
            {insights.map((ins: Insight, i) => (
              <div key={i} className={`prod-insight-chip ${ins.tone}`}>
                <span className="prod-insight-icon">{ins.icon}</span>
                <span>{ins.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Batch Timeline — only when a pod is selected */}
      {selectedPodId && (
        <div className="prod-section">
          <div className="prod-section-title">Batch Timeline — {selectedPodId}</div>
          <BatchTimeline podId={selectedPodId} batches={batches} />
        </div>
      )}

    </div>
  );
}
