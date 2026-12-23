import type { ReactNode } from "react";
import type { Tone } from "../../lib/types";

interface Props {
  label?: string;
  tone?: Tone;
  children: ReactNode;
  className?: string;
}

export function Card({ label, tone, children, className }: Props) {
  const cls = ["card", tone === "good" ? "tint-good" : tone === "warn" ? "tint-warn" : tone === "bad" ? "tint-bad" : "", className].filter(Boolean).join(" ");
  return (
    <div className={cls}>
      {label ? <div className="card-label">{label}</div> : null}
      {children}
    </div>
  );
}
