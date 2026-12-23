/**
 * Time-series analysis helpers for chart overlays.
 *
 * All functions operate on aligned Float64Arrays: xs (timestamps, seconds)
 * and ys (values). Window sizing is by *sample count*, not time — callers
 * convert from time using `windowFromRange`.
 *
 * Auto-window rule: pick a window so ~12 of them fit across the visible
 * range. Smooths enough to read as a trend, not so much it kills detail.
 */

export interface AnalysisOverlays {
  ma: boolean;
  median: boolean;
  sigma: boolean;
  trend: boolean;
}

export const NO_OVERLAYS: AnalysisOverlays = {
  ma: false, median: false, sigma: false, trend: false,
};

export function windowFromRange(totalSamples: number): number {
  return Math.max(3, Math.round(totalSamples / 12));
}

export function movingAverage(ys: Float64Array, w: number): Float64Array {
  const n = ys.length;
  const out = new Float64Array(n);
  if (!n) return out;
  const half = Math.floor(w / 2);
  // running sum for O(n)
  let sum = 0;
  let lo = 0;
  let hi = -1;
  for (let i = 0; i < n; i++) {
    const wantLo = Math.max(0, i - half);
    const wantHi = Math.min(n - 1, i + half);
    while (hi < wantHi) { hi++; sum += ys[hi]; }
    while (lo < wantLo) { sum -= ys[lo]; lo++; }
    out[i] = sum / (hi - lo + 1);
  }
  return out;
}

export function rollingMedian(ys: Float64Array, w: number): Float64Array {
  const n = ys.length;
  const out = new Float64Array(n);
  if (!n) return out;
  const half = Math.floor(w / 2);
  const buf: number[] = [];
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - half);
    const hi = Math.min(n - 1, i + half);
    buf.length = 0;
    for (let j = lo; j <= hi; j++) buf.push(ys[j]);
    buf.sort((a, b) => a - b);
    const m = buf.length;
    out[i] = m % 2 ? buf[(m - 1) >> 1] : (buf[m / 2 - 1] + buf[m / 2]) / 2;
  }
  return out;
}

export function rollingSD(ys: Float64Array, mas: Float64Array, w: number): Float64Array {
  const n = ys.length;
  const out = new Float64Array(n);
  if (!n) return out;
  const half = Math.floor(w / 2);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - half);
    const hi = Math.min(n - 1, i + half);
    let sumSq = 0;
    for (let j = lo; j <= hi; j++) {
      const d = ys[j] - mas[i];
      sumSq += d * d;
    }
    out[i] = Math.sqrt(sumSq / (hi - lo + 1));
  }
  return out;
}

export function linearTrend(xs: Float64Array, ys: Float64Array): Float64Array {
  const n = xs.length;
  const out = new Float64Array(n);
  if (n < 2) return out;
  // Use centered xs to avoid huge scale issues with unix-timestamp magnitudes.
  let xMean = 0;
  for (let i = 0; i < n; i++) xMean += xs[i];
  xMean /= n;
  let yMean = 0;
  for (let i = 0; i < n; i++) yMean += ys[i];
  yMean /= n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - xMean;
    num += dx * (ys[i] - yMean);
    den += dx * dx;
  }
  const slope = den !== 0 ? num / den : 0;
  const intercept = yMean - slope * xMean;
  for (let i = 0; i < n; i++) out[i] = slope * xs[i] + intercept;
  return out;
}
