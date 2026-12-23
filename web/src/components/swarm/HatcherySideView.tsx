import { useEffect, useRef, useState } from "react";
import { POD_BY_ID } from "../../lib/seed";
import {
  computeBatch,
  meanDiameterUm,
  fmtHatchEta,
  EGG_JITTER,
  EGG_DAMPING,
  LARVA_BURST_SPEED_BASE,
  LARVA_BURST_SPEED_VAR,
  LARVA_BURST_COOLDOWN_BASE_MS,
  LARVA_BURST_COOLDOWN_VAR_MS,
  LARVA_DAMPING,
} from "./eggDish";
import { subscribe } from "./swarmFps";
import { applyZoomTransform, FrozenBadge, normalizeDragRect, ResetZoomButton, zoomedToWorld, type ZoomRect } from "./freezeUI";
import { placeTooltip } from "./CameraDuo";
import { StatusPill } from "../primitives/StatusPill";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  viable: boolean;
  // for eggs: oil droplet visible
  oil: boolean;
  // settled state
  settled: boolean;
  seed: number;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

interface Particle2 {
  x: number;
  y: number;
  vx: number;
  vy: number;
  viable: boolean;
  oil: boolean;
  settled: boolean;
  seed: number;
}

export function HatcherySideView({ podId, frozen = false }: { podId: string; frozen?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 600, h: 340 });
  const [zoom, setZoom] = useState<ZoomRect | null>(null);
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [hover, setHover] = useState<{ p: Particle; mx: number; my: number } | null>(null);
  useEffect(() => {
    if (!frozen) { setZoom(null); setHover(null); setDrag(null); }
  }, [frozen]);

  const pod = POD_BY_ID[podId];
  const podHash = hashStr(podId);
  const [batch, setBatch] = useState(() => computeBatch(pod?.stocking_date ?? new Date().toISOString(), new Date(), podHash));
  useEffect(() => {
    const t = setInterval(() => setBatch(computeBatch(pod!.stocking_date, new Date(), podHash)), 20_000);
    return () => clearInterval(t);
  }, [pod?.stocking_date, podHash]);

  // 3× the previous density to match the camera-canvas-wide bump.
  const targetCount = batch.subject === "eggs" ? 390 : 240;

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

  const stateRef = useRef<{ particles: Particle[] }>({ particles: [] });
  useEffect(() => {
    let s = podHash + targetCount;
    const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    const arr: Particle[] = [];
    for (let i = 0; i < targetCount; i++) {
      const viable = r() < 0.94;
      arr.push({
        x: r() * size.w,
        y: viable ? r() * size.h * 0.55 + size.h * 0.05 : size.h - 8 - r() * 40,
        vx: 0,
        vy: 0,
        viable,
        oil: r() < 0.92,
        settled: !viable,
        seed: Math.floor(r() * 1e6),
      });
    }
    stateRef.current.particles = arr;
  }, [targetCount, size.w, size.h, podHash]);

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

    const subject = batch.subject;
    const showEye = batch.stage.showsEyeSpot;

    const unsub = subscribe(() => {
      const particles = stateRef.current.particles;
      // gentle drift for floating eggs/larvae (only when not frozen)
      if (frozen) {
        // skip physics updates; still render below
      } else
      for (const p of particles) {
        if (p.settled) continue;
        if (subject === "eggs") {
          // Same jitter constants as the top-down view; no directional bias —
          // viable eggs hover where they were spawned (already at settled depths).
          p.vx += (Math.random() - 0.5) * EGG_JITTER;
          p.vy += (Math.random() - 0.5) * EGG_JITTER;
          p.vx *= EGG_DAMPING; p.vy *= EGG_DAMPING;
        } else {
          // larvae: continuous gentle Brownian wander. The previous burst-glide
          // model spent ~99% of frames damping with vx=vy→0; any slight
          // accumulated wall-reflection asymmetry let them creep into a corner.
          p.vx += (Math.random() - 0.5) * 0.06;
          p.vy += (Math.random() - 0.5) * 0.03; // less vertical (keep them in column)
          p.vx *= 0.94; p.vy *= 0.94;
          // Mild center-keeping pull so they don't drift toward a wall and stay there.
          const cx = size.w * 0.5;
          const halfW = size.w * 0.5 || 1;
          const dx = cx - p.x;
          const t = Math.min(1, Math.abs(dx) / halfW);
          p.vx += Math.sign(dx) * t * t * 0.05;
        }
        p.x += p.vx; p.y += p.vy;
        // contain laterally, keep viable in upper portion (symmetric reflection)
        if (p.x < 6)               { p.x = 6;             p.vx =  Math.abs(p.vx) * 0.4; }
        if (p.x > size.w - 6)      { p.x = size.w - 6;    p.vx = -Math.abs(p.vx) * 0.4; }
        const ceiling = 6;
        const floatBound = size.h * 0.65;
        if (p.y < ceiling)         { p.y = ceiling;       p.vy =  Math.abs(p.vy) * 0.4; }
        if (p.y > floatBound)      { p.y = floatBound - 1; p.vy = -Math.abs(p.vy) * 0.4; }
      }

      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save();
      applyZoomTransform(ctx, zoom, size.w, size.h);

      // background: vertical gradient
      const bg = ctx.createLinearGradient(0, 0, 0, size.h);
      bg.addColorStop(0, "rgba(82, 199, 247, 0.18)");
      bg.addColorStop(0.5, "rgba(15, 28, 40, 0.85)");
      bg.addColorStop(1, "rgba(2, 6, 12, 1)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size.w, size.h);

      // surface ripple
      ctx.save();
      ctx.strokeStyle = "rgba(180, 220, 240, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const t = performance.now() / 600;
      for (let x = 0; x <= size.w; x += 4) {
        const y = 3 + Math.sin((x + t * 10) * 0.07) * 1.2;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // settled-zone hint at bottom
      ctx.save();
      ctx.fillStyle = "rgba(255, 107, 111, 0.04)";
      ctx.fillRect(0, size.h - 50, size.w, 50);
      ctx.strokeStyle = "rgba(255, 107, 111, 0.18)";
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(0, size.h - 50);
      ctx.lineTo(size.w, size.h - 50);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255, 107, 111, 0.6)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("SINKERS", 8, size.h - 38);
      ctx.restore();

      const r = subject === "eggs" ? 5.5 : 4;
      for (const p of particles) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (subject === "eggs") {
          ctx.fillStyle = p.viable ? "rgba(255, 240, 200, 0.10)" : "rgba(120, 120, 120, 0.18)";
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = p.viable ? "rgba(255, 230, 180, 0.55)" : "rgba(255, 107, 111, 0.5)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
          if (p.viable && p.oil) {
            ctx.fillStyle = "rgba(255, 245, 210, 0.85)";
            ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.3, r * 0.18, 0, Math.PI * 2); ctx.fill();
          }
          if (showEye && p.viable) {
            ctx.fillStyle = "rgba(20, 26, 36, 0.92)";
            ctx.beginPath(); ctx.arc(-r * 0.15, r * 0.10, r * 0.16, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          // larvae
          const angle = Math.atan2(p.vy, p.vx);
          ctx.rotate(angle);
          const len = 12;
          ctx.fillStyle = p.viable ? "rgba(220, 235, 250, 0.55)" : "rgba(160, 160, 160, 0.4)";
          ctx.beginPath(); ctx.ellipse(0, 0, len / 2, len / 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = p.viable ? "rgba(255, 235, 180, 0.7)" : "rgba(180, 160, 140, 0.4)";
          ctx.beginPath(); ctx.arc(len * 0.25, 0, len * 0.20, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(220, 235, 250, 0.4)";
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(-len, 0); ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore(); // close zoom transform
    });
    return unsub;
  }, [size.w, size.h, batch.subject, batch.stage.showsEyeSpot, frozen, zoom]);

  const onMouseDown = (e: React.MouseEvent) => {
    if (!frozen) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setDrag({ start: { x, y }, current: { x, y } });
  };
  const onMouseMove = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (drag) { setDrag({ start: drag.start, current: { x: mx, y: my } }); setHover(null); return; }
    if (!frozen) { setHover(null); return; }
    const world = zoomedToWorld(zoom, mx, my, size.w, size.h);
    let bestIdx = -1;
    let bestD = Infinity;
    const hitR = zoom ? Math.min(size.w, size.h) / Math.min(zoom.w, zoom.h) * 8 : 8;
    const particles = stateRef.current.particles;
    for (let i = 0; i < particles.length; i++) {
      const dx = particles[i].x - world.x;
      const dy = particles[i].y - world.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD && d2 < hitR * hitR) { bestD = d2; bestIdx = i; }
    }
    if (bestIdx >= 0) setHover({ p: particles[bestIdx], mx, my });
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

  if (!pod) return null;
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
          <div className="zoom-overlay-rect" style={{
            left: Math.min(drag.start.x, drag.current.x),
            top: Math.min(drag.start.y, drag.current.y),
            width: Math.abs(drag.current.x - drag.start.x),
            height: Math.abs(drag.current.y - drag.start.y),
          }} />
        ) : null}
        {hover ? <HatcheryInspectTip mx={hover.mx} my={hover.my} p={hover.p} viewW={size.w} viewH={size.h} batch={batch} /> : null}
      </div>
      {zoom ? (
        <div className="swarm-overlay-controls" style={{ marginTop: 8 }}>
          <ResetZoomButton visible onReset={() => setZoom(null)} />
        </div>
      ) : null}
    </>
  );
}

function HatcheryInspectTip({ mx, my, p, viewW, viewH, batch }: {
  mx: number; my: number; p: Particle; viewW: number; viewH: number;
  batch: ReturnType<typeof computeBatch>;
}) {
  const place = placeTooltip(mx, my, viewW, viewH, 240, 200);
  const dia = meanDiameterUm(batch.subject);
  const eggDia = dia.mean + ((p.seed % 1000) / 1000 - 0.5) * dia.std * 2;
  return (
    <div className="inspect-tip" style={place}>
      <div className="inspect-tip-id">
        <span>{batch.subject === "eggs" ? "EGG" : "LARVA"}-{p.seed.toString(16).slice(0, 5).toUpperCase()}</span>
      </div>
      <div className="inspect-tip-pill-row">
        <StatusPill label={batch.stage.label} tone={batch.subject === "eggs" ? "accent" : "good"} />
        <StatusPill label={p.viable ? "VIABLE — FLOATING" : "DEAD — SUNK"} tone={p.viable ? "good" : "bad"} />
        {p.oil ? <StatusPill label="OIL DROPLET" tone="accent" /> : null}
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Diameter</span>
        <span className="inspect-tip-val">{eggDia.toFixed(0)} µm</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Stage</span>
        <span className="inspect-tip-val">{batch.stage.label}</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Depth</span>
        <span className="inspect-tip-val">{((p.y / viewH) * 100).toFixed(0)}% of column</span>
      </div>
      {batch.subject === "eggs" ? (
        <div className="inspect-tip-row">
          <span className="inspect-tip-key">Hatch ETA</span>
          <span className="inspect-tip-val">{fmtHatchEta(batch.stage.hatchEtaHours)}</span>
        </div>
      ) : null}
    </div>
  );
}
