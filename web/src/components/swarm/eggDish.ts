/**
 * Hatchery viz — top-down petri-dish view of eggs or yolk-sac larvae.
 *
 * Driven by stocking_date age:
 *   < ~1 day  → eggs in incubation, dev-stage cycles via wall-clock hours
 *   >= 1 day  → yolk-sac / post-larval, slow burst-glide motion
 */

export type Subject = "eggs" | "larvae";

export interface EggParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  // for larvae: occasional bursts
  burstCooldown: number;
  // visible-feature flags (computed once at spawn, mostly cosmetic)
  oilDroplet: boolean;
  viable: boolean;
  // drift jitter seed
  seed: number;
}

export interface DevStage {
  key: "cleavage" | "blastula" | "gastrula" | "eye_spot" | "hatching" | "yolk_sac" | "post_larval";
  label: string;
  showsEyeSpot: boolean;
  hatchEtaHours: number; // negative = already past
}

export const STAGE_LABELS: Record<DevStage["key"], string> = {
  cleavage: "Cleavage",
  blastula: "Blastula",
  gastrula: "Gastrula",
  eye_spot: "Eye-spot",
  hatching: "Hatching",
  yolk_sac: "Yolk-sac larva",
  post_larval: "Post-larval",
};

export interface BatchInfo {
  subject: Subject;
  ageDays: number;
  // for eggs: hours into the 18h dev cycle
  devHours: number;
  stage: DevStage;
}

export function computeBatch(stockingDate: string, now: Date, podHash: number): BatchInfo {
  const ageMs = now.getTime() - new Date(stockingDate).getTime();
  const ageDays = Math.max(0, ageMs / 86400000);

  if (ageDays < 1) {
    // Eggs: walk through dev stages by mapping current wall-clock hour into
    // the 18h egg dev cycle. Each pod offset by its hash so two fresh pods
    // aren't identical.
    const wallH = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const offset = Math.abs(podHash) % 18;
    const devHours = (wallH + offset) % 18;
    let key: DevStage["key"];
    if (devHours < 3) key = "cleavage";
    else if (devHours < 8) key = "blastula";
    else if (devHours < 12) key = "gastrula";
    else if (devHours < 15) key = "eye_spot";
    else key = "hatching";
    const showsEyeSpot = key === "eye_spot" || key === "hatching";
    const hatchEtaHours = 18 - devHours;
    return {
      subject: "eggs",
      ageDays,
      devHours,
      stage: { key, label: STAGE_LABELS[key], showsEyeSpot, hatchEtaHours },
    };
  }

  // Larvae
  const key: DevStage["key"] = ageDays < 2.5 ? "yolk_sac" : "post_larval";
  return {
    subject: "larvae",
    ageDays,
    devHours: 0,
    stage: {
      key,
      label: STAGE_LABELS[key],
      showsEyeSpot: false,
      hatchEtaHours: -((ageDays - 0.75) * 24),
    },
  };
}

export function spawnEggs(n: number, w: number, h: number, seed: number, subject: Subject): EggParticle[] {
  const arr: EggParticle[] = [];
  let s = seed;
  const r = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < n; i++) {
    arr.push({
      x: w * 0.05 + r() * w * 0.9,
      y: h * 0.05 + r() * h * 0.9,
      vx: subject === "larvae" ? (r() - 0.5) * 0.3 : 0,
      vy: subject === "larvae" ? (r() - 0.5) * 0.3 : 0,
      burstCooldown: subject === "larvae" ? r() * 240 : 0,
      oilDroplet: r() < 0.93,
      viable: r() < 0.96,
      seed: Math.floor(r() * 1e6),
    });
  }
  return arr;
}

// Shared drift constants — used by both EggDishView (top-down) and
// HatcherySideView (side) so jitter is identical between the two views.
export const EGG_JITTER = 0.003;     // tiny Brownian drift; eggs look settled
export const EGG_DAMPING = 0.92;
export const LARVA_BURST_SPEED_BASE = 0.18;
export const LARVA_BURST_SPEED_VAR = 0.22;
export const LARVA_BURST_COOLDOWN_BASE_MS = 800;
export const LARVA_BURST_COOLDOWN_VAR_MS = 2200;
export const LARVA_DAMPING = 0.96;

export function stepEggs(particles: EggParticle[], subject: Subject, w: number, h: number, dtMs: number) {
  const dt = Math.min(33, dtMs); // cap at one tick
  for (const p of particles) {
    if (subject === "eggs") {
      // Settled state: extremely faint Brownian drift around current position
      // (no directional bias; eggs essentially float in place).
      p.vx += (Math.random() - 0.5) * EGG_JITTER;
      p.vy += (Math.random() - 0.5) * EGG_JITTER;
      p.vx *= EGG_DAMPING;
      p.vy *= EGG_DAMPING;
    } else {
      // larvae: occasional small forward burst, gentle settling between
      p.burstCooldown -= dt;
      if (p.burstCooldown <= 0) {
        const ang = Math.random() * Math.PI * 2;
        const speed = LARVA_BURST_SPEED_BASE + Math.random() * LARVA_BURST_SPEED_VAR;
        p.vx = Math.cos(ang) * speed;
        p.vy = Math.sin(ang) * speed;
        p.burstCooldown = LARVA_BURST_COOLDOWN_BASE_MS + Math.random() * LARVA_BURST_COOLDOWN_VAR_MS;
      } else {
        p.vx *= LARVA_DAMPING;
        p.vy *= LARVA_DAMPING;
      }
    }
    p.x += p.vx;
    p.y += p.vy;
    // contain inside dish (soft)
    const margin = 8;
    if (p.x < margin) { p.x = margin; p.vx = Math.abs(p.vx) * 0.4; }
    if (p.x > w - margin) { p.x = w - margin; p.vx = -Math.abs(p.vx) * 0.4; }
    if (p.y < margin) { p.y = margin; p.vy = Math.abs(p.vy) * 0.4; }
    if (p.y > h - margin) { p.y = h - margin; p.vy = -Math.abs(p.vy) * 0.4; }
  }
}

export function meanDiameterUm(subject: Subject): { mean: number; std: number } {
  // Asian seabass: eggs ~0.78 mm, yolk-sac larvae body width ~0.4 mm at the head
  return subject === "eggs"
    ? { mean: 780, std: 40 }
    : { mean: 410, std: 60 };
}

export function fmtHatchEta(h: number): string {
  if (h <= 0) {
    const days = Math.floor(-h / 24);
    const hours = Math.floor(-h % 24);
    if (days >= 1) return `Hatched ${days}d ${hours}h ago`;
    return `Hatched ${hours}h ago`;
  }
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `~${hh}h ${mm}m to hatch`;
}
