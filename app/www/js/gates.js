// Populations and their gates. The same structure as in R/gating.R, with a few extras for editing.
//
// pops:  [{id, name, parent, g, q}]   g is the id of the gate, q the quadrant (0 to 3)
// gates: {id: {type, x, y, link, rule, geo}}
//   type  range, rect, poly or quad
//   link  the same gate in all files
//   rule  {x, y}: 1 keeps what is above the cut, -1 below, 0 both. The gate follows the cuts until
//         the user changes it. Then rule is null.
//   geo   one entry per file: {x: [from, to], y: [from, to]}, null is open. poly: {points, cofactor}.
//         quad: {c: [x, y]}. All in compensated units.
import { polygonTest, tracePolygon, toAxis, fromAxis, clamp, sig, within } from './maths.js';

export const TYPES = { range: 'Range', rect: 'Rectangle', poly: 'Polygon', quad: 'Quadrants' };

// The B cell tree of current_state/11_gating_hierarchy.R. Populations whose markers are not in the
// files are left out, and their children move up.
const B_CELL_TREE = [
  ['CD45+', 'Cells', 'range', 'CD45', 'SSC', 1, 0],
  ['B cells', 'CD45+', 'range', 'CD19', 'SSC', 1, 0],
  ['Kappa+', 'B cells', 'rect', 'Kappa', 'Lambda', 1, -1],
  ['Lambda+', 'B cells', 'rect', 'Kappa', 'Lambda', -1, 1],
  ['CD5+ B', 'B cells', 'rect', 'CD5', 'CD19', 1, 1],
  ['CD19-', 'CD45+', 'range', 'CD19', 'SSC', -1, 0],
  ['T cells', 'CD19-', 'rect', 'CD5', 'CD19', 1, -1],
];

export function startTree(session, scales) {
  const find = (name) => (name === 'SSC' ? session.ssc : (session.markers.find((m) => m.marker.toLowerCase() === name.toLowerCase()) || {}).channel);
  const pops = [], gates = {}, up = { Cells: 'Cells' };
  B_CELL_TREE.forEach(([name, parent, type, x, y, rx, ry], i) => {
    const cx = find(x), cy = find(y), id = `p${i + 1}`;
    if (!cx || !cy) { up[name] = up[parent]; return; }
    up[name] = id;
    pops.push({ id, name, parent: up[parent], g: id });
    gates[id] = gateFromRule({ type, x: cx, y: cy, link: true, rule: { x: rx, y: ry } }, scales, session);
  });
  return { pops, gates, selected: pops.length ? pops[0].id : null, nextId: B_CELL_TREE.length + 1, past: [] };
}

// The boundary a gate starts from: the cut, or for scatter a third of the axis.
function edge(channel, scales, session) {
  if (channel === session.fsc || channel === session.ssc) return sig(session.limits[channel === session.fsc ? 0 : 1] / 3, 2);
  return scales[channel].cut;
}
export function limitsFromRule(gate, scales, session) {
  const side = (channel, r) => (!r || channel === 'count' ? [null, null] : r > 0 ? [edge(channel, scales, session), null] : [null, edge(channel, scales, session)]);
  const x = side(gate.x, gate.rule.x), y = side(gate.y, gate.rule.y);
  if (gate.type === 'quad') return { c: [edge(gate.x, scales, session), edge(gate.y, scales, session)] };
  return { x, y: gate.type === 'range' ? [null, null] : y };
}
export function gateFromRule(gate, scales, session) {
  return { ...gate, geo: session.files.map(() => limitsFromRule(gate, scales, session)) };
}

// Limits of any gate as a rectangle.
export function bounds(gate, geo, q) {
  if (gate.type === 'quad') return { x: q < 2 ? [geo.c[0], null] : [null, geo.c[0]], y: q % 2 ? [geo.c[1], null] : [null, geo.c[1]] };
  if (gate.type === 'poly') {
    const range = (k) => { const v = geo.points.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
    return { x: range(0), y: range(1) };
  }
  return { x: geo.x, y: gate.type === 'range' ? [null, null] : geo.y };
}

// The geometry of a gate type that covers the given limits.
export function shape(type, b, x, y, scaleOf, scales, session) {
  if (type === 'poly') {
    const sx = scaleOf(x), sy = scaleOf(y);
    const end = (r, s) => [r[0] == null ? s.min : r[0], r[1] == null ? s.max : r[1]];
    const X = end(b.x, sx), Y = end(b.y, sy);
    return { points: [[X[0], Y[0]], [X[1], Y[0]], [X[1], Y[1]], [X[0], Y[1]]], cofactor: [sx.c, sy.c] };
  }
  if (type === 'quad') {
    const middle = (r, channel) => (r[0] != null ? r[0] : r[1] != null ? r[1] : edge(channel, scales, session));
    return { c: [middle(b.x, x), middle(b.y, y)] };
  }
  return { x: b.x, y: type === 'range' ? [null, null] : b.y };
}

// Moves part of a gate by (dx, dy) in axis positions, from the geometry it had when the drag began.
// part: 'all', the number of a corner, or sides such as 'n' or 'sw'.
export function moved(gate, geo, part, dx, dy, scaleOf) {
  const sx = scaleOf(gate.x), sy = gate.y === 'count' ? null : scaleOf(gate.y);
  const at = [toAxis(sx), sy && toAxis(sy)], value = [fromAxis(sx), sy && fromAxis(sy)];
  const put = (k, p) => sig(value[k](p), 4);
  // A corner beyond the end of the axis is drawn on the border, and a drag starts from there.
  const slide = (k, v, p, d) => { const to = clamp(clamp(p) + d); return p !== clamp(p) && to === clamp(p) ? v : put(k, to); };
  if (gate.type === 'poly') {
    const P = geo.points.map((p) => [at[0](p[0]), at[1](p[1])]);
    if (part === 'all') {
      const room = (d, k) => clamp(d, Math.min(0, -Math.min(...P.map((p) => p[k]))), Math.max(0, 1 - Math.max(...P.map((p) => p[k]))));
      dx = room(dx, 0); dy = room(dy, 1);
    }
    return { ...geo, points: geo.points.map((p, i) => (part === 'all' ? [put(0, P[i][0] + dx), put(1, P[i][1] + dy)] : part === i ? [slide(0, p[0], P[i][0], dx), slide(1, p[1], P[i][1], dy)] : p)) };
  }
  if (gate.type === 'quad') return { c: [put(0, clamp(at[0](geo.c[0]) + dx, 0.01, 0.99)), put(1, clamp(at[1](geo.c[1]) + dy, 0.01, 0.99))] };
  const out = { x: geo.x.slice(), y: geo.y.slice() }, sides = part === 'all' ? 'nsew' : part;
  const side = (key, k, i, d) => {
    if (part === 'all' && geo[key][i] == null) return;
    const place = (j) => (geo[key][j] == null ? j : at[k](geo[key][j]));
    const here = part === 'all' ? place(i) : clamp(place(i)), far = clamp(place(1 - i));
    if (part === 'all' && here !== clamp(here)) { out[key][i] = put(k, here + d); return; }
    let p = here + d;
    if (part !== 'all') p = i ? Math.max(far + 0.02, p) : Math.min(far - 0.02, p);
    // An edge dragged to the border of the plot is open.
    out[key][i] = (i ? p >= 0.985 : p <= 0.015) ? null : put(k, p);
  };
  if (sides.includes('w')) side('x', 0, 0, dx);
  if (sides.includes('e')) side('x', 0, 1, dx);
  if (gate.type === 'rect') {
    if (sides.includes('s')) side('y', 1, 0, dy);
    if (sides.includes('n')) side('y', 1, 1, dy);
  }
  return out;
}

export function tester(gate, geo, q) {
  if (gate.type === 'poly') return polygonTest(geo.points, geo.cofactor);
  const b = bounds(gate, geo, q);
  return gate.type === 'range' ? (x) => within(x, b.x) : (x, y) => within(x, b.x) && within(y, b.y);
}

// Outline in axis positions.
export function outline(gate, geo, q, scaleOf) {
  const X = toAxis(scaleOf(gate.x)), Y = gate.y === 'count' ? null : toAxis(scaleOf(gate.y));
  if (gate.type === 'poly') return tracePolygon(geo.points, geo.cofactor).map((p) => [clamp(X(p[0])), clamp(Y(p[1]))]);
  const b = bounds(gate, geo, q), end = (r, f) => [r[0] == null ? 0 : clamp(f(r[0])), r[1] == null ? 1 : clamp(f(r[1]))];
  const x = end(b.x, X), y = gate.type === 'range' ? [0, 1] : end(b.y, Y);
  return [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]];
}

export const children = (pops, id) => pops.filter((p) => p.parent === id);
export const below = (pops, id) => children(pops, id).flatMap((k) => [k.id, ...below(pops, k.id)]);
export function walk(pops, id = 'Cells', depth = 1) {
  return children(pops, id).flatMap((p) => [{ ...p, depth }, ...walk(pops, p.id, depth + 1)]);
}

// Row numbers (among the cells of a file) in every population. values(channel) gives a column.
export function members(pops, gates, f, count, values) {
  const out = { Cells: Uint32Array.from({ length: count }, (_, i) => i) };
  for (const p of walk(pops)) {
    const g = gates[p.g], test = tester(g, g.geo[f], p.q), x = values(g.x), y = g.y === 'count' ? x : values(g.y);
    out[p.id] = out[p.parent].filter((i) => test(x[i], y[i]));
  }
  return out;
}

// What R needs. Ranges and quadrants are rectangles with open sides.
export function forR({ pops, gates }) {
  return (pops || []).map((p) => {
    const g = gates[p.g];
    return { id: p.id, name: p.name, parent: p.parent, type: g.type === 'poly' ? 'poly' : 'rect', x: g.x, y: g.y,
      gates: g.geo.map((geo) => (g.type === 'poly' ? geo : bounds(g, geo, p.q))) };
  });
}

// One plot for all populations that were gated on the same cells and axes.
export function plotsOf(pops, gates) {
  const out = [];
  for (const p of walk(pops)) {
    const g = gates[p.g], key = [p.parent, g.x, g.y].join('|');
    const same = out.find((o) => o.key === key);
    if (same) same.populations.push(p.id);
    else out.push({ key, parent: p.parent, x: g.x, y: g.y, populations: [p.id] });
  }
  return out;
}
