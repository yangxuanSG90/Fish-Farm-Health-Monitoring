import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PODS, POD_BY_ID, SITE_BY_ID } from "../lib/seed";
import { applicableSignals, lookupBaseline } from "../lib/baselines";
import { SIGNAL_BY_ID, type Stage, type FarmType } from "../lib/types";
import { getSeries, getCurrentValue } from "../lib/simulator";
import { MultiAxisChart, type ChartOverlays } from "../components/analysis/MultiAxisChart";

type RangeKey = "1H" | "6H" | "24H" | "7D";

const RANGES: { label: RangeKey; ms: number; res: "1m" | "5m" | "1h" }[] = [
  { label: "1H",  ms:   3_600_000, res: "1m" },
  { label: "6H",  ms:  21_600_000, res: "5m" },
  { label: "24H", ms:  86_400_000, res: "5m" },
  { label: "7D",  ms: 604_800_000, res: "1h" },
];

export const SERIES_COLORS = ["#52c7f7", "#e5b65a", "#3bd59d", "#ff7864", "#b482ff"];
const MAX_SIGNALS = 5;

const SIGNAL_SHORT: Record<string, string> = {
  do: "DO", temp: "Temp", ph: "pH", salinity: "Sal",
  ammonia: "NH₃", nitrite: "NO₂", orp: "ORP", turbidity: "Turb",
  activity_index: "Activity", schooling_tightness: "Schooling",
  surface_gasping: "Gasping", feeding_response: "Feeding",
  body_length_p50: "Length", tide_height: "Tide", cloud_cover: "Cloud",
};

interface ChartPanel {
  id: string;
  selectedSignals: string[];
  normalized: boolean;
}

let panelSeq = 0;
function newPanel(signals: string[] = []): ChartPanel {
  return { id: `panel-${++panelSeq}`, selectedSignals: signals, normalized: false };
}

function fmtValue(v: number | undefined, unit: string): string {
  if (v == null) return "—";
  if (unit === "0-1") return v.toFixed(2);
  return v < 10 ? v.toFixed(2) : v.toFixed(1);
}

// ── Per-panel chart component ──────────────────────────────────────────────────
interface PanelChartProps {
  panel: ChartPanel;
  podId: string;
  stage: Stage;
  farm: FarmType;
  rangeMs: number;
  res: "1m" | "5m" | "1h";
  overlays: ChartOverlays;
  availableSignals: string[];
  index: number;
  canRemove: boolean;
  onToggleSignal: (sigId: string) => void;
  onToggleNorm: () => void;
  onRemove: () => void;
}

function PanelChart({
  panel, podId, stage, farm, rangeMs, res, overlays,
  availableSignals, index, canRemove,
  onToggleSignal, onToggleNorm, onRemove,
}: PanelChartProps) {
  const chartSeries = useMemo(() => {
    const now = Date.now();
    return panel.selectedSignals.map((sigId, i) => {
      const def = SIGNAL_BY_ID[sigId];
      return {
        signalId: sigId,
        label: def?.name ?? sigId,
        unit: def?.unit ?? "",
        color: SERIES_COLORS[i],
        data: getSeries(podId, sigId, now - rangeMs, now, res),
        baseline: lookupBaseline(stage, farm, sigId),
        current: getCurrentValue(podId, sigId),
      };
    });
  }, [podId, panel.selectedSignals.join(","), rangeMs, res]);

  return (
    <div className="da-panel">
      <div className="da-panel-bar">
        <span className="da-panel-index">Chart {index + 1}</span>

        <div className="da-chip-strip" style={{ flex: 1, marginBottom: 0 }}>
          <span className="da-chip-strip-label">
            Overlay ({panel.selectedSignals.length}/{MAX_SIGNALS})
          </span>
          <div className="da-chip-list">
            {availableSignals.map(sigId => {
              const idx = panel.selectedSignals.indexOf(sigId);
              const active   = idx >= 0;
              const disabled = !active && panel.selectedSignals.length >= MAX_SIGNALS;
              return (
                <button
                  key={sigId}
                  disabled={disabled}
                  className={`da-chip${active ? " active" : ""}${disabled ? " disabled" : ""}`}
                  style={active ? { borderColor: SERIES_COLORS[idx], color: SERIES_COLORS[idx] } : {}}
                  onClick={() => onToggleSignal(sigId)}
                  title={SIGNAL_BY_ID[sigId]?.name}
                >
                  {active && <span className="da-chip-dot" style={{ background: SERIES_COLORS[idx] }} />}
                  {SIGNAL_SHORT[sigId] ?? sigId}
                </button>
              );
            })}
          </div>
        </div>

        <div className="da-panel-actions">
          <button
            className={`range-selector-btn${panel.normalized ? " active" : ""}`}
            style={panel.normalized ? { borderColor: "#3bd59d", color: "#3bd59d" } : {}}
            onClick={onToggleNorm}
            title="Toggle between raw units and % of baseline range"
          >
            {panel.normalized ? "Norm" : "Raw"}
          </button>
          {canRemove && (
            <button className="da-panel-remove" onClick={onRemove} title="Remove chart">×</button>
          )}
        </div>
      </div>

      {panel.selectedSignals.length === 0 ? (
        <div className="da-empty">Select signals above to plot</div>
      ) : (
        <>
          <MultiAxisChart
            series={chartSeries}
            normalized={panel.normalized}
            height={320}
            overlays={overlays}
          />
          <div className="da-legend">
            {chartSeries.map(s => (
              <div key={s.signalId} className="da-legend-item">
                <span className="da-legend-swatch" style={{ background: s.color }} />
                <span className="da-legend-name">{s.label}</span>
                <span className="da-legend-current" style={{ color: s.color }}>
                  {fmtValue(s.current, s.unit)}
                </span>
                <span className="da-legend-unit">{s.unit}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function DataAnalysis() {
  const { pod_id } = useParams<{ pod_id?: string }>();
  const navigate = useNavigate();

  const pod  = pod_id ? POD_BY_ID[pod_id] : null;
  const farm = pod ? SITE_BY_ID[pod.site_id].farm_type : null;

  const [range, setRange]     = useState<RangeKey>("24H");
  const [overlays, setOverlays] = useState<ChartOverlays>({ ma: false, sigma: false, trend: false });
  const [panels, setPanels]   = useState<ChartPanel[]>([]);

  const toggleOverlay = (k: keyof ChartOverlays) => setOverlays(o => ({ ...o, [k]: !o[k] }));

  const availableSignals = useMemo(
    () => (pod && farm ? applicableSignals(pod.stage, farm) : []),
    [pod?.pod_id],
  );

  useEffect(() => {
    setPanels([newPanel(availableSignals.slice(0, 2))]);
  }, [pod_id]);

  function addPanel() {
    setPanels(prev => [...prev, newPanel()]);
  }

  function removePanel(id: string) {
    setPanels(prev => prev.filter(p => p.id !== id));
  }

  function toggleSignal(panelId: string, sigId: string) {
    setPanels(prev => prev.map(p => {
      if (p.id !== panelId) return p;
      if (p.selectedSignals.includes(sigId))
        return { ...p, selectedSignals: p.selectedSignals.filter(s => s !== sigId) };
      if (p.selectedSignals.length >= MAX_SIGNALS) return p;
      return { ...p, selectedSignals: [...p.selectedSignals, sigId] };
    }));
  }

  function toggleNorm(panelId: string) {
    setPanels(prev => prev.map(p => p.id === panelId ? { ...p, normalized: !p.normalized } : p));
  }

  const { ms: rangeMs, res } = RANGES.find(r => r.label === range)!;

  /* ── Pod picker ─────────────────────────────────────────────────────────── */
  if (!pod || !farm) {
    return (
      <div className="data-analysis">
        <div className="da-header">
          <h1 className="da-title">Data Analysis</h1>
          <p className="da-subtitle">Pick a pod to overlay and compare its signals</p>
        </div>
        <div className="da-pod-grid">
          {PODS.map(p => (
            <button
              key={p.pod_id}
              className="da-pod-card"
              onClick={() => navigate(`/analyze/${p.pod_id}`)}
            >
              <span className="da-pod-card-id">{p.pod_id}</span>
              <span className="da-pod-card-name">{p.name}</span>
              <span className="da-pod-card-site">{SITE_BY_ID[p.site_id].name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  /* ── Analysis view ──────────────────────────────────────────────────────── */
  return (
    <div className="data-analysis">
      <div className="da-header">
        <div className="da-header-left">
          <Link to="/analyze" className="da-back">← All Pods</Link>
          <Link to={`/pod/${pod.pod_id}`} className="drilldown-analyze-btn">Pod ↗</Link>
          <Link to={`/viz/${pod.pod_id}`} className="drilldown-analyze-btn">3D Viz ↗</Link>
          <div>
            <h1 className="da-title">{pod.name}</h1>
            <span className="da-subtitle">{pod.pod_id} · {SITE_BY_ID[pod.site_id].name}</span>
          </div>
        </div>
        <div className="da-toolbar">
          <div className="range-selector" title="Analysis overlays">
            <button
              className={`range-selector-btn${overlays.ma ? " active" : ""}`}
              onClick={() => toggleOverlay("ma")}
              title="Moving average"
            >MA</button>
            <button
              className={`range-selector-btn${overlays.sigma ? " active" : ""}`}
              onClick={() => toggleOverlay("sigma")}
              title="±2σ rolling band"
            >±σ</button>
            <button
              className={`range-selector-btn${overlays.trend ? " active" : ""}`}
              onClick={() => toggleOverlay("trend")}
              title="Linear regression trend"
            >Trend</button>
          </div>
          <div className="range-selector">
            {RANGES.map(r => (
              <button
                key={r.label}
                className={`range-selector-btn${range === r.label ? " active" : ""}`}
                onClick={() => setRange(r.label)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="da-panels">
        {panels.map((panel, i) => (
          <PanelChart
            key={panel.id}
            panel={panel}
            podId={pod.pod_id}
            stage={pod.stage}
            farm={farm}
            rangeMs={rangeMs}
            res={res}
            overlays={overlays}
            availableSignals={availableSignals}
            index={i}
            canRemove={panels.length > 1}
            onToggleSignal={sigId => toggleSignal(panel.id, sigId)}
            onToggleNorm={() => toggleNorm(panel.id)}
            onRemove={() => removePanel(panel.id)}
          />
        ))}
      </div>

      <button className="da-add-panel" onClick={addPanel}>
        + Add chart
      </button>
    </div>
  );
}
