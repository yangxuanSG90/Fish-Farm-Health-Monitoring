/**
 * Lightweight boids — drives mock fish swarm visualization.
 * Parameters are tuned by simulator CV metrics (activity, schooling, gasping, feeding response).
 */

export interface BoidParams {
  cohesion: number;        // [0..1]
  alignment: number;       // [0..1]
  separation: number;      // [0..1]
  maxSpeed: number;        // px/frame
  perception: number;      // px
  verticalBias: number;    // [-1..1] — positive = up
  feedTarget: { x: number; y: number; weight: number } | null;
  jitter: number;          // [0..1]
}

export interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;       // 0..1 — current opacity
  alphaTarget: number; // 0..1 — target opacity for smoothing
  // Per-fish speed multiplier (~0.55..1.45) so individuals don't swim in
  // lockstep. Bigger fish are usually slower-cruising, smaller fish quicker.
  speedMul: number;
  // Per-fish RGB tint offsets (each ~-18..+18) — gives subtle individual color
  // variation across the school without losing species identity.
  tintR: number;
  tintG: number;
  tintB: number;
  // Random phase offset (0..2π) for the tail-beat sine, so the school doesn't
  // beat in lockstep. Re-rolled on recycle.
  phaseOffset: number;
  // Depth in the water column: 0 = surface (large, bright, warm), 1 = deep
  // (small, dim, blue-shifted). Assigned once on spawn, never changed.
  z: number;
  // Slowly-drifting exploration heading (radians). Each step this angle
  // random-walks by a small amount and applies a gentle force in that direction,
  // so fish gradually explore the whole canvas instead of pooling at center.
  wanderAngle: number;
  // Fixed rotation applied to the velocity vector each step (radians).
  // 0 for healthy fish. Non-zero simulates the corkscrew swimming pattern
  // associated with viral neurological damage (e.g. nodavirus / VER).
  // Positive = CCW spiral, negative = CW spiral.
  rotationBias: number;
}

export function defaultParams(): BoidParams {
  return {
    cohesion: 0.6,
    alignment: 0.5,
    separation: 0.7,
    maxSpeed: 1.4,
    perception: 50,
    verticalBias: 0,
    feedTarget: null,
    jitter: 0.04,
  };
}

export function paramsFromCV(cv: { activity_index: number; schooling_tightness: number; surface_gasping: number; feeding_response: number }, w: number, h: number): BoidParams {
  const params = defaultParams();
  params.cohesion = 0.2 + cv.schooling_tightness * 0.7;
  params.alignment = 0.2 + cv.schooling_tightness * 0.6;
  params.separation = 0.5 + (1 - cv.schooling_tightness) * 0.4;
  params.maxSpeed = 0.6 + cv.activity_index * 1.8;
  params.perception = 30 + cv.schooling_tightness * 50;
  params.verticalBias = cv.surface_gasping * 0.8;
  params.jitter = 0.02 + cv.surface_gasping * 0.10;
  // Feed-target convergence removed — no feeding events are simulated.
  params.feedTarget = null;
  return params;
}

function gaussSpeedMul(r: () => number): number {
  // Box-Muller-lite around mean 1.0, std 0.22, clamped to [0.55, 1.45].
  const u1 = r() || 1e-9;
  const u2 = r();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(0.55, Math.min(1.45, 1.0 + z * 0.22));
}

function tintComponent(r: () => number): number {
  return (r() - 0.5) * 36; // ±18
}

export function spawn(n: number, w: number, h: number, seed = 1): Fish[] {
  const arr: Fish[] = [];
  let s = seed;
  const r = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < n; i++) {
    const mul = gaussSpeedMul(r);
    arr.push({
      x: r() * w,
      y: r() * h,
      vx: (r() - 0.5) * 1.5 * mul,
      vy: (r() - 0.5) * 1.5 * mul,
      alpha: 0.3 + r() * 0.7,
      alphaTarget: 1,
      speedMul: mul,
      tintR: tintComponent(r),
      tintG: tintComponent(r),
      tintB: tintComponent(r),
      phaseOffset: r() * Math.PI * 2,
      z: 0.05 + r() * 0.75, // surface (0.05) to deep (0.80)
      wanderAngle: r() * Math.PI * 2,
      rotationBias: 0,
    });
  }
  // Inject 1–2 neurologically compromised fish (corkscrew swimming).
  // One spirals CCW, one CW — makes both detectable and visually distinct.
  if (n >= 2) { arr[n - 1].rotationBias =  0.065; arr[n - 1].z = 0.45; }
  if (n >= 3) { arr[n - 2].rotationBias = -0.065; arr[n - 2].z = 0.40; }
  return arr;
}

/**
 * Respawn a fish at a random edge, drifting inward, with alpha=0 so it fades in
 * over the next ~30 frames as it enters frame. Mimics fish swimming into the
 * camera's field of view from a larger enclosure.
 */
function recycle(f: Fish, w: number, h: number, maxSpeed: number) {
  // Re-roll this slot's speed multiplier and color tint so the recycled fish reads as fresh.
  f.speedMul = Math.max(0.55, Math.min(1.45, 1.0 + (Math.random() - 0.5) * 0.5));
  f.tintR = (Math.random() - 0.5) * 36;
  f.tintG = (Math.random() - 0.5) * 36;
  f.tintB = (Math.random() - 0.5) * 36;
  f.phaseOffset = Math.random() * Math.PI * 2;
  f.wanderAngle = Math.random() * Math.PI * 2;
  const edge = Math.floor(Math.random() * 4);
  const inset = 4;
  const inwardSpeed = maxSpeed * f.speedMul * (0.4 + Math.random() * 0.6);
  switch (edge) {
    case 0: // top — move down
      f.x = Math.random() * w;
      f.y = -inset;
      f.vx = (Math.random() - 0.5) * maxSpeed * 0.6;
      f.vy = inwardSpeed;
      break;
    case 1: // right — move left
      f.x = w + inset;
      f.y = Math.random() * h;
      f.vx = -inwardSpeed;
      f.vy = (Math.random() - 0.5) * maxSpeed * 0.6;
      break;
    case 2: // bottom — move up
      f.x = Math.random() * w;
      f.y = h + inset;
      f.vx = (Math.random() - 0.5) * maxSpeed * 0.6;
      f.vy = -inwardSpeed;
      break;
    default: // left — move right
      f.x = -inset;
      f.y = Math.random() * h;
      f.vx = inwardSpeed;
      f.vy = (Math.random() - 0.5) * maxSpeed * 0.6;
  }
  f.alpha = 0;
  f.alphaTarget = 1;
}

export function step(fish: Fish[], p: BoidParams, w: number, h: number) {
  const n = fish.length;
  const px2 = p.perception * p.perception;
  for (let i = 0; i < n; i++) {
    const f = fish[i];
    let cx = 0, cy = 0;            // cohesion accumulator
    let ax = 0, ay = 0;            // alignment accumulator
    let sx = 0, sy = 0;            // separation accumulator
    let nNeigh = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const o = fish[j];
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < px2 && d2 > 0) {
        cx += o.x; cy += o.y;
        ax += o.vx; ay += o.vy;
        if (d2 < (p.perception * 0.4) ** 2) {
          sx -= dx / d2; sy -= dy / d2;
        }
        nNeigh++;
      }
    }
    if (nNeigh > 0) {
      // cohesion: steer toward center
      cx = cx / nNeigh - f.x;
      cy = cy / nNeigh - f.y;
      const cm = Math.hypot(cx, cy) || 1;
      // alignment
      ax = ax / nNeigh;
      ay = ay / nNeigh;
      const am = Math.hypot(ax, ay) || 1;

      f.vx += (cx / cm) * 0.04 * p.cohesion;
      f.vy += (cy / cm) * 0.04 * p.cohesion;
      f.vx += (ax / am - f.vx) * 0.04 * p.alignment;
      f.vy += (ay / am - f.vy) * 0.04 * p.alignment;
      f.vx += sx * 0.6 * p.separation;
      f.vy += sy * 0.6 * p.separation;
    }
    // vertical bias (gasping)
    f.vy -= p.verticalBias * 0.05;
    // feed target
    if (p.feedTarget) {
      const dx = p.feedTarget.x - f.x;
      const dy = p.feedTarget.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx += (dx / d) * 0.10 * p.feedTarget.weight;
      f.vy += (dy / d) * 0.10 * p.feedTarget.weight;
    }
    // jitter
    f.vx += (Math.random() - 0.5) * p.jitter;
    f.vy += (Math.random() - 0.5) * p.jitter;
    // Wander: slowly drift the desired heading, then nudge velocity toward it.
    // This gives each fish independent exploration intent so the school roams the
    // whole canvas instead of pooling at center.
    f.wanderAngle += (Math.random() - 0.5) * 0.10;
    const wF = 0.14 * p.maxSpeed;
    f.vx += Math.cos(f.wanderAngle) * wF;
    f.vy += Math.sin(f.wanderAngle) * wF;

    // Soft boundary — only pulls fish inward once they near the edge (outer 25%
    // of canvas). Much weaker than the old center-pull so fish can explore freely.
    const cxx = w * 0.5;
    const cyy = h * 0.5;
    const halfDiag = Math.hypot(w * 0.5, h * 0.5) || 1;
    const dxC = cxx - f.x;
    const dyC = cyy - f.y;
    const distC = Math.hypot(dxC, dyC) || 1;
    const tFromCenter = distC / halfDiag;
    const edgeFactor = Math.max(0, tFromCenter - 0.75) / 0.25; // 0 inside 75%, ramps to 1 at edge
    const centerPull = edgeFactor * edgeFactor * p.maxSpeed * 0.35;
    f.vx += (dxC / distC) * centerPull;
    f.vy += (dyC / distC) * centerPull;
    // speed clamp — per-fish multiplier so individuals cruise at different speeds
    const personalMax = p.maxSpeed * f.speedMul;
    const sp = Math.hypot(f.vx, f.vy) || 0.001;
    if (sp > personalMax) {
      f.vx = (f.vx / sp) * personalMax;
      f.vy = (f.vy / sp) * personalMax;
    }
    // Neurological rotation bias — rotates velocity vector by a fixed angle
    // each step, producing a persistent corkscrew spiral in compromised fish.
    if (f.rotationBias !== 0) {
      const cos = Math.cos(f.rotationBias);
      const sin = Math.sin(f.rotationBias);
      const rvx = f.vx * cos - f.vy * sin;
      const rvy = f.vx * sin + f.vy * cos;
      f.vx = rvx;
      f.vy = rvy;
    }
    // No wall bounce — fish freely cross the camera frame.
    f.x += f.vx;
    f.y += f.vy;

    // Edge fade: as fish approach a frame edge, fade their alpha toward 0;
    // as they re-enter, fade toward 1. The camera has a finite field of view —
    // fish naturally swim in and out of frame.
    const fadeBuffer = 22;
    const dEdge = Math.min(f.x, w - f.x, f.y, h - f.y);
    if (dEdge < fadeBuffer) {
      f.alphaTarget = Math.max(0, dEdge / fadeBuffer);
    } else {
      f.alphaTarget = 1;
    }
    // smooth alpha toward target
    f.alpha += (f.alphaTarget - f.alpha) * 0.08;

    // Once fully out of frame and moving outward, recycle into a fresh entry.
    const outset = 14;
    const outOfFrame =
      (f.x < -outset && f.vx <= 0) ||
      (f.x > w + outset && f.vx >= 0) ||
      (f.y < -outset && f.vy <= 0) ||
      (f.y > h + outset && f.vy >= 0);
    if (outOfFrame) {
      recycle(f, w, h, p.maxSpeed);
    }
  }
}

export function classifyMovement(p: BoidParams, fish: Fish[]): { label: string; tone: "good" | "warn" | "bad" | "accent" } {
  const meanSpeed = fish.reduce((a, f) => a + Math.hypot(f.vx, f.vy), 0) / Math.max(1, fish.length);
  if (p.verticalBias > 0.4) return { label: "Gasping", tone: "bad" };
  if (p.cohesion > 0.7 && meanSpeed < p.maxSpeed * 0.7) return { label: "Schooling", tone: "good" };
  if (p.cohesion < 0.4) return { label: "Dispersed", tone: "warn" };
  return { label: "Foraging", tone: "good" };
}
