import { Link } from "react-router-dom";
import type { Pod, Subscores } from "../../lib/types";
import { scoreTone, subscoreTone } from "../../lib/score";
import { SparkBar } from "./SparkBar";
import { SwarmCameraView } from "../swarm/SwarmCameraView";

interface Props {
  pod: Pod;
  health_score: number;
  subscores: Subscores;
  spark: number[];
  variant?: "compact" | "withSwarm";
}

export function PodCard({ pod, health_score, subscores, spark, variant = "compact" }: Props) {
  const tone = scoreTone(health_score);
  return (
    <Link to={`/pod/${pod.pod_id}`} className={`pod-card ${tone}`}>
      <div className="pod-card-head">
        <div>
          <div className="pod-card-id">{pod.pod_id}</div>
          <div className="pod-card-name">{pod.name}</div>
        </div>
        <div className="pod-card-score">{health_score.toFixed(1)}</div>
      </div>
      {variant === "withSwarm" ? (
        <div className="pod-card-swarm">
          <SwarmCameraView podId={pod.pod_id} variant="preview" />
        </div>
      ) : (
        <SparkBar values={spark} />
      )}
      <div className="pod-card-subscores">
        <span className={`pod-card-sub-dot ${subscoreTone(subscores.water)}`} title={`Water ${(subscores.water * 100).toFixed(0)}`} />
        <span className={`pod-card-sub-dot ${subscoreTone(subscores.cv)}`} title={`CV ${(subscores.cv * 100).toFixed(0)}`} />
        <span className={`pod-card-sub-dot ${subscoreTone(subscores.growth)}`} title={`Growth ${(subscores.growth * 100).toFixed(0)}`} />
        <span className={`pod-card-sub-dot ${tone}`} title={`Overall ${health_score.toFixed(1)}`} />
      </div>
      <div className="pod-card-meta">
        <span>{pod.current_count.toLocaleString()} fish</span>
        <span>{pod.volume_m3.toLocaleString()} m³</span>
      </div>
    </Link>
  );
}
