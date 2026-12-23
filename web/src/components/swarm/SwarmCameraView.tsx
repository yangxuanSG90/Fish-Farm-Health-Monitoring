import { useEffect, useMemo, useRef, useState } from "react";
import { POD_BY_ID, SITE_BY_ID } from "../../lib/seed";
import { getCurrentValue } from "../../lib/simulator";
import { classifyMovement, paramsFromCV, spawn, step, type Fish } from "./boids";
import { subscribe } from "./swarmFps";
import { KpiTile } from "../primitives/KpiTile";
import { LoadBar } from "../primitives/LoadBar";
import { StatusPill } from "../primitives/StatusPill";
import { EggDishView } from "./EggDishView";

interface Props {
  podId: string;
  variant?: "hero" | "preview";
  showOverlay?: boolean;
}

export function SwarmCameraView({ podId, variant = "hero", showOverlay = true }: Props) {
  const earlyPod = POD_BY_ID[podId];
  if (earlyPod?.stage === "hatchery") {
    return <EggDishView podId={podId} variant={variant} />;
  }
  return <SwarmCameraInner podId={podId} variant={variant} showOverlay={showOverlay} />;
}

function SwarmCameraInner({ podId, variant = "hero", showOverlay = true }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 600, h: 340 });
  const [, setTickCounter] = useState(0);
  const [overlayBoxes, setOverlayBoxes] = useState(showOverlay);
  const [overlayHeatmap, setOverlayHeatmap] = useState(false);

  const pod = POD_BY_ID[podId];
  const farm = pod ? SITE_BY_ID[pod.site_id].farm_type : null;

  // CV metrics (current snapshot)
  const cvSnap = useMemo(() => {
    return {
      activity_index: getCurrentValue(podId, "activity_index") ?? 0.5,
      schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
      surface_gasping: getCurrentValue(podId, "surface_gasping") ?? 0.05,
      feeding_response: getCurrentValue(podId, "feeding_response") ?? 0.3,
    };
  }, [podId]);

  // 3× the previous density.
  const targetCount = useMemo(() => {
    if (variant === "preview") return pod?.stage === "broodstock" ? 66 : 114;
    if (pod?.stage === "broodstock") return 108;
    return 216;
  }, [variant, pod?.stage]);

  // ResizeObserver to track canvas size
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(120, r.width), h: Math.max(80, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Particle state — refreshed when count or size changes.
  const stateRef = useRef<{ fish: Fish[]; lastConf: number[] }>({ fish: [], lastConf: [] });
  useEffect(() => {
    if (!targetCount) {
      stateRef.current = { fish: [], lastConf: [] };
      return;
    }
    stateRef.current.fish = spawn(targetCount, size.w, size.h, podId.charCodeAt(0) + targetCount);
    stateRef.current.lastConf = stateRef.current.fish.map(() => 0.78 + Math.random() * 0.18);
  }, [targetCount, size.w, size.h, podId]);

  // Animation loop
  useEffect(() => {
    if (!targetCount) return;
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
    const stride = variant === "preview" ? 4 : 1; // throttle preview to ~15 fps if at 60fps

    const params = paramsFromCV(cvSnap, size.w, size.h);
    if (variant === "preview") {
      // Preview canvases are ~280 px wide vs ~600 px on the hero; the same
      // px/frame max would read ~4× faster visually. Scale down so the
      // apparent crossing speed (% of canvas / s) matches the hero feel.
      params.maxSpeed *= 0.05;
      params.jitter *= 0.05;
    } else {
      params.maxSpeed *= 0.1;
      params.jitter *= 0.1;
    }

    const unsub = subscribe(() => {
      frame++;
      if (frame % stride !== 0) return;
      const { fish, lastConf } = stateRef.current;
      step(fish, params, size.w, size.h);

      ctx.clearRect(0, 0, size.w, size.h);

      // depth-hinting background
      const swBg = ctx.createRadialGradient(
        size.w * 0.5, size.h * 0.38, 0,
        size.w * 0.5, size.h * 0.5, Math.max(size.w, size.h) * 0.66,
      );
      swBg.addColorStop(0,    "rgba(82, 199, 247, 0.20)");
      swBg.addColorStop(0.38, "rgba(8, 42, 72, 0.84)");
      swBg.addColorStop(1,    "rgba(3, 18, 40, 0.98)");
      ctx.fillStyle = swBg;
      ctx.fillRect(0, 0, size.w, size.h);

      // optional density heatmap (fast 2D bucket)
      if (overlayHeatmap && variant === "hero") {
        const cells = 12;
        const cw = size.w / cells;
        const ch = size.h / cells;
        const grid = new Float32Array(cells * cells);
        for (const f of fish) {
          const cx = Math.min(cells - 1, Math.max(0, Math.floor(f.x / cw)));
          const cy = Math.min(cells - 1, Math.max(0, Math.floor(f.y / ch)));
          grid[cy * cells + cx]++;
        }
        const maxV = Math.max(...grid);
        for (let cy = 0; cy < cells; cy++) {
          for (let cx = 0; cx < cells; cx++) {
            const v = grid[cy * cells + cx] / Math.max(1, maxV);
            if (v < 0.05) continue;
            const a = v * 0.35;
            const hueGood = `rgba(59, 213, 157, ${a})`;
            const hueWarn = `rgba(229, 182, 90, ${a})`;
            ctx.fillStyle = v > 0.65 ? hueWarn : hueGood;
            ctx.fillRect(cx * cw, cy * ch, cw, ch);
          }
        }
      }

      // fish bodies — deep-first so surface fish composite on top
      const deepR = 100, deepG = 145, deepB = 195;
      const drawOrder = [...fish].sort((a, b) => b.z - a.z);
      for (const f of drawOrder) {
        if (f.alpha < 0.02) continue;
        const depthScale = 1.8 - 1.3 * f.z;
        const depthFade  = 1.0 - 0.65 * f.z;
        const t = 1 - f.z;
        const angle = Math.atan2(f.vy, f.vx);
        ctx.save();
        ctx.globalAlpha = f.alpha * depthFade;
        ctx.translate(f.x, f.y);
        ctx.rotate(angle);
        // motion trail
        const tl = (variant === "hero" ? 10 : 6) * depthScale;
        const grad = ctx.createLinearGradient(-tl, 0, 0, 0);
        grad.addColorStop(0, "rgba(180, 220, 240, 0)");
        grad.addColorStop(1, "rgba(180, 220, 240, 0.45)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.8 * depthScale;
        ctx.beginPath();
        ctx.moveTo(-tl, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        // body — stage warm colour at surface, cool blue at depth
        const [sr, sg, sb] = stageBaseRGB(pod?.stage);
        const r = clamp255(sr * t + deepR * (1 - t) + f.tintR * t);
        const g = clamp255(sg * t + deepG * (1 - t) + f.tintG * t);
        const b = clamp255(sb * t + deepB * (1 - t) + f.tintB * t);
        ctx.fillStyle = `rgba(${r},${g},${b},0.95)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, (variant === "hero" ? 5 : 3.4) * depthScale, (variant === "hero" ? 1.8 : 1.2) * depthScale, 0, 0, Math.PI * 2);
        ctx.fill();
        // tail
        ctx.fillStyle = `rgba(180, 220, 240, ${0.55 * (1 - f.z * 0.55)})`;
        ctx.beginPath();
        ctx.moveTo(-3 * depthScale, 0);
        ctx.lineTo(-7 * depthScale, -2 * depthScale);
        ctx.lineTo(-7 * depthScale,  2 * depthScale);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // detection overlay (hero only; preview keeps it clean)
      if (overlayBoxes && variant === "hero") {
        ctx.font = "10px ui-monospace, Menlo, monospace";
        for (let i = 0; i < fish.length; i++) {
          if ((i * 73) % 100 > 84) continue;
          const f = fish[i];
          if (f.alpha < 0.4) continue;
          const ds = 1.8 - 1.3 * f.z;
          const df = 1.0 - 0.65 * f.z;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (f.alpha - 0.4) / 0.6) * 0.85 * df;
          ctx.lineWidth = ds;
          ctx.strokeStyle = "rgb(82, 199, 247)";
          ctx.fillStyle = "rgb(82, 199, 247)";
          const halfW = 9 * ds;
          const halfH = 6 * ds;
          ctx.strokeRect(f.x - halfW, f.y - halfH, halfW * 2, halfH * 2);
          if (i % 4 === 0) {
            const conf = lastConf[i] ?? 0.85;
            ctx.fillText(conf.toFixed(2), f.x + halfW + 2, f.y - halfH - 2);
          }
          ctx.restore();
        }
      }

      setTickCounter(t => (t + 1) % 1000);
    });
    return unsub;
  }, [targetCount, size.w, size.h, variant, overlayBoxes, overlayHeatmap, cvSnap, pod?.stage]);

  // KPI readouts
  const fish = stateRef.current.fish;
  const meanSpeedPx = fish.length ? fish.reduce((a, f) => a + Math.hypot(f.vx, f.vy), 0) / fish.length : 0;
  // 1 px/frame ≈ 60 px/s ≈ "10 cm/s" rough mapping for a believable scale
  const meanSpeedCmS = (meanSpeedPx * 60) / 6;
  const params = paramsFromCV(cvSnap, size.w, size.h);
  const movement = classifyMovement(params, fish);
  const detected = Math.round(fish.length * 0.85);

  if (!pod) return null;

  if (variant === "preview") {
    return (
      <div ref={wrapRef} style={{ position: "absolute", inset: 0 }}>
        <canvas ref={canvasRef} className="swarm-hero-canvas" />
      </div>
    );
  }

  return (
    <div>
      <div ref={wrapRef} className="swarm-hero">
        <canvas ref={canvasRef} className="swarm-hero-canvas" />
        <div className="swarm-hero-vignette" />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
        <div className="swarm-overlay-controls">
          <label className="swarm-checkbox">
            <input type="checkbox" checked={overlayBoxes} onChange={e => setOverlayBoxes(e.target.checked)} />
            Detection
          </label>
          <label className="swarm-checkbox">
            <input type="checkbox" checked={overlayHeatmap} onChange={e => setOverlayHeatmap(e.target.checked)} />
            Density
          </label>
        </div>
        <StatusPill label={`Camera • ${farm === "ras" ? "RAS" : "Sea Cage"}`} tone="ghost" />
      </div>
      <div className="swarm-readouts">
        <KpiTile label="Detected" value={detected} sub={`of ${fish.length} tracked`} tone="accent" />
        <KpiTile label="Mean Speed" value={meanSpeedCmS.toFixed(1)} unit="cm/s" sub="rolling 60 s" tone="accent" />
        <div className="kpi-tile">
          <div className="kpi-tile-label">Movement</div>
          <div style={{ marginTop: 4 }}>
            <StatusPill label={movement.label} tone={movement.tone} />
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-tile-label">School Tightness</div>
          <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
            <LoadBar value={cvSnap.schooling_tightness * 100} threshold={{ value: 50, label: "min" }} tone={cvSnap.schooling_tightness > 0.5 ? "good" : "warn"} />
            <span className="kpi-tile-sub">{(cvSnap.schooling_tightness * 100).toFixed(0)}% cohesion</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function stageBaseRGB(stage: string | undefined): [number, number, number] {
  switch (stage) {
    case "growout":    return [255, 220, 170];
    case "broodstock": return [255, 235, 200];
    case "nursery":    return [220, 240, 255];
    default:           return [220, 235, 250];
  }
}

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
