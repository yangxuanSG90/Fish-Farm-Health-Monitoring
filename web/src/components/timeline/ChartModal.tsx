import { useEffect, useMemo, useRef, useState } from "react";
import uPlot, { type AlignedData, type Options } from "uplot";
import type { BaselineSpec } from "../../lib/baselines";
import { getEvents, getSeries } from "../../lib/simulator";
import { ChartTooltip, type TipState } from "./SyncedChart";
import {
  linearTrend,
  movingAverage,
  rollingMedian,
  rollingSD,
  windowFromRange,
  type AnalysisOverlays,
} from "./analysis";

interface Props {
  open: boolean;
  podId: string;
  signalId: string;
  signalName: string;
  unit: string;
  baseline?: BaselineSpec;
  onClose: () => void;
  /** Max age (ms) of the batch — disables range options exceeding this. */
  batchAgeMs?: number;
  /** Initial analysis overlay state, propagated from the drilldown page. */
  overlays?: AnalysisOverlays;
}

const RANGES: { key: string; label: string; ms: number; res: "1m" | "5m" | "1h" | "6h" | "1d" }[] = [
  { key: "1h",   label: "1H",   ms: 3600_000,             res: "1m" },
  { key: "6h",   label: "6H",   ms: 6 * 3600_000,         res: "1m" },
  { key: "24h",  label: "24H",  ms: 86400_000,            res: "5m" },
  { key: "7d",   label: "7D",   ms: 7 * 86400_000,        res: "1h" },
  { key: "30d",  label: "30D",  ms: 30 * 86400_000,       res: "1h" },
  { key: "100d", label: "100D", ms: 100 * 86400_000,      res: "6h" },
  { key: "300d", label: "300D", ms: 300 * 86400_000,      res: "1d" },
];

export function ChartModal({ open, podId, signalId, signalName, unit, baseline, onClose, batchAgeMs, overlays: initialOverlays }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const [range, setRange] = useState<typeof RANGES[number]>(RANGES[3]);
  const [showBaseline, setShowBaseline] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [overlays, setOverlays] = useState<AnalysisOverlays>(initialOverlays ?? { ma: false, median: false, sigma: false, trend: false });
  const toggleOverlay = (k: keyof AnalysisOverlays) => setOverlays(o => ({ ...o, [k]: !o[k] }));
  const [tip, setTip] = useState<TipState | null>(null);

  const series = useMemo(() => {
    if (!open) return null;
    const to = Date.now();
    const from = to - range.ms;
    return {
      from,
      to,
      data: getSeries(podId, signalId, from, to, range.res),
      events: getEvents(podId, from, to),
    };
  }, [open, podId, signalId, range.key]);

  useEffect(() => {
    if (!open) {
      plotRef.current?.destroy();
      plotRef.current = null;
      return;
    }
    if (!ref.current || !series) return;
    plotRef.current?.destroy();

    const xs = new Float64Array(series.data.length);
    const ys = new Float64Array(series.data.length);
    for (let i = 0; i < series.data.length; i++) {
      xs[i] = series.data[i].ts;
      ys[i] = series.data[i].value;
    }
    const w = windowFromRange(ys.length);
    const wantMA = overlays.ma || overlays.sigma;
    const ma = wantMA ? movingAverage(ys, w) : nullSeries(ys.length);
    const med = overlays.median ? rollingMedian(ys, w) : nullSeries(ys.length);
    const sd = overlays.sigma ? rollingSD(ys, ma, w) : new Float64Array();
    const trend = overlays.trend ? linearTrend(xs, ys) : nullSeries(ys.length);
    const aligned: AlignedData = [
      xs, ys,
      overlays.ma ? ma : nullSeries(ys.length),
      med,
      trend,
    ];

    const opts: Options = {
      width: ref.current.clientWidth,
      height: ref.current.clientHeight,
      legend: { show: false },
      cursor: { x: true, y: true, drag: { x: true, y: false, setScale: true } },
      scales: { x: { time: true }, y: { auto: true } },
      axes: [
        { stroke: "rgba(200, 215, 232, 0.9)", grid: { stroke: "rgba(200, 215, 232, 0.16)" }, font: "11px Plus Jakarta Sans" },
        { stroke: "rgba(200, 215, 232, 0.9)", grid: { stroke: "rgba(200, 215, 232, 0.16)" }, font: "11px ui-monospace" },
      ],
      series: [
        {},
        {
          stroke: "rgba(140, 224, 252, 1)",
          width: 2,
          fill: "rgba(82, 199, 247, 0.22)",
        },
        { stroke: "rgba(255, 196, 100, 0.95)", width: 1.6, fill: "transparent", show: overlays.ma },
        { stroke: "rgba(208, 196, 240, 0.95)", width: 1.4, dash: [4, 4], fill: "transparent", show: overlays.median },
        { stroke: "rgba(220, 230, 245, 0.7)", width: 1.2, fill: "transparent", show: overlays.trend },
      ],
      hooks: {
        drawClear: [
          () => {},
        ],
        setCursor: [
          (u) => {
            const idx = u.cursor.idx;
            const left = u.cursor.left ?? -1;
            if (idx == null || idx < 0 || left < 0) {
              setTip(null);
              return;
            }
            const ts = u.data[0][idx] as number;
            const v = u.data[1][idx] as number;
            if (ts == null || v == null || isNaN(v)) {
              setTip(null);
              return;
            }
            const t: TipState = { left, top: u.cursor.top ?? 0, ts, v };
            if (overlays.ma && ma.length && !isNaN(ma[idx])) t.ma = ma[idx];
            if (overlays.median && med.length && !isNaN(med[idx])) t.median = med[idx];
            if (overlays.sigma && ma.length && sd.length) {
              t.sigmaHi = ma[idx] + sd[idx];
              t.sigmaLo = ma[idx] - sd[idx];
            }
            if (overlays.trend && trend.length && !isNaN(trend[idx])) t.trend = trend[idx];
            setTip(t);
          },
        ],
        draw: [
          (u) => {
            if (overlays.sigma && ma.length && sd.length) {
              const { ctx } = u;
              ctx.save();
              ctx.fillStyle = "rgba(255, 196, 100, 0.10)";
              ctx.beginPath();
              for (let i = 0; i < xs.length; i++) {
                const x = u.valToPos(xs[i], "x", true);
                const y = u.valToPos(ma[i] + sd[i], "y", true);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
              }
              for (let i = xs.length - 1; i >= 0; i--) {
                const x = u.valToPos(xs[i], "x", true);
                const y = u.valToPos(ma[i] - sd[i], "y", true);
                ctx.lineTo(x, y);
              }
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            if (showBaseline && baseline) {
              const { ctx } = u;
              const xMin = u.scales.x.min!;
              const xMax = u.scales.x.max!;
              const yLo = u.valToPos(baseline.envelope_low, "y", true);
              const yHi = u.valToPos(baseline.envelope_high, "y", true);
              const xLo = u.valToPos(xMin, "x", true);
              const xHi = u.valToPos(xMax, "x", true);
              ctx.save();
              ctx.fillStyle = "rgba(59, 213, 157, 0.06)";
              ctx.fillRect(xLo, yHi, xHi - xLo, yLo - yHi);
              ctx.strokeStyle = "rgba(59, 213, 157, 0.4)";
              ctx.setLineDash([4, 4]);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(xLo, yLo); ctx.lineTo(xHi, yLo);
              ctx.moveTo(xLo, yHi); ctx.lineTo(xHi, yHi);
              ctx.stroke();
              const yMean = u.valToPos(baseline.mean, "y", true);
              ctx.setLineDash([]);
              ctx.strokeStyle = "rgba(82, 199, 247, 0.4)";
              ctx.beginPath();
              ctx.moveTo(xLo, yMean); ctx.lineTo(xHi, yMean);
              ctx.stroke();
              ctx.restore();
            }
            if (showEvents && series?.events) {
              const { ctx } = u;
              for (const ev of series.events) {
                if (ev.kind !== "feed" && ev.kind !== "mortality") continue;
                const x = u.valToPos(ev.ts, "x", true);
                if (x < u.bbox.left || x > u.bbox.left + u.bbox.width) continue;
                ctx.save();
                ctx.strokeStyle = ev.kind === "feed" ? "rgba(59, 213, 157, 0.55)" : "rgba(255, 107, 111, 0.7)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, u.bbox.top);
                ctx.lineTo(x, u.bbox.top + u.bbox.height);
                ctx.stroke();
                ctx.restore();
              }
            }
          },
        ],
      },
    };
    plotRef.current = new uPlot(opts, aligned, ref.current);
    const ro = new ResizeObserver(() => {
      if (plotRef.current && ref.current) {
        plotRef.current.setSize({ width: ref.current.clientWidth, height: ref.current.clientHeight });
      }
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, [open, series, showBaseline, showEvents, baseline, overlays.ma, overlays.median, overlays.sigma, overlays.trend]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="chart-modal-backdrop" onClick={onClose}>
      <div className="chart-modal" onClick={e => e.stopPropagation()}>
        <header className="chart-modal-head">
          <div>
            <div className="chart-modal-title">{signalName}</div>
            <div className="chart-modal-sub">{podId} · {unit}{baseline ? ` · baseline ${baseline.mean.toFixed(2)} ± ${baseline.std.toFixed(2)}` : ""}</div>
          </div>
          <div className="chart-modal-controls">
            <div className="range-selector">
              {RANGES.map(r => {
                const disabled = batchAgeMs != null && r.ms > batchAgeMs * 1.02;
                return (
                  <button
                    key={r.key}
                    className={`range-selector-btn ${range.key === r.key ? "active" : ""}`}
                    onClick={() => !disabled && setRange(r)}
                    disabled={disabled}
                    title={disabled ? "Exceeds batch age" : undefined}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            <label className="swarm-checkbox">
              <input type="checkbox" checked={showBaseline} onChange={e => setShowBaseline(e.target.checked)} /> Baseline
            </label>
            <label className="swarm-checkbox">
              <input type="checkbox" checked={showEvents} onChange={e => setShowEvents(e.target.checked)} /> Events
            </label>
            <div className="range-selector" aria-label="Analysis overlays">
              <button className={`range-selector-btn ${overlays.ma ? "active" : ""}`} onClick={() => toggleOverlay("ma")}>MA</button>
              <button className={`range-selector-btn ${overlays.median ? "active" : ""}`} onClick={() => toggleOverlay("median")}>Med</button>
              <button className={`range-selector-btn ${overlays.sigma ? "active" : ""}`} onClick={() => toggleOverlay("sigma")}>±σ</button>
              <button className={`range-selector-btn ${overlays.trend ? "active" : ""}`} onClick={() => toggleOverlay("trend")}>Trend</button>
            </div>
            <button className="theme-toggle" onClick={onClose} title="Close (Esc)">Close</button>
          </div>
        </header>
        <div ref={ref} className="chart-modal-canvas">
          {tip ? <ChartTooltip tip={tip} unit={unit} baseline={baseline} containerW={ref.current?.clientWidth ?? 0} /> : null}
        </div>
        <footer className="chart-modal-foot">
          <span>Drag horizontally to zoom · double-click chart to reset · Esc to close</span>
          <span>{series ? `${series.data.length.toLocaleString()} points · ${range.res} resolution` : ""}</span>
        </footer>
      </div>
    </div>
  );
}

function nullSeries(n: number): Float64Array {
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = NaN;
  return a;
}
