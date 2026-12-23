/**
 * Backend API client. Tries `/api/...` (proxied to FastAPI by Vite) and
 * falls back gracefully when the backend isn't running — callers should
 * catch and route to the client-side simulator.
 */
import type { Pod, Subscores } from "./types";

const API_BASE = "/api";

export interface PodWithHealthApi extends Pod {
  farm_type: "sea_cage" | "ras";
  site_name: string;
  health: { ts: string; health_score: number; subscores: Subscores } | null;
}

export async function isBackendReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/pods`, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchPodsWithHealth(): Promise<PodWithHealthApi[] | null> {
  try {
    const res = await fetch(`${API_BASE}/pods`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchTimeseries(
  podId: string,
  signals: string[],
  fromMs: number,
  toMs: number,
  res: "1m" | "5m" | "1h" = "1m",
): Promise<Record<string, { ts: number; value: number }[]> | null> {
  try {
    const params = new URLSearchParams({
      signals: signals.join(","),
      from: String(Math.floor(fromMs / 1000)),
      to: String(Math.floor(toMs / 1000)),
      res,
    });
    const r = await fetch(`${API_BASE}/pods/${encodeURIComponent(podId)}/timeseries?${params}`);
    if (!r.ok) return null;
    const j = await r.json();
    return j.data;
  } catch {
    return null;
  }
}

export async function fetchEvents(podId: string, fromMs: number, toMs: number): Promise<{ ts: number; kind: string; payload: Record<string, unknown> }[] | null> {
  try {
    const params = new URLSearchParams({ from: String(Math.floor(fromMs / 1000)), to: String(Math.floor(toMs / 1000)) });
    const r = await fetch(`${API_BASE}/pods/${encodeURIComponent(podId)}/events?${params}`);
    if (!r.ok) return null;
    return (await r.json()).events;
  } catch {
    return null;
  }
}

export function subscribeHealthStream(onMessage: (rows: { pod_id: string; ts: number; health_score: number; subscores: Subscores }[]) => void): () => void {
  let es: EventSource | null = null;
  try {
    es = new EventSource(`${API_BASE}/health/stream`);
    es.addEventListener("health", e => {
      try { onMessage(JSON.parse((e as MessageEvent).data)); } catch {}
    });
  } catch {
    return () => {};
  }
  return () => es?.close();
}
