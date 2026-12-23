import { useEffect, useRef } from "react";
import uPlot, { type Options } from "uplot";
import type { SeriesPoint } from "../../lib/types";
import type { BaselineSpec } from "../../lib/baselines";

interface Props {
  data: SeriesPoint[];
  baseline?: BaselineSpec;
  height?: number;
}

export function MiniChart({ data, baseline, height = 80 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (plotRef.current) { plotRef.current.destroy(); plotRef.current = null; }
    if (!data.length) return;

    const xs = new Float64Array(data.length);
    const ys = new Float64Array(data.length);
    for (let i = 0; i < data.length; i++) {
      xs[i] = data[i].ts;
      ys[i] = data[i].value;
    }

    const opts: Options = {
      width: el.clientWidth,
      height,
      cursor: { show: false },
      legend: { show: false },
      scales: { x: { time: true }, y: { auto: true } },
      axes: [
        { show: false },
        { show: false },
      ],
      series: [
        {},
        {
          stroke: "rgba(140, 224, 252, 0.95)",
          width: 1.5,
          fill: "rgba(82, 199, 247, 0.16)",
        },
      ],
      hooks: {
        draw: [
          (u) => {
            if (!baseline) return;
            const { ctx } = u;
            const xMin = u.scales.x.min!;
            const xMax = u.scales.x.max!;
            const yLo = u.valToPos(baseline.envelope_low, "y", true);
            const yHi = u.valToPos(baseline.envelope_high, "y", true);
            const xLo = u.valToPos(xMin, "x", true);
            const xHi = u.valToPos(xMax, "x", true);
            ctx.save();
            ctx.fillStyle = "rgba(59, 213, 157, 0.07)";
            ctx.fillRect(xLo, yHi, xHi - xLo, yLo - yHi);
            ctx.strokeStyle = "rgba(59, 213, 157, 0.28)";
            ctx.setLineDash([2, 3]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(xLo, yLo); ctx.lineTo(xHi, yLo);
            ctx.moveTo(xLo, yHi); ctx.lineTo(xHi, yHi);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    };

    plotRef.current = new uPlot(opts, [xs, ys], el);

    const ro = new ResizeObserver(() => {
      if (plotRef.current && el) {
        plotRef.current.setSize({ width: el.clientWidth, height });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, [data, baseline, height]);

  return <div ref={ref} className="mini-chart" style={{ height }} />;
}
