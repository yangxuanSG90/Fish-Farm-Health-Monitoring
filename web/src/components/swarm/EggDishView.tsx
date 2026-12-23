import { useEffect, useMemo, useRef, useState } from "react";
import { POD_BY_ID } from "../../lib/seed";
import {
  computeBatch,
  fmtHatchEta,
  meanDiameterUm,
  spawnEggs,
  stepEggs,
  type EggParticle,
} from "./eggDish";
import { subscribe } from "./swarmFps";
import { KpiTile } from "../primitives/KpiTile";
import { LoadBar } from "../primitives/LoadBar";
import { StatusPill } from "../primitives/StatusPill";
import { applyZoomTransform, FrozenBadge, normalizeDragRect, ResetZoomButton, zoomedToWorld, type ZoomRect } from "./freezeUI";
import { placeTooltip } from "./CameraDuo";

interface Props {
  podId: string;
  variant?: "hero" | "preview";
  frozen?: boolean;
  hideReadouts?: boolean;
  /** When provided, controls the Detection overlay externally (parent owns state). */
  overlayBoxes?: boolean;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export function EggDishView({ podId, variant = "hero", frozen = false, hideReadouts = false, overlayBoxes: overlayBoxesProp }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 600, h: 340 });
  const [, setTick] = useState(0);
  const [overlayBoxesLocal, setOverlayBoxesLocal] = useState(true);
  const overlayBoxes = overlayBoxesProp ?? overlayBoxesLocal;
  const setOverlayBoxes = setOverlayBoxesLocal;
  const externallyControlled = overlayBoxesProp !== undefined;
  const [zoom, setZoom] = useState<ZoomRect | null>(null);
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [hover, setHover] = useState<{ p: EggParticle; mx: number; my: number } | null>(null);

  useEffect(() => {
    if (!frozen) { setZoom(null); setHover(null); setDrag(null); }
  }, [frozen]);

  const pod = POD_BY_ID[podId];
  const podHash = hashStr(podId);
  const [batch, setBatch] = useState(() => computeBatch(pod?.stocking_date ?? new Date().toISOString(), new Date(), podHash));

  // Re-evaluate batch every 20s so eye-spot/hatching transitions are visible during demo
  useEffect(() => {
    const t = setInterval(() => {
      setBatch(computeBatch(pod.stocking_date, new Date(), podHash));
    }, 20_000);
    return () => clearInterval(t);
  }, [pod?.stocking_date, podHash]);

  const subject = batch.subject;
  // 3× the previous density.
  const targetCount = useMemo(() => {
    if (variant === "preview") return subject === "eggs" ? 210 : 120;
    return subject === "eggs" ? 420 : 270;
  }, [variant, subject]);

  // ResizeObserver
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

  const stateRef = useRef<{ particles: EggParticle[] }>({ particles: [] });
  useEffect(() => {
    stateRef.current.particles = spawnEggs(targetCount, size.w, size.h, podHash + targetCount, subject);
  }, [targetCount, size.w, size.h, podHash, subject]);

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
    const stride = variant === "preview" ? 4 : 2;

    const unsub = subscribe((dtMs) => {
      frame++;
      if (frame % stride !== 0) return;

      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save();
      applyZoomTransform(ctx, zoom, size.w, size.h);

      // dish bowl gradient
      const cx = size.w * 0.5;
      const cy = size.h * 0.5;
      const radius = Math.min(size.w, size.h) * 0.6;
      const bg = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
      bg.addColorStop(0, "rgba(20, 36, 50, 0.9)");
      bg.addColorStop(0.7, "rgba(8, 18, 28, 0.95)");
      bg.addColorStop(1, "rgba(2, 6, 12, 1)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size.w, size.h);

      // dish edge ring
      ctx.save();
      ctx.strokeStyle = "rgba(82, 199, 247, 0.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 0.95, radius * 0.85, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const particles = stateRef.current.particles;
      if (!frozen) stepEggs(particles, subject, size.w, size.h, dtMs * stride);

      const eggR = variant === "hero" ? 6.5 : 4.5;
      const showEye = batch.stage.showsEyeSpot;

      if (subject === "eggs") {
        for (const p of particles) {
          // outer rim (membrane)
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.fillStyle = "rgba(255, 240, 200, 0.10)";
          ctx.beginPath();
          ctx.arc(0, 0, eggR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = p.viable ? "rgba(255, 230, 180, 0.55)" : "rgba(160, 160, 160, 0.25)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, eggR, 0, Math.PI * 2);
          ctx.stroke();
          // oil droplet — small bright dot
          if (p.oilDroplet) {
            ctx.fillStyle = "rgba(255, 245, 210, 0.85)";
            ctx.beginPath();
            ctx.arc(eggR * 0.3, -eggR * 0.3, eggR * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }
          // eye-spot (developing embryo eye, only at eye_spot or hatching stage)
          if (showEye && p.viable) {
            ctx.fillStyle = "rgba(20, 26, 36, 0.92)";
            ctx.beginPath();
            ctx.arc(-eggR * 0.15, eggR * 0.10, eggR * 0.16, 0, Math.PI * 2);
            ctx.fill();
          }
          // dead/non-viable → faint cross
          if (!p.viable) {
            ctx.strokeStyle = "rgba(255, 107, 111, 0.4)";
            ctx.beginPath();
            ctx.moveTo(-eggR * 0.4, -eggR * 0.4);
            ctx.lineTo(eggR * 0.4, eggR * 0.4);
            ctx.moveTo(eggR * 0.4, -eggR * 0.4);
            ctx.lineTo(-eggR * 0.4, eggR * 0.4);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        // larvae: tiny elongated translucent shapes with a yolk-sac bulge near the head
        for (const p of particles) {
          const angle = Math.atan2(p.vy, p.vx);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);
          // body — slim translucent
          const bodyLen = variant === "hero" ? 14 : 9;
          ctx.fillStyle = "rgba(220, 235, 250, 0.55)";
          ctx.beginPath();
          ctx.ellipse(0, 0, bodyLen / 2, bodyLen / 6, 0, 0, Math.PI * 2);
          ctx.fill();
          // yolk-sac bulge — head-side
          ctx.fillStyle = "rgba(255, 235, 180, 0.7)";
          ctx.beginPath();
          ctx.arc(bodyLen * 0.25, 0, bodyLen * 0.20, 0, Math.PI * 2);
          ctx.fill();
          // tail
          ctx.strokeStyle = "rgba(220, 235, 250, 0.4)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-bodyLen / 2, 0);
          ctx.lineTo(-bodyLen, 0);
          ctx.stroke();
          // eye spot
          if (p.viable) {
            ctx.fillStyle = "rgba(20, 26, 36, 0.9)";
            ctx.beginPath();
            ctx.arc(bodyLen * 0.4, -bodyLen * 0.05, 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      ctx.restore();

      // microscope-style detection markers (hero only)
      if (overlayBoxes && variant === "hero") {
        ctx.save();
        applyZoomTransform(ctx, zoom, size.w, size.h);
        ctx.save();
        ctx.font = "9px ui-monospace, Menlo, monospace";
        ctx.lineWidth = 0.8;
        for (let i = 0; i < particles.length; i++) {
          if ((i * 137) % 100 > 60) continue; // ~60% labelled
          const p = particles[i];
          ctx.strokeStyle = p.viable ? "rgba(82, 199, 247, 0.5)" : "rgba(255, 107, 111, 0.6)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, eggR * 1.6, 0, Math.PI * 2);
          ctx.stroke();
          if (i % 9 === 0) {
            ctx.fillStyle = p.viable ? "rgba(82, 199, 247, 0.85)" : "rgba(255, 107, 111, 0.85)";
            ctx.fillText(p.viable ? batch.stage.key.toUpperCase().slice(0, 5) : "DEAD", p.x + eggR * 1.8, p.y - eggR * 1.0);
          }
        }
        ctx.restore();
      }

      setTick(t => (t + 1) % 1000);
    });
    return unsub;
  }, [targetCount, size.w, size.h, variant, overlayBoxes, subject, batch.stage.showsEyeSpot, batch.stage.key, zoom, frozen]);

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
    if (drag) {
      setDrag({ start: drag.start, current: { x: mx, y: my } });
      setHover(null);
      return;
    }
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

  // KPIs
  const total = stateRef.current.particles.length;
  const viableCount = stateRef.current.particles.filter(p => p.viable).length;
  const viablePct = total ? (viableCount / total) * 100 : 0;
  const oilDropletPct = total
    ? (stateRef.current.particles.filter(p => p.oilDroplet).length / total) * 100
    : 0;
  const dia = meanDiameterUm(subject);
  const stageTone =
    batch.stage.key === "hatching" ? "warn" :
    batch.stage.key === "eye_spot" ? "accent" :
    batch.stage.key === "yolk_sac" ? "good" :
    batch.stage.key === "post_larval" ? "good" :
    "accent";

  if (variant === "preview") {
    return (
      <div ref={wrapRef} style={{ position: "absolute", inset: 0 }}>
        <canvas ref={canvasRef} className="swarm-hero-canvas" />
      </div>
    );
  }

  return (
    <div>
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
        {hover ? <EggInspectTip mx={hover.mx} my={hover.my} p={hover.p} viewW={size.w} viewH={size.h} batch={batch} /> : null}
      </div>
      <div className="swarm-overlay-controls" style={{ marginTop: 8, minHeight: 18 }}>
        {!externallyControlled ? (
          <label className="swarm-checkbox">
            <input type="checkbox" checked={overlayBoxes} onChange={e => setOverlayBoxes(e.target.checked)} />
            Detection
          </label>
        ) : null}
        {zoom ? <ResetZoomButton visible onReset={() => setZoom(null)} /> : null}
      </div>
      {!hideReadouts ? (
        <div className="swarm-readouts">
          <KpiTile label="Detected" value={total} sub={`${(pod.current_count).toLocaleString()} stocked`} tone="accent" />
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
      ) : null}
    </div>
  );
}

function EggInspectTip({ mx, my, p, viewW, viewH, batch }: {
  mx: number;
  my: number;
  p: EggParticle;
  viewW: number;
  viewH: number;
  batch: ReturnType<typeof computeBatch>;
}) {
  const place = placeTooltip(mx, my, viewW, viewH, 240, 200);
  const dia = meanDiameterUm(batch.subject);
  // synthesize per-egg dia using the seed
  const eggDia = dia.mean + ((p.seed % 1000) / 1000 - 0.5) * dia.std * 2;
  return (
    <div className="inspect-tip" style={place}>
      <div className="inspect-tip-id">
        <span>{batch.subject === "eggs" ? "EGG" : "LARVA"}-{p.seed.toString(16).slice(0, 5).toUpperCase()}</span>
      </div>
      <div className="inspect-tip-pill-row">
        <StatusPill label={batch.stage.label} tone={batch.subject === "eggs" ? "accent" : "good"} />
        <StatusPill
          label={p.viable ? "VIABLE" : "DEAD"}
          tone={p.viable ? "good" : "bad"}
        />
        {p.oilDroplet ? <StatusPill label="OIL DROPLET" tone="accent" /> : <StatusPill label="NO OIL DROPLET" tone="warn" />}
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Diameter</span>
        <span className="inspect-tip-val">{eggDia.toFixed(0)} µm</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Stage</span>
        <span className="inspect-tip-val">{batch.stage.label}</span>
      </div>
      {batch.subject === "eggs" ? (
        <div className="inspect-tip-row">
          <span className="inspect-tip-key">Hatch ETA</span>
          <span className="inspect-tip-val">{fmtHatchEta(batch.stage.hatchEtaHours)}</span>
        </div>
      ) : (
        <div className="inspect-tip-row">
          <span className="inspect-tip-key">Age</span>
          <span className="inspect-tip-val">{batch.ageDays.toFixed(1)} d post-hatch</span>
        </div>
      )}
    </div>
  );
}
