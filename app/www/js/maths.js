// Scale, compensation and gate maths for the live preview. R does the same calculations on all
// events and has the last word. tests/browser.js compares the two.

export const sig = (v, n) => (v === 0 || !isFinite(v) ? 0 : Number(v.toPrecision(n)));
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const fmt = (v) => (Math.abs(v) < 100 && v % 1 ? String(sig(v, 3)) : Math.round(v).toLocaleString('en-US'));

export function quantile(values, p) {
  const a = Float64Array.from(values).sort();
  return a.length ? a[Math.round(p * (a.length - 1))] : 0;
}

// --- Scales: {c: cofactor, min, max}. c = null is a linear axis. ---

const forward = (v, c) => (c ? Math.asinh(v / c) : v);
const back = (v, c) => (c ? Math.sinh(v) * c : v);

export function toAxis(s) {
  const a = forward(s.min, s.c), w = forward(s.max, s.c) - a;
  return (v) => (forward(v, s.c) - a) / w;
}
export function fromAxis(s) {
  const a = forward(s.min, s.c), w = forward(s.max, s.c) - a;
  return (p) => back(a + p * w, s.c);
}

export function ticks(s) {
  const at = toAxis(s), zero = at(0), out = [];
  let values = [0];
  if (s.c) for (let d = 1; d <= 1e7; d *= 10) values.push(d, -d);
  else {
    const step = [1, 2, 5].map((k) => k * 10 ** Math.floor(Math.log10(s.max / 3))).find((k) => s.max / k <= 5) || s.max;
    for (let v = step; v < s.max; v += step) values.push(v);
  }
  for (const v of values) {
    const p = at(v);
    if (p < 0.02 || p > 0.98 || (v && Math.abs(p - zero) < 0.07)) continue;
    const a = Math.abs(v);
    out.push({ p, label: a >= 1e6 ? `${v / 1e6}M` : a >= 1e3 ? `${v / 1e3}k` : String(v) });
  }
  return out;
}

// Smoothed histogram as an SVG path in a 1000 x 1000 box.
export function histogram(values, s, bins = 160, closed = true) {
  const at = toAxis(s), h = new Float64Array(bins);
  let hidden = 0;
  for (const v of values) {
    const p = at(v);
    if (p < 0) hidden++;
    else if (p < 1) h[Math.floor(p * bins)]++;
  }
  const smooth = h.map((n, i) => ((h[i - 1] || 0) + 2 * n + (h[i + 1] || 0)) / 4);
  const top = Math.max(...smooth) || 1;
  const line = Array.from(smooth, (n, i) => `L${(((i + 0.5) / bins) * 1000).toFixed(1)} ${(1000 - (n / top) * 940).toFixed(1)}`).join('');
  return { hidden, path: closed ? `M0 1000${line}L1000 1000Z` : `M0 1000${line}` };
}

// --- Compensation ---

export function inverse(A) {
  const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[best][c])) best = r;
    [M[c], M[best]] = [M[best], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-9) return null;
    for (let k = 0; k < 2 * n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) {
      const f = r === c ? 0 : M[r][c];
      if (f) for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r) => r.slice(n));
}

// One compensated detector. raw has one array per detector, inv is the inverse matrix.
export function compensated(raw, inv, detector, rows) {
  const n = rows ? rows.length : raw[0].length, out = new Float32Array(n);
  if (!inv) return out;
  const sum = new Float64Array(n);
  raw.forEach((column, k) => {
    const w = inv[k][detector];
    if (!w) return;
    if (rows) for (let i = 0; i < n; i++) sum[i] += w * column[rows[i]];
    else for (let i = 0; i < n; i++) sum[i] += w * column[i];
  });
  out.set(sum);
  return out;
}

// --- Gates ---

// Test for a point inside a polygon, on the axes with the given cofactors (null is linear).
export function polygonTest(points, cofactor) {
  const P = points.map((p) => [forward(p[0], cofactor[0]), forward(p[1], cofactor[1])]);
  return (x, y) => {
    const a = forward(x, cofactor[0]), b = forward(y, cofactor[1]);
    let inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if ((P[i][1] > b) !== (P[j][1] > b) && a < ((P[j][0] - P[i][0]) * (b - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
    }
    return inside;
  };
}

// The sides of a polygon in data units, followed in small steps: they are straight only on the
// scale the polygon was drawn on.
export function tracePolygon(points, cofactor, steps = 24) {
  if (!cofactor[0] && !cofactor[1]) return points;
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    for (let t = 0; t < 1; t += 1 / steps) {
      out.push([0, 1].map((k) => { const a = forward(p[k], cofactor[k]); return back(a + t * (forward(q[k], cofactor[k]) - a), cofactor[k]); }));
    }
  });
  return out;
}

export const within = (v, r) => (r[0] == null || v >= r[0]) && (r[1] == null || v <= r[1]);
