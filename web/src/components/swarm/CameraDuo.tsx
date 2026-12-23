import { useEffect, useMemo, useRef, useState } from "react";
import { POD_BY_ID, SITE_BY_ID } from "../../lib/seed";
import { getCurrentValue } from "../../lib/simulator";
import { classifyMovement, paramsFromCV, spawn, step, type Fish } from "./boids";
import { spawnSide, stepSide, type SideFish } from "./sideView";
import { subscribe } from "./swarmFps";
import { KpiTile } from "../primitives/KpiTile";
import { LoadBar } from "../primitives/LoadBar";
import { StatusPill } from "../primitives/StatusPill";
import { EggDishView } from "./EggDishView";
import { HatcherySideView } from "./HatcherySideView";
import { computeBatch, fmtHatchEta } from "./eggDish";
import { applyZoomTransform, FreezeButton, FrozenBadge, normalizeDragRect, ResetZoomButton, zoomedToWorld, type ZoomRect } from "./freezeUI";
import { classifyFishMovement, generateMeta, type FishMeta } from "./fishMeta";
import { drawFish } from "./fishRender";
import type { Stage } from "../../lib/types";

interface Props {
  podId: string;
}

export function CameraDuo({ podId }: Props) {
  const pod = POD_BY_ID[podId];
  const [frozen, setFrozen] = useState(false);
  const [overlayBoxes, setOverlayBoxes] = useState(true);
  const [overlayHeatmap, setOverlayHeatmap] = useState(true);
  if (!pod) return null;
  const farm = SITE_BY_ID[pod.site_id].farm_type;
  const isHatchery = pod.stage === "hatchery";

  return (
    <div className="camera-duo">
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div className="swarm-overlay-controls">
            <label className="swarm-checkbox">
              <input type="checkbox" checked={overlayBoxes} onChange={e => setOverlayBoxes(e.target.checked)} />
              Detection
            </label>
            {!isHatchery ? (
              <label className="swarm-checkbox">
                <input type="checkbox" checked={overlayHeatmap} onChange={e => setOverlayHeatmap(e.target.checked)} />
                Density
              </label>
            ) : null}
          </div>
          <FreezeButton frozen={frozen} onToggle={() => setFrozen(f => !f)} />
        </div>
      </div>
      <div className="camera-duo-views">
        <div className="camera-duo-pane">
          <div className="camera-duo-pane-label">Top-down{isHatchery ? " · petri-dish" : ""}</div>
          {isHatchery
            ? <EggDishView podId={podId} variant="hero" frozen={frozen} hideReadouts overlayBoxes={overlayBoxes} />
            : <TopDownPane podId={podId} frozen={frozen} overlayBoxes={overlayBoxes} overlayHeatmap={overlayHeatmap} />}
        </div>
        <div className="camera-duo-pane">
          <div className="camera-duo-pane-label">
            Side view {isHatchery ? "· settling column" : (farm === "ras" ? "· tank cross-section" : "· water column")}
          </div>
          {isHatchery
            ? <HatcherySideView podId={podId} frozen={frozen} />
            : <SidePane podId={podId} frozen={frozen} overlayBoxes={overlayBoxes} overlayHeatmap={overlayHeatmap} />}
        </div>
      </div>
      {isHatchery ? <HatcheryKpiRow podId={podId} /> : <DuoKpiRow podId={podId} />}
    </div>
  );
}

function HatcheryKpiRow({ podId }: { podId: string }) {
  const pod = POD_BY_ID[podId]!;
  const podHash = (() => {
    let h = 0;
    for (let i = 0; i < podId.length; i++) h = (h * 31 + podId.charCodeAt(i)) | 0;
    return h;
  })();
  const [batch, setBatch] = useState(() => computeBatch(pod.stocking_date, new Date(), podHash));
  useEffect(() => {
    const t = setInterval(() => setBatch(computeBatch(pod.stocking_date, new Date(), podHash)), 20_000);
    return () => clearInterval(t);
  }, [pod.stocking_date, podHash]);
  const subject = batch.subject;
  const total = subject === "eggs" ? 140 : 90;
  const viablePct = 92 + ((podHash % 100) / 100) * 6; // 92–98
  const oilDropletPct = 90 + ((podHash % 100) / 100) * 8;
  const dia = subject === "eggs" ? { mean: 780, std: 40 } : { mean: 410, std: 60 };
  const stageTone =
    batch.stage.key === "hatching" ? "warn" :
    batch.stage.key === "eye_spot" ? "accent" :
    batch.stage.key === "yolk_sac" ? "good" :
    batch.stage.key === "post_larval" ? "good" :
    "accent";
  return (
    <div className="swarm-readouts" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      <KpiTile label="Detected" value={total} sub={`${pod.current_count.toLocaleString()} stocked`} tone="accent" />
      <div className="kpi-tile">
        <div className="kpi-tile-label">Viable</div>
        <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
          <LoadBar value={viablePct} tone={viablePct >= 92 ? "good" : viablePct >= 80 ? "warn" : "bad"} />
          <span className="kpi-tile-sub">{viablePct.toFixed(1)}% viable</span>
        </div>
      </div>
      <div className="kpi-tile">
        <div className="kpi-tile-label">Stage</div>
        <div style={{ marginTop: 4 }}>
          <StatusPill label={batch.stage.label} tone={stageTone as "good" | "warn" | "accent"} />
        </div>
        <div className="kpi-tile-sub" style={{ marginTop: 4 }}>{fmtHatchEta(batch.stage.hatchEtaHours)}</div>
      </div>
      <div className="kpi-tile">
        <div className="kpi-tile-label">{subject === "eggs" ? "Mean Ø" : "Body width"}</div>
        <div className="kpi-tile-value">{dia.mean.toFixed(0)}<span className="kpi-tile-unit">µm</span></div>
        <div className="kpi-tile-sub">±{dia.std} · oil droplet {oilDropletPct.toFixed(0)}%</div>
      </div>
    </div>
  );
}

/* ─────────────── Top-down pane ─────────────────────────────────────────── */

function TopDownPane({ podId, frozen, overlayBoxes, overlayHeatmap }: { podId: string; frozen: boolean; overlayBoxes: boolean; overlayHeatmap: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 600, h: 340 });
  const [zoom, setZoom] = useState<ZoomRect | null>(null);
  // Capture timestamp when freeze toggles on so drawFish (which advances tail
  // beat / pectoral flutter from timeMs) holds at a fixed phase. Otherwise the
  // fish would still wave their fins despite no positional movement.
  const frozenAtRef = useRef<number | null>(null);
  useEffect(() => {
    frozenAtRef.current = frozen ? performance.now() : null;
  }, [frozen]);
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [hover, setHover] = useState<{ kind: "fish"; fish: Fish; meta: FishMeta; mx: number; my: number } | null>(null);
  const pod = POD_BY_ID[podId]!;

  // unfreezing clears zoom + hover
  useEffect(() => {
    if (!frozen) { setZoom(null); setHover(null); setDrag(null); }
  }, [frozen]);

  const cvSnap = useMemo(() => ({
    activity_index: getCurrentValue(podId, "activity_index") ?? 0.5,
    schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
    surface_gasping: getCurrentValue(podId, "surface_gasping") ?? 0.05,
    feeding_response: getCurrentValue(podId, "feeding_response") ?? 0.3,
  }), [podId]);

  const targetCount = pod.stage === "broodstock" ? 36 : 72;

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

  const stateRef = useRef<{ fish: Fish[]; metas: FishMeta[]; gen: number }>({ fish: [], metas: [], gen: 0 });
  useEffect(() => {
    const fish = spawn(targetCount, size.w, size.h, podId.charCodeAt(0) + targetCount);
    stateRef.current.fish = fish;
    stateRef.current.metas = fish.map((_, i) => generateMeta(podId, i, 0, pod.stage as Stage));
    stateRef.current.gen = 0;
  }, [targetCount, size.w, size.h, podId, pod.stage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !targetCount) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = size.w * window.devicePixelRatio;
    canvas.height = size.h * window.devicePixelRatio;
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;

    const params = paramsFromCV(cvSnap, size.w, size.h);
    // Calm-school feel: slow enough to look deliberate, fast enough to
    // visibly roam. Cohesion/alignment are dampened so the school stays
    // loose and wanders rather than clumping at center.
    params.maxSpeed *= 0.07;
    params.jitter   *= 0.12;
    params.cohesion *= 0.30;
    params.alignment *= 0.40;
    params.separation *= 0.80;

    const renderFrame = () => {
      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);

      // depth-hinting background: light from above dims toward the periphery,
      // giving the viewer a sense of looking down into a lit water column.
      const tdBg = ctx.createRadialGradient(
        size.w * 0.5, size.h * 0.38, 0,
        size.w * 0.5, size.h * 0.5, Math.max(size.w, size.h) * 0.66,
      );
      tdBg.addColorStop(0,   "rgba(82, 199, 247, 0.22)");
      tdBg.addColorStop(0.38, "rgba(8, 42, 72, 0.84)");
      tdBg.addColorStop(1,   "rgba(3, 18, 40, 0.98)");
      ctx.fillStyle = tdBg;
      ctx.fillRect(0, 0, size.w, size.h);

      ctx.save();
      applyZoomTransform(ctx, zoom, size.w, size.h);

      const { fish, metas } = stateRef.current;

      if (overlayHeatmap) {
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
            ctx.fillStyle = v > 0.65 ? `rgba(229, 182, 90, ${a})` : `rgba(59, 213, 157, ${a})`;
            ctx.fillRect(cx * cw, cy * ch, cw, ch);
          }
        }
      }

      const tNow = frozenAtRef.current ?? performance.now();
      const [tdR, tdG, tdB] = stageBaseRGB(pod.stage);
      // deep water colour used for blue-shift as z → 1
      const deepR = 100, deepG = 145, deepB = 195;
      // sort deep-first so surface fish composite on top
      const renderOrder = [...fish].sort((a, b) => b.z - a.z);
      for (const f of renderOrder) {
        if (f.alpha < 0.02) continue;
        const depthScale = 1.8 - 1.3 * f.z;  // 1.8× at surface → 0.5× at deep
        const depthFade  = 1.0 - 0.65 * f.z;  // 1.0 → 0.35
        const t = 1 - f.z;                     // 1=surface, 0=deep
        const angle = Math.atan2(f.vy, f.vx);
        const speed = frozen ? 0 : Math.hypot(f.vx, f.vy);
        ctx.save();
        ctx.globalAlpha = f.alpha * depthFade;
        ctx.translate(f.x, f.y);
        ctx.rotate(angle);
        ctx.scale(depthScale, depthScale);
        // motion trail (hidden when frozen)
        const tl = frozen ? 0 : 12;
        const grad = ctx.createLinearGradient(-tl, 0, 0, 0);
        grad.addColorStop(0, "rgba(180, 220, 240, 0)");
        grad.addColorStop(1, "rgba(180, 220, 240, 0.40)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-tl, 0); ctx.lineTo(0, 0);
        ctx.stroke();
        drawFish(ctx, {
          view: "topdown",
          bodyR: 6,
          bodyR2: 2.2,
          baseR: clamp255(tdR * t + deepR * (1 - t) + f.tintR * t),
          baseG: clamp255(tdG * t + deepG * (1 - t) + f.tintG * t),
          baseB: clamp255(tdB * t + deepB * (1 - t) + f.tintB * t),
          speed,
          phaseOffset: f.phaseOffset,
          timeMs: tNow,
        });
        ctx.restore();
      }

      if (overlayBoxes) {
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
          const hw = 9 * ds, hh = 6 * ds;
          ctx.strokeRect(f.x - hw, f.y - hh, hw * 2, hh * 2);
          if (i % 4 === 0) {
            ctx.fillText((metas[i]?.confidence ?? 0.85).toFixed(2), f.x + hw + 2, f.y - hh - 2);
          }
          ctx.restore();
        }
      }
      ctx.restore();
    };

    let frame = 0;
    const unsub = subscribe(() => {
      frame++;
      const { fish, metas } = stateRef.current;
      if (!frozen) {
        // detect recycles by tracking position resets
        const prevX = fish.map(f => f.x);
        step(fish, params, size.w, size.h);
        for (let i = 0; i < fish.length; i++) {
          // recycled fish have alpha jumped to 0; regenerate identity
          if (fish[i].alpha === 0 && Math.abs(fish[i].x - prevX[i]) > size.w * 0.5) {
            stateRef.current.gen++;
            metas[i] = generateMeta(podId, i, stateRef.current.gen, pod.stage as Stage);
          }
        }
      }
      renderFrame();
    });
    return unsub;
  }, [targetCount, size.w, size.h, overlayBoxes, overlayHeatmap, cvSnap, pod.stage, podId, frozen, zoom]);

  const onMouseDown = (e: React.MouseEvent) => {
    if (!frozen) return;
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setDrag({ start: { x, y }, current: { x, y } });
  };
  const onMouseMove = (e: React.MouseEvent) => {
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (drag) {
      setDrag({ start: drag.start, current: { x: mx, y: my } });
      setHover(null);
      return;
    }
    if (!frozen) { setHover(null); return; }
    // hit-test fish at world coords
    const world = zoomedToWorld(zoom, mx, my, size.w, size.h);
    const { fish, metas } = stateRef.current;
    let bestIdx = -1;
    let bestD = Infinity;
    const hitR = zoom ? Math.min(size.w, size.h) / Math.min(zoom.w, zoom.h) * 8 : 8;
    for (let i = 0; i < fish.length; i++) {
      if (fish[i].alpha < 0.4) continue;
      const dx = fish[i].x - world.x;
      const dy = fish[i].y - world.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD && d2 < hitR * hitR) { bestD = d2; bestIdx = i; }
    }
    if (bestIdx >= 0) {
      setHover({ kind: "fish", fish: fish[bestIdx], meta: metas[bestIdx], mx, my });
    } else {
      setHover(null);
    }
  };
  const onMouseUp = () => {
    if (drag) {
      const z = normalizeDragRect(drag.start, drag.current);
      if (z) {
        // map screen rect → world rect (account for current zoom)
        if (zoom) {
          setZoom({
            x: zoom.x + (z.x / size.w) * zoom.w,
            y: zoom.y + (z.y / size.h) * zoom.h,
            w: (z.w / size.w) * zoom.w,
            h: (z.h / size.h) * zoom.h,
          });
        } else {
          setZoom(z);
        }
      }
      setDrag(null);
    }
  };
  const onMouseLeave = () => {
    setHover(null);
    setDrag(null);
  };

  return (
    <>
      <div
        ref={wrapRef}
        className={`swarm-hero ${frozen ? "canvas-frozen" : ""} ${zoom ? "canvas-zoomed" : ""}`}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
      >
        <canvas ref={canvasRef} className="swarm-hero-canvas" />
        <div className="swarm-hero-vignette" />
        <FrozenBadge visible={frozen} />
        {drag ? (
          <div
            className="zoom-overlay-rect"
            style={{
              left: Math.min(drag.start.x, drag.current.x),
              top: Math.min(drag.start.y, drag.current.y),
              width: Math.abs(drag.current.x - drag.start.x),
              height: Math.abs(drag.current.y - drag.start.y),
            }}
          />
        ) : null}
        {hover ? <FishInspectTip mx={hover.mx} my={hover.my} fish={hover.fish} meta={hover.meta} viewW={size.w} viewH={size.h} kind="topdown" /> : null}
      </div>
      <div className="swarm-overlay-controls" style={{ marginTop: 8, minHeight: 18 }}>
        {zoom ? <ResetZoomButton visible onReset={() => setZoom(null)} /> : null}
      </div>
    </>
  );
}

/* ─────────────────────────── Side pane ─────────────────────────────────── */

function SidePane({ podId, frozen, overlayBoxes, overlayHeatmap }: { podId: string; frozen: boolean; overlayBoxes: boolean; overlayHeatmap: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 600, h: 340 });
  const [zoom, setZoom] = useState<ZoomRect | null>(null);
  const frozenAtRef = useRef<number | null>(null);
  useEffect(() => {
    frozenAtRef.current = frozen ? performance.now() : null;
  }, [frozen]);
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [hover, setHover] = useState<{ fish: SideFish; meta: FishMeta; mx: number; my: number } | null>(null);
  const pod = POD_BY_ID[podId]!;
  const farm = SITE_BY_ID[pod.site_id].farm_type;

  useEffect(() => {
    if (!frozen) { setZoom(null); setHover(null); setDrag(null); }
  }, [frozen]);

  const cvSnap = useMemo(() => ({
    activity_index: getCurrentValue(podId, "activity_index") ?? 0.5,
    schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
    surface_gasping: getCurrentValue(podId, "surface_gasping") ?? 0.05,
    feeding_response: getCurrentValue(podId, "feeding_response") ?? 0.3,
  }), [podId]);

  // Closer camera: drawn larger, but 3× the previous density (was 16 / 28).
  const targetCount = pod.stage === "broodstock" ? 48 : 84;
  const fishScale = 2;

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

  const stateRef = useRef<{ fish: SideFish[]; metas: FishMeta[]; gen: number }>({ fish: [], metas: [], gen: 0 });
  useEffect(() => {
    const fish = spawnSide(targetCount, size.w, size.h, podId.charCodeAt(0) * 7 + targetCount);
    stateRef.current.fish = fish;
    stateRef.current.metas = fish.map((_, i) => generateMeta(podId, i + 1000, 0, pod.stage as Stage));
    stateRef.current.gen = 0;
  }, [targetCount, size.w, size.h, podId, pod.stage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !targetCount) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = size.w * window.devicePixelRatio;
    canvas.height = size.h * window.devicePixelRatio;
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;

    const params = paramsFromCV(cvSnap, size.w, size.h);
    // Match the top-down's calm-school pace.
    params.maxSpeed *= 0.07;
    params.jitter   *= 0.12;
    params.cohesion *= 0.30;
    params.alignment *= 0.40;
    params.separation *= 0.80;

    const renderFrame = () => {
      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save();
      applyZoomTransform(ctx, zoom, size.w, size.h);

      const bg = ctx.createLinearGradient(0, 0, 0, size.h);
      bg.addColorStop(0, "rgba(82, 199, 247, 0.22)");
      bg.addColorStop(0.25, "rgba(20, 70, 110, 0.55)");
      bg.addColorStop(1, "rgba(2, 10, 18, 1)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size.w, size.h);

      ctx.save();
      ctx.strokeStyle = "rgba(180, 220, 240, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const t = performance.now() / 600;
      for (let x = 0; x <= size.w; x += 4) {
        const y = 4 + Math.sin((x + t * 12) * 0.06) * 1.5;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      if (farm === "ras") {
        ctx.save();
        ctx.strokeStyle = "rgba(123, 160, 198, 0.30)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, size.h - 1);
        ctx.lineTo(size.w, size.h - 1);
        ctx.stroke();
        ctx.fillStyle = "rgba(123, 160, 198, 0.20)";
        ctx.fillRect(size.w * 0.45, size.h - 4, size.w * 0.10, 3);
        ctx.restore();
      } else {
        // Sea-cage net — fine diamond mesh covering the whole frame. Mesh
        // size is fixed and smaller than the smallest visible fish (≈ 6 px
        // wide at z=1 perspective), so the school visibly cannot escape.
        ctx.save();
        ctx.strokeStyle = "rgba(180, 200, 220, 0.06)";
        ctx.lineWidth = 0.4;
        const mesh = 6;
        ctx.beginPath();
        for (let x = -size.h; x < size.w + size.h; x += mesh) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x + size.h, size.h);
        }
        for (let x = 0; x < size.w + size.h * 2; x += mesh) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x - size.h, size.h);
        }
        ctx.stroke();
        ctx.restore();
      }

      const { fish } = stateRef.current;

      // Density heatmap — same cell-based 12×12 grid as the top-down view,
      // but operating on (x, depth). Drawn before fish so the school overlays it.
      if (overlayHeatmap) {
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
            ctx.fillStyle = v > 0.65 ? `rgba(229, 182, 90, ${a})` : `rgba(59, 213, 157, ${a})`;
            ctx.fillRect(cx * cw, cy * ch, cw, ch);
          }
        }
      }
      const tNow = frozenAtRef.current ?? performance.now();
      const [sR, sG, sB] = stageBaseRGB(pod.stage);
      // Render back-to-front (far first) so closer fish overlay distant ones.
      const renderOrder = fish
        .map((f, i) => ({ f, i }))
        .sort((a, b) => b.f.z - a.f.z);
      for (const { f } of renderOrder) {
        if (f.alpha < 0.02) continue;
        // Use smoothed z for perspective/fog so vz bursts don't cause instant size jumps.
        const zVis = f.zSmooth;
        const persp = 1.0 - zVis * 0.55;   // reduced coefficient: less dramatic depth scaling
        const fog   = 0.4 + (1 - zVis) * 0.6;
        const blend = f.viewBlend;           // 0 = full side profile, 1 = full front/back

        const depthShade = Math.min(1, f.y / size.h);
        const tint  = 1 - depthShade * 0.45;
        const speed = frozen ? 0 : Math.hypot(f.vx, f.vy);
        const bodyR  = 5 * fishScale;
        const bodyR2 = 1.8 * fishScale;
        const fishColors = {
          baseR: clamp255(sR * tint + f.tintR),
          baseG: clamp255(sG * tint + f.tintG),
          baseB: clamp255(sB * tint + f.tintB),
        };

        // ── Side profile (fades out as viewBlend → 1) ──────────────────────
        if (blend < 0.99) {
          ctx.save();
          ctx.globalAlpha = f.alpha * fog * (1 - blend);
          ctx.translate(f.x, f.y);
          ctx.scale(f.vx < 0 ? -1 : 1, 1);
          ctx.scale(persp, persp);
          if (!frozen) {
            const tl = 10 * fishScale;
            const grad = ctx.createLinearGradient(-tl, 0, 0, 0);
            grad.addColorStop(0, "rgba(180, 220, 240, 0)");
            grad.addColorStop(1, "rgba(180, 220, 240, 0.50)");
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.6 * fishScale;
            ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(0, 0); ctx.stroke();
          }
          drawFish(ctx, { view: "side", bodyR, bodyR2, ...fishColors, speed, phaseOffset: f.phaseOffset, timeMs: tNow });
          ctx.restore();
        }

        // ── Front / back silhouette (fades in as viewBlend → 1) ────────────
        if (blend > 0.01) {
          const silView = f.vz < 0 ? "front" : "back";
          ctx.save();
          ctx.globalAlpha = f.alpha * fog * blend;
          ctx.translate(f.x, f.y);
          ctx.scale(persp, persp);
          drawFish(ctx, { view: silView, bodyR, bodyR2, ...fishColors, speed, phaseOffset: f.phaseOffset, timeMs: tNow });
          ctx.restore();
        }
      }

      if (overlayBoxes) {
        ctx.font = "10px ui-monospace, Menlo, monospace";
        const { fish: fishArr, metas } = stateRef.current;
        for (let i = 0; i < fishArr.length; i++) {
          if ((i * 73) % 100 > 84) continue;
          const f = fishArr[i];
          if (f.alpha < 0.4) continue;
          const persp = 1.0 - f.z * 0.7;
          const fog   = 0.4 + (1 - f.z) * 0.6;
          // box half-dims scale with perspective so boxes wrap the fish body
          const hw = 14 * persp;
          const hh =  9 * persp;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (f.alpha - 0.4) / 0.6) * 0.85 * fog;
          ctx.lineWidth = persp;
          ctx.strokeStyle = "rgb(82, 199, 247)";
          ctx.fillStyle   = "rgb(82, 199, 247)";
          ctx.strokeRect(f.x - hw, f.y - hh, hw * 2, hh * 2);
          if (i % 4 === 0) {
            ctx.fillText((metas[i]?.confidence ?? 0.85).toFixed(2), f.x + hw + 2, f.y - hh - 2);
          }
          ctx.restore();
        }
      }

      ctx.restore();
    };

    const unsub = subscribe(() => {
      const { fish, metas } = stateRef.current;
      if (!frozen) {
        const prevX = fish.map(f => f.x);
        stepSide(fish, params, size.w, size.h);
        for (let i = 0; i < fish.length; i++) {
          if (fish[i].alpha === 0 && Math.abs(fish[i].x - prevX[i]) > size.w * 0.5) {
            stateRef.current.gen++;
            metas[i] = generateMeta(podId, i + 1000, stateRef.current.gen, pod.stage as Stage);
          }
        }
      }
      renderFrame();
    });
    return unsub;
  }, [targetCount, size.w, size.h, cvSnap, pod.stage, farm, podId, frozen, zoom, overlayBoxes, overlayHeatmap]);

  const onMouseDown = (e: React.MouseEvent) => {
    if (!frozen) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setDrag({ start: { x: e.clientX - rect.left, y: e.clientY - rect.top }, current: { x: e.clientX - rect.left, y: e.clientY - rect.top } });
  };
  const onMouseMove = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (drag) {
      setDrag({ start: drag.start, current: { x: mx, y: my } });
      setHover(null);
      return;
    }
    if (!frozen) { setHover(null); return; }
    const world = zoomedToWorld(zoom, mx, my, size.w, size.h);
    const { fish, metas } = stateRef.current;
    let bestIdx = -1;
    let bestD = Infinity;
    // Larger fish in side view → larger hit radius. Per-fish perspective scale
    // also factors in (closer fish are easier to hit, far fish need a tighter aim).
    const baseHit = zoom ? Math.min(size.w, size.h) / Math.min(zoom.w, zoom.h) * 16 : 16;
    for (let i = 0; i < fish.length; i++) {
      if (fish[i].alpha < 0.4) continue;
      const persp = 1.0 - fish[i].z * 0.7;
      const hitR = baseHit * persp;
      const dx = fish[i].x - world.x;
      const dy = fish[i].y - world.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD && d2 < hitR * hitR) { bestD = d2; bestIdx = i; }
    }
    if (bestIdx >= 0) setHover({ fish: fish[bestIdx], meta: metas[bestIdx], mx, my });
    else setHover(null);
  };
  const onMouseUp = () => {
    if (drag) {
      const z = normalizeDragRect(drag.start, drag.current);
      if (z) {
        if (zoom) {
          setZoom({
            x: zoom.x + (z.x / size.w) * zoom.w,
            y: zoom.y + (z.y / size.h) * zoom.h,
            w: (z.w / size.w) * zoom.w,
            h: (z.h / size.h) * zoom.h,
          });
        } else {
          setZoom(z);
        }
      }
      setDrag(null);
    }
  };
  const onMouseLeave = () => { setHover(null); setDrag(null); };

  return (
    <>
      <div
        ref={wrapRef}
        className={`swarm-hero ${frozen ? "canvas-frozen" : ""} ${zoom ? "canvas-zoomed" : ""}`}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
      >
        <canvas ref={canvasRef} className="swarm-hero-canvas" />
        <div className="swarm-hero-vignette" />
        <div className="side-depth-axis">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
        <FrozenBadge visible={frozen} />
        {drag ? (
          <div
            className="zoom-overlay-rect"
            style={{
              left: Math.min(drag.start.x, drag.current.x),
              top: Math.min(drag.start.y, drag.current.y),
              width: Math.abs(drag.current.x - drag.start.x),
              height: Math.abs(drag.current.y - drag.start.y),
            }}
          />
        ) : null}
        {hover ? <FishInspectTip mx={hover.mx} my={hover.my} fish={hover.fish} meta={hover.meta} viewW={size.w} viewH={size.h} kind="side" /> : null}
      </div>
      <div className="swarm-overlay-controls" style={{ marginTop: 8, minHeight: 18 }}>
        {zoom ? <ResetZoomButton visible onReset={() => setZoom(null)} /> : null}
      </div>
    </>
  );
}

/* ───────────────────────────── Tooltip ─────────────────────────────────── */

function FishInspectTip({
  mx, my, fish, meta, viewW, viewH, kind,
}: {
  mx: number; my: number;
  fish: { x: number; y: number; vx: number; vy: number };
  meta: FishMeta;
  viewW: number;
  viewH: number;
  kind: "topdown" | "side";
}) {
  const speedPx = Math.hypot(fish.vx, fish.vy);
  // px/frame × 60 fps / 6 px-per-cm ~= cm/s
  const speedCmS = (speedPx * 60) / 6;
  const movement = classifyFishMovement(speedPx, 0.6, 0);
  const healthTone = meta.health >= 90 ? "good" : meta.health >= 80 ? "warn" : "bad";
  const healthPill = (
    <StatusPill
      label={meta.health >= 90 ? "HEALTHY" : meta.health >= 80 ? "MILD" : "ATTENTION"}
      tone={healthTone as "good" | "warn" | "bad"}
    />
  );
  const place = placeTooltip(mx, my, viewW, viewH, 240, 200);
  const depthPct = kind === "side" ? (fish.y / viewH) * 100 : null;
  const depthBand = depthPct == null ? null : depthPct < 20 ? "SURFACE" : depthPct < 60 ? "MID" : "BOTTOM";
  const depthBandTone = depthBand === "SURFACE" ? "warn" : depthBand === "BOTTOM" ? "warn" : "good";
  return (
    <div className="inspect-tip" style={place}>
      <div className="inspect-tip-id">
        <span>FISH-{meta.id}</span>
        <span className="inspect-tip-confidence">{(meta.confidence * 100).toFixed(0)}% conf</span>
      </div>
      <div className="inspect-tip-pattern">{meta.pattern}</div>
      <div className="inspect-tip-pill-row">
        <StatusPill label={movement.label} tone={movement.tone} />
        {healthPill}
        {depthBand ? <StatusPill label={depthBand} tone={depthBandTone as "good" | "warn"} /> : null}
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Length</span>
        <span className="inspect-tip-val">{meta.lengthCm.toFixed(1)} cm</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Weight</span>
        <span className="inspect-tip-val">{meta.weightKg < 0.1 ? `${(meta.weightKg * 1000).toFixed(1)} g` : `${meta.weightKg.toFixed(2)} kg`}</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Health</span>
        <span className="inspect-tip-val">{meta.health.toFixed(1)}/100</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Speed</span>
        <span className="inspect-tip-val">{speedCmS.toFixed(2)} cm/s</span>
      </div>
      {depthPct != null ? (
        <div className="inspect-tip-row">
          <span className="inspect-tip-key">Depth</span>
          <span className="inspect-tip-val">{depthPct.toFixed(0)}% of column</span>
        </div>
      ) : null}
    </div>
  );
}

export function placeTooltip(mx: number, my: number, viewW: number, viewH: number, tipW: number, tipH: number): React.CSSProperties {
  const offset = 14;
  let left = mx + offset;
  let top = my + offset;
  if (left + tipW > viewW - 4) left = mx - offset - tipW;
  if (top + tipH > viewH - 4) top = my - offset - tipH;
  if (left < 4) left = 4;
  if (top < 4) top = 4;
  return { left, top };
}

/* ─────────────────────────── KPI row ───────────────────────────────────── */

function DuoKpiRow({ podId }: { podId: string }) {
  const [, force] = useState(0);
  const pod = POD_BY_ID[podId]!;
  useEffect(() => {
    const t = setInterval(() => force(x => x + 1), 500);
    return () => clearInterval(t);
  }, []);

  const cvSnap = {
    activity_index: getCurrentValue(podId, "activity_index") ?? 0.5,
    schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
    surface_gasping: getCurrentValue(podId, "surface_gasping") ?? 0.05,
    feeding_response: getCurrentValue(podId, "feeding_response") ?? 0.3,
  };
  const targetCount = pod.stage === "broodstock" ? 108 : 216;
  const params = paramsFromCV(cvSnap, 600, 340);
  params.maxSpeed *= 0.1;
  const fakeFish: Fish[] = [];
  const movement = classifyMovement(params, fakeFish);

  const meanDepthPct = 30 + cvSnap.surface_gasping * -15 + (1 - cvSnap.activity_index) * 10;
  const surfaceFraction = 12 + cvSnap.surface_gasping * 60 + cvSnap.feeding_response * 18;
  const bottomFraction = 8 + (1 - cvSnap.activity_index) * 12;
  const spreadPct = 12 + (1 - cvSnap.schooling_tightness) * 18;

  const detected = Math.round(targetCount * 0.85);

  return (
    <div className="swarm-readouts" style={{ gridTemplateColumns: "repeat(8, minmax(0, 1fr))" }}>
      <KpiTile label="Detected" value={detected} sub={`of ${targetCount} tracked`} tone="accent" />
      <KpiTile label="Mean Speed" value={(0.6 + cvSnap.activity_index * 1.8 * 0.1 * 60 / 6).toFixed(1)} unit="cm/s" sub="rolling 60 s" tone="accent" />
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
          <span className="kpi-tile-sub">{(cvSnap.schooling_tightness * 100).toFixed(0)}%</span>
        </div>
      </div>
      <KpiTile label="Mean Depth" value={`${meanDepthPct.toFixed(0)}%`} sub="of column" tone={meanDepthPct < 25 ? "warn" : "good"} />
      <div className="kpi-tile">
        <div className="kpi-tile-label">Surface fraction</div>
        <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
          <LoadBar value={surfaceFraction} tone={surfaceFraction > 35 ? "warn" : "good"} threshold={{ value: 35, label: "alert" }} />
          <span className="kpi-tile-sub">{surfaceFraction.toFixed(0)}% in top 20%</span>
        </div>
      </div>
      <KpiTile label="Bottom fraction" value={`${bottomFraction.toFixed(0)}%`} sub="in bottom 20%" tone={bottomFraction > 25 ? "warn" : "good"} />
      <KpiTile label="Depth spread (SD)" value={`${spreadPct.toFixed(0)}%`} sub="column std-dev" tone="accent" />
    </div>
  );
}

function stageBaseRGB(stage: string): [number, number, number] {
  switch (stage) {
    case "growout":   return [255, 220, 170];
    case "broodstock":return [255, 235, 200];
    case "nursery":   return [220, 240, 255];
    default:          return [220, 235, 250];
  }
}

const clamp255 = (n: number) => Math.max(0, Math.min(255, n));

/** Body color with per-fish RGB tint applied. */
function stageBodyColor(stage: string, dr = 0, dg = 0, db = 0, alpha = 0.95): string {
  const [r, g, b] = stageBaseRGB(stage);
  return `rgba(${clamp255(r + dr)}, ${clamp255(g + dg)}, ${clamp255(b + db)}, ${alpha})`;
}

/** Side-view body color with depth shading + per-fish RGB tint. */
function stageBodySideColor(stage: string, depthShade: number, dr = 0, dg = 0, db = 0, alpha = 0.95): string {
  const tint = 1 - depthShade * 0.5;
  const [r, g, b] = stageBaseRGB(stage);
  return `rgba(${clamp255(r * tint + dr)}, ${clamp255(g * tint + dg)}, ${clamp255(b * tint + db)}, ${alpha})`;
}
