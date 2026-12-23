import { useMemo, useState } from "react";
import { PODS, SITES } from "../lib/seed";
import { computePodHealth, healthHistory, listEvents } from "../lib/simulator";
import { STAGE_LABEL, STAGES } from "../lib/types";
import { KpiTile } from "../components/primitives/KpiTile";
import { PodCard } from "../components/overview/PodCard";
import { CameraTab } from "../components/overview/CameraTab";
import { SignalTab } from "../components/overview/SignalTab";

type Tab = "fleet" | "cameras" | "signals";

export default function Overview() {
  const [tab, setTab] = useState<Tab>("fleet");

  const podsHealth = useMemo(() => {
    return PODS.map(p => {
      const h = computePodHealth(p.pod_id);
      return { pod: p, ...h, spark: healthHistory(p.pod_id, 1) };
    });
  }, []);

  const meanScore = podsHealth.reduce((a, p) => a + p.health_score, 0) / Math.max(1, podsHealth.length);
  const events24h = useMemo(() => {
    let count = 0;
    const cutoff = (Date.now() - 86400000) / 1000;
    for (const p of PODS) for (const e of listEvents(p.pod_id)) if (e.ts >= cutoff) count++;
    return count;
  }, []);
  const totalFish = PODS.reduce((a, p) => a + p.current_count, 0);

  return (
    <div className="overview">
      <div className="overview-tab-bar">
        <button className={`overview-tab-btn${tab === "fleet" ? " active" : ""}`} onClick={() => setTab("fleet")}>
          Fleet
        </button>
        <button className={`overview-tab-btn${tab === "cameras" ? " active" : ""}`} onClick={() => setTab("cameras")}>
          Cameras
        </button>
        <button className={`overview-tab-btn${tab === "signals" ? " active" : ""}`} onClick={() => setTab("signals")}>
          Signals
        </button>
      </div>

      {tab === "fleet" && (
        <>
          <section className="overview-pulse">
            <KpiTile label="Pods Online" value={PODS.length} sub={`${SITES.length} sites · 4 stages`} tone="accent" />
            <KpiTile label="Mean Health Score" value={meanScore.toFixed(1)} sub="weighted by stage" tone={meanScore >= 90 ? "good" : meanScore >= 80 ? "warn" : "bad"} />
            <KpiTile label="Events Last 24 h" value={events24h} sub="feeds, mortality" tone="accent" />
            <KpiTile label="Stocked Fish" value={totalFish.toLocaleString()} sub="all pods" tone="accent" />
          </section>

          <section className="overview-sites">
            {SITES.map(site => {
              const sitePods = podsHealth.filter(p => p.pod.site_id === site.site_id);
              return (
                <div key={site.site_id} className="site-column">
                  <div className="site-column-head">
                    <div className="site-column-name">{site.name}</div>
                    <div className="site-column-type">{site.farm_type === "sea_cage" ? "Sea Cage" : "RAS"}</div>
                  </div>
                  {STAGES.map(stage => {
                    const inStage = sitePods.filter(p => p.pod.stage === stage);
                    if (!inStage.length) return null;
                    return (
                      <div key={stage} className="stage-group">
                        <div className="stage-group-label">{STAGE_LABEL[stage]}</div>
                        <div className="pod-grid">
                          {inStage
                            .sort((a, b) => a.health_score - b.health_score)
                            .map(p => (
                              <PodCard
                                key={p.pod.pod_id}
                                pod={p.pod}
                                health_score={p.health_score}
                                subscores={p.subscores}
                                spark={p.spark}
                              />
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        </>
      )}

      {tab === "cameras" && <CameraTab />}
      {tab === "signals" && <SignalTab />}
    </div>
  );
}
