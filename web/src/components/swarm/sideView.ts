/**
 * Side-view camera physics.
 *
 * Same boids forces as top-down, but with depth-aware behaviors:
 *   - Vertical bias toward mid-column (buoyancy / preferred depth)
 *   - surface_gasping_rate → fish biased toward the top edge
 *   - feeding_response → fish converge near the surface around a feed-drop point,
 *     and falling pellets are visible
 *   - Lateral recycling only (left/right) — fish stay in the water column
 */
import type { BoidParams, Fish } from "./boids";

export interface SideFish extends Fish {
  preferredDepth: number; // 0..1 — where this fish likes to sit (0=surface, 1=bottom)
  // Distance from camera into the scene: 0 = at camera (largest), 1 = far
  // Drives perspective scaling + distance fog for a 3D feel.
  z: number;
  vz: number;
  // Smoothed z used for perspective/fog — lags behind z so vz bursts don't
  // cause instant size jumps (the visual size changes gradually).
  zSmooth: number;
  // Blend factor for front/back silhouette view: 0 = full side profile,
  // 1 = full front/back. Updated smoothly each frame toward the target so
  // the shape change is a gradual cross-fade instead of an abrupt pop.
  viewBlend: number;
}

export interface Pellet {
  x: number;
  y: number;
  vy: number;
  age: number;
}

function gaussSpeedMul(r: () => number): number {
  const u1 = r() || 1e-9;
  const u2 = r();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(0.55, Math.min(1.45, 1.0 + z * 0.22));
}

function tintComponent(r: () => number): number {
  return (r() - 0.5) * 36;
}

export function spawnSide(n: number, w: number, h: number, seed = 1): SideFish[] {
  const arr: SideFish[] = [];
  let s = seed;
  const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = 0; i < n; i++) {
    const mul = gaussSpeedMul(r);
    arr.push({
      x: r() * w,
      y: 0.2 * h + r() * 0.6 * h, // start in mid-column
      vx: (r() - 0.5) * 1.2 * mul,
      vy: (r() - 0.5) * 0.4 * mul,
      alpha: 0.3 + r() * 0.7,
      alphaTarget: 1,
      preferredDepth: 0.3 + r() * 0.45, // 30%–75% depth
      speedMul: mul,
      z: 0.1 + r() * 0.8, // distributed through the depth volume
      vz: 0,
      tintR: tintComponent(r),
      tintG: tintComponent(r),
      tintB: tintComponent(r),
      phaseOffset: r() * Math.PI * 2,
      wanderAngle: r() * Math.PI * 2,
      rotationBias: 0,
      zSmooth: 0.1 + r() * 0.8,
      viewBlend: 0,
    });
  }
  return arr;
}

function recycleSide(f: SideFish, w: number, _h: number, maxSpeed: number) {
  // Re-roll this slot's identity (speed, color, depth-from-camera, beat phase).
  f.speedMul = Math.max(0.55, Math.min(1.45, 1.0 + (Math.random() - 0.5) * 0.5));
  f.tintR = (Math.random() - 0.5) * 36;
  f.tintG = (Math.random() - 0.5) * 36;
  f.tintB = (Math.random() - 0.5) * 36;
  f.z = 0.1 + Math.random() * 0.8;
  f.vz = 0;
  f.phaseOffset = Math.random() * Math.PI * 2;
  f.wanderAngle = Math.random() * Math.PI * 2;
  f.zSmooth = f.z;
  f.viewBlend = 0;
  // Side view: fish always re-enter from left or right (they stay in the column)
  const fromLeft = Math.random() < 0.5;
  const inwardSpeed = maxSpeed * f.speedMul * (0.4 + Math.random() * 0.6);
  if (fromLeft) {
    f.x = -6;
    f.vx = inwardSpeed;
  } else {
    f.x = w + 6;
    f.vx = -inwardSpeed;
  }
  // place at preferred depth-ish on entry
  f.vy = (Math.random() - 0.5) * maxSpeed * 0.3;
  f.alpha = 0;
  f.alphaTarget = 1;
}

export function stepSide(
  fish: SideFish[],
  p: BoidParams,
  w: number,
  h: number,
) {
  const n = fish.length;
  const px2 = p.perception * p.perception;

  for (let i = 0; i < n; i++) {
    const f = fish[i];
    let cx = 0;
    let ax = 0;
    const cy = 0;
    const ay = 0;
    let sx = 0;
    let nNeigh = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const o = fish[j];
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < px2 && d2 > 0) {
        cx += o.x;
        ax += o.vx;
        if (d2 < (p.perception * 0.4) ** 2) {
          sx -= dx / d2;
        }
        nNeigh++;
      }
    }
    if (nNeigh > 0) {
      cx = cx / nNeigh - f.x;
      ax = ax / nNeigh;
      const cm = Math.hypot(cx, cy) || 1;
      const am = Math.hypot(ax, ay) || 1;
      // Side-view Y-lock: fish stay at their spawn depth and swim purely
      // horizontal. Only X contributions of cohesion / alignment / separation
      // are applied. Lateral detail in the school still reads, but vertically
      // the canvas behaves like clean swim lanes.
      f.vx += (cx / cm) * 0.04 * p.cohesion;
      f.vx += (ax / am - f.vx) * 0.04 * p.alignment;
      f.vx += sx * 0.6 * p.separation;
    }
    // X jitter only — Y is locked.
    f.vx += (Math.random() - 0.5) * p.jitter;
    // Y velocity always zero
    f.vy = 0;
    // speed clamp — per-fish multiplier
    const personalMax = p.maxSpeed * f.speedMul;
    const sp = Math.hypot(f.vx, f.vy) || 0.001;
    if (sp > personalMax) {
      f.vx = (f.vx / sp) * personalMax;
      f.vy = (f.vy / sp) * personalMax;
    }
    // z (towards/away from camera) — continuous gentle drift plus stronger
    // occasional bursts so fish visibly charge toward / away from the lens
    // and trigger the front/back silhouette view.
    f.vz += (Math.random() - 0.5) * 0.0008;
    f.vz *= 0.96;
    if (Math.random() < 0.006) {
      f.vz = (Math.random() < 0.5 ? -1 : 1) * (0.018 + Math.random() * 0.010);
    }
    f.z += f.vz;
    if (f.z < 0.05) { f.z = 0.05; f.vz = Math.abs(f.vz) * 0.4; }
    if (f.z > 0.95) { f.z = 0.95; f.vz = -Math.abs(f.vz) * 0.4; }

    // Smooth z for visual use — lags ~25 frames behind, dampening size jumps.
    f.zSmooth += (f.z - f.zSmooth) * 0.0004;
    // Blend toward front/back view when vz clearly exceeds threshold, otherwise toward side.
    const blendTarget = Math.abs(f.vz) > 0.010 ? 1 : 0;
    f.viewBlend += (blendTarget - f.viewBlend) * 0.06;

    f.x += f.vx;
    // f.y stays locked to spawn depth (Y-lock)

    // edge fade on left/right only
    const fadeBuffer = 22;
    const dEdge = Math.min(f.x, w - f.x);
    if (dEdge < fadeBuffer) {
      f.alphaTarget = Math.max(0, dEdge / fadeBuffer);
    } else {
      f.alphaTarget = 1;
    }
    f.alpha += (f.alphaTarget - f.alpha) * 0.08;

    // recycle if fully off side
    const outset = 14;
    if ((f.x < -outset && f.vx <= 0) || (f.x > w + outset && f.vx >= 0)) {
      recycleSide(f, w, h, p.maxSpeed);
    }
  }
}

export function spawnPellet(w: number): Pellet {
  return {
    x: w * (0.42 + Math.random() * 0.16),
    y: -4,
    vy: 0.6 + Math.random() * 0.5,
    age: 0,
  };
}

export function stepPellets(pellets: Pellet[], h: number) {
  for (const p of pellets) {
    p.y += p.vy;
    p.age++;
  }
  // remove pellets past bottom
  for (let i = pellets.length - 1; i >= 0; i--) {
    if (pellets[i].y > h + 4) pellets.splice(i, 1);
  }
}

export interface DepthMetrics {
  meanDepthPct: number;
  surfaceFraction: number;
  bottomFraction: number;
  spreadPct: number;
}

export function depthMetrics(fish: SideFish[], h: number): DepthMetrics {
  if (!fish.length) return { meanDepthPct: 0, surfaceFraction: 0, bottomFraction: 0, spreadPct: 0 };
  let sum = 0;
  let surface = 0;
  let bottom = 0;
  for (const f of fish) {
    const d = f.y / h;
    sum += d;
    if (d < 0.20) surface++;
    if (d > 0.80) bottom++;
  }
  const mean = sum / fish.length;
  let v = 0;
  for (const f of fish) {
    const d = f.y / h;
    v += (d - mean) ** 2;
  }
  const sd = Math.sqrt(v / fish.length);
  return {
    meanDepthPct: mean * 100,
    surfaceFraction: (surface / fish.length) * 100,
    bottomFraction: (bottom / fish.length) * 100,
    spreadPct: sd * 100,
  };
}
