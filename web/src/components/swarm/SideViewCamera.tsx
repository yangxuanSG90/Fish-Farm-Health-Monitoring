import { useEffect, useMemo, useRef, useState } from "react";
import { POD_BY_ID } from "../../lib/seed";
import { getCurrentValue } from "../../lib/simulator";
import { paramsFromCV, spawn, step, type Fish } from "./boids";
import { subscribe } from "./swarmFps";

interface Props {
  podId: string;
}

export function SideViewCamera({ podId }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 300, h: 160 });
  const stateRef = useRef<{ fish: Fish[] }>({ fish: [] });

  const pod = POD_BY_ID[podId];

  const cvSnap = useMemo(() => ({
    activity_index: getCurrentValue(podId, "activity_index") ?? 0.5,
    schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
    surface_gasping: getCurrentValue(podId, "surface_gasping") ?? 0.05,
    feeding_response: getCurrentValue(podId, "feeding_response") ?? 0.3,
  }), [podId]);

  const targetCount = pod?.stage === "broodstock" ? 55 : pod?.stage === "hatchery" ? 70 : 90;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(80, r.width), h: Math.max(60, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    stateRef.current.fish = spawn(targetCount, size.w, size.h, podId.charCodeAt(0) + targetCount + 77);
  }, [targetCount, size.w, size.h, podId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = size.w * window.devicePixelRatio;
    canvas.height = size.h * window.devicePixelRatio;
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;
    ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);

    let frame = 0;
    const params = paramsFromCV(cvSnap, size.w, size.h);
    params.maxSpeed *= 0.05;
    params.jitter *= 0.05;

    const unsub = subscribe(() => {
      frame++;
      if (frame % 4 !== 0) return;

      const { fish } = stateRef.current;
      step(fish, params, size.w, size.h);
      ctx.clearRect(0, 0, size.w, size.h);

      // depth gradient background
      const bg = ctx.createLinearGradient(0, 0, 0, size.h);
      bg.addColorStop(0, "rgba(82, 199, 247, 0.16)");
      bg.addColorStop(0.2, "rgba(10, 48, 78, 0.82)");
      bg.addColorStop(1, "rgba(3, 16, 32, 0.97)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size.w, size.h);

      // surface ripple line
      ctx.save();
      ctx.strokeStyle = "rgba(82, 199, 247, 0.40)";
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.lineTo(size.w, 3);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // fish rendered as side-profile silhouettes
      for (const f of fish) {
        if (f.alpha < 0.02) continue;
        const angle = Math.atan2(f.vy, f.vx);
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.translate(f.x, f.y);
        ctx.rotate(angle);

        const bw = 4.5;
        const bh = 1.8;

        // body
        const r = Math.max(0, Math.min(255, 218 + f.tintR));
        const g = Math.max(0, Math.min(255, 168 + f.tintG));
        const b = Math.max(0, Math.min(255, 85 + f.tintB));
        ctx.fillStyle = `rgba(${r},${g},${b},0.90)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, bw, bh, 0, 0, Math.PI * 2);
        ctx.fill();

        // tail fin
        ctx.fillStyle = "rgba(185, 138, 62, 0.78)";
        ctx.beginPath();
        ctx.moveTo(-bw + 0.5, 0);
        ctx.lineTo(-bw - 4, -2.5);
        ctx.lineTo(-bw - 4, 2.5);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    });
    return unsub;
  }, [size.w, size.h, cvSnap]);

  return (
    <div ref={wrapRef} style={{ position: "absolute", inset: 0 }}>
      <canvas ref={canvasRef} className="swarm-hero-canvas" />
    </div>
  );
}
