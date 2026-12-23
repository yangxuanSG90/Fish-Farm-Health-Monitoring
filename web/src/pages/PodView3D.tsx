import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { PODS, POD_BY_ID, SITE_BY_ID } from "../lib/seed";
import { getCurrentValue } from "../lib/simulator";
import PodScene from "../components/pod3d/PodScene";
import type { HoveredFishInfo, FishFilters } from "../components/pod3d/FishSwarm3D";
import { EMPTY_FILTERS } from "../components/pod3d/FishSwarm3D";
import { FreezeButton } from "../components/swarm/freezeUI";
import { classifyFishMovement } from "../components/swarm/fishMeta";
import { StatusPill } from "../components/primitives/StatusPill";
import { drawFish } from "../components/swarm/fishRender";
import "../styles/pod3d.css";

function behaviourFromSignals(
  activity: number,
  schooling: number,
  gasping: number
): { label: string; tone: string } {
  if (gasping > 0.4)                          return { label: "Gasping",   tone: "bad"    };
  if (schooling > 0.7 && activity < 0.7)      return { label: "Schooling", tone: "good"   };
  if (schooling < 0.4)                        return { label: "Dispersed", tone: "warn"   };
  return                                             { label: "Foraging",  tone: "good"   };
}

const TONE_COLOR: Record<string, string> = {
  good: "var(--good)",
  warn: "var(--warn)",
  bad:  "var(--bad)",
};

// ── Pod picker ─────────────────────────────────────────────────────────────────

function PodPickerView({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <div className="data-analysis">
      <div className="da-header">
        <h1 className="da-title">3D Pod Visualization</h1>
        <p className="da-subtitle">
          Camera-based 3D fish tracking — select a pod to enter the scene
        </p>
      </div>
      <div className="da-pod-grid">
        {PODS.map(p => {
          const site = SITE_BY_ID[p.site_id];
          return (
            <button
              key={p.pod_id}
              className="da-pod-card"
              onClick={() => onSelect(p.pod_id)}
            >
              <span className="da-pod-card-id">{p.pod_id}</span>
              <span className="da-pod-card-name">{p.name}</span>
              <span className="da-pod-card-site">{site.name}</span>
              <span className="da-pod-card-site" style={{ marginTop: 2, opacity: 0.7 }}>
                {site.farm_type === "ras" ? "RAS · Glass Box" : "Sea Cage · Cylinder Net"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Scene view ─────────────────────────────────────────────────────────────────

interface CVSignals {
  activity:  number;
  schooling: number;
  gasping:   number;
}

function depthBandLabel(frac: number): string {
  if (frac < 0.20) return "SURFACE";
  if (frac < 0.60) return "MID";
  return "BOTTOM";
}
function depthBandTone(frac: number): "good" | "warn" {
  return frac < 0.20 || frac >= 0.60 ? "warn" : "good";
}

// ── Filter panel ───────────────────────────────────────────────────────────────

const FILTER_SECTIONS: Array<{
  title:   string;
  cat:     keyof FishFilters;
  options: { label: string; tone: string }[];
}> = [
  {
    title: "Movement",
    cat: "movement",
    options: [
      { label: "SCHOOLING", tone: "good" },
      { label: "CRUISING",  tone: ""     },
      { label: "FORAGING",  tone: "good" },
      { label: "DRIFTING",  tone: "warn" },
    ],
  },
  {
    title: "Health",
    cat: "health",
    options: [
      { label: "HEALTHY",   tone: "good" },
      { label: "MILD",      tone: "warn" },
      { label: "ATTENTION", tone: "bad"  },
    ],
  },
  {
    title: "Depth",
    cat: "depth",
    options: [
      { label: "SURFACE", tone: "warn" },
      { label: "MID",     tone: "good" },
      { label: "BOTTOM",  tone: "warn" },
    ],
  },
  {
    title: "Cameras",
    cat: "cameras",
    options: [
      { label: "CAM-A", tone: "cam-a" },
      { label: "CAM-B", tone: "cam-b" },
    ],
  },
];

function FilterPanel({
  filters,
  onToggle,
  onClear,
}: {
  filters:  FishFilters;
  onToggle: (cat: keyof FishFilters, val: string) => void;
  onClear:  () => void;
}) {
  const hasActive = Object.values(filters).some(arr => arr.length > 0);
  return (
    <div className="pod3d-filter-panel">
      <div className="pod3d-filter-header">
        <span className="pod3d-filter-header-label">Filter fish</span>
        {hasActive && (
          <button className="pod3d-filter-clear" onClick={onClear}>Clear</button>
        )}
      </div>
      {FILTER_SECTIONS.map(({ title, cat, options }) => (
        <div key={cat} className="pod3d-filter-section">
          <div className="pod3d-filter-section-label">{title}</div>
          <div className="pod3d-filter-chips">
            {options.map(({ label, tone }) => {
              const active = filters[cat].includes(label);
              return (
                <button
                  key={label}
                  className={`pod3d-filter-chip${active ? ` active${tone ? ` ${tone}` : ""}` : ""}`}
                  onClick={() => onToggle(cat, label)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Fish hover panel ───────────────────────────────────────────────────────────

function HoverPanel({ info, mousePos }: { info: HoveredFishInfo | null; mousePos: { x: number; y: number } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs || !info) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    // Deterministic per-fish size: map lengthCm [15, 90] → bodyR [46, 64]
    const bodyR  = Math.round(46 + Math.max(0, Math.min(1, (info.meta.lengthCm - 15) / 75)) * 18);
    const bodyR2 = Math.round(bodyR * 0.277);
    // 8 distinct tail-beat poses spread across a full cycle, keyed to fish id
    const phaseOffset = (info.index % 8) * (Math.PI / 4);
    // Speed drives fin angle (0 = drooped, 1 = extended)
    const speed = Math.min(1, info.speed * 8);
    // Center the fish span in the canvas regardless of bodyR
    // fish extends bodyR*1.85 left (tail) and bodyR*1.22 right (snout)
    const originX = Math.round(110 + bodyR * 0.315);
    const originY = Math.round(cvs.height * 0.52);

    ctx.clearRect(0, 0, cvs.width, cvs.height);
    ctx.save();
    ctx.translate(originX, originY);
    drawFish(ctx, {
      view: "side",
      bodyR,
      bodyR2,
      baseR: info.colorR,
      baseG: info.colorG,
      baseB: info.colorB,
      speed,
      phaseOffset,
      timeMs: 0,
    });
    ctx.restore();
  }, [info]);

  if (!info) return null;

  const { meta, speed, depthFrac, inA, inB, corkscrewScore, isSick } = info;
  const speedCmS   = speed * 60 / 6;
  const movement   = classifyFishMovement(speed, 0.6, 0);
  const healthTone  = meta.health >= 90 ? "good" : meta.health >= 80 ? "warn" : "bad";
  const healthLabel = meta.health >= 90 ? "HEALTHY" : meta.health >= 80 ? "MILD" : "ATTENTION";
  const band = depthBandLabel(depthFrac);

  return (
    <div
      className="inspect-tip"
      style={{ left: mousePos.x + 16, top: mousePos.y - 10 }}
    >
      <canvas ref={canvasRef} width={220} height={90} className="pod3d-fish-preview" />
      {isSick && (
        <div style={{
          background: "rgba(220,40,20,0.12)", border: "1px solid rgba(220,60,30,0.45)",
          borderRadius: "var(--r-sm)", padding: "5px 8px", marginBottom: 6,
          fontFamily: "var(--mono)", fontSize: "0.60rem", color: "#ff6b55",
          display: "flex", flexDirection: "column", gap: 2,
          whiteSpace: "normal",
        }}>
          <span style={{ fontWeight: 700, letterSpacing: "0.08em" }}>⚠ CORKSCREW SWIMMER</span>
          <span style={{ color: "var(--muted)" }}>
            Spiral confidence: {(corkscrewScore * 100).toFixed(0)}%
            {corkscrewScore >= 0.65 ? " · CONFIRMED" : " · building…"}
          </span>
          <span style={{ color: "var(--muted)", fontSize: "0.56rem" }}>
            Neurological indicator — possible viral infection (nodavirus / VER)
          </span>
        </div>
      )}
      <div className="inspect-tip-id">
        <span>FISH-{meta.id}</span>
        <span className="inspect-tip-confidence">
          {(meta.confidence * 100).toFixed(0)}% conf
        </span>
      </div>
      <div className="inspect-tip-pattern">{meta.pattern}</div>
      <div className="inspect-tip-pill-row">
        <StatusPill label={movement.label} tone={movement.tone} />
        <StatusPill label={healthLabel} tone={healthTone as "good" | "warn" | "bad"} />
        <StatusPill label={band} tone={depthBandTone(depthFrac)} />
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Length</span>
        <span className="inspect-tip-val">{meta.lengthCm.toFixed(1)} cm</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Weight</span>
        <span className="inspect-tip-val">
          {meta.weightKg < 0.1
            ? `${(meta.weightKg * 1000).toFixed(1)} g`
            : `${meta.weightKg.toFixed(2)} kg`}
        </span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Health</span>
        <span className="inspect-tip-val">{meta.health.toFixed(1)}/100</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Speed</span>
        <span className="inspect-tip-val">{speedCmS.toFixed(2)} cm/s</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Depth</span>
        <span className="inspect-tip-val">{(depthFrac * 100).toFixed(0)}% of column</span>
      </div>
      <div className="inspect-tip-row">
        <span className="inspect-tip-key">Cameras</span>
        <span style={{ display: "flex", gap: 8, fontFamily: "var(--mono)", fontSize: "0.68rem", fontWeight: 700 }}>
          <span style={{ color: inA ? "#52c7f7" : "var(--muted)", opacity: inA ? 1 : 0.35 }}>CAM-A</span>
          <span style={{ color: inB ? "#3bd59d" : "var(--muted)", opacity: inB ? 1 : 0.35 }}>CAM-B</span>
        </span>
      </div>
    </div>
  );
}

function SceneView({ podId }: { podId: string }) {
  const pod  = POD_BY_ID[podId];
  const site = SITE_BY_ID[pod.site_id];

  const [showCamA, setShowCamA] = useState(true);
  const [showCamB, setShowCamB] = useState(true);
  const [showDetections, setShowDetections] = useState(true);
  const [showDensity,    setShowDensity]    = useState(true);
  const [frozen,         setFrozen]         = useState(false);
  const [filters,        setFilters]        = useState<FishFilters>(EMPTY_FILTERS);
  const [hoveredFish,    setHoveredFish]    = useState<HoveredFishInfo | null>(null);
  const [mousePos,       setMousePos]       = useState({ x: 0, y: 0 });
  const [corkscrewCount, setCorkscrewCount] = useState(0);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const controlsRef   = useRef<OrbitControlsImpl>(null);

  const toggleFilter = useCallback((cat: keyof FishFilters, val: string) => {
    setFilters(prev => {
      const cur = prev[cat];
      return { ...prev, [cat]: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] };
    });
  }, []);

  const clearFilters = useCallback(() => setFilters(EMPTY_FILTERS), []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = canvasWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  const handleMouseLeave = useCallback(() => setHoveredFish(null), []);

  const [signals, setSignals] = useState<CVSignals>(() => ({
    activity:  getCurrentValue(podId, "activity_index")      ?? 0.5,
    schooling: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
    gasping:   getCurrentValue(podId, "surface_gasping")     ?? 0.05,
  }));

  useEffect(() => {
    const t = setInterval(() => {
      setSignals({
        activity:  getCurrentValue(podId, "activity_index")      ?? 0.5,
        schooling: getCurrentValue(podId, "schooling_tightness") ?? 0.6,
        gasping:   getCurrentValue(podId, "surface_gasping")     ?? 0.05,
      });
    }, 2000);
    return () => clearInterval(t);
  }, [podId]);

  const behaviour = behaviourFromSignals(signals.activity, signals.schooling, signals.gasping);

  return (
    <div className="pod3d-page">
      {/* 3D canvas */}
      <div
        ref={canvasWrapRef}
        className="pod3d-canvas-wrap"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <PodScene
          podId={podId}
          farmType={site.farm_type}
          volumeM3={pod.volume_m3}
          showCamA={showCamA}
          showCamB={showCamB}
          showDetections={showDetections}
          showDensity={showDensity}
          frozen={frozen}
          filters={filters}
          onHover={setHoveredFish}
          onCorkscrewCount={setCorkscrewCount}
          controlsRef={controlsRef}
        />
        {/* Left column: HUD badges stacked above filter panel */}
        <div className="pod3d-left-col">
          <div className="pod3d-hud">
            <div className="pod3d-hud-badge">
              <span className="pod3d-hud-dot" style={{ color: "var(--accent)" }} />
              {pod.current_count.toLocaleString()} fish
            </div>
            <div
              className="pod3d-hud-badge"
              style={{ color: TONE_COLOR[behaviour.tone] }}
            >
              <span
                className="pod3d-hud-dot"
                style={{ color: TONE_COLOR[behaviour.tone] }}
              />
              {behaviour.label}
            </div>
            {corkscrewCount > 0 && (
              <div className="pod3d-hud-badge" style={{
                color: "#ff6b55",
                borderColor: "rgba(220,60,30,0.45)",
                background: "rgba(220,40,20,0.14)",
                animation: "pod3d-pulse 2s ease-in-out infinite",
              }}>
                <span className="pod3d-hud-dot" style={{ color: "#ff6b55" }} />
                {corkscrewCount} corkscrew swimmer{corkscrewCount > 1 ? "s" : ""} · viral neurological indicator
              </div>
            )}
          </div>
          <FilterPanel filters={filters} onToggle={toggleFilter} onClear={clearFilters} />
        </div>

        {/* Fish hover panel — follows cursor */}
        <HoverPanel info={hoveredFish} mousePos={mousePos} />
      </div>

      {/* Bottom bar */}
      <div className="pod3d-bar">
        <Link to="/viz" className="da-back">← All Pods</Link>
        <div className="pod3d-bar-sep" />
        <Link to={`/pod/${podId}`} className="drilldown-analyze-btn">Pod ↗</Link>
        <Link to={`/analyze/${podId}`} className="drilldown-analyze-btn">Analyze ↗</Link>
        <div className="pod3d-bar-sep" />
        <span className="pod3d-bar-pod">{pod.name}</span>
        <span className="pod3d-bar-label">· {site.name}</span>
        <div className="pod3d-bar-sep" />

        {/* Live CV signal chips */}
        <div className="pod3d-signal-chip">
          <span className="pod3d-signal-chip-label">Activity</span>
          <span className="pod3d-signal-chip-value">{signals.activity.toFixed(2)}</span>
        </div>
        <div className="pod3d-signal-chip">
          <span className="pod3d-signal-chip-label">Schooling</span>
          <span className="pod3d-signal-chip-value">{signals.schooling.toFixed(2)}</span>
        </div>
        <div className="pod3d-signal-chip">
          <span className="pod3d-signal-chip-label">Gasping</span>
          <span className="pod3d-signal-chip-value">{signals.gasping.toFixed(2)}</span>
        </div>

        <div className="pod3d-bar-sep" />

        {/* Camera toggles */}
        <button
          className={`pod3d-cam-btn${showCamA ? " active" : ""}`}
          onClick={() => setShowCamA(v => !v)}
        >
          CAM-A
        </button>
        <button
          className={`pod3d-cam-btn${showCamB ? " active" : ""}`}
          onClick={() => setShowCamB(v => !v)}
        >
          CAM-B
        </button>

        <div className="pod3d-bar-sep" />

        {/* Detection & density toggles */}
        <button
          className={`pod3d-cam-btn${showDetections ? " active" : ""}`}
          onClick={() => setShowDetections(v => !v)}
        >
          Detect
        </button>
        <button
          className={`pod3d-cam-btn${showDensity ? " active" : ""}`}
          onClick={() => setShowDensity(v => !v)}
        >
          Density
        </button>

        {/* Freeze / resume animation */}
        <FreezeButton frozen={frozen} onToggle={() => setFrozen(v => !v)} />

        {/* Reset camera */}
        <button
          className="pod3d-reset-btn"
          onClick={() => controlsRef.current?.reset()}
        >
          Reset View
        </button>
      </div>
    </div>
  );
}

// ── Page root ──────────────────────────────────────────────────────────────────

export default function PodView3D() {
  const { pod_id } = useParams<{ pod_id?: string }>();
  const navigate = useNavigate();

  if (!pod_id || !POD_BY_ID[pod_id]) {
    return <PodPickerView onSelect={id => navigate(`/viz/${id}`)} />;
  }

  return <SceneView podId={pod_id} />;
}
