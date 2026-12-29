// Step 3: automatic scales, with a check of what could not be measured.
import { useState } from '../vendor/htm-preact.js';
import { html, Button, Tag, Callout, Segmented, Chip, Check, NumberField, Handle, Dots, TicksX, Overlay, Line } from './ui.js';
import { state, update, go, scaleOf, cellValues, setScale, automatic, minimumFor, cutsChanged, sampled } from './store.js';
import { TopHandle, TopFields } from './scatter.js';
import { toAxis, fromAxis, clamp, sig, fmt, histogram } from './maths.js';

const BLUE = '#1D5BD6', CORAL = '#FF7A59';
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// What the app could not decide by itself. The rule is needs_check() in R/scaling.R.
export const needsCheck = (channel) => state.scales[channel].by === 'auto' && state.auto[channel].check;

// One sentence on the state of a scale: [ok, title, explanation].
function judge(channel) {
  const s = state.session, x = state.scales[channel], a = state.auto[channel], values = s.files.map((_, f) => cellValues(f, channel));
  let hidden = 0, most = 0;
  values.forEach((v) => { let n = 0; for (const e of v) if (e < x.min) n++; hidden += n; most = Math.max(most, v.length ? n / v.length : 0); });
  if (most > 0.002) return [false, 'Events are hidden', `${s.files.some((_, f) => sampled(f)) ? 'About ' : ''}${fmt(hidden)} events lie below the minimum and are missing from the plots. Lower the minimum.`];
  if (a.sd && x.c < a.sd) return [false, 'The negatives can split into two peaks', `The cofactor is smaller than their spread (${fmt(a.sd)}), so one population can look like two. Raise the cofactor.`];
  if (a.sd && x.c > 8 * a.sd) return [false, 'Dim events can merge with negatives', `The cofactor is more than 8 times the spread of the negatives (${fmt(a.sd)}). Lower the cofactor.`];
  if (toAxis(x)(a.low) > 0.25 && x.min < -x.c) return [false, 'A quarter of the axis is empty', 'The minimum is far below the lowest events. Raise it to give the cells more room.'];
  if (x.by === 'auto') {
    if (a.sd == null) return [false, 'Too few negatives to measure', `The app used the starting cofactor, ${fmt(x.c)}. Check the cut too: it is an estimate.`];
    if (a.basis === 'estimate') return [false, 'No gap between negative and positive', 'The scale fits. The cut is an estimate, so check where positive begins.'];
    if (a.basis === 'background') return [false, 'A middle peak counts as negative', `Its cells have high ${s.ssc}, as granulocytes do, which glow by themselves. If they carry the marker, move the cut below them.`];
    if (a.basis === 'glow') return [false, 'The dim positives may be background', `They have high ${s.ssc}, as granulocytes do, which glow by themselves. If they do not carry the marker, move the cut above them.`];
    if (a.disagree.length) return [false, 'The files have their gap in different places', `The scale fits. The shared cut does not suit ${list(a.disagree.map((i) => s.files[i].short))}. Move it, or give each file its own gate under Populations.`];
  }
  return [true, 'The scale fits', a.sd ? 'No events are hidden, and the negatives form one peak.' : 'No events are hidden. This marker has too few negatives to check their peak.'];
}

const tagOf = (channel) => (needsCheck(channel) ? ['accent', 'Check'] : { auto: ['neutral', 'Automatic'], ok: ['primary', 'Checked'], hand: ['primary', 'Set by hand'] }[state.scales[channel].by]);
const byLaser = () => [...new Set(state.session.markers.map((m) => m.laser))].map((laser) => ({ laser, markers: state.session.markers.filter((m) => m.laser === laser) }));
const openMarker = (channel) => update({ marker: channel });

const PlotType = () => html`<${Segmented} label="Plot type" value=${state.plotType} onChange=${(plotType) => update({ plotType })}
  options=${[{ value: 'hist', label: 'Histogram' }, { value: 'dot', label: `Dot plot with ${state.session.ssc}` }]} />`;

function dotLayer(f, channel, color, alpha) {
  const x = cellValues(f, channel), y = cellValues(f, state.session.ssc), X = toAxis(state.scales[channel]), Y = toAxis(scaleOf(state.session.ssc));
  return { count: x.length, color, alpha, x: (i) => X(x[i]), y: (i) => Y(y[i]) };
}

function Card({ m }) {
  const files = state.session.files, x = state.scales[m.channel], cut = 1000 * toAxis(x)(x.cut), [tone, tag] = tagOf(m.channel), two = files.length <= 2;
  return html`<button type="button" class="card" onClick=${() => openMarker(m.channel)}>
    <span class="row row--split"><span><b style="font-weight: 600">${m.marker}</b> <span class="muted">${m.fluorochrome}</span></span><${Tag} tone=${tone}>${tag}<//></span>
    <span class="wa-plot__frame" style="display: block">
      ${state.plotType === 'dot' && html`<${Dots} max=${Math.ceil(1600 / files.length)} size=${1.5} layers=${files.map((_, f) => dotLayer(f, m.channel, f === 1 && two ? CORAL : BLUE, 0.5))} />`}
      <${Overlay}>${state.plotType === 'hist' && files.map((_, f) => html`<${Line} key=${f} d=${histogram(cellValues(f, m.channel), x, 100, two && !f).path}
        cls=${two ? (f ? 'wa-plot__line' : 'wa-plot__area') : 'many'} />`)}
        <${Line} d=${`M${cut} 0V1000`} cls="wa-plot__cut" style="stroke-width: 1.5" /><//></span>
    <${TicksX} scale=${x} />
    <span class="muted small">${needsCheck(m.channel) ? judge(m.channel)[1] : `Cofactor ${fmt(x.c)}, minimum ${fmt(x.min)}`}</span></button>`;
}

const SideMax = () => html`<${TopFields} channels=${[state.session.ssc]} noun="cells" values=${(c) => state.session.files.map((_, f) => cellValues(f, c))} />`;

function Overview() {
  const s = state.session, todo = s.markers.filter((m) => needsCheck(m.channel)), n = s.markers.length, two = s.files.length <= 2;
  return html`
    <div class="head"><div class="stack"><h1>Scales</h1><p class="muted">Each marker has its own scale, measured on the negative cells${s.files.length > 1 ? ` in ${two ? 'both' : 'all'} files. The files share it, so you can compare them.` : '.'}</p></div><${PlotType} /></div>
    <div class="wa-callout wa-callout--info"><div class="row row--split">
      <div class="stack"><p class="wa-callout__title">${todo.length ? `${n - todo.length} of ${n} markers are ready. Check ${list(todo.map((m) => m.marker))}.` : `All ${n} markers are ready.`}</p>
        <p>${todo.length ? 'The app could not measure a scale or find a clear gap for these, so it made an estimate.' : 'You can still open any marker and change it.'}</p></div>
      ${todo.length ? html`<${Button} kind="primary" onClick=${() => openMarker(todo[0].channel)}>Check ${todo[0].marker}<//>`
        : html`<${Button} kind="primary" onClick=${() => go('Populations')}>Continue to populations<//>`}</div></div>
    <div class="key">${two ? s.files.map((f, i) => html`<span key=${i}><i class=${i ? 'key__line' : 'key__area'}></i>${f.short}</span>`) : html`<span><i class="key__line--blue key__line"></i>Each line is one file</span>`}
      <span><i class="key__cut"></i>Positive from here</span></div>
    ${state.plotType === 'dot' && html`<${SideMax} />`}
    ${byLaser().map((g) => html`<section class="stack stack--8" key=${g.laser}><h2 class="laser">${g.laser === 'Unknown' ? 'Laser not known' : `${g.laser} laser`}</h2>
      <div class="cards">${g.markers.map((m) => html`<${Card} key=${m.channel} m=${m} />`)}</div></section>`)}
    <div class="row"><span class="muted">Do the plots look wrong because dyes leak into each other?</span><${Button} kind="text" onClick=${() => go('Compensation')}>Adjust the compensation<//></div>`;
}

function Marker() {
  const s = state.session, channel = state.marker, m = s.markers.find((k) => k.channel === channel), x = state.scales[channel], a = state.auto[channel];
  const [linked, setLinked] = useState(true), [held, setHeld] = useState(null), [others, setOthers] = useState({});
  const at = toAxis(x), hand = (patch) => setScale(channel, { ...patch, by: 'hand' });
  const setCofactor = (c, link = linked) => hand(link ? { c, min: minimumFor(channel, c) } : { c });
  const setMinimum = (min) => { setLinked(false); hand({ min }); };
  const cut = (v) => { hand({ cut: v }); cutsChanged(); };

  // The cofactor and the minimum change the axis they sit on. So the handle follows the pointer and
  // settles on its new place when it is released. A third of the axis changes the cofactor tenfold.
  const change = {
    c: (from, d) => setCofactor(sig(clamp(from.c * 10 ** (3 * d), 10, 1e6), 2)),
    min: (from, d) => setMinimum(sig(fromAxis(from)(clamp(d, -0.6, 0.8)), 2)),
    cut: (from, d) => { const v = sig(fromAxis(from)(clamp(toAxis(from)(from.cut) + d, 0.01, 0.99)), 2); hand({ cut: v }); },
  };
  const handle = (key, label, value, place, shape, edge) => html`<${Handle} edge=${edge} shape=${shape} label=${label} value=${fmt(value)} now=${value}
    at=${held && held.key === key ? held.at : place}
    onDrag=${((from) => (d) => { change[key](from, d); if (key !== 'cut') setHeld({ key, at: clamp(place + d, -0.04, 1) }); })(x)}
    onEnd=${() => { setHeld(null); if (key === 'cut') cutsChanged(); }}
    onStep=${(d) => { change[key](x, 0.01 * d); if (key === 'cut') cutsChanged(); }} />`;
  const zone = [clamp(at(-x.c)), clamp(at(x.c))], zero = clamp(at(0)), cutAt = clamp(at(x.cut));
  const [fits, title, body] = judge(channel), [tone, tag] = tagOf(channel);
  const next = s.markers.filter((k) => k.channel !== channel && needsCheck(k.channel))[0];
  const show = (c) => { setLinked(true); setOthers({}); setHeld(null); update({ marker: c }); };
  const save = () => {
    if (x.by === 'auto') setScale(channel, { by: 'ok' });
    Object.keys(others).filter((c) => others[c]).forEach((c) => setScale(c, { c: x.c, min: x.min, by: 'hand' }));
    const left = s.markers.filter((k) => needsCheck(k.channel))[0];
    show(left ? left.channel : null);
  };
  const cutHint = x.cut !== a.cut ? 'Set by hand.' : a.basis === 'gap' ? 'Placed in the gap between the peaks.'
    : a.basis === 'background' ? `Placed above the middle peak. Those cells have a high ${s.ssc}, like granulocytes, so the app counts them as negative.` : 'An estimate: there is no gap.';

  return html`<div class="marker">
    <nav class="marker__list" aria-label="Markers"><${Button} onClick=${() => show(null)}>Show all markers<//>
      ${byLaser().map((g) => html`<div key=${g.laser}><p class="laser" style="padding: 4px 10px">${g.laser}</p>
        ${g.markers.map((k) => html`<button type="button" class="item" key=${k.channel} aria-pressed=${String(k.channel === channel)} onClick=${() => show(k.channel)}>
          ${k.marker}${needsCheck(k.channel) && html`<span class="todo"><i class="key__mark"></i>Check</span>`}</button>`)}</div>`)}</nav>
    <div class="marker__plots">
      <div class="row row--split"><div class="row"><h1>${m.marker} <span class="muted" style="font-weight: 400">${m.fluorochrome}</span></h1><${Tag} tone=${tone}>${tag}<//></div><${PlotType} /></div>
      ${s.files.map((f, i) => {
        const v = cellValues(i, channel), h = histogram(v, x);
        let positive = 0;
        for (const e of v) if (e >= x.cut) positive++;
        const share = v.length ? ((100 * positive) / v.length).toFixed(1) : '0.0', about = sampled(i) ? 'about ' : '';
        return html`<section class="stack" key=${f.name}><div class="row row--split"><h2 style="font-size: 14px; line-height: 20px">${f.title}</h2>
            <span class="muted num">${about}${share} % positive, ${fmt(h.hidden)} of ${fmt(v.length)} cells hidden</span></div>
          <div class="wa-plot__frame" role="group" aria-label=${`${m.marker} in ${f.title}`}>
            ${state.plotType === 'dot' && html`<${Dots} layers=${[dotLayer(i, channel, BLUE, 0.45)]} />`}
            <${Overlay}><rect class="zone" x=${1000 * zone[0]} width=${1000 * (zone[1] - zone[0])} y="0" height="1000"></rect>
              ${state.plotType === 'hist' && html`<${Line} d=${h.path} cls="wa-plot__area" />`}
              ${at(0) >= 0 && html`<${Line} d=${`M${1000 * zero} 0V1000`} cls="zero" />`}
              <${Line} d=${`M${1000 * cutAt} 0V1000`} cls="wa-plot__cut" /><//>
            ${state.plotType === 'dot' && html`<${TopHandle} channel=${s.ssc} axis="y" />`}
            ${handle('cut', 'Positive from', x.cut, cutAt, 'cut', 'top')}
            ${handle('min', 'Minimum', x.min, 0, 'bar', 'bottom')}
            ${handle('c', 'Cofactor', x.c, zone[1], 'round', 'bottom')}</div>
          <${TicksX} scale=${x} /></section>`;
      })}
      ${state.plotType === 'dot' && html`<${SideMax} />`}
      <div class="key"><span><i class="key__bar"></i>${state.plotType === 'dot' ? `Minimum, and maximum of ${s.ssc}` : 'Minimum'}</span><span><i class="key__round"></i>Cofactor, the edge of the evenly spaced gray area</span><span><i class="key__square"></i>Positive from here</span></div>
    </div>
    <aside class="marker__side" aria-label="Scale settings">
      <${Callout} tone=${fits ? 'info' : 'neutral'} title=${title} role="status">${body}<//>
      <div class="row"><${Button} kind="primary" onClick=${save}>${next ? `Save and check ${next.marker}` : 'Save and show all'}<//>
        <${Button} onClick=${() => { setLinked(true); setScale(channel, automatic(channel)); cutsChanged(); }}>Reset to automatic<//></div>
      <div class="wa-card panel">
        <div class="setting"><label class="wa-field__label" for="cofactor">Cofactor</label><${NumberField} id="cofactor" text=${fmt(x.c)} accept=${(v) => v > 0} onValue=${(v) => setCofactor(v)} /></div>
        <p class="wa-field__hint">Too low splits the negatives into two peaks. Too high merges dim cells with them.</p>
        <${Check} on=${linked} onChange=${(on) => { setLinked(on); if (on) hand({ min: minimumFor(channel, x.c) }); }}>Move the minimum with the cofactor<//>
        <div class="setting"><label class="wa-field__label" for="minimum">Minimum</label><${NumberField} id="minimum" text=${fmt(x.min)} accept=${(v) => v < x.max} onValue=${setMinimum} /></div>
        <p class="wa-field__hint">The lowest value on the axis. ${linked ? 'It keeps the lowest events in view.' : 'You set it yourself.'}</p>
        <details><summary>Maximum</summary><div class="setting"><label class="wa-field__label" for="maximum">Maximum</label><${NumberField} id="maximum" text=${fmt(x.max)} accept=${(v) => v > x.min && v > x.c} onValue=${(max) => hand({ max })} /></div></details>
      </div>
      <div class="wa-card panel"><div class="setting"><label class="wa-field__label" for="cut">Positive from</label><${NumberField} id="cut" text=${fmt(x.cut)} accept=${() => true} onValue=${cut} /></div>
        <p class="wa-field__hint">${cutHint} It keeps its value when you change the scale.</p></div>
      ${s.markers.length > 1 && html`<div class="stack stack--8"><p class="wa-field__label">Use this cofactor and minimum for</p><div class="row" style="gap: 6px">
        ${s.markers.filter((k) => k.channel !== channel).map((k) => html`<${Chip} key=${k.channel} on=${!!others[k.channel]} onClick=${() => setOthers({ ...others, [k.channel]: !others[k.channel] })}>${k.marker}<//>`)}</div>
        ${Object.values(others).some(Boolean) && html`<p class="wa-field__hint">They change when you save.</p>`}</div>`}
    </aside></div>`;
}

export const Scales = () => (state.marker ? html`<${Marker} />` : html`<${Overview} />`);
