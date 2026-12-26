// State of the app, and the connection to R.
//
// R loads files, compensates, measures scales, gates and exports. The browser keeps a copy of the
// raw events, so that a plot can follow the pointer while something is dragged. When the pointer is
// released, the new setting goes to R, and the counts R sends back replace the preview.
import { compensated, inverse, sig, fromAxis, polygonTest } from './maths.js';
import { startTree, limitsFromRule, forR } from './gates.js';

export const state = {
  page: 'Files', busy: '', problem: '', ended: false, session: null,
};
let listeners = [];
export const subscribe = (fn) => { listeners.push(fn); return () => { listeners = listeners.filter((f) => f !== fn); }; };
export function update(patch) {
  Object.assign(state, typeof patch === 'function' ? patch(state) : patch);
  listeners.forEach((fn) => fn());
}
export function go(page) {
  update({ page, marker: null });
  window.scrollTo(0, 0);
}

// --- Talking to R ---

let number = 0;
const newest = {};
export function ask(action, data = {}, busy = '') {
  newest[action] = ++number;
  if (busy) update({ busy });
  window.Shiny.setInputValue('request', JSON.stringify({ action, number, data }), { priority: 'event' });
}
// True while R still has to answer.
export const waiting = () => !!state.busy || !!state.session && (!state.cellCounts && newest.cells > 0 || !!state.pops && !state.counts);
const timers = {};
function askSoon(action, data) {
  clearTimeout(timers[action]);
  newest[action] = Infinity; // answers to earlier questions are out of date from now on
  timers[action] = setTimeout(() => ask(action, data()), 120);
}

export function connect() {
  const on = (name, fn) => window.Shiny.addCustomMessageHandler(name, fn);
  on('session', openSession);
  on('closed', (_) => { cache.clear(); update({ session: null, busy: '', problem: '', page: 'Files' }); });
  on('cells', (m) => {
    if (m.number < newest.cells) return;
    update({ cellCounts: m.counts, problem: '' });
    takeScales(m.scales);
  });
  on('counts', (m) => { if (m.number >= newest.populations) update({ counts: m.counts, busy: '' }); });
  on('saved', (m) => {
    update((s) => ({ matrices: s.draft, busy: '', problem: '', cellCounts: m.cells }));
    takeScales(m.scales);
  });
  on('download', (m) => {
    update({ busy: '' });
    const a = document.createElement('a');
    a.href = m.url; a.download = m.name;
    document.body.append(a); a.click(); a.remove();
  });
  on('problem', (m) => update({ problem: m.text, busy: '' }));
  document.getElementById('files').addEventListener('change', (e) => {
    const size = [...e.target.files].reduce((sum, f) => sum + f.size, 0);
    if (size > 2 * 1024 ** 3) update({ problem: 'The files are larger than 2 GB together. Add them in smaller groups.' });
    else if (size) update({ busy: 'Reading the files', problem: '' });
  });
  window.jQuery(document).on('shiny:disconnected', () => update({ ended: true, busy: '' }));
}

// New files join the ones that are open.
export function chooseFiles(list) {
  if (state.busy) return;
  const input = document.getElementById('files');
  if (list) {
    input.files = list;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    input.value = ''; // so that a file that was removed can be chosen again
    input.click();
  }
}
export const removeFiles = (files) => ask('remove', { files }, 'Removing');

// --- A new set of files ---

async function openSession(m) {
  try {
    const answer = await fetch(m.events);
    if (!answer.ok) throw new Error('The events could not be read from R.');
    const all = new Float32Array(await answer.arrayBuffer());
    let at = 0;
    const events = m.files.map((f) => {
      const take = () => all.subarray(at, (at += f.shown));
      return { total: f.total, shown: f.shown, fsc: take(), ssc: take(), raw: m.detectors.map(take) };
    });
    const short = shortNames(m.files.map((f) => f.name));
    m.files.forEach((f, i) => { f.short = short[i]; f.title = f.name.replace(/\.fcs$/i, ''); });
    cache.clear();
    newest.cells = newest.populations = 0;
    update({
      session: m, events, busy: '', problem: '', page: 'Files', marker: null,
      corners: m.cells, suggested: m.adjusted ? m.suggested : m.cells, cellCounts: null,
      matrices: m.applied, draft: m.applied, auto: {}, counts: null, past: [],
      ...(m.keep && state.session ? keptWork(m) : {
        imported: {}, own: [{ name: 'Group', values: m.files.map(() => '') }],
        swapped: false, scatterMax: {}, scales: {}, plotType: 'hist', pops: null, skipped: {},
      }),
    });
    takeScales(m.scales);
  } catch (e) {
    update({ problem: e.message, busy: '' });
  }
}

// What stays when files are added to the open ones or removed: annotation, scales set by hand
// (also the scatter maximum, which nothing here touches),
// matrix changes that are not saved, populations. A new file gets the gates of the first file.
function keptWork(m) {
  const { session, own, draft, matrices, scales, pops, gates } = state;
  const from = m.files.map((f) => session.files.findIndex((o) => o.name === f.name));
  const alike = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const out = { own: own.map((c) => ({ ...c, values: from.map((i) => (i < 0 ? '' : c.values[i])) })) };
  if (alike(m.detectors, session.detectors))
    out.draft = m.applied.map((a, f) => (from[f] >= 0 && draft[from[f]] !== matrices[from[f]] ? draft[from[f]] : a));
  if (!alike(m.markers.map((k) => k.channel), session.markers.map((k) => k.channel))) return { ...out, scales: {}, pops: null };
  if (pops) out.gates = Object.fromEntries(Object.entries(gates).map(([id, g]) => [id, { ...g, geo: from.map((i) => g.geo[Math.max(i, 0)]) }]));
  return { ...out, scales };
}

// "Synthetic Case 1 B Tube.fcs" and "Synthetic Case 2 B Tube.fcs" become "Case 1" and "Case 2".
export function shortNames(names) {
  const words = names.map((n) => n.replace(/\.fcs$/i, '').split(/\s+|_/));
  if (names.length < 2) return names.map((n) => n.replace(/\.fcs$/i, ''));
  const least = Math.min(...words.map((w) => w.length));
  let a = 0, b = 0;
  while (a < least - 1 && words.every((w) => w[a] === words[0][a])) a++;
  while (b < least - a - 1 && words.every((w) => w[w.length - 1 - b] === words[0][words[0].length - 1 - b])) b++;
  const middle = words.map((w) => w.slice(a, w.length - b));
  const from = a && middle.some((w) => w.join('').length < 4) ? a - 1 : a;
  return words.map((w) => w.slice(from, w.length - b).join(' '));
}

// --- Scales ---

// Automatic values from R. Whatever the user set by hand stays.
function takeScales(auto) {
  const s = { ...state.scales };
  for (const [channel, a] of Object.entries(auto)) {
    const old = s[channel];
    if (old && old.by === 'hand') continue;
    const same = old && old.c === a.cofactor && old.min === a.min && old.cut === a.cut;
    s[channel] = { c: a.cofactor, min: a.min, max: a.max, cut: a.cut, by: same ? old.by : 'auto' };
  }
  update({ auto, scales: s });
  followCuts();
}
export const automatic = (channel) => {
  const a = state.auto[channel];
  return { c: a.cofactor, min: a.min, max: a.max, cut: a.cut, by: 'auto' };
};
export function setScale(channel, patch) {
  update((s) => ({ scales: { ...s.scales, [channel]: { ...s.scales[channel], ...patch } } }));
}
// The minimum that keeps the lowest cells in view with this cofactor.
export function minimumFor(channel, c) {
  const a = state.auto[channel];
  if (c === a.cofactor) return a.min;
  return sig(fromAxis({ c, min: Math.min(a.low, -0.5 * c), max: a.high })(-0.05), 2);
}

export const marker = (channel) => state.session.markers.find((m) => m.channel === channel);
export const channelName = (channel) => {
  if (channel === 'count') return 'Number of cells';
  const m = marker(channel);
  return m ? `${m.marker} ${m.fluorochrome}`.trim() : channel;
};
export const isScatter = (channel) => channel === state.session.fsc || channel === state.session.ssc;
export function scaleOf(channel) {
  if (isScatter(channel)) return { c: null, min: 0, max: state.scatterMax[channel] || automaticMax(channel) };
  return state.scales[channel];
}
const automaticMax = (channel) => state.session.limits[channel === state.session.fsc ? 0 : 1];
// The end of a scatter axis, for all plots and files. null goes back to the automatic one.
export function setScatterMax(channel, max) {
  update((s) => ({ scatterMax: { ...s.scatterMax, [channel]: max === automaticMax(channel) ? null : max } }));
}

// --- Events ---

const cache = new Map();
function remember(key, parts, make) {
  const old = cache.get(key);
  if (old && old.parts.every((p, i) => p === parts[i])) return old.value;
  const value = make();
  cache.set(key, { parts, value });
  return value;
}

// Row numbers of the events inside the cells gate.
export function cellRows(f) {
  return remember(`rows${f}`, [state.corners, state.events], () => {
    const e = state.events[f], test = polygonTest(state.corners, [null, null]), out = [];
    for (let i = 0; i < e.shown; i++) if (test(e.fsc[i], e.ssc[i])) out.push(i);
    return Uint32Array.from(out);
  });
}
// Values of all cells of a file in one channel, with the saved matrix.
export function cellValues(f, channel) {
  const rows = cellRows(f), e = state.events[f], { fsc, detectors } = state.session;
  return remember(`cells${f}${channel}`, [rows, state.matrices[f]], () => {
    if (isScatter(channel)) return Float32Array.from(rows, (i) => (channel === fsc ? e.fsc[i] : e.ssc[i]));
    const inv = remember(`inverse${f}`, [state.matrices[f]], () => inverse(state.matrices[f]));
    return compensated(e.raw, inv, detectors.indexOf(channel), rows);
  });
}
export const sampled = (f) => state.events[f].shown < state.events[f].total;

// --- Populations ---

export function openPopulations() {
  if (state.pops) return;
  update(startTree(state.session, state.scales));
  sendPopulations();
}
export function sendPopulations() {
  update({ counts: null });
  askSoon('populations', () => ({ populations: forR(state) }));
}
// Gates the user has not touched keep following the cuts.
function followCuts() {
  if (!state.pops) return;
  const gates = {};
  for (const [id, g] of Object.entries(state.gates)) gates[id] = g.rule ? { ...g, geo: g.geo.map(() => limitsFromRule(g, state.scales, state.session)) } : g;
  update({ gates });
  sendPopulations();
}
// After a cut was changed by hand.
export const cutsChanged = followCuts;

export function setCorners(corners, done) {
  update({ corners, cellCounts: null });
  if (done) askSoon('cells', () => ({ corners: state.corners }));
}

// --- Matrix ---

export const unsaved = () => state.session && state.draft.some((m, f) => m !== state.matrices[f]);
export function saveMatrix() {
  ask('matrices', { matrices: state.draft }, 'Applying the matrix');
}

// --- Export ---

export function annotation() {
  const { session, imported, own } = state;
  const columns = session.keywords.filter((k) => imported[k.id]).map((k) => ({ name: k.label, values: k.values }));
  own.forEach((c) => { if (c.name.trim() && c.values.some((v) => v.trim())) columns.push({ name: c.name.trim(), values: c.values }); });
  return columns;
}
export function exportAs(action, plots) {
  const { session, scales } = state;
  const rows = [session.fsc, session.ssc].map((channel) => ({ channel, label: channel, ...scaleOf(channel), cut: null }))
    .concat(session.markers.map((m) => ({ channel: m.channel, label: channelName(m.channel), ...scales[m.channel] })));
  ask(action, { annotation: annotation(), populations: forR(state), plots,
    scales: rows.map((r) => ({ channel: r.channel, label: r.label, cofactor: r.c, min: r.min, max: r.max, cut: r.cut })) },
  action === 'plots' ? 'Drawing the plots in R' : 'Writing the script');
}

