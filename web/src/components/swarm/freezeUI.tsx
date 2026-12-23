import type { ReactNode } from "react";

interface FreezeButtonProps {
  frozen: boolean;
  onToggle: () => void;
}

export function FreezeButton({ frozen, onToggle }: FreezeButtonProps) {
  return (
    <button
      className={`freeze-btn ${frozen ? "active" : ""}`}
      onClick={onToggle}
      title={frozen ? "Resume live feed" : "Freeze feed to inspect"}
    >
      {frozen ? (
        <>
          <span className="freeze-dot" />
          Frozen — Resume
        </>
      ) : (
        "❄  Freeze"
      )}
    </button>
  );
}

interface ResetZoomProps {
  visible: boolean;
  onReset: () => void;
}

export function ResetZoomButton({ visible, onReset }: ResetZoomProps) {
  if (!visible) return null;
  return (
    <button className="freeze-btn" onClick={onReset} title="Reset zoom">
      Reset zoom
    </button>
  );
}

export function FrozenBadge({ visible, children }: { visible: boolean; children?: ReactNode }) {
  if (!visible) return null;
  return (
    <div className="frozen-badge">
      <span className="freeze-dot" /> FROZEN — drag to zoom · hover for details
      {children}
    </div>
  );
}

export interface ZoomRect {
  x: number; // canvas-space top-left
  y: number;
  w: number;
  h: number;
}

/** Convert mouse-event canvas coords → particle-space coords given a zoom rect. */
export function zoomedToWorld(zoom: ZoomRect | null, mx: number, my: number, viewW: number, viewH: number): { x: number; y: number } {
  if (!zoom) return { x: mx, y: my };
  return {
    x: zoom.x + (mx / viewW) * zoom.w,
    y: zoom.y + (my / viewH) * zoom.h,
  };
}

/** Apply a zoom transform to a 2D canvas context: drawings in world coords appear zoomed. */
export function applyZoomTransform(ctx: CanvasRenderingContext2D, zoom: ZoomRect | null, viewW: number, viewH: number) {
  if (!zoom) return;
  const sx = viewW / zoom.w;
  const sy = viewH / zoom.h;
  ctx.scale(sx, sy);
  ctx.translate(-zoom.x, -zoom.y);
}

/** Normalize a drag-rectangle in screen space into a valid zoom rect (positive w/h). */
export function normalizeDragRect(start: { x: number; y: number }, end: { x: number; y: number }): ZoomRect | null {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const w = Math.abs(end.x - start.x);
  const h = Math.abs(end.y - start.y);
  if (w < 12 || h < 12) return null; // ignore tiny accidental drags
  return { x, y, w, h };
}
