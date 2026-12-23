import { useEffect, useState } from "react";
import { isBackendReachable } from "../lib/api";
import { KpiTile } from "../components/primitives/KpiTile";
import { StatusPill } from "../components/primitives/StatusPill";
import { Card } from "../components/primitives/Card";

export default function Admin() {
  const [backend, setBackend] = useState<boolean | null>(null);
  const [factor, setFactor] = useState(1);

  useEffect(() => {
    let alive = true;
    isBackendReachable().then(ok => { if (alive) setBackend(ok); });
    return () => { alive = false; };
  }, []);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="stage-header">
        <div>
          <h2 className="stage-header-title">Admin · Demo controls</h2>
          <p className="stage-header-rationale">
            Hidden control plane for demo affordances. Backend reachability is detected at load;
            the simulator's <code>SIM_TIME_FACTOR</code> can be set via env var when starting{" "}
            <code>python -m sim.main</code>.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <KpiTile
            label="Backend"
            value={backend == null ? "…" : backend ? "ONLINE" : "OFFLINE"}
            sub={backend ? "FastAPI reachable on /api" : "client-side simulator only"}
            tone={backend ? "good" : "warn"}
          />
        </div>
      </div>

      <Card label="Time factor">
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr auto", alignItems: "end" }}>
          <div>
            <input
              type="range"
              min={1}
              max={200}
              value={factor}
              onChange={e => setFactor(Number(e.target.value))}
              style={{ width: "100%", accentColor: "var(--accent)" }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: "0.66rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
              <span>1×</span>
              <span>50×</span>
              <span>100×</span>
              <span>200×</span>
            </div>
          </div>
          <KpiTile label="Selected" value={`${factor}×`} sub="simulated minutes per real second" tone="accent" />
        </div>
        <div style={{ marginTop: 12, color: "var(--muted)", fontSize: "0.78rem", lineHeight: 1.5 }}>
          To apply, restart the simulator with <code>SIM_TIME_FACTOR={factor}</code>:
          <pre style={{
            marginTop: 8,
            padding: 10,
            background: "var(--surface-strong)",
            border: "1px solid var(--border)",
            borderRadius: 4,
            color: "var(--text)",
            fontSize: "0.78rem",
            overflowX: "auto"
          }}>{`SIM_TIME_FACTOR=${factor} simulator/.venv/bin/python -m sim.main`}</pre>
        </div>
      </Card>

      <Card label="Demo recipe">
        <ol style={{ margin: 0, paddingLeft: 20, color: "var(--text-dim)", lineHeight: 1.7, fontSize: "0.86rem" }}>
          <li><code>./scripts/bring_up.sh</code> — boot Postgres+Timescale, install Python services, seed.</li>
          <li><code>simulator/.venv/bin/python -m sim.main</code> — start signal generator (backfills 7 days at first boot).</li>
          <li><code>analytics/.venv/bin/uvicorn analytics.app:app --port 8000</code> — start analytics + REST + SSE.</li>
          <li><code>cd web &amp;&amp; npm run dev</code> — start the console.</li>
        </ol>
        <p style={{ marginTop: 12, color: "var(--muted)", fontSize: "0.74rem" }}>
          Without the backend, the console runs against <code>web/src/lib/simulator.ts</code> (client-side mock).
          With it, the same UI binds to FastAPI endpoints over Vite's <code>/api</code> proxy and SSE for live updates.
        </p>
      </Card>

      <Card label="v2 plug-in seam">
        <div style={{ color: "var(--text-dim)", fontSize: "0.84rem", lineHeight: 1.6 }}>
          <p>
            v2 will plug failure scenarios into <code>simulator/src/sim/contributions.py</code> via{" "}
            <code>injection_spec</code> rows, and replace <StatusPill label="NullDetector" tone="ghost" /> +{" "}
            <StatusPill label="NullRCA" tone="ghost" /> in the analytics service with PCA-T²/SPE detection
            and contribution-plot RCA. Both surfaces are isolated behind <code>analytics/interfaces.py</code> Protocols.
          </p>
        </div>
      </Card>
    </div>
  );
}
