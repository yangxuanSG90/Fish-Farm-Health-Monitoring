import { PODS, SITES } from "../../lib/seed";
import { STAGE_LABEL, STAGES } from "../../lib/types";
import { SwarmCameraView } from "../swarm/SwarmCameraView";
import { SideViewCamera } from "../swarm/SideViewCamera";

export function CameraTab() {
  return (
    <section className="overview-sites">
      {SITES.map(site => {
        const sitePods = PODS.filter(p => p.site_id === site.site_id);
        return (
          <div key={site.site_id} className="site-column">
            <div className="site-column-head">
              <div className="site-column-name">{site.name}</div>
              <div className="site-column-type">{site.farm_type === "sea_cage" ? "Sea Cage" : "RAS"}</div>
            </div>
            {STAGES.map(stage => {
              const inStage = sitePods.filter(p => p.stage === stage);
              if (!inStage.length) return null;
              return (
                <div key={stage} className="stage-group">
                  <div className="stage-group-label">{STAGE_LABEL[stage]}</div>
                  <div className="camera-pod-list">
                    {inStage.map(pod => (
                      <div key={pod.pod_id} className="camera-pod-row">
                        <div className="camera-pod-label">
                          <span className="camera-pod-id">{pod.pod_id}</span>
                          <span className="camera-pod-name">{pod.name}</span>
                        </div>
                        <div className="camera-pair">
                          <div className="camera-tile">
                            <SwarmCameraView podId={pod.pod_id} variant="preview" showOverlay={false} />
                            <span className="camera-badge">CAM-A · TOP</span>
                          </div>
                          <div className="camera-tile camera-tile-side">
                            <SideViewCamera podId={pod.pod_id} />
                            <span className="camera-badge">CAM-B · SIDE</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
