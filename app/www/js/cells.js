// Step 2: the gate on forward and side scatter that all files share.
import { html, Button, NumberField, PlotXY, Dots, Overlay, Line, Grip, pathOf } from './ui.js';
import { state, update, go, scaleOf, cellRows, setCorners, sampled, setScatterMax } from './store.js';
import { toAxis, fromAxis, clamp, sig, polygonTest, fmt } from './maths.js';

// Fields for the end of the scatter axes. It only changes what the plots show, never the gate.
export function ScatterMaximum({ channels }) {
  const own = channels.filter((c) => state.scatterMax[c]);
  return html`<div class="row" style="gap: 8px 20px">
    ${channels.map((c) => html`<div class="setting" key=${c}><label class="wa-field__label" for=${`max-${c}`}>${c} maximum</label>
      <${NumberField} id=${`max-${c}`} text=${fmt(scaleOf(c).max)} accept=${(v) => v > 0} onValue=${(v) => setScatterMax(c, v)} /></div>`)}
    ${own.length > 0 && html`<${Button} kind="text" onClick=${() => own.forEach((c) => setScatterMax(c, null))}>Back to the automatic maximum<//>`}</div>`;
}

// Moves a corner along one axis. at is its place on the axis. A corner beyond the maximum sits on the
// border of the plot and keeps its value until it is moved inwards by more than slack.
const BEYOND = 1.002;
const slide = (at, d, slack) => (at > BEYOND ? (d < -slack ? clamp(1 + d) : null) : d ? clamp(at + d) : null);

export function Cells() {
  const s = state.session, axes = state.swapped ? [1, 0] : [0, 1], names = [s.fsc, s.ssc];
  const scales = names.map(scaleOf), at = scales.map(toAxis), value = scales.map(fromAxis);
  const corners = state.corners, inside = polygonTest(corners, [null, null]);
  const shown = corners.map((p) => axes.map((k) => at[k](p[k])));
  const move = (start, i, dx, dy, slack = 0) => corners.length && start.map((p, j) => {
    if (j !== i) return p;
    const out = [...p];
    axes.forEach((k, n) => { const to = slide(at[k](p[k]), n ? dy : dx, slack); if (to != null) out[k] = sig(value[k](to), 4); });
    return out;
  });
  const stored = s.files.filter((f) => f.stored).length, all = s.files.length;
  const comp = stored === all ? 'The compensation stored in each file is already applied.'
    : stored ? `${all - stored} of ${all} files have no stored compensation, so theirs is not compensated.` : 'The files contain no compensation matrix, so nothing is compensated yet.';
  return html`
    <div class="head"><div class="stack"><h1>Cells</h1><p class="muted">${comp} The app suggests a gate that leaves out debris. Drag a corner to change it.</p></div>
      <${Button} onClick=${() => update({ swapped: !state.swapped })}>Swap axes<//></div>
    <div class="stack stack--8"><${ScatterMaximum} channels=${axes.map((k) => names[k])} />
      ${shown.some((p) => p[0] > BEYOND || p[1] > BEYOND) && html`<p class="muted" role="status">The gate reaches beyond the plot. Cells out there still count. Raise the maximum to see them.</p>`}</div>
    <div class="plots" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr))">
      ${s.files.map((f, i) => {
        const e = state.events[i], column = [e.fsc, e.ssc], X = at[axes[0]], Y = at[axes[1]];
        const cx = column[axes[0]], cy = column[axes[1]];
        const rows = [[], []];
        for (let r = 0; r < Math.min(e.shown, 9000); r++) rows[inside(e.fsc[r], e.ssc[r]) ? 1 : 0].push(r);
        const exact = state.cellCounts, share = exact ? exact[i] / e.total : cellRows(i).length / e.shown;
        const layer = (list, color, alpha) => ({ count: list.length, color, alpha, x: (k) => X(cx[list[k]]), y: (k) => Y(cy[list[k]]) });
        return html`<section class="stack" key=${f.name}><div class="row row--split" style="padding-left: 54px"><h2>${f.title}</h2>
            <span class="num">${!exact && sampled(i) ? 'about ' : ''}${(100 * share).toFixed(1)} % cells</span></div>
          <${PlotXY} wide xScale=${scales[axes[0]]} yScale=${scales[axes[1]]} xName=${names[axes[0]]} yName=${names[axes[1]]} label=${`Scatter plot of ${f.title} with the cells gate`}>
            <${Dots} max=${9000} layers=${[layer(rows[0], '#717E98', 0.45), layer(rows[1], '#1D5BD6', 0.45)]} />
            <${Overlay}><${Line} d=${pathOf(shown, true)} cls="outline" /><//>
            ${shown.map((p, k) => html`<${Grip} key=${k} x=${clamp(p[0])} y=${clamp(p[1])} cursor="move" label=${`Corner ${k + 1} of the cells gate, ${f.short}. Drag, or use the arrow keys`}
              drag=${((start) => ({ onMove: (dx, dy) => setCorners(move(start, k, dx, dy, 0.03)), onEnd: () => setCorners(state.corners, true) }))(corners)}
              onStep=${(dx, dy) => setCorners(move(corners, k, 0.01 * dx, 0.01 * dy), true)} />`)}
          <//></section>`;
      })}
    </div>
    <div class="row"><${Button} kind="primary" onClick=${() => go('Scales')}>Continue to scales<//>
      ${corners !== state.suggested && html`<${Button} kind="text" onClick=${() => setCorners(state.suggested, true)}>Back to the suggested gate<//>`}
      <span class="muted">${all > 1 ? `One gate is used for ${all === 2 ? 'both' : 'all'} files. ` : ''}${s.files.some((f, i) => sampled(i)) ? `The plots show ${fmt(state.events[0].shown)} events per file, the counts use all of them.` : ''}</span></div>`;
}
