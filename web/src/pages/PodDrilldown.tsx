import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { POD_BY_ID, SITE_BY_ID } from "../lib/seed";
import { applicableSignals, lookupBaseline } from "../lib/baselines";
import { SIGNAL_BY_ID, STAGE_LABEL, type SignalKind } from "../lib/types";
import { computePodHealth, getCurrentValue, getEvents, getSeries } from "../lib/simulator";
import { KpiTile } from "../components/primitives/KpiTile";
import { LoadBar } from "../components/primitives/LoadBar";
import { StatusPill } from "../components/primitives/StatusPill";
import { CameraDuo } from "../components/swarm/CameraDuo";
import { SyncedChart } from "../components/timeline/SyncedChart";
import { ChartModal } from "../components/timeline/ChartModal";
import { type AnalysisOverlays } from "../components/timeline/analysis";
import { scoreTone } from "../lib/score";

type RangeKey = "1h" | "6h" | "24h" | "7d" | "30d" | "100d" | "300d";
const RANGES: { key: RangeKey; label: string; ms: number; res: "1m" | "5m" | "1h" | "6h" | "1d" }[] = [
  { key: "1h",   label: "1H",   ms: 3600_000,         res: "1m" },
  { key: "6h",   label: "6H",   ms: 6 * 3600_000,     res: "1m" },
  { key: "24h",  label: "24H",  ms: 86400_000,        res: "5m" },
  { key: "7d",   label: "7D",   ms: 7 * 86400_000,    res: "1h" },
  { key: "30d",  label: "30D",  ms: 30 * 86400_000,   res: "1h" },
  { key: "100d", label: "100D", ms: 100 * 86400_000,  res: "6h" },
  { key: "300d", label: "300D", ms: 300 * 86400_000,  res: "1d" },
];

export default function PodDrilldown() {
  const { pod_id } = useParams<{ pod_id: string }>();
  const [range, setRange] = useState<typeof RANGES[number]>(RANGES[2]);
  const [modalSignal, setModalSignal] = useState<string | null>(null);
  const [tallCharts, setTallCharts] = useState(false);
  const [overlays, setOverlays] = useState<AnalysisOverlays>({ ma: false, median: false, sigma: false, trend: false });
  const toggleOverlay = (k: keyof AnalysisOverlays) => setOverlays(o => ({ ...o, [k]: !o[k] }));
  const pod = pod_id ? POD_BY_ID[pod_id] : undefined;

  // Disable range options that exceed the batch's age — there's no signal
  // history before the pod was stocked. If the current selection becomes
  // invalid (e.g., the operator navigates to a younger pod), fall back to
  // the largest valid window.
  const batchAgeMs = pod ? Date.now() - new Date(pod.stocking_date).getTime() : Infinity;
  const isRangeAllowed = (ms: number) => ms <= batchAgeMs * 1.02;
  useEffect(() => {
    if (!isRangeAllowed(range.ms)) {
      const fallback = [...RANGES].reverse().find(r => isRangeAllowed(r.ms)) ?? RANGES[0];
      setRange(fallback);
    }
  }, [pod?.pod_id]);

  const series = useMemo(() => {
    if (!pod) return null;
    const farm = SITE_BY_ID[pod.site_id].farm_type;
    const sigs = applicableSignals(pod.stage, farm);
    const to = Date.now();
    const from = to - range.ms;
    const out: { signal_id: string; data: ReturnType<typeof getSeries>; current: number | undefined }[] = [];
    for (const sig of sigs) {
      out.push({
        signal_id: sig,
        data: getSeries(pod.pod_id, sig, from, to, range.res),
        current: getCurrentValue(pod.pod_id, sig),
      });
    }
    return { from, to, signals: out };
  }, [pod, range.key]);

  if (!pod || !series) return <div style={{ padding: 22 }}>Unknown pod.</div>;

  const farm = SITE_BY_ID[pod.site_id].farm_type;
  const events = getEvents(pod.pod_id, series.from, series.to);
  const health = computePodHealth(pod.pod_id);
  const tone = scoreTone(health.health_score);

  // group signals by kind
  const byKind: Record<SignalKind, typeof series.signals> = { water: [], cv: [], env: [], op: [] };
  for (const s of series.signals) {
    const def = SIGNAL_BY_ID[s.signal_id];
    if (def) byKind[def.kind].push(s);
  }

  return (
    <div className="drilldown">
      <header className="drilldown-header">
        <div className="drilldown-meta">
          <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
            <h2 className="drilldown-meta-id">{pod.pod_id}</h2>
            <StatusPill label={STAGE_LABEL[pod.stage]} tone="accent" />
            <StatusPill label={farm === "sea_cage" ? "Sea Cage" : "RAS"} tone="ghost" />
            <Link to={`/analyze/${pod.pod_id}`} className="drilldown-analyze-btn">Analyze →</Link>
            <Link to={`/viz/${pod.pod_id}`} className="drilldown-analyze-btn">3D Viz →</Link>
            <Link to="/productivity" className="drilldown-analyze-btn">Productivity →</Link>
          </div>
          <div className="drilldown-meta-sub">
            {SITE_BY_ID[pod.site_id].name} · {pod.species} · {pod.current_count.toLocaleString()} fish · {pod.volume_m3} m³ · stocked {pod.stocking_date}
          </div>
        </div>
        <div className="drilldown-score">
          <KpiTile
            label="Batch Age"
            value={formatBatchAge(pod.stocking_date)}
            sub={`stocked ${pod.stocking_date}`}
            tone="accent"
          />
          <KpiTile label="Health Score" value={health.health_score.toFixed(1)} sub="overall · stage-weighted" tone={tone} />
          <div className="drilldown-subscores">
            {(["water", "cv", "growth"] as const).map(k => {
              const raw = health.subscores[k];
              const pct = raw <= 1 ? raw * 100 : raw;
              const subTone = pct >= 85 ? "good" : pct >= 70 ? "warn" : "bad";
              return (
                <div className="drilldown-subscore-row" key={k}>
                  <span className="drilldown-subscore-label">{k}</span>
                  <LoadBar value={pct} tone={subTone} />
                  <span className="drilldown-subscore-value">{pct.toFixed(0)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <section className="drilldown-camera">
        <CameraDuo podId={pod.pod_id} />
      </section>

      <section className="drilldown-timeline">
        <div className="timeline-controls">
          <button
            className={`freeze-btn ${tallCharts ? "active" : ""}`}
            onClick={() => setTallCharts(t => !t)}
            title={tallCharts ? "Switch to compact charts" : "Expand charts to 3× height"}
            style={tallCharts ? { background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" } : undefined}
          >
            {tallCharts ? "↕ Tall · on" : "↕ Tall charts"}
          </button>
          <div className="range-selector" role="tablist" aria-label="Analysis overlays" title="Analysis overlays — auto-windowed">
            <button
              className={`range-selector-btn ${overlays.ma ? "active" : ""}`}
              onClick={() => toggleOverlay("ma")}
              title="Moving average"
            >MA</button>
            <button
              className={`range-selector-btn ${overlays.median ? "active" : ""}`}
              onClick={() => toggleOverlay("median")}
              title="Rolling median"
            >Med</button>
            <button
              className={`range-selector-btn ${overlays.sigma ? "active" : ""}`}
              onClick={() => toggleOverlay("sigma")}
              title="±1σ band around moving average"
            >±σ</button>
            <button
              className={`range-selector-btn ${overlays.trend ? "active" : ""}`}
              onClick={() => toggleOverlay("trend")}
              title="Linear regression trend"
            >Trend</button>
          </div>
          <div className="range-selector" role="tablist">
            {RANGES.map(r => {
              const disabled = !isRangeAllowed(r.ms);
              return (
                <button
                  key={r.key}
                  className={`range-selector-btn ${range.key === r.key ? "active" : ""}`}
                  onClick={() => !disabled && setRange(r)}
                  disabled={disabled}
                  title={disabled ? `Batch only ${formatBatchAge(pod.stocking_date)} old` : undefined}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {(["water", "cv", "env"] as SignalKind[]).map(kind => {
          const list = byKind[kind];
          if (!list.length) return null;
          return (
            <div key={kind} style={{ display: "grid", gap: 4 }}>
              <div className="drilldown-zone-label" style={{ marginTop: 12 }}>
                {kind === "water" ? "Water Quality" : kind === "cv" ? "Computer Vision" : "Environment"}
              </div>
              {list.map(s => {
                const def = SIGNAL_BY_ID[s.signal_id];
                const baseline = lookupBaseline(pod.stage, farm, s.signal_id) ?? undefined;
                return (
                  <SyncedChart
                    key={s.signal_id}
                    signalId={s.signal_id}
                    signalName={def.name}
                    unit={def.unit}
                    data={s.data}
                    baseline={baseline}
                    events={events}
                    current={s.current}
                    height={tallCharts ? 192 : 64}
                    onExpand={() => setModalSignal(s.signal_id)}
                    description={def.description}
                    purpose={def.purpose}
                    overlays={overlays}
                  />
                );
              })}
            </div>
          );
        })}
      </section>

      <section className="drilldown-rca">
        <div className="drilldown-zone-label" style={{ marginBottom: 4 }}>Root Cause Analysis</div>
        <div className="drilldown-rca-empty">
          <strong>No active anomalies.</strong> When the multivariate detector fires, this panel will rank
          contributing signals by their PCA contribution and Granger-style lagged correlation, with evidence windows
          and an "explain" timeline. Diagnostic only — no automated actions.
        </div>
      </section>

      {modalSignal ? (
        <ChartModal
          open
          podId={pod.pod_id}
          signalId={modalSignal}
          signalName={SIGNAL_BY_ID[modalSignal]?.name ?? modalSignal}
          unit={SIGNAL_BY_ID[modalSignal]?.unit ?? ""}
          baseline={lookupBaseline(pod.stage, farm, modalSignal) ?? undefined}
          batchAgeMs={batchAgeMs}
          overlays={overlays}
          onClose={() => setModalSignal(null)}
        />
      ) : null}
    </div>
  );
}

function formatBatchAge(stockingDate: string): string {
  const ms = Date.now() - new Date(stockingDate).getTime();
  if (ms < 0) return "—";
  const days = ms / 86400000;
  if (days < 1) {
    const hours = Math.floor(ms / 3600000);
    const mins = Math.floor((ms % 3600000) / 60000);
    return `${hours}h ${mins}m`;
  }
  if (days < 60) return `${Math.floor(days)} d`;
  const months = days / 30;
  return `${months.toFixed(1)} mo`;
}
