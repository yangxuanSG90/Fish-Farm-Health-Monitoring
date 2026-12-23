import type { Tone } from "../../lib/types";

interface Props {
  value: number;       // 0..max
  max?: number;        // default 100
  threshold?: { value: number; label: string };
  tone?: Tone;
}

export function LoadBar({ value, max = 100, threshold, tone = "accent" }: Props) {
  const pct = Math.max(0, Math.min(1, value / max));
  const cls = ["load-bar-x", tone && tone !== "neutral" ? tone : ""].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      <div className="load-bar-x-fill" style={{ width: `${pct * 100}%` }} />
      {threshold ? (
        <div
          className="load-bar-x-ghost"
          data-label={threshold.label}
          style={{ left: `${(threshold.value / max) * 100}%` }}
        />
      ) : null}
    </div>
  );
}
