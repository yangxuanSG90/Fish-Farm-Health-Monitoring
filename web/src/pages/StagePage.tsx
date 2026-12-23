import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { PODS, SITES, SITE_BY_ID } from "../lib/seed";
import { computePodHealth, healthHistory } from "../lib/simulator";
import { STAGE_LABEL, type Stage } from "../lib/types";
import { PodCard } from "../components/overview/PodCard";
import { KpiTile } from "../components/primitives/KpiTile";

const RATIONALE: Record<Stage, string> = {
  hatchery:
    "RAS-only. Egg and yolk-sac larval phase. Water-chemistry envelopes dominate, but a microscope-style camera tracks per-egg viability, development stage, oil-droplet visibility, and predicts hatch ETA.",
  nursery:
    "Both farm types. Behavioural CV starts to be informative — schooling tightness and feeding response track wellness as fingerlings approach grow-out.",
  growout:
    "Largest biomass, highest economic stake. Sea cages add tide and weather coupling; CV-derived activity and surface-gasping become first-class signals alongside chemistry.",
  broodstock:
    "Small populations, long horizons. Stable water quality and condition-factor proxies dominate; spawning-readiness is a v2 concern.",
};

export default function StagePage() {
  const { stage } = useParams<{ stage: string }>();
  const validStage = (["hatchery", "nursery", "growout", "broodstock"] as const).find(s => s === stage);
  if (!validStage) return <div style={{ padding: 22 }}>Unknown stage.</div>;

  const podsForStage = useMemo(() => {
    return PODS.filter(p => p.stage === validStage).map(p => {
      const h = computePodHealth(p.pod_id);
      return { pod: p, ...h, spark: healthHistory(p.pod_id, 1) };
    });
  }, [validStage]);

  const meanScore = podsForStage.length ? podsForStage.reduce((a, p) => a + p.health_score, 0) / podsForStage.length : 0;
  const total = podsForStage.reduce((a, p) => a + p.pod.current_count, 0);
  const showSwarm = true; // hatchery now uses EggDishView; nursery/growout use boids; broodstock stays compact

  return (
    <div className="stage-page">
      <div className="stage-header">
        <div>
          <h2 className="stage-header-title">{STAGE_LABEL[validStage]} stage</h2>
          <p className="stage-header-rationale">{RATIONALE[validStage]}</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <KpiTile label="Pods" value={podsForStage.length} tone="accent" />
          <KpiTile label="Mean Score" value={meanScore.toFixed(1)} tone={meanScore >= 90 ? "good" : "warn"} />
          <KpiTile label="Stocked" value={total.toLocaleString()} sub="fish" tone="accent" />
        </div>
      </div>

      <div className="stage-site-band">
        {SITES.filter(s => podsForStage.some(p => p.pod.site_id === s.site_id)).map(site => {
          const inSite = podsForStage.filter(p => p.pod.site_id === site.site_id);
          if (!inSite.length) return null;
          const siteMean = inSite.reduce((a, p) => a + p.health_score, 0) / inSite.length;
          return (
            <section key={site.site_id}>
              <div className="stage-site-head">
                <div className="stage-site-head-name">{site.name}</div>
                <div className="stage-site-head-meta">
                  {site.farm_type === "sea_cage" ? "Sea Cage" : "RAS"} · {inSite.length} pods · mean {siteMean.toFixed(1)}
                </div>
              </div>
              <div className="stage-pod-grid">
                {inSite.map(p => (
                  <PodCard
                    key={p.pod.pod_id}
                    pod={p.pod}
                    health_score={p.health_score}
                    subscores={p.subscores}
                    spark={p.spark}
                    variant={
                      showSwarm && (validStage === "hatchery" || validStage === "nursery" || validStage === "growout")
                        ? "withSwarm"
                        : "compact"
                    }
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
