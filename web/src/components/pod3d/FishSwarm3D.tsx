import { useRef, useMemo, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  spawn,
  step,
  defaultParams,
  paramsFromCV,
  type Fish,
  type BoidParams,
} from "../swarm/boids";
import { getCurrentValue } from "../../lib/simulator";
import { POD_BY_ID } from "../../lib/seed";
import { drawFish } from "../swarm/fishRender";
import { generateMeta, classifyFishMovement, type FishMeta } from "../swarm/fishMeta";
import type { PodDimensions } from "./podDimensions";

const VIRTUAL_W = 400;
const VIRTUAL_H = 300;
const GRID_N    = 12;

const BRIGHT_BOTH = 1.00;
const BRIGHT_ONE  = 0.50;
const BRIGHT_NONE = 0.22;
const FILTER_DIM  = 0.05; // opacity for fish that don't match active filters

export interface FishFilters {
  movement: string[]; // "SCHOOLING" | "CRUISING" | "FORAGING" | "DRIFTING"
  health:   string[]; // "HEALTHY" | "MILD" | "ATTENTION"
  depth:    string[]; // "SURFACE" | "MID" | "BOTTOM"
  cameras:  string[]; // "CAM-A" | "CAM-B"
}
export const EMPTY_FILTERS: FishFilters = { movement: [], health: [], depth: [], cameras: [] };

function fishCount(stage: string): number {
  switch (stage) {
    case "broodstock": return 235;  // 168 × 1.40
    case "hatchery":   return 420;  // 300 × 1.40
    case "nursery":    return 504;  // 360 × 1.40
    default:           return 630;  // 450 × 1.40 (growout)
  }
}

function stageBaseRGB(stage: string): [number, number, number] {
  switch (stage) {
    case "growout":    return [255, 210, 150];
    case "broodstock": return [255, 225, 185];
    case "nursery":    return [210, 235, 255];
    default:           return [215, 230, 250];
  }
}

// Returns true if world point (px,py,pz) lies inside the truncated cone defined
// by apex→target axis with the given half-angle. Depth is strictly clamped to
// the apex-to-target distance, matching the visible frustum pyramid.
function insideCone(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  tx: number, ty: number, tz: number,
  halfAngleDeg: number
): boolean {
  const dX = tx - ax, dY = ty - ay, dZ = tz - az;
  const depth = Math.sqrt(dX * dX + dY * dY + dZ * dZ);
  if (depth < 1e-6) return false;
  const inv  = 1 / depth;
  const dirX = dX * inv, dirY = dY * inv, dirZ = dZ * inv;
  const eX = px - ax, eY = py - ay, eZ = pz - az;
  const proj = eX * dirX + eY * dirY + eZ * dirZ;
  if (proj < 0 || proj > depth) return false;
  const eLen = Math.sqrt(eX * eX + eY * eY + eZ * eZ);
  if (eLen < 1e-6) return true; // point exactly at apex
  return (proj / eLen) >= Math.cos(halfAngleDeg * Math.PI / 180);
}

// Side-view texture: uses shared drawFish renderer, 256×128, white base so
// material.color handles per-fish depth+frustum tinting (multiplicative).
// Fish nose points right (+X), matching the 3D group's local +X axis.
function createFishSideTexture(): THREE.CanvasTexture {
  const W = 256, H = 128;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  // Offset toward right so tail (extends ~1.85×bodyR left) and snout
  // (extends ~1.22×bodyR right) both fit with equal margin.
  ctx.save();
  ctx.translate(W * 0.602, H * 0.516);
  drawFish(ctx, {
    view: "side",
    bodyR:  80,
    bodyR2: 24,
    baseR: 255, baseG: 255, baseB: 255,
    speed: 0.4,
    phaseOffset: Math.PI * 0.35, // mid-tail-beat static pose
    timeMs: 0,
  });
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

// Top-down texture: dorsal view, nose right, fins spread in Y (maps to world Z
// after the baked rotateX(-π/2) on topGeo).
function createFishTopTexture(): THREE.CanvasTexture {
  const W = 256, H = 128;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.save();
  ctx.translate(W * 0.602, H * 0.500);
  drawFish(ctx, {
    view: "topdown",
    bodyR:  80,
    bodyR2: 15,  // fish are narrower seen from above
    baseR: 255, baseG: 255, baseB: 255,
    speed: 0.4,
    phaseOffset: Math.PI * 0.35,
    timeMs: 0,
  });
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

// Detection box: corner-tick style, 2:1 canvas, confidence label top-left
function makeDetectTexture(conf: number): THREE.CanvasTexture {
  const W = 128, H = 64;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;

  ctx.strokeStyle = "rgb(82, 199, 247)";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "square";
  const tk = 14;
  ctx.beginPath();
  ctx.moveTo(3, 3 + tk);       ctx.lineTo(3, 3);       ctx.lineTo(3 + tk, 3);
  ctx.moveTo(W - 3 - tk, 3);   ctx.lineTo(W - 3, 3);   ctx.lineTo(W - 3, 3 + tk);
  ctx.moveTo(3, H - 3 - tk);   ctx.lineTo(3, H - 3);   ctx.lineTo(3 + tk, H - 3);
  ctx.moveTo(W - 3 - tk, H - 3); ctx.lineTo(W - 3, H - 3); ctx.lineTo(W - 3, H - 3 - tk);
  ctx.stroke();

  ctx.fillStyle = "rgb(82, 199, 247)";
  ctx.font = "bold 13px monospace";
  ctx.fillText(conf.toFixed(2), 5, 18);

  return new THREE.CanvasTexture(c);
}

function clampByte(n: number) {
  return Math.max(0, Math.min(1, n / 255));
}

interface FishPair {
  group:   THREE.Group;
  side:    THREE.Mesh;
  top:     THREE.Mesh;
  sideMat: THREE.MeshBasicMaterial;
  topMat:  THREE.MeshBasicMaterial;
}

export interface HoveredFishInfo {
  index:          number;
  wx:             number;
  wy:             number;
  wz:             number;
  depthFrac:      number; // 0 = surface, 1 = bottom
  speed:          number; // boid speed magnitude (virtual units/frame)
  inA:            boolean;
  inB:            boolean;
  meta:           FishMeta;
  colorR:         number; // 0-255, actual render color (stage + depth lerp)
  colorG:         number;
  colorB:         number;
  corkscrewScore: number; // |EMA|, 0 = healthy → 1 = confirmed spiral
  isSick:         boolean; // has rotationBias ≠ 0
}

interface FishSwarm3DProps {
  podId:               string;
  dims:                PodDimensions;
  showDetections:      boolean;
  showDensity:         boolean;
  frozen:              boolean;
  filters?:            FishFilters;
  onHover?:            (info: HoveredFishInfo | null) => void;
  onCorkscrewCount?:   (count: number) => void;
}

export function FishSwarm3D({ podId, dims, showDetections, showDensity, frozen, filters = EMPTY_FILTERS, onHover, onCorkscrewCount }: FishSwarm3DProps) {
  const pod   = POD_BY_ID[podId]!;
  const count = fishCount(pod.stage);

  const podW = dims.kind === "cylinder" ? dims.radius * 2 : dims.width;
  const podD = dims.kind === "cylinder" ? dims.radius * 2 : dims.depth;
  const podH = dims.height;

  // Camera geometry — mirrors CameraFrustums.tsx exactly
  const podCenterY = podH / 2;
  const extent     = dims.kind === "cylinder" ? dims.radius : Math.max(dims.width, dims.depth) / 2;
  const camA = { ax: 0, ay: podH + 2.0, az: 0, tx: 0, ty: podCenterY, tz: 0, half: 40 };
  const camB = { ax: extent + 2.2, ay: podCenterY, az: 0, tx: 0, ty: podCenterY, tz: 0, half: 35 };

  const fishRef   = useRef<Fish[]>([]);
  const paramsRef = useRef<BoidParams>(defaultParams());
  const metasRef  = useRef<FishMeta[]>([]);

  const pairsRef    = useRef<FishPair[]>([]);
  const groupRef    = useRef<THREE.Group>(null!);

  const detectGroupRef   = useRef<THREE.Group>(null!);
  const detectSpritesRef = useRef<THREE.Sprite[]>([]);
  const detIndicesRef    = useRef<number[]>([]);

  const densityGroupRef  = useRef<THREE.Group>(null!);
  const densityTexRef    = useRef<THREE.CanvasTexture | null>(null);
  const densityCtxRef    = useRef<CanvasRenderingContext2D | null>(null);
  const densityGridRef   = useRef(new Uint16Array(GRID_N * GRID_N));
  const filterResultRef  = useRef(new Uint8Array(0)); // 1 = passes filter, 0 = dimmed

  // ── Corkscrew detection ────────────────────────────────────────────────────
  // Helix angle accumulates each frame for sick fish; badge fires after ~1.5 spirals
  const TRAIL_LEN = 130;
  const sickIdxRef   = useRef<number[]>([]);          // indices of fish with rotationBias≠0
  const prevCorkCntRef = useRef<number>(0);
  const onCorkRef    = useRef(onCorkscrewCount);
  useEffect(() => { onCorkRef.current = onCorkscrewCount; }, [onCorkscrewCount]);

  // Vertical oscillation phase for 3D helix effect on sick fish
  const helixAngleRef = useRef<Float32Array>(new Float32Array(0));

  // Trail line objects (one per sick fish)
  const trailGroupRef = useRef<THREE.Group>(null!);
  const trailGeosRef  = useRef<THREE.BufferGeometry[]>([]);
  const trailMatsRef  = useRef<THREE.LineBasicMaterial[]>([]);
  const trailBufRef   = useRef<Float32Array[]>([]);  // [TRAIL_LEN × 3] each
  const trailHeadRef  = useRef<number[]>([]);
  const trailCntRef   = useRef<number[]>([]);

  const { raycaster, pointer, camera } = useThree();
  const _pickPt   = useMemo(() => new THREE.Vector3(), []);
  const _pickCp   = useMemo(() => new THREE.Vector3(), []);
  const lastHoverIdxRef = useRef<number>(-1);
  const onHoverRef      = useRef(onHover);
  useEffect(() => { onHoverRef.current = onHover; }, [onHover]);

  const sideTex = useMemo(() => createFishSideTexture(), []);
  const topTex  = useMemo(() => createFishTopTexture(),  []);

  const sideGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const topGeo  = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useEffect(() => {
    return () => { sideGeo.dispose(); topGeo.dispose(); sideTex.dispose(); topTex.dispose(); };
  }, [sideGeo, topGeo, sideTex, topTex]);

  useEffect(() => {
    const fish = spawn(count, VIRTUAL_W, VIRTUAL_H, podId.charCodeAt(0) + count);
    fishRef.current = fish;
    metasRef.current = Array.from({ length: count }, (_, i) =>
      generateMeta(podId, i, 0, pod.stage)
    );
    helixAngleRef.current = new Float32Array(count);
    // Offset the two sick fish helices so they're out of phase
    const sick = fish.reduce((a, f, i) => { if (f.rotationBias !== 0) a.push(i); return a; }, [] as number[]);
    sick.forEach((idx, k) => { helixAngleRef.current[idx] = k * Math.PI; });
    sickIdxRef.current = sick;
    prevCorkCntRef.current = 0;
  }, [count, podId, pod.stage]);

  useEffect(() => {
    const cv = {
      activity_index:      getCurrentValue(podId, "activity_index")      ?? 0.5,
      schooling_tightness: getCurrentValue(podId, "schooling_tightness") ?? 0.78,
      surface_gasping:     getCurrentValue(podId, "surface_gasping")     ?? 0.05,
      feeding_response:    getCurrentValue(podId, "feeding_response")    ?? 0.3,
    };
    const p = paramsFromCV(cv, VIRTUAL_W, VIRTUAL_H);
    p.maxSpeed  *= 0.14;
    p.jitter    *= 0.04;
    p.cohesion   = Math.min(1.0, p.cohesion  * 0.92);
    p.alignment  = Math.min(1.0, p.alignment * 0.88);
    p.separation *= 0.65;
    paramsRef.current = p;
  }, [podId]);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    pairsRef.current.forEach(p => { p.sideMat.dispose(); p.topMat.dispose(); });
    pairsRef.current = [];
    while (group.children.length) group.remove(group.children[0]);

    for (let i = 0; i < count; i++) {
      const sideMat = new THREE.MeshBasicMaterial({ map: sideTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const topMat  = new THREE.MeshBasicMaterial({ map: topTex,  transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sideGeo, sideMat));
      g.add(new THREE.Mesh(topGeo,  topMat));
      group.add(g);
      pairsRef.current.push({ group: g, side: g.children[0] as THREE.Mesh, top: g.children[1] as THREE.Mesh, sideMat, topMat });
    }
    return () => {
      pairsRef.current.forEach(p => { p.sideMat.dispose(); p.topMat.dispose(); });
      pairsRef.current = [];
    };
  }, [count, sideGeo, topGeo, sideTex, topTex]);

  // Detection sprites: ~55% of fish indices, shown only when in ≥1 frustum
  useEffect(() => {
    const dg = detectGroupRef.current;
    if (!dg) return;
    detectSpritesRef.current.forEach(s => {
      (s.material as THREE.SpriteMaterial).map?.dispose();
      (s.material as THREE.SpriteMaterial).dispose();
    });
    detectSpritesRef.current = [];
    while (dg.children.length) dg.remove(dg.children[0]);

    const indices: number[] = [];
    for (let i = 0; i < count; i++) {
      if ((i * 73) % 100 > 45) indices.push(i); // ~55%
    }
    detIndicesRef.current = indices;

    for (let k = 0; k < indices.length; k++) {
      const conf = 0.78 + ((indices[k] * 47) % 21) / 100;
      const mat  = new THREE.SpriteMaterial({
        map: makeDetectTexture(Math.min(0.98, conf)),
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      dg.add(sprite);
      detectSpritesRef.current.push(sprite);
    }
    return () => {
      detectSpritesRef.current.forEach(s => {
        (s.material as THREE.SpriteMaterial).map?.dispose();
        (s.material as THREE.SpriteMaterial).dispose();
      });
      detectSpritesRef.current = [];
    };
  }, [count]);

  useEffect(() => {
    const dg = densityGroupRef.current;
    if (!dg) return;
    while (dg.children.length) dg.remove(dg.children[0]);
    densityTexRef.current?.dispose();

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GRID_N * 20;
    densityCtxRef.current = canvas.getContext("2d");

    const tex  = new THREE.CanvasTexture(canvas);
    densityTexRef.current = tex;

    const geo  = new THREE.PlaneGeometry(podW, podD);
    const mat  = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.05;
    dg.add(mesh);

    return () => {
      tex.dispose(); geo.dispose(); mat.dispose();
      densityTexRef.current = null;
      densityCtxRef.current = null;
      while (dg.children.length) dg.remove(dg.children[0]);
    };
  }, [podW, podD]);

  // Trail geometry — one Line per sick fish, rebuilt only when count changes
  useEffect(() => {
    const tg = trailGroupRef.current;
    trailGeosRef.current.forEach(g => g.dispose());
    trailMatsRef.current.forEach(m => m.dispose());
    trailGeosRef.current = [];
    trailMatsRef.current = [];
    trailBufRef.current  = [];
    trailHeadRef.current = [];
    trailCntRef.current  = [];
    while (tg?.children.length) tg.remove(tg.children[0]);

    const sickCount = sickIdxRef.current.length || 2; // fallback before fish spawn
    for (let k = 0; k < sickCount; k++) {
      const geo = new THREE.BufferGeometry();
      // Ring buffer and geometry buffer MUST be separate arrays.
      // The reorder step reads from ringBuf[slot] while writing to geoBuf[p];
      // if they alias (same Float32Array), reads corrupt writes-still-to-come
      // and the trail degenerates to two alternating points (straight line).
      const ringBuf = new Float32Array(TRAIL_LEN * 3); // ring buffer — read/write by render loop
      const geoBuf  = new Float32Array(TRAIL_LEN * 3); // geometry output — written by reorder, read by GPU
      geo.setAttribute("position", new THREE.BufferAttribute(geoBuf, 3));
      geo.setDrawRange(0, 0);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(1.0, 0.22, 0.08),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      tg?.add(line);
      trailGeosRef.current.push(geo);
      trailMatsRef.current.push(mat);
      trailBufRef.current.push(ringBuf);
      trailHeadRef.current.push(0);
      trailCntRef.current.push(0);
    }
    return () => {
      trailGeosRef.current.forEach(g => g.dispose());
      trailMatsRef.current.forEach(m => m.dispose());
      while (tg?.children.length) tg.remove(tg.children[0]);
    };
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    const fish = fishRef.current;
    if (!fish.length) return;

    const params = paramsRef.current;

    if (!frozen) {
      // Circular schooling nudge
      const cxC = VIRTUAL_W / 2, cyC = VIRTUAL_H / 2;
      const circleForce = params.maxSpeed * 0.30;
      for (let i = 0; i < fish.length; i++) {
        const f = fish[i];
        const dx = f.x - cxC, dy = f.y - cyC;
        const dist = Math.hypot(dx, dy) || 1;
        f.vx += (-dy / dist) * circleForce;
        f.vy += ( dx / dist) * circleForce;
      }
      step(fish, params, VIRTUAL_W, VIRTUAL_H);
    }

    const pairs    = pairsRef.current;
    const n        = Math.min(fish.length, pairs.length);
    const baseSize = dims.kind === "cylinder" ? dims.radius * 0.0325 : dims.width * 0.029;
    const [deepR, deepG, deepB] = [100, 145, 195];
    const [baseR, baseG, baseB] = stageBaseRGB(pod.stage);

    // Map boid coords → clamped 3D world position
    function toWorld(f: Fish): [number, number, number] {
      let wx = (f.x / VIRTUAL_W - 0.5) * podW;
      const wy = (1 - f.z) * podH;
      let wz = (f.y / VIRTUAL_H - 0.5) * podD;
      if (dims.kind === "cylinder") {
        const d = Math.hypot(wx, wz);
        if (d > dims.radius) { const s = dims.radius / d; wx *= s; wz *= s; }
      } else {
        wx = Math.max(-dims.width / 2, Math.min(dims.width / 2, wx));
        wz = Math.max(-dims.depth / 2, Math.min(dims.depth / 2, wz));
      }
      return [wx, wy, wz];
    }

    // ── Filter bookkeeping ─────────────────────────────────────────────────
    const cohesion = paramsRef.current.cohesion;
    const hasFilter = filters.movement.length > 0 || filters.health.length > 0 ||
                      filters.depth.length > 0    || filters.cameras.length > 0;
    if (filterResultRef.current.length !== n) {
      filterResultRef.current = new Uint8Array(n);
      filterResultRef.current.fill(1);
    }

    // ── Fish X-cards + pick test ───────────────────────────────────────────
    raycaster.setFromCamera(pointer, camera);
    const pickRadius = baseSize * 6;
    let bestDist = Infinity, bestIdx = -1;
    let bestInA = false, bestInB = false, bestDepth = 0, bestSpeed = 0;

    for (let i = 0; i < n; i++) {
      const f    = fish[i];
      const pair = pairs[i];
      const [wx, wy, wz] = toWorld(f);

      // ── Corkscrew: true 3D helix ───────────────────────────────────────
      // Radius = 1 fish-height. Y oscillates sin(φ), lateral (⊥ to travel) cos(φ) — 90° phase offset gives helix not sine wave.
      let wxFinal = wx, wyFinal = wy, wzFinal = wz;
      if (f.rotationBias !== 0) {
        if (!frozen) helixAngleRef.current[i] += Math.abs(f.rotationBias) * 0.9;
        const φ   = helixAngleRef.current[i];
        const r   = baseSize * 0.42;                  // ~1 fish-height
        const yaw = Math.atan2(-f.vy, f.vx);          // fish heading in XZ
        wyFinal = Math.max(0.05, Math.min(podH * 0.95, wy + Math.sin(φ) * r));
        wxFinal = wx - Math.sin(yaw) * Math.cos(φ) * r;
        wzFinal = wz + Math.cos(yaw) * Math.cos(φ) * r;
      }

      pair.group.position.set(wxFinal, wyFinal, wzFinal);
      pair.group.rotation.y = Math.atan2(-f.vy, f.vx);

      // Frustum-based brightness tier
      const inA = insideCone(wx, wy, wz, camA.ax, camA.ay, camA.az, camA.tx, camA.ty, camA.tz, camA.half);
      const inB = insideCone(wx, wy, wz, camB.ax, camB.ay, camB.az, camB.tx, camB.ty, camB.tz, camB.half);
      const bm  = (inA && inB) ? BRIGHT_BOTH : (inA || inB) ? BRIGHT_ONE : BRIGHT_NONE;

      // Hovered fish: scale up and force full brightness
      const isHovered = i === lastHoverIdxRef.current;
      const scaleMul  = isHovered ? 1.5 : 1.0;
      const len = baseSize * scaleMul;
      pair.side.scale.set(len, len * 0.42, 1);
      pair.top.scale.set( len, 1,          len * 0.30);

      // Filter check — runs before color to allow early dim
      let passes = true;
      if (hasFilter) {
        if (filters.movement.length > 0) {
          const mv = classifyFishMovement(Math.hypot(f.vx, f.vy), cohesion, 0).label;
          if (!filters.movement.includes(mv)) passes = false;
        }
        if (passes && filters.health.length > 0) {
          const m = metasRef.current[i];
          const hl = !m || m.health >= 90 ? "HEALTHY" : m.health >= 80 ? "MILD" : "ATTENTION";
          if (!filters.health.includes(hl)) passes = false;
        }
        if (passes && filters.depth.length > 0) {
          const db = f.z < 0.20 ? "SURFACE" : f.z < 0.60 ? "MID" : "BOTTOM";
          if (!filters.depth.includes(db)) passes = false;
        }
        if (passes && filters.cameras.length > 0) {
          if (!filters.cameras.some(c => (c === "CAM-A" && inA) || (c === "CAM-B" && inB)))
            passes = false;
        }
      }
      filterResultRef.current[i] = passes ? 1 : 0;

      if (!passes) {
        pair.sideMat.color.setRGB(FILTER_DIM, FILTER_DIM, FILTER_DIM);
        pair.sideMat.opacity = FILTER_DIM;
        pair.topMat.color.setRGB(FILTER_DIM, FILTER_DIM, FILTER_DIM);
        pair.topMat.opacity  = FILTER_DIM;
      } else {
        const t       = 1 - f.z;
        const effectiveBm = isHovered ? 1.0 : bm;
        const opacity = f.alpha * (1 - 0.5 * f.z) * effectiveBm;
        let r = clampByte(baseR * t + deepR * (1 - t) + f.tintR * t) * effectiveBm;
        let g = clampByte(baseG * t + deepG * (1 - t) + f.tintG * t) * effectiveBm;
        let b = clampByte(baseB * t + deepB * (1 - t) + f.tintB * t) * effectiveBm;

        // Corkscrew fish: gradually tint red as spiral angle accumulates (~7s to full red)
        if (f.rotationBias !== 0) {
          const warnT = Math.min(1, helixAngleRef.current[i] / (Math.PI * 8));
          r = r * (1 - warnT) + 1.00 * warnT * effectiveBm;
          g = g * (1 - warnT) + 0.18 * warnT * effectiveBm;
          b = b * (1 - warnT) + 0.06 * warnT * effectiveBm;
        }

        pair.sideMat.color.setRGB(r, g, b); pair.sideMat.opacity = opacity;
        pair.topMat.color.setRGB(r, g, b);  pair.topMat.opacity  = opacity;
      }

      // Ray-sphere pick
      _pickPt.set(wxFinal, wyFinal, wzFinal);
      raycaster.ray.closestPointToPoint(_pickPt, _pickCp);
      const d = _pickPt.distanceTo(_pickCp);
      if (d < pickRadius && d < bestDist) {
        bestDist = d; bestIdx = i;
        bestInA = inA; bestInB = inB;
        bestDepth = f.z;
        bestSpeed = Math.hypot(f.vx, f.vy);
      }
    }

    // ── Trail buffer update + frustum visibility (sick fish only) ────────
    const sickIndices = sickIdxRef.current;
    for (let k = 0; k < sickIndices.length; k++) {
      const si = sickIndices[k];
      if (si >= n) continue;
      const sf = fish[si];
      const [swx, swyBase, swz] = toWorld(sf);

      // Hide trail when the fish is outside every camera frustum
      const tLine = trailGroupRef.current?.children[k] as THREE.Object3D | undefined;
      if (tLine) {
        const tInA = insideCone(swx, swyBase, swz, camA.ax, camA.ay, camA.az, camA.tx, camA.ty, camA.tz, camA.half);
        const tInB = insideCone(swx, swyBase, swz, camB.ax, camB.ay, camB.az, camB.tx, camB.ty, camB.tz, camB.half);
        tLine.visible = (tInA || tInB) && sf.alpha >= 0.08;
      }

      if (frozen) continue;

      if (sf.alpha < 0.08) { trailHeadRef.current[k] = 0; trailCntRef.current[k] = 0; continue; }
      const φs    = helixAngleRef.current[si];
      const rs    = baseSize * 0.42;
      const yaws  = Math.atan2(-sf.vy, sf.vx);
      const swxF  = swx - Math.sin(yaws) * Math.cos(φs) * rs;
      const swyF  = Math.max(0.05, Math.min(podH * 0.95, swyBase + Math.sin(φs) * rs));
      const swzF  = swz + Math.cos(yaws) * Math.cos(φs) * rs;
      if (k < trailBufRef.current.length) {
        const th = trailHeadRef.current[k];
        const buf = trailBufRef.current[k];
        buf[th * 3]     = swxF;
        buf[th * 3 + 1] = swyF;
        buf[th * 3 + 2] = swzF;
        trailHeadRef.current[k] = (th + 1) % TRAIL_LEN;
        if (trailCntRef.current[k] < TRAIL_LEN) trailCntRef.current[k]++;

        const geo = trailGeosRef.current[k];
        if (geo) {
          const attr = geo.attributes.position as THREE.BufferAttribute;
          const cnt  = trailCntRef.current[k];
          const head = trailHeadRef.current[k];
          // Write oldest-to-newest into geometry for correct line order
          for (let p = 0; p < cnt; p++) {
            const slot = ((head - cnt + p) % TRAIL_LEN + TRAIL_LEN) % TRAIL_LEN;
            (attr.array as Float32Array)[p * 3]     = buf[slot * 3];
            (attr.array as Float32Array)[p * 3 + 1] = buf[slot * 3 + 1];
            (attr.array as Float32Array)[p * 3 + 2] = buf[slot * 3 + 2];
          }
          attr.needsUpdate = true;
          geo.setDrawRange(0, cnt);
        }
      }
    }

    // ── Corkscrew count callback ───────────────────────────────────────────
    // Detect after ≥1.5 full spirals (helixAngle > 3π ≈ 2.7 s at 60 fps)
    let corkCount = 0;
    for (let k = 0; k < sickIndices.length; k++) {
      const si = sickIndices[k];
      if (si < n && helixAngleRef.current[si] > Math.PI * 3) corkCount++;
    }
    if (corkCount !== prevCorkCntRef.current) {
      prevCorkCntRef.current = corkCount;
      onCorkRef.current?.(corkCount);
    }

    // Fire hover callback only when the picked fish changes
    if (bestIdx !== lastHoverIdxRef.current) {
      lastHoverIdxRef.current = bestIdx;
      if (bestIdx === -1) {
        onHoverRef.current?.(null);
      } else {
        const [wx, wy, wz] = toWorld(fish[bestIdx]);
        const bf = fish[bestIdx];
        const t  = 1 - bestDepth;
        const colorR = Math.round(Math.max(0, Math.min(255, baseR * t + deepR * (1 - t) + bf.tintR * t)));
        const colorG = Math.round(Math.max(0, Math.min(255, baseG * t + deepG * (1 - t) + bf.tintG * t)));
        const colorB = Math.round(Math.max(0, Math.min(255, baseB * t + deepB * (1 - t) + bf.tintB * t)));
        onHoverRef.current?.({
          index: bestIdx, wx, wy, wz, depthFrac: bestDepth, speed: bestSpeed,
          inA: bestInA, inB: bestInB, meta: metasRef.current[bestIdx],
          colorR, colorG, colorB,
          corkscrewScore: fish[bestIdx].rotationBias !== 0
            ? Math.min(1, helixAngleRef.current[bestIdx] / (Math.PI * 8))
            : 0,
          isSick: fish[bestIdx].rotationBias !== 0,
        });
      }
    }

    // ── Detection sprites (only inside ≥1 frustum) ─────────────────────────
    detectGroupRef.current.visible = showDetections;
    if (showDetections) {
      const detSprites = detectSpritesRef.current;
      const detIndices = detIndicesRef.current;
      const boxW = baseSize * 1.8, boxH = baseSize * 0.90;
      for (let k = 0; k < Math.min(detIndices.length, detSprites.length); k++) {
        const fi = detIndices[k];
        if (fi >= fish.length) continue;
        const f  = fish[fi];
        const [wx, wy, wz] = toWorld(f);
        const inA = insideCone(wx, wy, wz, camA.ax, camA.ay, camA.az, camA.tx, camA.ty, camA.tz, camA.half);
        const inB = insideCone(wx, wy, wz, camB.ax, camB.ay, camB.az, camB.tx, camB.ty, camB.tz, camB.half);
        const sp  = detSprites[k];
        if ((inA || inB) && filterResultRef.current[fi]) {
          sp.visible = true;
          sp.position.set(wx, wy, wz);
          sp.scale.set(boxW, boxH, 1);
          (sp.material as THREE.SpriteMaterial).opacity = f.alpha * 0.85;
        } else {
          sp.visible = false;
        }
      }
    }

    // ── Density floor heatmap ──────────────────────────────────────────────
    densityGroupRef.current.visible = showDensity;
    if (showDensity && densityCtxRef.current && densityTexRef.current) {
      const ctx = densityCtxRef.current;
      const PX  = 20, CW = GRID_N * PX;
      ctx.clearRect(0, 0, CW, CW);

      const grid = densityGridRef.current;
      grid.fill(0);
      let maxCount = 1;

      for (let i = 0; i < fish.length; i++) {
        const f  = fish[i];
        const wx = (f.x / VIRTUAL_W - 0.5) * podW;
        const wz = (f.y / VIRTUAL_H - 0.5) * podD;
        const ix = Math.floor(((wx + podW / 2) / podW) * GRID_N);
        const iz = Math.floor(((wz + podD / 2) / podD) * GRID_N);
        if (ix >= 0 && ix < GRID_N && iz >= 0 && iz < GRID_N) {
          const idx = iz * GRID_N + ix;
          if (++grid[idx] > maxCount) maxCount = grid[idx];
        }
      }

      for (let iz = 0; iz < GRID_N; iz++) {
        for (let ix = 0; ix < GRID_N; ix++) {
          const v = grid[iz * GRID_N + ix] / maxCount;
          if (v < 0.05) continue;
          const a = v * 0.40;
          ctx.fillStyle = v <= 0.65 ? `rgba(59,213,157,${a})` : `rgba(229,182,90,${a})`;
          ctx.fillRect(ix * PX, iz * PX, PX, PX);
        }
      }
      densityTexRef.current.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={groupRef} />
      <group ref={detectGroupRef} />
      <group ref={densityGroupRef} />
      <group ref={trailGroupRef} />
    </>
  );
}
