// Step 6: one plot per gate and file, and the export.
import { useEffect, useState } from '../vendor/htm-preact.js';
import { html, Button, Chip, PlotXY, Dots, Overlay, Line, pathOf } from './ui.js';
import { state, openPopulations, scaleOf, cellValues, channelName, exportAs } from './store.js';
import { plotsOf, outline } from './gates.js';
import { memberRows, shareOf } from './populations.js';
import { toAxis, histogram } from './maths.js';

export function Plots() {
  useEffect(openPopulations, []);
  const [left, setLeft] = useState({});
  if (!state.pops) return html`<h1>Plots</h1>`;
  const s = state.session, rows = memberRows(), nameOf = (id) => (id === 'Cells' ? 'Cells' : state.pops.find((p) => p.id === id).name || 'No name');
  const all = plotsOf(state.pops, state.gates), shown = all.filter((p) => !left[p.key]);
  const title = (p) => p.populations.map(nameOf).join(', ');
  const send = [{ parent: 'root', x: s.fsc, y: s.ssc, populations: ['Cells'] }, ...shown.map(({ parent, x, y, populations }) => ({ parent, x, y, populations }))];
  return html`
    <div class="head"><div class="stack"><h1>Plots</h1><p class="muted">One plot per gate and file, drawn with your saved scales. The export adds the cells gate, the counts and your annotation.</p></div>
      <div class="row"><${Button} disabled=${!!state.busy} onClick=${() => exportAs('script', send)}>Export R script<//>
        <${Button} kind="primary" disabled=${!!state.busy} onClick=${() => exportAs('plots', send)}>Export plots<//></div></div>
    ${all.length > 0 && html`<div class="stack stack--8"><p class="wa-field__label">Plots to show and export</p><div class="row" style="gap: 6px">
      ${all.map((p) => html`<${Chip} key=${p.key} on=${!left[p.key]} onClick=${() => setLeft({ ...left, [p.key]: !left[p.key] })}>${title(p)}<//>`)}</div></div>`}
    ${!all.length && html`<p class="muted">There are no populations yet. Add them in step 5.</p>`}
    ${shown.length > 0 && s.files.map((file, f) => html`<section class="stack stack--8" key=${file.name}><h2>${file.title}</h2><div class="gallery">
      ${shown.map((p) => {
        const hist = p.y === 'count', sx = scaleOf(p.x), sy = hist ? null : scaleOf(p.y), X = toAxis(sx), Y = hist ? null : toAxis(sy);
        const x = cellValues(f, p.x), y = hist ? null : cellValues(f, p.y), cells = rows[f][p.parent];
        return html`<figure key=${p.key} style="margin: 0"><${PlotXY} xScale=${sx} yScale=${sy} xName=${channelName(p.x)} yName=${channelName(p.y)} label=${`${title(p)} in ${file.title}`}>
            ${!hist && html`<${Dots} max=${3000} size=${1.6} layers=${[{ count: cells.length, color: '#1D5BD6', alpha: 0.45, x: (i) => X(x[cells[i]]), y: (i) => Y(y[cells[i]]) }]} />`}
            <${Overlay}>${hist && html`<${Line} d=${histogram(Float32Array.from(cells, (i) => x[i]), sx).path} cls="wa-plot__area" />`}
              ${p.populations.map((id) => { const q = state.pops.find((k) => k.id === id), g = state.gates[q.g]; return html`<${Line} key=${id} d=${pathOf(outline(g, g.geo[f], q.q, scaleOf), true)} cls="outline" style="stroke-width: 1.5" />`; })}<//>
          <//><figcaption>${p.populations.map((id) => { const v = shareOf(rows, f, id, p.parent); return `${nameOf(id)} ${v.about ? 'about ' : ''}${v.text}`; }).join(', ')} of ${nameOf(p.parent)}</figcaption></figure>`;
      })}</div></section>`)}`;
}
