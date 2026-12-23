import { useEffect, useMemo, useRef, useState } from "react";
import uPlot, { type AlignedData, type Options } from "uplot";
import type { PodEvent, SeriesPoint } from "../../lib/types";
import type { BaselineSpec } from "../../lib/baselines";
import {
  linearTrend,
  movingAverage,
  rollingMedian,
  rollingSD,
  windowFromRange,
  type AnalysisOverlays,
} from "./analysis";

interface Props {
  signalId: string;
  signalName: string;
  unit: string;
  data: SeriesPoint[];
  baseline?: BaselineSpec;
  events?: PodEvent[];
  height?: number;
  current?: number;
  onExpand?: () => void;
  description?: string;
  purpose?: string;
  overlays?: AnalysisOverlays;
}

const SYNC_KEY = "podDrillCursor";

export function SyncedChart({ signalId, signalName, unit, data, baseline, events, height = 64, current, onExpand, description, purpose, overlays }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const [chartW, setChartW] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setChartW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { aligned, mas, sds, meds, trends } = useMemo(() => {
    const xs = new Float64Array(data.length);
    const ys = new Float64Array(data.length);
    for (let i = 0; i < data.length; i++) {
      xs[i] = data[i].ts;
      ys[i] = data[i].value;
    }
    const w = windowFromRange(ys.length);
    const wantMA = !!overlays?.ma || !!overlays?.sigma;
    const ma = wantMA ? movingAverage(ys, w) : new Float64Array();
    const med = overlays?.median ? rollingMedian(ys, w) : new Float64Array();
    const sd = overlays?.sigma ? rollingSD(ys, ma, w) : new Float64Array();
    const trend = overlays?.trend ? linearTrend(xs, ys) : new Float64Array();

    const series: AlignedData = [
      xs,
      ys,
      overlays?.ma ? ma : maybeNullSeries(ys.length),
      overlays?.median ? med : maybeNullSeries(ys.length),
      overlays?.trend ? trend : maybeNullSeries(ys.length),
    ];
    return { aligned: series, mas: ma, sds: sd, meds: med, trends: trend };
  }, [data, overlays?.ma, overlays?.median, overlays?.sigma, overlays?.trend]);

  useEffect(() => {
    if (!ref.current) return;
    if (plotRef.current) {
      plotRef.current.destroy();
      plotRef.current = null;
    }
    const opts: Options = {
      width: ref.current.clientWidth,
      height,
      cursor: { sync: { key: SYNC_KEY } },
      legend: { show: false },
      scales: { x: { time: true }, y: { auto: true } },
      axes: [
        { stroke: "rgba(180, 198, 220, 0.85)", grid: { stroke: "rgba(180, 198, 220, 0.14)" }, font: "10px Plus Jakarta Sans", size: 24 },
        { stroke: "rgba(180, 198, 220, 0.85)", grid: { stroke: "rgba(180, 198, 220, 0.14)" }, font: "10px ui-monospace", size: 36 },
      ],
      series: [
        {},
        {
          stroke: "rgba(140, 224, 252, 1)",
          width: 1.8,
          fill: "rgba(82, 199, 247, 0.22)",
        },
        {
          // Moving average — solid warm amber
          stroke: "rgba(255, 196, 100, 0.95)",
          width: 1.4,
          fill: "transparent",
          show: !!overlays?.ma,
        },
        {
          // Median — dotted pale lavender
          stroke: "rgba(208, 196, 240, 0.95)",
          width: 1.3,
          dash: [3, 3],
          fill: "transparent",
          show: !!overlays?.median,
        },
        {
          // Linear trend — thin neutral
          stroke: "rgba(220, 230, 245, 0.7)",
          width: 1.1,
          fill: "transparent",
          show: !!overlays?.trend,
        },
      ],
      hooks: {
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
            if (overlays?.ma && mas.length) t.ma = mas[idx];
            if (overlays?.median && meds.length) t.median = meds[idx];
            if (overlays?.sigma && mas.length && sds.length) {
              t.sigmaHi = mas[idx] + sds[idx];
              t.sigmaLo = mas[idx] - sds[idx];
            }
            if (overlays?.trend && trends.length) t.trend = trends[idx];
            setTip(t);
          },
        ],
        draw: [
          (u) => {
            // ±1σ band around the moving average (drawn first so the line/fill goes over it)
            if (overlays?.sigma && mas.length && sds.length) {
              const { ctx } = u;
              ctx.save();
              ctx.fillStyle = "rgba(255, 196, 100, 0.10)";
              ctx.beginPath();
              const xData = u.data[0] as ArrayLike<number>;
              for (let i = 0; i < xData.length; i++) {
                const x = u.valToPos(xData[i], "x", true);
                const y = u.valToPos(mas[i] + sds[i], "y", true);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
              }
              for (let i = xData.length - 1; i >= 0; i--) {
                const x = u.valToPos(xData[i], "x", true);
                const y = u.valToPos(mas[i] - sds[i], "y", true);
                ctx.lineTo(x, y);
              }
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            // baseline envelope
            if (baseline) {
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
              ctx.strokeStyle = "rgba(59, 213, 157, 0.35)";
              ctx.setLineDash([3, 3]);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(xLo, yLo);
              ctx.lineTo(xHi, yLo);
              ctx.moveTo(xLo, yHi);
              ctx.lineTo(xHi, yHi);
              ctx.stroke();
              // mean line
              const yMean = u.valToPos(baseline.mean, "y", true);
              ctx.setLineDash([]);
              ctx.strokeStyle = "rgba(82, 199, 247, 0.35)";
              ctx.beginPath();
              ctx.moveTo(xLo, yMean);
              ctx.lineTo(xHi, yMean);
              ctx.stroke();
              ctx.restore();
            }
            // event markers
            if (events && events.length) {
              const { ctx } = u;
              for (const ev of events) {
                if (ev.kind !== "feed" && ev.kind !== "mortality") continue;
                const x = u.valToPos(ev.ts, "x", true);
                if (x < 0 || x > u.bbox.left + u.bbox.width) continue;
                ctx.save();
                ctx.strokeStyle = ev.kind === "feed" ? "rgba(59, 213, 157, 0.6)" : "rgba(255, 107, 111, 0.7)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, u.bbox.top);
                ctx.lineTo(x, u.bbox.top + u.bbox.height);
                ctx.stroke();
                ctx.restore();
              }
            }
            // "now" line
            const nowX = u.valToPos(Date.now() / 1000, "x", true);
            if (nowX >= u.bbox.left && nowX <= u.bbox.left + u.bbox.width) {
              const { ctx } = u;
              ctx.save();
              ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
              ctx.setLineDash([2, 3]);
              ctx.beginPath();
              ctx.moveTo(nowX, u.bbox.top);
              ctx.lineTo(nowX, u.bbox.top + u.bbox.height);
              ctx.stroke();
              ctx.restore();
            }
          },
        ],
      },
    };
    plotRef.current = new uPlot(opts, aligned, ref.current);
    const ro = new ResizeObserver(() => {
      if (plotRef.current && ref.current) {
        plotRef.current.setSize({ width: ref.current.clientWidth, height });
      }
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, [signalId, height, baseline, events, aligned, overlays?.ma, overlays?.median, overlays?.sigma, overlays?.trend, mas, sds]);

  return (
    <div
      className="signal-panel"
      role={onExpand ? "button" : undefined}
      tabIndex={onExpand ? 0 : undefined}
      onClick={onExpand}
      onKeyDown={onExpand ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onExpand(); } } : undefined}
      title={onExpand ? "Click to expand" : undefined}
    >
      <div className="signal-panel-meta">
        <div className="signal-panel-name-wrap">
          <span className="signal-panel-name">{signalName}</span>
          {description ? (
            <span
              className="signal-info"
              tabIndex={0}
              onClick={e => e.stopPropagation()}
            >
              i
              <span className="signal-info-tip" role="tooltip">
                <strong>{signalName}</strong>
                <span className="signal-info-desc">{description}</span>
                {purpose ? <span className="signal-info-purpose"><em>Why it matters:</em> {purpose}</span> : null}
              </span>
            </span>
          ) : null}
        </div>
        <div className="signal-panel-unit">{unit}</div>
      </div>
      <div ref={ref} className="signal-panel-chart" style={{ height }}>
        {tip ? <ChartTooltip tip={tip} unit={unit} baseline={baseline} compact containerW={chartW} /> : null}
      </div>
      {/* re-render trigger when overlays/trends change so the tip stays accurate */}
      <span style={{ display: "none" }}>{trends.length}</span>
      <div className="signal-panel-current">
        <div className="signal-panel-current-value">{current != null ? formatVal(current, unit) : "—"}</div>
        <div className="signal-panel-current-status">in band</div>
      </div>
    </div>
  );
}

function maybeNullSeries(n: number): Float64Array {
  // uPlot needs an array per series even when hidden; fill with NaN so it
  // draws nothing.
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = NaN;
  return a;
}

function formatVal(v: number, unit: string): string {
  if (unit === "ppt" || unit === "°C" || unit === "mg/L" || unit === "pH" || unit === "NTU" || unit === "mV" || unit === "m" || unit === "cm") {
    return v < 10 && unit !== "mV" && unit !== "cm" ? v.toFixed(2) : v.toFixed(1);
  }
  if (unit === "0-1") return v.toFixed(2);
  return v.toFixed(2);
}

export interface TipState {
  left: number;
  top: number;
  ts: number;
  v: number;
  ma?: number;
  median?: number;
  sigmaHi?: number;
  sigmaLo?: number;
  trend?: number;
}

interface TipProps {
  tip: TipState;
  unit: string;
  baseline?: BaselineSpec;
  compact?: boolean;
  containerW?: number;
}

export function ChartTooltip({ tip, unit, baseline, compact, containerW }: TipProps) {
  const d = new Date(tip.ts * 1000);
  const dt = d.toLocaleString("en-SG", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  let inBand: "in" | "low" | "high" | null = null;
  if (baseline) {
    if (tip.v < baseline.envelope_low) inBand = "low";
    else if (tip.v > baseline.envelope_high) inBand = "high";
    else inBand = "in";
  }
  // Larger offset from cursor so the tooltip doesn't sit on top of the data
  // point being inspected. Auto-flip to the left when the right edge of the
  // tooltip would overflow the chart container — the tooltip moves to the
  // other side of the cursor instead of being squeezed.
  const offset = compact ? 42 : 48;
  const tipW = compact ? 220 : 320;
  const flip = containerW != null && containerW > 0 && tip.left + offset + tipW > containerW - 4;
  const left = flip ? Math.max(4, tip.left - offset - tipW) : tip.left + offset;
  const top = Math.max(0, tip.top - 8);
  const style: React.CSSProperties = { left, top };
  return (
    <div className={`chart-tip${compact ? " compact" : ""}`} style={style}>
      <div className="chart-tip-time">{dt}</div>
      <div className="chart-tip-value">
        {formatVal(tip.v, unit)} <span className="chart-tip-unit">{unit}</span>
      </div>
      {baseline ? (
        <div className="chart-tip-baseline">
          <span>baseline</span>
          <strong>{formatVal(baseline.mean, unit)}</strong>
          <span className="chart-tip-band">
            ({formatVal(baseline.envelope_low, unit)}–{formatVal(baseline.envelope_high, unit)})
          </span>
          <span className={`chart-tip-flag ${inBand}`}>
            {inBand === "in" ? "in band" : inBand === "low" ? "below" : "above"}
          </span>
        </div>
      ) : null}
      {(tip.ma != null || tip.median != null || tip.sigmaHi != null || tip.trend != null) ? (
        <div className="chart-tip-overlays">
          {tip.ma != null ? (
            <div className="chart-tip-overlay-row"><span className="chart-tip-overlay-key chart-tip-key-ma">MA</span><span>{formatVal(tip.ma, unit)}</span></div>
          ) : null}
          {tip.median != null ? (
            <div className="chart-tip-overlay-row"><span className="chart-tip-overlay-key chart-tip-key-med">Med</span><span>{formatVal(tip.median, unit)}</span></div>
          ) : null}
          {tip.sigmaHi != null && tip.sigmaLo != null ? (
            <div className="chart-tip-overlay-row"><span className="chart-tip-overlay-key chart-tip-key-sigma">±σ</span><span>{formatVal(tip.sigmaLo, unit)} – {formatVal(tip.sigmaHi, unit)}</span></div>
          ) : null}
          {tip.trend != null ? (
            <div className="chart-tip-overlay-row"><span className="chart-tip-overlay-key chart-tip-key-trend">Trend</span><span>{formatVal(tip.trend, unit)}</span></div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
