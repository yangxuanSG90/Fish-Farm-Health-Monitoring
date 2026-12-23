/**
 * Per-fish identity generation — deterministic given (podId, slotIndex, generation).
 *
 * Each canvas keeps its own particle array and a parallel identity array,
 * regenerated whenever a particle is recycled (so a recycled slot looks like
 * "a different fish swimming in" rather than the same one warping).
 */
import type { Stage } from "../../lib/types";

export interface FishMeta {
  id: string;
  lengthCm: number;
  weightKg: number;
  // Visual / pattern descriptor — short label
  pattern: string;
  // 0..100 health score
  health: number;
  // detection confidence (mocked)
  confidence: number;
}

const PATTERNS = [
  "silver / dark dorsal",
  "silver, juvenile bands",
  "silver, faint stripes",
  "silver, healthy sheen",
  "silver-blue dorsal",
  "silver, tagged: T-92",
  "silver, scar (dorsal)",
];

const PATTERNS_BROODSTOCK = [
  "mature silver, deep dorsal",
  "spawning coloration",
  "silver, tagged: BR-04",
  "silver, dark-back, large",
  "broodstock-tagged, scarred",
];

function sfc(seed: number) {
  let a = seed >>> 0, b = (seed * 1664525 + 1013904223) >>> 0, c = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * length-weight relationship for Asian seabass (Lates calcarifer):
 *   W (kg) ≈ 1.17e-5 * L(cm)^3.0
 */
function lengthToWeight(cm: number): number {
  return 1.17e-5 * Math.pow(cm, 3.0);
}

export function generateMeta(podId: string, slot: number, generation: number, stage: Stage): FishMeta {
  const seed = hashStr(`${podId}|${slot}|${generation}`);
  const r = sfc(seed);
  let lengthCm: number;
  let pattern: string;
  switch (stage) {
    case "nursery":
      lengthCm = 3.0 + r() * 4.0;
      pattern = PATTERNS[Math.floor(r() * PATTERNS.length)];
      break;
    case "growout":
      lengthCm = 18 + r() * 12;
      pattern = PATTERNS[Math.floor(r() * PATTERNS.length)];
      break;
    case "broodstock":
      lengthCm = 45 + r() * 35;
      pattern = PATTERNS_BROODSTOCK[Math.floor(r() * PATTERNS_BROODSTOCK.length)];
      break;
    default:
      lengthCm = 5 + r() * 5;
      pattern = PATTERNS[0];
  }
  // health: mostly 90–99, ~6% in 78–90 band
  const health = r() < 0.94 ? 90 + r() * 10 : 78 + r() * 12;
  return {
    id: `${podId.split("-").pop()}-${seed.toString(16).slice(0, 5).toUpperCase()}`,
    lengthCm,
    weightKg: lengthToWeight(lengthCm),
    pattern,
    health,
    confidence: 0.78 + r() * 0.20,
  };
}

export function classifyFishMovement(speed: number, neighborhoodCohesion: number, _unused = 0): { label: string; tone: "good" | "warn" | "accent" | "bad" } {
  if (neighborhoodCohesion > 0.7 && speed < 0.6) return { label: "SCHOOLING", tone: "good" };
  if (neighborhoodCohesion < 0.4 && speed > 0.4) return { label: "FORAGING", tone: "good" };
  if (speed < 0.15) return { label: "DRIFTING", tone: "warn" };
  return { label: "CRUISING", tone: "good" };
}
