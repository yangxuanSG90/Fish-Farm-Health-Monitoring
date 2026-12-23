import type { Tone } from "./types";

export function scoreTone(score: number): Tone {
  if (score >= 90) return "good";
  if (score >= 80) return "warn";
  if (score >= 70) return "warn";
  return "bad";
}

export function subscoreTone(score: number): Tone {
  if (score >= 0.85) return "good";
  if (score >= 0.7) return "warn";
  return "bad";
}
