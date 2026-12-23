import { useEffect, useMemo, useRef, useState } from "react";
import uPlot from "uplot";
import type { BaselineSpec } from "../../lib/baselines";
import type { SeriesPoint } from "../../lib/types";

export interface SeriesSpec {
  signalId: string;
  label: string;
  unit: string;
  color: string;
  data: SeriesPoint[];
  baseline?: BaselineSpec;
}

export interface ChartOverlays {
  ma: boolean;
  sigma: boolean;
  trend: boolean;
}

interface HoverData {
  ts: number;
  cursorLeft: number;
  chartWidth: number;
  axisOffset: number;
  values: Array<{ label: string; color: string; unit: string; value: number | null }>;
}

interface Analytics {
  ma: number[][];
  sigmaUpper: number[][];
  sigmaLower: number[][];
  trend: { y0: number; y1: number }[];
}

interface Props {
  series: SeriesSpec[];
  normalized: boolean;
  height?: number;
  overlays?: ChartOverlays;
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function computeMA(ys: number[], win: number): number[] {
  const out = new Array(ys.length).fill(NaN);
  let sum = 0, cnt = 0;
  for (let i = 0; i < ys.length; i++) {
    if (!isNaN(ys[i])) { sum += ys[i]; cnt++; }
    if (i >= win && !isNaN(ys[i - win])) { sum -= ys[i - win]; cnt--; }
    if (i >= win - 1 && cnt > 0) out[i] = sum / cnt;
  }
  return out;
}

function computeSigmaBands(ys: number[], win: number): { upper: number[]; lower: number[] } {
  const upper = new Array(ys.length).fill(NaN);
  const lower = new Array(ys.length).fill(NaN);
  for (let i = win - 1; i < ys.length; i++) {
    let s = 0, s2 = 0, n = 0;
    for (let j = i - win + 1; j <= i; j++) {
      if (!isNaN(ys[j])) { s += ys[j]; s2 += ys[j] * ys[j]; n++; }
    }
    if (n > 1) {
      const mean = s / n;
      const std = Math.sqrt(Math.max(0, s2 / n - mean * mean));
      upper[i] = mean + 2 * std;
      lower[i] = mean - 2 * std;
    }
  }
  return { upper, lower };
}

function computeTrend(ys: number[]): { y0: number; y1: number } | null {
  let n = 0, sx = 0, sy = 0, sxy = 0, sx2 = 0;
  for (let i = 0; i < ys.length; i++) {
    if (isNaN(ys[i])) continue;
    n++; sx += i; sy += ys[i]; sxy += i * ys[i]; sx2 += i * i;
  }
  if (n < 2) return null;
  const d = n * sx2 - sx * sx;
  if (d === 0) return null;
  const slope = (n * sxy - sx * sy) / d;
  const intercept = (sy - slope * sx) / n;
  return { y0: intercept, y1: intercept + slope * (ys.length - 1) };
}

function fmtTs(ts: number): string {
  const d = new Date(ts * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const mo = d.toLocaleString("en", { month: "short" });
  return `${hh}:${mm} · ${d.getDate()} ${mo}`;
}

function fmtVal(v: number | null, unit: string): string {
  if (v == null) return "—";
  if (unit === "0-1") return v.toFixed(2);
  return v < 10 ? v.toFixed(2) : v.toFixed(1);
}

// Normalize raw analytics value to the % scale used in normalized mode
function toNorm(v: number, baseline: BaselineSpec): number {
  const span = baseline.envelope_high - baseline.envelope_low || 1;
  return ((v - baseline.envelope_low) / span) * 100;
}

export function MultiAxisChart({ series, normalized, height = 420, overlays }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const overlaysRef = useRef(overlays);
  const [hover, setHover] = useState<HoverData | null>(null);

  // Analytics computed from raw data; re-run only when series changes
  const analytics = useMemo<Analytics>(() => {
    const ma: number[][] = [];
    const sigmaUpper: number[][] = [];
    const sigmaLower: number[][] = [];
    const trend: { y0: number; y1: number }[] = [];
    for (const s of series) {
      const ys = s.data.map(p => p.value);
      if (!ys.length) {
        ma.push([]); sigmaUpper.push([]); sigmaLower.push([]);
        trend.push({ y0: 0, y1: 0 });
        continue;
      }
      const win = Math.max(5, Math.round(ys.length / 12));
      ma.push(computeMA(ys, win));
      const bands = computeSigmaBands(ys, win);
      sigmaUpper.push(bands.upper);
      sigmaLower.push(bands.lower);
      trend.push(computeTrend(ys) ?? { y0: ys[0], y1: ys[ys.length - 1] });
    }
    return { ma, sigmaUpper, sigmaLower, trend };
  }, [series]);

  const analyticsRef = useRef(analytics);
  analyticsRef.current = analytics;

  // Cheap redraw when overlays toggle — no chart teardown
  useEffect(() => {
    overlaysRef.current = overlays;
    plotRef.current?.redraw(false);
  }, [overlays?.ma, overlays?.sigma, overlays?.trend]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (plotRef.current) { plotRef.current.destroy(); plotRef.current = null; }

    const withData = series.filter(s => s.data.length > 0);
    if (!withData.length) return;

    const xs = new Float64Array(withData[0].data.map(p => p.ts));
    const dataArrays: Float64Array[] = [xs];

    for (const s of series) {
      if (!s.data.length) {
        dataArrays.push(new Float64Array(xs.length).fill(NaN));
        continue;
      }
      if (normalized && s.baseline) {
        const { envelope_low, envelope_high } = s.baseline;
        const span = envelope_high - envelope_low || 1;
        dataArrays.push(new Float64Array(s.data.map(p => ((p.value - envelope_low) / span) * 100)));
      } else {
        dataArrays.push(new Float64Array(s.data.map(p => p.value)));
      }
    }

    const scales: uPlot.Options["scales"] = { x: { time: true } };
    if (normalized) {
      scales["pct"] = { auto: true };
    } else {
      series.forEach((_s, i) => { scales[`s${i}`] = { auto: true }; });
    }

    const mutedStroke = "rgba(140,160,180,0.5)";
    const gridStroke  = "rgba(255,255,255,0.05)";
    const axes: uPlot.Axis[] = [{
      scale: "x",
      font:  "11px ui-monospace, Menlo, monospace",
      stroke: mutedStroke,
      grid:  { stroke: gridStroke, width: 1 },
      ticks: { stroke: mutedStroke, width: 1, size: 4 },
      space: 60,
    }];

    if (normalized) {
      axes.push({
        scale: "pct", side: 3,
        font: "11px ui-monospace, Menlo, monospace",
        stroke: mutedStroke,
        grid: { stroke: gridStroke, width: 1 },
        ticks: { stroke: mutedStroke, width: 1, size: 4 },
        values: (_u, vals) => vals.map(v => v == null ? "" : `${v.toFixed(0)}%`),
        size: 46,
      });
    } else {
      series.forEach((s, i) => {
        axes.push({
          scale: `s${i}`, side: i % 2 === 0 ? 3 : 1,
          font:  "11px ui-monospace, Menlo, monospace",
          stroke: s.color,
          grid:  i === 0 ? { stroke: gridStroke, width: 1 } : { show: false },
          ticks: { stroke: hexToRgba(s.color, 0.4), width: 1, size: 4 },
          size: 52,
        });
      });
    }

    const seriesConfig: uPlot.Series[] = [{}];
    series.forEach((s, i) => {
      seriesConfig.push({
        scale: normalized ? "pct" : `s${i}`,
        label: s.label,
        stroke: s.color,
        width: 1.5,
        fill: hexToRgba(s.color, 0.07),
        points: { show: false },
      });
    });

    // ── Draw hook: baseline bands ───────────────────────────────────────────
    const drawBands = (u: uPlot) => {
      if (normalized) return;
      const { ctx } = u;
      const xLo = u.valToPos(u.scales.x.min!, "x", true);
      const xHi = u.valToPos(u.scales.x.max!, "x", true);
      series.forEach((s, i) => {
        if (!s.baseline) return;
        const { envelope_low, envelope_high } = s.baseline;
        const yLo = u.valToPos(envelope_low,  `s${i}`, true);
        const yHi = u.valToPos(envelope_high, `s${i}`, true);
        ctx.save();
        ctx.fillStyle   = hexToRgba(s.color, 0.07);
        ctx.fillRect(xLo, yHi, xHi - xLo, yLo - yHi);
        ctx.strokeStyle = hexToRgba(s.color, 0.22);
        ctx.setLineDash([2, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xLo, yLo); ctx.lineTo(xHi, yLo);
        ctx.moveTo(xLo, yHi); ctx.lineTo(xHi, yHi);
        ctx.stroke();
        ctx.restore();
      });
    };

    // ── Draw hook: analytics overlays ──────────────────────────────────────
    const drawOverlays = (u: uPlot) => {
      const ov = overlaysRef.current;
      if (!ov || (!ov.ma && !ov.sigma && !ov.trend)) return;
      const an = analyticsRef.current;
      const { ctx } = u;
      const xsArr = u.data[0] as Float64Array;

      series.forEach((s, i) => {
        const scale = normalized ? "pct" : `s${i}`;
        const toPlot = (v: number) =>
          normalized && s.baseline ? toNorm(v, s.baseline) : v;

        // Moving average (dashed line)
        if (ov.ma && an.ma[i]?.length) {
          ctx.save();
          ctx.strokeStyle = hexToRgba(s.color, 0.85);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          let started = false;
          for (let j = 0; j < an.ma[i].length; j++) {
            const v = an.ma[i][j];
            if (isNaN(v)) { started = false; continue; }
            const px = u.valToPos(xsArr[j], "x", true);
            const py = u.valToPos(toPlot(v), scale, true);
            started ? ctx.lineTo(px, py) : (ctx.moveTo(px, py), (started = true));
          }
          ctx.stroke();
          ctx.restore();
        }

        // Sigma bands (±2σ shaded region + dashed border)
        if (ov.sigma && an.sigmaUpper[i]?.length) {
          const su = an.sigmaUpper[i];
          const sl = an.sigmaLower[i];
          ctx.save();
          ctx.fillStyle   = hexToRgba(s.color, 0.09);
          ctx.strokeStyle = hexToRgba(s.color, 0.22);
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          let first = -1;
          for (let j = 0; j < su.length; j++) {
            if (isNaN(su[j])) continue;
            const px = u.valToPos(xsArr[j], "x", true);
            const py = u.valToPos(toPlot(su[j]), scale, true);
            first < 0 ? (ctx.moveTo(px, py), (first = j)) : ctx.lineTo(px, py);
          }
          for (let j = sl.length - 1; j >= 0; j--) {
            if (isNaN(sl[j])) continue;
            ctx.lineTo(u.valToPos(xsArr[j], "x", true), u.valToPos(toPlot(sl[j]), scale, true));
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Trend line (OLS linear regression)
        if (ov.trend) {
          const tr = an.trend[i];
          const n = xsArr.length;
          ctx.save();
          ctx.strokeStyle = hexToRgba(s.color, 0.55);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.moveTo(u.valToPos(xsArr[0],   "x", true), u.valToPos(toPlot(tr.y0), scale, true));
          ctx.lineTo(u.valToPos(xsArr[n-1], "x", true), u.valToPos(toPlot(tr.y1), scale, true));
          ctx.stroke();
          ctx.restore();
        }
      });
    };

    const opts: uPlot.Options = {
      width:  el.clientWidth,
      height,
      cursor: {
        show: true,
        drag: { x: true, y: false },
        focus: { prox: 24 },
        points: {
          show: true,
          size: 7,
          fill:   (_u, si) => si === 0 ? "transparent" : (series[si - 1]?.color ?? "transparent"),
          stroke: (_u, si) => si === 0 ? "transparent" : hexToRgba(series[si - 1]?.color ?? "#fff", 0.35),
        },
      },
      legend: { show: false },
      scales,
      axes,
      series: seriesConfig,
      hooks: {
        draw: [drawBands, drawOverlays],
        setCursor: [(u) => {
          const idx = u.cursor.idx;
          if (idx == null || (u.cursor.left ?? -1) < 0) { setHover(null); return; }
          const ts = (u.data[0] as Float64Array)[idx];
          const values = series.map((s, i) => {
            const arr = u.data[i + 1] as Float64Array | undefined;
            let value: number | null = arr ? (isNaN(arr[idx]) ? null : arr[idx]) : null;
            // De-normalize for display
            if (normalized && value !== null && s.baseline) {
              const { envelope_low, envelope_high } = s.baseline;
              value = envelope_low + (value / 100) * (envelope_high - envelope_low);
            }
            return { label: s.label, color: s.color, unit: s.unit, value };
          });
          setHover({ ts, cursorLeft: u.cursor.left ?? 0, chartWidth: u.width, axisOffset: u.over.offsetLeft, values });
        }],
        ready: [(u) => {
          u.over.addEventListener("mouseleave", () => setHover(null));
        }],
      },
    };

    plotRef.current = new uPlot(opts, dataArrays as unknown as uPlot.AlignedData, el);

    const ro = new ResizeObserver(() => {
      if (plotRef.current && el) plotRef.current.setSize({ width: el.clientWidth, height });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      plotRef.current?.destroy();
      plotRef.current = null;
      setHover(null);
    };
  }, [series, normalized, height]);

  return (
    <div style={{ position: "relative" }}>
      <div ref={ref} className="multi-axis-chart" />
      {hover && <HoverPanel hover={hover} />}
    </div>
  );
}

function HoverPanel({ hover }: { hover: HoverData }) {
  const PANEL_W = 230;
  const absLeft = hover.axisOffset + hover.cursorLeft;
  const onRight = absLeft < hover.chartWidth * 0.55;
  const style: React.CSSProperties = {
    position: "absolute",
    top: 10,
    width: PANEL_W,
    zIndex: 10,
    pointerEvents: "none",
    ...(onRight ? { left: absLeft + 14 } : { left: absLeft - PANEL_W - 14 }),
  };
  return (
    <div className="ahp" style={style}>
      <div className="ahp-ts">{fmtTs(hover.ts)}</div>
      {hover.values.map((v, i) => (
        <div key={i} className="ahp-row">
          <span className="ahp-dot" style={{ background: v.color }} />
          <span className="ahp-label">{v.label}</span>
          <span className="ahp-value" style={{ color: v.color }}>{fmtVal(v.value, v.unit)}</span>
          <span className="ahp-unit">{v.unit}</span>
        </div>
      ))}
    </div>
  );
}
