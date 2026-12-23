import type { Tone } from "../../lib/types";

interface Props {
  label: string;
  tone?: Tone | "ghost";
}

export function StatusPill({ label, tone }: Props) {
  const cls = ["status-pill", tone && tone !== "neutral" ? tone : ""].filter(Boolean).join(" ");
  return <span className={cls}>{label}</span>;
}
