// Step 5: the gating hierarchy and an editor for one gate at a time.
import { useEffect } from '../vendor/htm-preact.js';
import { html, Button, Select, Segmented, Check, NumberField, PlotXY, Dots, Overlay, Line, Grip, dragging, pathOf } from './ui.js';
import { state, update, go, scaleOf, cellRows, cellValues, channelName, openPopulations, sendPopulations, sampled } from './store.js';
import { TYPES, walk, below, bounds, shape, moved, tester, outline, members, gateFromRule } from './gates.js';
import { toAxis, fromAxis, fmt, histogram, clamp } from './maths.js';

const NOTES = {
  range: 'Limits on the x-axis only. The y-axis is for viewing.',
  rect: 'Limits on both axes. Drag an edge to the border of the plot to leave it open.',
  poly: 'Drag a corner to move it, a small dot to add one. Double-click a corner to remove it.',
  quad: 'One cross makes up to four populations.',
};

// Changes the tree or a gate. fn gets a copy it may change. Undo goes back to before it.
function edit(fn, { keep = true, send = true } = {}) {
  const { pops, gates, selected, nextId, past } = state;
  const draft = { pops: pops.map((p) => ({ ...p })), gates: { ...gates }, selected, nextId };
  fn(draft);
  update({ ...draft, past: keep ? [...past, { pops, gates, selected }].slice(-50) : past, counts: null });
  if (send) sendPopulations();
}
const select = (selected) => update({ selected });

export function memberRows() {
  return state.session.files.map((_, f) => members(state.pops, state.gates, f, cellRows(f).length, (c) => cellValues(f, c)));
}
// Counts from R when they are up to date, otherwise from the preview.
export function shareOf(rows, f, id, parent) {
  const c = state.counts, exact = c && c[id];
  const n = exact ? c[id][f] : rows[f][id].length, all = exact ? c[parent][f] : rows[f][parent].length;
  return { n, all, about: !exact && sampled(f), text: all ? `${((100 * n) / all).toFixed(1)} %` : 'no cells' };
}

function Tree({ rows }) {
  const s = state.session;
  return html`<div class="wa-table-wrap"><table class="wa-table tree"><thead><tr><th scope="col">Population</th>${s.files.map((f) => html`<th scope="col" key=${f.name}>${f.short}</th>`)}</tr></thead>
    <tbody><tr><th scope="row"><span style="display: block; padding: 6px 10px">Cells <span class="muted" style="font-weight: 400">from step 2</span></span></th>${s.files.map((f) => html`<td key=${f.name}></td>`)}</tr>
    ${walk(state.pops).map((p) => { const g = state.gates[p.g]; return html`<tr key=${p.id}><th scope="row"><button type="button" class="item" style=${`padding-left: ${10 + 18 * p.depth}px`}
        aria-pressed=${String(p.id === state.selected)} onClick=${() => select(p.id)}><span>${p.name || 'No name'}<small>${short(g.x)}${g.y === 'count' ? '' : ` and ${short(g.y)}`}, ${TYPES[g.type].toLowerCase()}</small></span></button></th>
      ${s.files.map((f, i) => { const v = shareOf(rows, i, p.id, p.parent); return html`<td class="num" key=${f.name}>${v.text}</td>`; })}</tr>`; })}</tbody></table></div>`;
}
const short = (channel) => { const m = state.session.markers.find((k) => k.channel === channel); return m ? m.marker : channel; };

function add(parent) {
  edit((d) => {
    const s = state.session, id = `p${d.nextId++}`, used = d.pops.filter((p) => p.parent === parent).map((p) => p.name);
    let name = 'New population';
    for (let k = 2; used.includes(name); k++) name = `New population ${k}`;
    d.gates[id] = gateFromRule({ type: 'range', x: s.markers[0].channel, y: s.ssc, link: true, rule: { x: 1, y: 0 } }, state.scales, s);
    d.pops.push({ id, name, parent, g: id });
    d.selected = id;
  });
}

export function Populations() {
  useEffect(openPopulations, []);
  if (!state.pops) return html`<h1>Populations</h1>`;
  const s = state.session, rows = memberRows(), pop = state.pops.find((p) => p.id === state.selected);
  return html`
    <div class="stack"><h1>Populations</h1><p class="muted">Each population is one gate inside another population. Choose the gate type and the channels, then drag the gate in a plot.</p></div>
    <div class="pops"><div class="pops__tree"><${Tree} rows=${rows} />
      <p class="muted">Percent of the population it sits in.${s.files.some((_, f) => sampled(f)) ? ' Counted on all events in R.' : ''}</p>
      <div class="row"><${Button} onClick=${() => add(pop ? pop.id : 'Cells')}>Add a population inside ${pop ? pop.name || 'this one' : 'Cells'}<//>
        ${pop && html`<${Button} onClick=${() => add('Cells')}>Add inside Cells<//>`}
        <${Button} kind="text" disabled=${!state.past.length} onClick=${undo}>Undo<//></div></div>
      <div class="pops__gate">${pop ? html`<${Editor} key=${pop.id} pop=${pop} rows=${rows} />`
        : html`<div class="wa-callout wa-callout--neutral"><p class="wa-callout__title">No populations yet</p><p class="wa-callout__body">Add one inside Cells to start.</p></div>`}</div></div>`;
}
function undo() {
  const last = state.past[state.past.length - 1];
  update({ ...last, past: state.past.slice(0, -1) });
  sendPopulations();
}

function Editor({ pop, rows }) {
  const s = state.session, gate = state.gates[pop.g], mates = state.pops.filter((p) => p.g === pop.g), many = s.files.length;
  const setGate = (d, patch) => { d.gates[pop.g] = { ...d.gates[pop.g], ...patch }; };
  const setGeo = (d, f, geo) => { const g = d.gates[pop.g]; setGate(d, { rule: null, geo: g.link ? g.geo.map(() => geo) : g.geo.map((old, i) => (i === f ? geo : old)) }); };
  const reshape = (type, b, x, y) => shape(type, b, x, y, scaleOf, state.scales, s);

  const setType = (type) => type !== gate.type && edit((d) => {
    // Other quadrants of the same cross become rectangles of their own.
    mates.filter((m) => m.id !== pop.id).forEach((m) => {
      const id = `g${d.nextId++}`, copy = d.pops.find((p) => p.id === m.id);
      d.gates[id] = { ...gate, type: 'rect', rule: null, geo: gate.geo.map((g) => bounds(gate, g, m.q)) };
      copy.g = id; delete copy.q;
    });
    const me = d.pops.find((p) => p.id === pop.id), old = gate.geo.map((g) => bounds(gate, g, pop.q));
    let y = gate.y;
    if (type !== 'range' && y === 'count') y = gate.x === s.ssc ? s.fsc : s.ssc;
    delete me.q;
    if (type === 'quad') me.q = (old[0].x[0] == null && old[0].x[1] != null ? 2 : 0) + (old[0].y[0] != null ? 1 : 0);
    setGate(d, { type, y, rule: null, geo: old.map((b) => reshape(type, b, gate.x, y)) });
  });

  // A new channel starts from its own cut. A swap of the two axes keeps the gate.
  const setAxis = (axis, channel) => edit((d) => {
    const other = axis === 'x' ? 'y' : 'x', old = gate.geo.map((g) => bounds(gate, g, pop.q));
    if (channel === gate[other] && gate.type !== 'range') {
      const geo = gate.type === 'poly' ? gate.geo.map((g) => ({ points: g.points.map((p) => [p[1], p[0]]), cofactor: [g.cofactor[1], g.cofactor[0]] }))
        : gate.type === 'quad' ? gate.geo.map((g) => ({ c: [g.c[1], g.c[0]] })) : old.map((b) => ({ x: b.y, y: b.x }));
      if (gate.type === 'quad') mates.forEach((m) => { const p = d.pops.find((k) => k.id === m.id); p.q = (m.q % 2 ? 0 : 2) + (m.q < 2 ? 1 : 0); });
      setGate(d, { x: gate.y, y: gate.x, geo, rule: gate.rule && { x: gate.rule.y, y: gate.rule.x } });
      return;
    }
    const x = axis === 'x' ? channel : channel === gate.x ? gate.y : gate.x, y = axis === 'y' ? channel : channel === gate.y ? gate.x : gate.y;
    if (gate.type === 'range' && x === gate.x) { setGate(d, { y }); return; }
    const above = (r) => (r[0] == null && r[1] != null ? -1 : 1);
    const start = gateFromRule({ type: 'rect', x, y, rule: { x: axis === 'x' || x !== gate.x ? above(old[0].x) : 0, y: axis === 'y' ? above(old[0].y) : 0 } }, state.scales, s).geo;
    const mix = old.map((b, i) => ({ x: x === gate.x ? b.x : start[i].x, y: y === gate.y ? b.y : start[i].y }));
    setGate(d, { x, y, rule: null, geo: mix.map((b) => reshape(gate.type, b, x, y)) });
  });

  const fromCuts = () => edit((d) => {
    const b = bounds(gate, gate.geo[0], pop.q), way = (r, must) => (r[0] == null && r[1] == null ? (must ? 1 : 0) : r[0] == null ? -1 : 1);
    const rule = { x: way(b.x, true), y: gate.type === 'range' || gate.y === 'count' ? 0 : way(b.y) };
    const fresh = gateFromRule({ ...gate, type: gate.type === 'poly' ? 'rect' : gate.type, rule }, state.scales, s);
    setGate(d, gate.type === 'poly' ? { geo: fresh.geo.map((g) => reshape('poly', g, gate.x, gate.y)), rule: null } : { geo: fresh.geo, rule });
  });
  const remove = () => edit((d) => {
    const gone = [pop.id, ...below(d.pops, pop.id)];
    d.pops = d.pops.filter((p) => !gone.includes(p.id));
    d.selected = d.pops.some((p) => p.id === pop.parent) ? pop.parent : d.pops.length ? d.pops[0].id : null;
  });
  const toggleQuadrant = (q) => edit((d) => {
    const m = mates.find((p) => p.q === q);
    if (!m) {
      const id = `p${d.nextId++}`;
      d.pops.splice(d.pops.findIndex((p) => p.id === pop.id) + 1, 0, { id, name: signs(q), parent: pop.parent, g: pop.g, q });
      return;
    }
    const gone = [m.id, ...below(d.pops, m.id)];
    if (gone.includes(d.selected)) d.selected = mates.find((p) => p !== m).id;
    d.pops = d.pops.filter((p) => !gone.includes(p.id));
  });
  const signs = (q) => `${short(gate.x)}${q < 2 ? '+' : '-'} ${short(gate.y)}${q % 2 ? '+' : '-'}`;

  const channels = [s.fsc, s.ssc, ...s.markers.map((m) => m.channel)].map((c) => ({ value: c, label: channelName(c) }));
  const own = mates.flatMap((m) => [m.id, ...below(state.pops, m.id)]);
  const parents = [{ value: 'Cells', label: 'Cells' }, ...walk(state.pops).filter((p) => !own.includes(p.id)).map((p) => ({ value: p.id, label: p.name || 'No name' }))];
  const twice = state.pops.some((p) => p !== pop && p.parent === pop.parent && p.name.trim() === pop.name.trim());
  const inside = below(state.pops, pop.id).length;

  return html`
    <div class="wa-card panel" style="gap: 16px">
      <div class="fields"><div class="wa-field"><label class="wa-field__label" for="pop-name">Name</label>
          <input id="pop-name" class="wa-field__control" type="text" maxlength="80" value=${pop.name} onInput=${(e) => { const v = e.target.value; edit((d) => { d.pops.find((p) => p.id === pop.id).name = v; }, { send: false }); sendPopulations(); }} />
          ${(twice || !pop.name.trim()) && html`<p class="wa-field__hint" role="status">${twice ? 'Another population here has this name.' : 'Give it a name.'}</p>`}</div>
        <${Select} id="pop-parent" label="Inside" value=${pop.parent} options=${parents} onChange=${(v) => edit((d) => d.pops.forEach((p) => { if (p.g === pop.g) p.parent = v; }))} />
        <${Select} id="pop-x" label="X-axis" value=${gate.x} options=${channels} onChange=${(v) => setAxis('x', v)} />
        <${Select} id="pop-y" label="Y-axis" value=${gate.y} options=${gate.type === 'range' ? [{ value: 'count', label: 'Histogram' }, ...channels] : channels} onChange=${(v) => setAxis('y', v)} /></div>
      <div class="row" style="gap: 8px 16px"><${Segmented} label="Gate type" value=${gate.type} options=${Object.entries(TYPES).map(([value, label]) => ({ value, label }))} onChange=${setType} />
        <span class="muted" style="flex: 1 1 240px">${NOTES[gate.type]}</span></div>
      ${gate.type === 'quad' && html`<fieldset class="quads"><legend class="wa-field__label">Quadrants to keep as populations</legend>
        ${[0, 1, 2, 3].map((q) => { const m = mates.find((p) => p.q === q); return html`<label key=${q}><input type="checkbox" checked=${!!m} disabled=${!!m && mates.length === 1} onChange=${() => toggleQuadrant(q)} />${m ? m.name : signs(q)}</label>`; })}</fieldset>`}
    </div>
    <div class="plots">${s.files.map((f, i) => html`<${GatePlot} key=${f.name} f=${i} pop=${pop} gate=${gate} rows=${rows} setGeo=${setGeo} />`)}</div>
    ${many > 1 && html`<${Check} on=${gate.link} onChange=${(on) => edit((d) => setGate(d, { link: on, geo: on ? gate.geo.map(() => gate.geo[0]) : gate.geo }))}>
      <span>Use the same gate in ${many === 2 ? 'both' : 'all'} files <span class="muted">${gate.link ? '' : `Ticking this again copies the gate of ${s.files[0].short} to the ${many === 2 ? 'other file' : 'other files'}.`}</span></span><//>`}
    <div class="row"><${Button} kind="primary" onClick=${() => go('Plots')}>Continue to plots<//>
      <${Button} onClick=${fromCuts}>Start again from the cuts<//>
      <${Button} kind="text" onClick=${remove}>Delete ${pop.name || 'this population'}${inside ? ` and the ${inside} inside it` : ''}<//></div>`;
}

function GatePlot({ f, pop, gate, rows, setGeo }) {
  const s = state.session, geo = gate.geo[f], file = s.files[f], hist = gate.y === 'count', quad = gate.type === 'quad';
  const sx = scaleOf(gate.x), sy = hist ? null : scaleOf(gate.y), X = toAxis(sx), Y = hist ? null : toAxis(sy);
  const x = cellValues(f, gate.x), y = hist ? null : cellValues(f, gate.y), parent = rows[f][pop.parent], test = tester(gate, geo, pop.q);
  const share = shareOf(rows, f, pop.id, pop.parent);
  const layers = [];
  if (!hist) {
    const split = [[], []];
    // Values beyond the axis are drawn on its border, so that no cell of a gate goes missing.
    for (const i of parent.subarray(0, 6000)) split[test(x[i], y[i]) ? 1 : 0].push(i);
    split.forEach((list, k) => layers.push({ count: list.length, color: k ? '#1D5BD6' : '#717E98', alpha: k ? 0.55 : 0.45, x: (i) => clamp(X(x[list[i]]), 0.002, 0.998), y: (i) => clamp(Y(y[list[i]]), 0.002, 0.998) }));
  }
  let first = true;
  const change = (next, start) => { edit((d) => setGeo(d, f, next), { keep: start, send: false }); };
  // from is the geometry when the drag began. The first move of a drag is what Undo goes back to.
  const drag = (part, from = geo) => ({
    onStart: () => { first = true; },
    onMove: (dx, dy) => { change(moved(gate, from, part, dx, dy, scaleOf), first); first = false; },
    onEnd: sendPopulations,
  });
  const step = (part, from = geo) => (dx, dy) => edit((d) => setGeo(d, f, moved(gate, from, part, 0.01 * dx, 0.01 * dy, scaleOf)));
  const grip = (px, py, part, cursor, label, more = {}) => html`<${Grip} key=${`${part}${more.add ? '+' : ''}`} x=${clamp(px)} y=${clamp(py)} cursor=${cursor} label=${`${label}, ${file.short}. Drag, or use the arrow keys`} drag=${drag(part, more.from)} onStep=${step(part, more.from)} ...${more} />`;

  const line = outline(gate, geo, pop.q, scaleOf), grips = [];
  let drawn = pathOf(line, true);
  if (gate.type === 'poly') {
    const P = geo.points.map((p) => [clamp(X(p[0])), clamp(Y(p[1]))]), n = P.length, each = line.length / n;
    P.forEach((p, i) => {
      const q = P[(i + 1) % n];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.16) return;
      const middle = line[Math.round(i * each + each / 2)] && each > 1 ? line[Math.round(i * each + each / 2)] : [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const from = { ...geo, points: [...geo.points.slice(0, i + 1), [fromAxis(sx)(middle[0]), fromAxis(sy)(middle[1])], ...geo.points.slice(i + 1)] };
      grips.push(grip(middle[0], middle[1], i + 1, 'copy', 'Add a corner', { add: true, from }));
    });
    P.forEach((p, i) => grips.push(grip(p[0], p[1], i, 'move', `Corner ${i + 1}`, { onRemove: () => { if (n > 3) edit((d) => setGeo(d, f, { ...geo, points: geo.points.filter((_, k) => k !== i) })); } })));
  } else if (quad) {
    const cx = X(geo.c[0]), cy = Y(geo.c[1]);
    drawn = `${pathOf([[cx, 0], [cx, 1]])}${pathOf([[0, cy], [1, cy]])}`;
    grips.push(grip(cx, cy, 'all', 'move', 'Center of the quadrants'));
  } else {
    const [[x0, y0], , [x1, y1]] = line, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (gate.type === 'range') {
      drawn = geo.x.map((v, i) => (v == null ? '' : pathOf([[i ? x1 : x0, 0], [i ? x1 : x0, 1]]))).join('') || 'M0 0';
      grips.push(grip(x0, 0.5, 'w', 'ew-resize', 'Lower limit'), grip(x1, 0.5, 'e', 'ew-resize', 'Upper limit'));
    } else {
      grips.push(grip(x0, my, 'w', 'ew-resize', 'Left edge'), grip(x1, my, 'e', 'ew-resize', 'Right edge'), grip(mx, y0, 's', 'ns-resize', 'Bottom edge'), grip(mx, y1, 'n', 'ns-resize', 'Top edge'),
        grip(x0, y0, 'sw', 'nesw-resize', 'Bottom left corner'), grip(x1, y0, 'se', 'nwse-resize', 'Bottom right corner'), grip(x0, y1, 'nw', 'nwse-resize', 'Top left corner'), grip(x1, y1, 'ne', 'nesw-resize', 'Top right corner'));
    }
  }

  const limit = (axis, i, label) => {
    const k = axis === 'x' ? 0 : 1, now = quad ? geo.c[k] : geo[axis][i], far = quad ? null : geo[axis][1 - i];
    const ok = (v) => far == null || (i ? v > far : v < far);
    const set = (v) => edit((d) => { const next = quad ? { c: geo.c.map((c, j) => (j === k ? v : c)) } : { ...geo, [axis]: geo[axis].map((e, j) => (j === i ? v : e)) }; setGeo(d, f, next); });
    return html`<label key=${axis + i}><span>${label}</span><${NumberField} text=${now == null ? '' : fmt(now)} placeholder="open" empty=${!quad} accept=${ok} onValue=${set} /></label>`;
  };
  const nx = short(gate.x), ny = hist ? '' : short(gate.y);
  return html`<section style="min-width: 0"><div class="stack" style="padding-left: 54px; gap: 0; margin-bottom: 6px"><h2 style="font-size: 14px; line-height: 20px">${file.title}</h2>
      <span class="num muted" role="status">${share.about ? 'about ' : ''}${fmt(share.n)} of ${fmt(share.all)} cells, ${share.text}</span></div>
    <${PlotXY} xScale=${sx} yScale=${sy} xName=${channelName(gate.x)} yName=${channelName(gate.y)} label=${`${pop.name} in ${file.title}`}>
      ${!hist && html`<${Dots} layers=${layers} />`}
      <${Overlay}>${hist && html`<${Line} d=${histogram(Float32Array.from(parent, (i) => x[i]), sx).path} cls="wa-plot__area" />`}
        <${Line} d=${pathOf(line, true)} cls="grab" fill="#1D5BD6" fill-opacity="0.05" onPointerDown=${dragging(drag('all'))} />
        <${Line} d=${drawn} cls="outline" /><//>
      ${quad && [0, 1, 2, 3].map((q) => { const t = tester(gate, geo, q); let n = 0; for (const i of parent) if (t(x[i], y[i])) n++;
        return html`<span class="share" key=${`share${q}`} style=${`${q < 2 ? 'right' : 'left'}: 6px; ${q % 2 ? 'top' : 'bottom'}: 6px`}>${parent.length ? ((100 * n) / parent.length).toFixed(1) : '0.0'} %</span>`; })}
      ${grips}
    <//>
    ${gate.type !== 'poly' && html`<div class="limits">${quad ? [limit('x', 0, `${nx} split`), limit('y', 0, `${ny} split`)]
      : [limit('x', 0, `${nx} from`), limit('x', 1, `${nx} to`), ...(gate.type === 'rect' ? [limit('y', 0, `${ny} from`), limit('y', 1, `${ny} to`)] : [])]}</div>`}
  </section>`;
}
