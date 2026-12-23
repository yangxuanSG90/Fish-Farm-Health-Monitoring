/**
 * Shared fish-rendering primitive — handles anatomy + animated swimming
 * motion. Used by both top-down and side-view canvases.
 *
 * Views:
 *   "side"    – lateral profile (default for side-view camera)
 *   "topdown" – dorsal view
 *   "front"   – head-on (fish approaching camera): oval body, spread pectorals, eyes, mouth
 *   "back"    – tail-on (fish receding): oval body, large caudal fan, dorsal hint
 *
 * Caller applies: ctx.translate(x, y), ctx.scale(persp, persp), ctx.globalAlpha.
 * For "side": caller also applies ctx.scale(facingLeft ? -1 : 1, 1) — NO rotation.
 * drawFish draws in fish-local space (head = +x, dorsal = -y).
 */

interface DrawParams {
  view: "topdown" | "side" | "front" | "back";
  bodyR: number;      // half-length of body (px)
  bodyR2: number;     // half-height of body
  baseR: number;
  baseG: number;
  baseB: number;
  speed: number;
  phaseOffset: number;
  timeMs: number;
}

export function drawFish(ctx: CanvasRenderingContext2D, p: DrawParams) {
  const { view, bodyR, bodyR2, baseR, baseG, baseB, speed, phaseOffset, timeMs } = p;

  const idle = speed === 0;
  const tailRate = 1.6 + speed * 6;
  const phase = idle ? phaseOffset : (timeMs / 1000) * tailRate * Math.PI * 2 + phaseOffset;
  const tailAngle    = idle ? 0 : Math.sin(phase) * 0.55;
  const bodyBend     = idle ? 0 : Math.sin(phase - Math.PI / 4) * 0.10;
  const pectoralAngle = idle ? 0 : Math.sin(phase * 0.6 + 0.4) * 0.35;

  const dorsalA = `rgba(${clamp(baseR * 0.55)}, ${clamp(baseG * 0.55)}, ${clamp(baseB * 0.55)}, 0.85)`;
  const finFill = `rgba(${clamp(baseR * 0.60)}, ${clamp(baseG * 0.60)}, ${clamp(baseB * 0.60)}, 0.78)`;
  const finEdge = `rgba(${clamp(baseR * 0.40)}, ${clamp(baseG * 0.40)}, ${clamp(baseB * 0.40)}, 0.85)`;

  // ── FRONT VIEW (head-on — fish approaching camera) ───────────────────────
  if (view === "front") {
    // Cross-section proportions: slightly taller than wide
    const cr = bodyR2 * 1.15;  // half-width
    const ch = bodyR2 * 1.45;  // half-height

    // Pectoral fins: spread out to both sides, flutter with animation
    ctx.fillStyle = finFill;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * (cr + bodyR * 0.22), ch * 0.10);
      ctx.rotate(side * (0.22 + pectoralAngle * 0.55));
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.42, bodyR2 * 0.24, side * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Body — radial counter-shading: bright centre, dark rim
    const rad = ctx.createRadialGradient(0, -ch * 0.05, 0, 0, 0, Math.max(cr, ch) * 1.15);
    rad.addColorStop(0,   `rgba(${clamp(baseR)}, ${clamp(baseG)}, ${clamp(baseB)}, 0.96)`);
    rad.addColorStop(0.65,`rgba(${clamp(baseR * 0.82)}, ${clamp(baseG * 0.82)}, ${clamp(baseB * 0.82)}, 0.96)`);
    rad.addColorStop(1,   `rgba(${clamp(baseR * 0.42)}, ${clamp(baseG * 0.42)}, ${clamp(baseB * 0.42)}, 0.96)`);
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.ellipse(0, 0, cr, ch, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dorsal fin hint — small dark triangle at top of body
    ctx.fillStyle = dorsalA;
    ctx.beginPath();
    ctx.moveTo(-cr * 0.38, -ch * 0.95);
    ctx.lineTo( cr * 0.38, -ch * 0.95);
    ctx.lineTo(0, -ch * 1.68);
    ctx.closePath();
    ctx.fill();

    // Eyes — one on each side, with catch-light
    ctx.fillStyle = "rgba(20, 30, 45, 0.92)";
    const eyeR = Math.max(0.7, bodyR2 * 0.22);
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(side * cr * 0.44, -ch * 0.16, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.50)";
      ctx.beginPath();
      ctx.arc(side * cr * 0.44 + side * eyeR * 0.3, -ch * 0.24, eyeR * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(20, 30, 45, 0.92)";
    }

    // Mouth — small arc at lower centre
    ctx.strokeStyle = "rgba(20, 30, 45, 0.70)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, ch * 0.25, bodyR2 * 0.20, 0.15, Math.PI - 0.15);
    ctx.stroke();

    return;
  }

  // ── BACK VIEW (tail-on — fish receding into depth) ───────────────────────
  if (view === "back") {
    const cr = bodyR2 * 1.15;  // body cross-section half-width
    const ch = bodyR2 * 1.45;  // body cross-section half-height

    // Body oval drawn FIRST (furthest from viewer — behind the tail)
    const shade = 0.68;
    const rad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(cr, ch) * 1.10);
    rad.addColorStop(0,   `rgba(${clamp(baseR * shade)}, ${clamp(baseG * shade)}, ${clamp(baseB * shade)}, 0.96)`);
    rad.addColorStop(1,   `rgba(${clamp(baseR * 0.32)}, ${clamp(baseG * 0.32)}, ${clamp(baseB * 0.32)}, 0.96)`);
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.ellipse(0, 0, cr, ch, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pectoral tips just peeking out each side
    ctx.fillStyle = finFill;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * (cr + bodyR * 0.14), ch * 0.12);
      ctx.rotate(side * (0.30 - pectoralAngle * 0.40));
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.30, bodyR2 * 0.18, side * 0.20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Caudal fin drawn LAST (closest to viewer — overlays the body base).
    // Symmetric forked fan: lobes spread upward and downward from the peduncle.
    ctx.save();
    ctx.rotate(tailAngle * 0.7);
    ctx.fillStyle = finFill;
    ctx.strokeStyle = finEdge;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo( cr * 0.28, -ch * 0.30);        // top attachment on body rim
    ctx.lineTo( bodyR * 0.10, -bodyR2 * 1.88); // top lobe tip (upward)
    ctx.lineTo(-bodyR * 0.18, -ch * 0.18);     // top-centre notch
    ctx.lineTo(-bodyR * 0.18,  ch * 0.18);     // bottom-centre notch
    ctx.lineTo( bodyR * 0.10,  bodyR2 * 1.88); // bottom lobe tip (downward)
    ctx.lineTo( cr * 0.28,  ch * 0.30);        // bottom attachment on body rim
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Dorsal fin hint — narrow triangle at top, edge-on
    ctx.fillStyle = dorsalA;
    ctx.beginPath();
    ctx.moveTo(-cr * 0.28, -ch * 0.90);
    ctx.lineTo( cr * 0.28, -ch * 0.90);
    ctx.lineTo(0, -ch * 1.60);
    ctx.closePath();
    ctx.fill();

    return;
  }

  // ── SIDE / TOP-DOWN VIEWS (existing code) ────────────────────────────────

  ctx.save();
  ctx.rotate(bodyBend);

  // ─── DORSAL FIN
  if (view === "side") {
    ctx.fillStyle = dorsalA;
    ctx.beginPath();
    ctx.moveTo(-bodyR * 0.05, -bodyR2);
    ctx.lineTo(bodyR * 0.40, -bodyR2);
    ctx.lineTo(bodyR * 0.15, -bodyR2 * 1.95);
    ctx.closePath();
    ctx.fill();
  }

  // ─── PECTORAL FINS
  if (view === "side") {
    ctx.save();
    ctx.translate(bodyR * 0.30, bodyR2 * 0.20);
    ctx.rotate(0.55 + pectoralAngle);
    ctx.fillStyle = finFill;
    ctx.beginPath();
    ctx.ellipse(0, bodyR * 0.18, bodyR * 0.40, bodyR2 * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = finFill;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(bodyR * 0.25, side * bodyR2 * 0.85);
      ctx.rotate(side * (0.40 + pectoralAngle * side));
      ctx.beginPath();
      ctx.ellipse(0, side * bodyR * 0.20, bodyR * 0.36, bodyR * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ─── BODY
  if (view === "side") {
    const grad = ctx.createLinearGradient(0, -bodyR2, 0, bodyR2);
    grad.addColorStop(0,    `rgba(${clamp(baseR * 0.65)}, ${clamp(baseG * 0.65)}, ${clamp(baseB * 0.65)}, 0.96)`);
    grad.addColorStop(0.55, `rgba(${clamp(baseR)}, ${clamp(baseG)}, ${clamp(baseB)}, 0.96)`);
    grad.addColorStop(1,    `rgba(${clamp(baseR + 30)}, ${clamp(baseG + 30)}, ${clamp(baseB + 30)}, 0.96)`);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = `rgba(${clamp(baseR)}, ${clamp(baseG)}, ${clamp(baseB)}, 0.95)`;
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyR, bodyR2, 0, 0, Math.PI * 2);
  ctx.fill();

  // ─── SNOUT
  ctx.fillStyle = view === "side"
    ? `rgba(${clamp(baseR * 0.85)}, ${clamp(baseG * 0.85)}, ${clamp(baseB * 0.85)}, 0.95)`
    : `rgba(${clamp(baseR)}, ${clamp(baseG)}, ${clamp(baseB)}, 0.95)`;
  ctx.beginPath();
  ctx.moveTo(bodyR, 0);
  ctx.lineTo(bodyR + bodyR * 0.22, 0);
  ctx.lineTo(bodyR * 0.95, -bodyR2 * 0.45);
  ctx.lineTo(bodyR * 0.95,  bodyR2 * 0.45);
  ctx.closePath();
  ctx.fill();

  // ─── LATERAL LINE / DORSAL RIDGE
  if (view === "side") {
    ctx.fillStyle = "rgba(20, 30, 45, 0.18)";
    ctx.fillRect(-bodyR * 0.7, -bodyR2 * 0.10, bodyR * 1.4, bodyR2 * 0.20);
  } else {
    ctx.fillStyle = "rgba(20, 30, 45, 0.28)";
    ctx.fillRect(-bodyR * 0.7, -bodyR2 * 0.18, bodyR * 1.4, bodyR2 * 0.36);
  }

  // ─── OPERCULUM
  if (view === "side") {
    ctx.strokeStyle = "rgba(20, 30, 45, 0.32)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(bodyR * 0.50, -bodyR2 * 0.75);
    ctx.quadraticCurveTo(bodyR * 0.42, 0, bodyR * 0.50, bodyR2 * 0.75);
    ctx.stroke();
  }

  // ─── EYE + MOUTH (side view only)
  if (view === "side") {
    ctx.fillStyle = "rgba(20, 30, 45, 0.92)";
    ctx.beginPath();
    ctx.arc(bodyR * 0.70, -bodyR2 * 0.10, Math.max(0.8, bodyR2 * 0.24), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(bodyR * 0.73, -bodyR2 * 0.18, Math.max(0.4, bodyR2 * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 30, 45, 0.7)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(bodyR * 1.10, -bodyR2 * 0.05);
    ctx.lineTo(bodyR * 1.18,  bodyR2 * 0.05);
    ctx.stroke();
  }

  ctx.restore(); // end body-bend

  // ─── CAUDAL FIN (forked tail)
  ctx.save();
  ctx.translate(-bodyR + Math.sin(bodyBend) * 0, 0);
  ctx.rotate(tailAngle);
  ctx.fillStyle = finFill;
  ctx.strokeStyle = finEdge;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(0, -bodyR2 * 0.55);
  ctx.lineTo(-bodyR * 0.85, -bodyR2 * 1.65);
  ctx.lineTo(-bodyR * 0.55, -bodyR2 * 0.30);
  ctx.lineTo(-bodyR * 0.55,  bodyR2 * 0.30);
  ctx.lineTo(-bodyR * 0.85,  bodyR2 * 1.65);
  ctx.lineTo(0,  bodyR2 * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // ─── SOFT SECOND DORSAL hint (side only)
  if (view === "side") {
    ctx.fillStyle = `rgba(${clamp(baseR * 0.55)}, ${clamp(baseG * 0.55)}, ${clamp(baseB * 0.55)}, 0.5)`;
    ctx.beginPath();
    ctx.ellipse(-bodyR * 0.5, -bodyR2 * 0.95, bodyR * 0.10, bodyR2 * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function clamp(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}
