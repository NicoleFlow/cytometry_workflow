// Step 4, optional: adjust the matrix of one file on a dot plot of two markers.
import { useState } from '../vendor/htm-preact.js';
import { html, Button, Select, NumberField, Handle, PlotXY, Dots, Overlay, Line } from './ui.js';
import { state, update, cellRows, cellValues, channelName, marker, saveMatrix, unsaved } from './store.js';
import { toAxis, fromAxis, clamp, fmt, inverse, compensated, quantile } from './maths.js';

const changed = (a, b) => Math.abs(a - b) > 1e-9;
const percent = (v) => (100 * v).toFixed(1);
const nameOf = (channel) => state.session.detector_names[state.session.detectors.indexOf(channel)];

// The display scale with more room below zero, so that too much subtraction stays visible.
function scaleFor(channel) {
  const s = state.scales[channel] || { c: 1000, min: -1000, max: 1e6 };
  return { c: s.c, min: Math.min(s.min, -15 * s.c), max: Math.max(s.max, 100 * s.c) };
}

// Cells that carry one dye and not the other. They are chosen with the saved matrix, so that they
// stay the same cells during a drag. Up to 3000 are enough for a median.
function groupsFor(f, from, into) {
  const rows = cellRows(f), cutFrom = (state.scales[from] || {}).cut, cutInto = (state.scales[into] || {}).cut;
  if (cutFrom == null || cutInto == null) return { cells: rows.slice(0, 3000), none: [], clear: false };
  const a = cellValues(f, from), b = cellValues(f, into), one = [], all = [], none = [];
  for (let i = 0; i < rows.length; i++) {
    if (a[i] >= cutFrom) { if (all.length < 3000) all.push(rows[i]); if (b[i] < cutInto && one.length < 3000) one.push(rows[i]); }
    else if (b[i] < cutInto && none.length < 3000) none.push(rows[i]);
  }
  const clear = one.length >= 20 && none.length >= 20 && state.auto[into].sd != null;
  return { cells: one.length >= 20 ? one : all.length ? all : rows.slice(0, 3000), none, clear };
}

function replace(M, i, j, v) { return M.map((r, k) => (k === i ? r.map((w, l) => (l === j ? v : w)) : r)); }

export function Compensation() {
  const s = state.session, D = s.detectors, [file, setFile] = useState(0);
  const pairAtStart = () => {
    const by = (n) => (s.markers.find((m) => m.marker.toLowerCase() === n) || {}).channel;
    return by('kappa') && by('lambda') ? [by('kappa'), by('lambda')] : [D[0], D[Math.min(1, D.length - 1)]];
  };
  const [[x, y], setPair] = useState(pairAtStart);
  if (D.length < 2) return html`<div class="stack"><h1>Compensation</h1><p class="muted">The files have one fluorescence channel, so there is nothing to compensate.</p></div>`;
  const M = state.draft[file], stored = s.matrices[file], ix = D.indexOf(x), iy = D.indexOf(y), raw = state.events[file].raw, rows = cellRows(file);
  const sx = scaleFor(x), sy = scaleFor(y), X = toAxis(sx), Y = toAxis(sy), inv = inverse(M);

  const put = (from, into, v) => {
    const i = D.indexOf(from), j = D.indexOf(into), lowest = Math.min(0, stored[i][j]);
    const next = Math.round(1000 * clamp(v, lowest, 0.95)) / 1000;
    if (!inverse(replace(state.draft[file], i, j, next))) return;
    update({ draft: state.draft.map((m, f) => (f === file ? replace(m, i, j, next) : m)) });
  };
  const median = (matrix, into, cells) => { const back = inverse(matrix); return back ? quantile(compensated(raw, back, D.indexOf(into), cells), 0.5) : 0; };
  // The spillover value that puts the median of the cells on a target.
  const solve = (matrix, from, into, cells, target) => {
    const i = D.indexOf(from), j = D.indexOf(into);
    let lo = Math.min(0, stored[i][j]), hi = 0.95;
    for (let n = 0; n < 12; n++) { const v = (lo + hi) / 2; if (median(replace(matrix, i, j, v), into, cells) > target) lo = v; else hi = v; }
    return (lo + hi) / 2;
  };

  const direction = (from, into, edge) => {
    const g = groupsFor(file, from, into), scale = into === x ? sx : sy, j = D.indexOf(into), k = M[D.indexOf(from)][j];
    const values = compensated(raw, inv, j, g.cells), middle = quantile(values, 0.5), at = clamp(toAxis(scale)(middle));
    const label = `${nameOf(from)} into ${nameOf(into)}`;
    let title = 'Judge this by eye.', body = `Too few cells carry ${nameOf(from)} without ${nameOf(into)} to check it.`;
    if (g.clear) {
      const diff = middle - quantile(compensated(raw, inv, j, g.none), 0.5);
      const limit = Math.max(0.6 * state.auto[into].sd, (2.5 * (quantile(values, 0.84) - quantile(values, 0.16))) / 2 / Math.sqrt(values.length));
      if (Math.abs(diff) <= limit) { title = 'The cells line up.'; body = `${nameOf(from)}-positive cells sit level with the negative cells in ${nameOf(into)}.`; }
      else {
        title = diff > 0 ? 'Possibly too little subtracted.' : 'Possibly too much subtracted.';
        body = `${nameOf(from)}-positive cells read ${fmt(Math.abs(diff))} ${diff > 0 ? 'higher' : 'lower'} in ${nameOf(into)} than the negative cells.${diff > 0 ? ` This can also be real, weak ${nameOf(into)}.` : ''}`;
      }
    }
    return { label, title, body, at, value: k, stored: stored[D.indexOf(from)][j],
      handle: html`<${Handle} key=${edge} edge=${edge} label=${label} value=${`${percent(k)} %`} now=${100 * k} at=${at}
        onDrag=${(d) => put(from, into, solve(M, from, into, g.cells, fromAxis(scale)(clamp(at + d, 0.01, 0.99))))}
        onStep=${(d) => put(from, into, isFinite(d) ? k - 0.002 * d : d > 0 ? 0 : 0.95)} />`,
      set: (v) => put(from, into, v / 100) };
  };
  const xy = direction(x, y, 'right'), yx = direction(y, x, 'top');
  const layer = (matrix, color, alpha) => {
    const back = matrix === M ? inv : inverse(matrix), some = rows.subarray(0, 6000), a = compensated(raw, back, ix, some), b = compensated(raw, back, iy, some);
    return { count: some.length, color, alpha, x: (i) => X(a[i]), y: (i) => Y(b[i]) };
  };
  const before = state.matrices[file], layers = [layer(M, '#1D5BD6', 0.5)];
  if (before !== M) layers.unshift(layer(before, '#717E98', 0.35));
  let n = 0;
  M.forEach((r, i) => r.forEach((v, j) => { if (changed(v, stored[i][j])) n++; }));
  const reset = (all) => update({ draft: state.draft.map((m, f) => (f !== file ? m : m.map((r, i) => r.map((v, j) => (all || (i === ix && j === iy) || (i === iy && j === ix) ? stored[i][j] : v))))) });
  const options = D.map((c) => ({ value: c, label: marker(c) ? channelName(c) : nameOf(c) }));
  const x0 = 1000 * X(0), y0 = 1000 - 1000 * Y(0), cutX = clamp(X((state.scales[x] || { cut: 0 }).cut)), cutY = clamp(Y((state.scales[y] || { cut: 0 }).cut));
  const card = (d, id, where) => html`<div class="wa-card panel pair"><div class="setting"><label class="wa-field__label" for=${id}>${d.label}, %</label>
      <${NumberField} id=${id} style="width: 84px" text=${percent(d.value)} accept=${(v) => v >= -20 && v <= 95} onValue=${d.set} /></div>
    <p class="wa-field__hint">Handle ${where}. ${s.files[file].stored ? `Value in the file: ${percent(d.stored)} %` : 'The file has no matrix.'}</p>
    <p role="status"><b style="font-weight: 600">${d.title}</b> ${d.body}</p></div>`;
  const cellClass = (v) => (v >= 0.2 ? ' wa-matrix__cell--3' : v >= 0.05 ? ' wa-matrix__cell--2' : v > 0.0005 ? ' wa-matrix__cell--1' : '');

  return html`
    <div class="stack"><h1>Compensation</h1><p class="muted">Some light from one dye also reaches the detector of another marker. The app subtracts it with the matrix stored in each file. If a plot looks wrong, drag a handle until the cells line up.</p></div>
    <div class="comp"><div class="comp__plot">
      <${Select} id="comp-file" label="File" value=${String(file)} options=${s.files.map((f, i) => ({ value: String(i), label: f.title }))} onChange=${(v) => setFile(Number(v))} />
      <div class="fields"><${Select} id="comp-x" label="X-axis" value=${x} options=${options} onChange=${(v) => setPair([v, v === y ? x : y])} />
        <${Select} id="comp-y" label="Y-axis" value=${y} options=${options} onChange=${(v) => setPair([v === x ? y : x, v])} /></div>
      <${PlotXY} xScale=${sx} yScale=${sy} xName=${options[ix].label} yName=${options[iy].label} label=${`${options[ix].label} against ${options[iy].label}`}>
        <${Dots} layers=${layers} />
        <${Overlay}><${Line} d=${`M0 ${y0}H1000M${x0} 0V1000`} cls="zero zero--dash" />
          <${Line} d=${`M${1000 * cutX} ${1000 - 1000 * xy.at}H1000M${1000 * yx.at} ${1000 - 1000 * cutY}V0`} cls="median" /><//>
        ${xy.handle}${yx.handle}
      <//>
      <div class="key"><span><i class="key__line"></i>Median of the cells the handle moves</span><span><i class="key__zero"></i>Zero</span><span><i class="key__dot"></i>Before your change</span></div>
    </div>
    <div class="comp__matrix">
      <div class="stack"><h2>Compensation matrix, %</h2><p class="muted">Rows: the dye that leaks. Columns: the marker it leaks into. Click a value to plot it.</p></div>
      <div class="wa-matrix-wrap"><table class="wa-matrix"><thead><tr><th scope="col">From / into</th>${D.map((c) => html`<th scope="col" key=${c}>${nameOf(c)}</th>`)}</tr></thead>
        <tbody>${D.map((a, i) => html`<tr key=${a}><th scope="row">${nameOf(a)}</th>${D.map((b, j) => {
          const v = M[i][j], on = (a === x && b === y) || (a === y && b === x), new_ = changed(v, stored[i][j]);
          return html`<td key=${b}><button type="button" class=${`wa-matrix__cell${i === j ? '' : cellClass(v)}${new_ ? ' wa-matrix__cell--changed' : ''}`} disabled=${i === j}
            aria-pressed=${String(on)} aria-label=${`${nameOf(a)} into ${nameOf(b)}, ${percent(v)} percent${new_ ? ', changed' : ''}`} onClick=${() => setPair([a, b])}>${i === j ? '100' : v ? percent(v) : '0'}</button></td>`;
        })}</tr>`)}</tbody></table></div>
      <div class="key"><span><i class="key__box"></i>Shown in the plot</span><span><i class="key__mark"></i>Changed by you</span><span role="status">${n ? `${n} ${n === 1 ? 'value' : 'values'} changed` : 'No changes yet'}</span></div>
      <div class="fields">${card(xy, 'spill-xy', 'on the right axis')}${card(yx, 'spill-yx', 'at the top')}</div>
      <div class="row"><${Button} kind="primary" disabled=${!unsaved()} onClick=${saveMatrix}>Save matrix<//>
        <${Button} onClick=${() => reset(false)}>Reset these two values<//><${Button} kind="text" onClick=${() => reset(true)}>Reset the whole matrix<//></div>
      <p class="muted">After you save, the automatic scales are measured again. Scales you set by hand stay.</p>
    </div></div>`;
}
