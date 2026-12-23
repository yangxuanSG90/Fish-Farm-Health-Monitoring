import type { Stage } from "../../lib/types";

const SIZE = 14;

export function OverviewIcon() {
  return (
    <svg width={SIZE} height={SIZE} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="1.5" y="1.5" width="4.5" height="4.5" rx="0.6" />
      <rect x="8" y="1.5" width="4.5" height="4.5" rx="0.6" />
      <rect x="1.5" y="8" width="4.5" height="4.5" rx="0.6" />
      <rect x="8" y="8" width="4.5" height="4.5" rx="0.6" />
    </svg>
  );
}

export function StageIcon({ stage }: { stage: Stage }) {
  switch (stage) {
    case "hatchery":
      // egg + small dot (developing embryo)
      return (
        <svg width={SIZE} height={SIZE} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4">
          <ellipse cx="7" cy="7.6" rx="3.2" ry="4" />
          <circle cx="7.8" cy="7.4" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
    case "nursery":
      // small fish silhouette
      return (
        <svg width={SIZE} height={SIZE} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
          <path d="M2.2 7 L8 4.4 Q10.6 5.3 11 7 Q10.6 8.7 8 9.6 L2.2 7 Z" />
          <path d="M2.2 7 L0.6 5.5 M2.2 7 L0.6 8.5" />
          <circle cx="9.4" cy="6.4" r="0.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "growout":
      // larger fish silhouette with tail
      return (
        <svg width={SIZE} height={SIZE} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M1.4 7 L8.2 3.4 Q11.6 4.6 12.4 7 Q11.6 9.4 8.2 10.6 L1.4 7 Z" />
          <path d="M1.4 7 L-0.2 4.8 M1.4 7 L-0.2 9.2" />
          <path d="M5.6 7 L6.6 7" />
          <circle cx="10" cy="6.3" r="0.55" fill="currentColor" stroke="none" />
        </svg>
      );
    case "broodstock":
      // mature fish + spawning dot
      return (
        <svg width={SIZE} height={SIZE} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M1.4 7.4 L8.4 3.4 Q12 4.8 12.6 7.4 Q12 10 8.4 11.4 L1.4 7.4 Z" />
          <path d="M1.4 7.4 L-0.2 5 M1.4 7.4 L-0.2 9.8" />
          <circle cx="10.2" cy="6.4" r="0.55" fill="currentColor" stroke="none" />
          <circle cx="3.5" cy="11.6" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
