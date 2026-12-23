import { useMemo, useState } from "react";
import { PODS, SITE_BY_ID } from "../../lib/seed";
import { getSeries, getCurrentValue } from "../../lib/simulator";
import { lookupBaseline } from "../../lib/baselines";
import { SIGNAL_DEFS } from "../../lib/types";
import { MiniChart } from "./MiniChart";

type RangeKey = "1H" | "6H" | "24H" | "7D";
type KindKey = "water" | "cv" | "env";

const RANGES: { label: RangeKey; ms: number; res: "1m" | "5m" | "1h" }[] = [
  { label: "1H",  ms: 3_600_000,      res: "1m" },
  { label: "6H",  ms: 21_600_000,     res: "5m" },
  { label: "24H", ms: 86_400_000,     res: "5m" },
  { label: "7D",  ms: 604_800_000,    res: "1h" },
];

const KIND_LABEL: Record<KindKey, string> = { water: "Water", cv: "CV", env: "Env" };

const SIGNAL_SHORT: Record<string, string> = {
  do: "DO", temp: "Temp", ph: "pH", salinity: "Sal",
  ammonia: "NH₃", nitrite: "NO₂", orp: "ORP", turbidity: "Turb",
  activity_index: "Activity", schooling_tightness: "Schooling",
  surface_gasping: "Gasping", feeding_response: "Feeding", body_length_p50: "Length",
  tide_height: "Tide", cloud_cover: "Cloud",
};

const SIGNALS_BY_KIND: Record<KindKey, string[]> = {
  water: ["do", "temp", "ph", "salinity", "ammonia", "nitrite", "orp", "turbidity"],
  cv:    ["activity_index", "schooling_tightness", "surface_gasping", "feeding_response", "body_length_p50"],
  env:   ["tide_height", "cloud_cover"],
};

function formatVal(v: number | undefined, unit: string): string {
  if (v == null) return "—";
  if (unit === "0-1") return v.toFixed(2);
  if (unit === "mV" || unit === "cm") return v.toFixed(1);
  return v < 10 ? v.toFixed(2) : v.toFixed(1);
}

export function SignalTab() {
  const [kind, setKind] = useState<KindKey>("water");
  const [signalId, setSignalId] = useState("do");
  const [range, setRange] = useState<RangeKey>("24H");

  const { ms: rangeMs, res } = RANGES.find(r => r.label === range)!;
  const signalDef = SIGNAL_DEFS.find(s => s.signal_id === signalId);

  // when kind changes, reset signalId to first in group
  function handleKind(k: KindKey) {
    setKind(k);
    setSignalId(SIGNALS_BY_KIND[k][0]);
  }

  const tiles = useMemo(() => {
    const now = Date.now();
    return PODS.map(pod => {
      const farm = SITE_BY_ID[pod.site_id].farm_type;
      const data = getSeries(pod.pod_id, signalId, now - rangeMs, now, res);
      const baseline = lookupBaseline(pod.stage, farm, signalId);
      const current = getCurrentValue(pod.pod_id, signalId);
      return { pod, data, baseline, current };
    });
  }, [signalId, rangeMs, res]);

  return (
    <div className="signal-tab">
      <div className="signal-tab-controls">
        <div className="signal-tab-controls-row">
          <div className="range-selector">
            {(["water", "cv", "env"] as KindKey[]).map(k => (
              <button
                key={k}
                className={`range-selector-btn${kind === k ? " active" : ""}`}
                onClick={() => handleKind(k)}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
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
        <div className="range-selector signal-tab-signal-row">
          {SIGNALS_BY_KIND[kind].map(sid => (
            <button
              key={sid}
              className={`range-selector-btn${signalId === sid ? " active" : ""}`}
              onClick={() => setSignalId(sid)}
            >
              {SIGNAL_SHORT[sid] ?? sid}
            </button>
          ))}
        </div>
      </div>

      <div className="signal-tab-header">
        <span className="signal-tab-title">
          {signalDef?.name ?? signalId}
        </span>
        <span className="signal-tab-unit">{signalDef?.unit}</span>
        <span className="signal-tab-desc">{signalDef?.description}</span>
      </div>

      <div className="signal-comparison-grid">
        {tiles.map(({ pod, data, baseline, current }) => (
          <div key={pod.pod_id} className="signal-comparison-tile">
            <div className="signal-comparison-tile-head">
              <div>
                <span className="signal-comparison-pod-id">{pod.pod_id}</span>
                <span className="signal-comparison-pod-name">{pod.name}</span>
              </div>
              <span className="signal-comparison-current">
                {formatVal(current, signalDef?.unit ?? "")}
                {signalDef ? <span className="signal-comparison-unit"> {signalDef.unit}</span> : null}
              </span>
            </div>
            {data.length ? (
              <MiniChart data={data} baseline={baseline} height={80} />
            ) : (
              <div className="signal-comparison-nodata">no signal</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
