// Shared rAF scheduler so we don't double-tick visible canvases.
type Tick = (dtMs: number) => void;

const subs = new Map<number, Tick>();
let nextId = 1;
let last = 0;
let running = false;

export function subscribe(tick: Tick): () => void {
  const id = nextId++;
  subs.set(id, tick);
  if (!running) start();
  return () => { subs.delete(id); if (subs.size === 0) running = false; };
}

function start() {
  running = true;
  last = performance.now();
  const loop = () => {
    if (!running) return;
    const now = performance.now();
    const dt = now - last;
    last = now;
    for (const t of subs.values()) t(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
