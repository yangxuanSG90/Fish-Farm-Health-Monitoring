import type { Tone } from "../../lib/types";

interface Props {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone?: Tone;
}

export function KpiTile({ label, value, unit, sub, tone }: Props) {
  const cls = ["kpi-tile", tone && tone !== "neutral" ? tone : ""].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className="kpi-tile-label">{label}</div>
      <div className="kpi-tile-value">
        {value}
        {unit ? <span className="kpi-tile-unit">{unit}</span> : null}
      </div>
      {sub ? <div className="kpi-tile-sub">{sub}</div> : null}
    </div>
  );
}
