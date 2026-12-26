// Step 1: load files, choose keywords, check the annotation.
import { useState } from '../vendor/htm-preact.js';
import { html, Button, Check } from './ui.js';
import { state, update, go, ask, chooseFiles, removeFiles } from './store.js';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function Drop() {
  const [over, setOver] = useState(false), s = state.session, n = s ? s.files.length : 0;
  const stop = (e, on) => { e.preventDefault(); setOver(on); };
  const loaded = s && `${count(n, 'file', 'files')} loaded${n > 1 ? `, ${n === 2 ? 'both' : 'all'} with the same ${s.markers.length} markers` : ` with ${s.markers.length} markers`}.`;
  return html`<div class=${`drop${over ? ' drop--over' : ''}`} onDragOver=${(e) => stop(e, true)} onDragLeave=${(e) => stop(e, false)}
      onDrop=${(e) => { stop(e, false); if (e.dataTransfer.files.length) chooseFiles(e.dataTransfer.files); }}>
    <div class="row row--split"><div><h2>${s && !s.example ? 'Drop more FCS files here' : 'Drop FCS files here'}</h2>
      <p class="muted">${s ? `${loaded} ${s.example ? 'Your own files replace the synthetic ones.' : 'New files are added to the list.'}`
        : 'Load files of the same panel, all at once or one after another. They stay on this computer.'}</p></div>
      <div class="row">${s ? null : html`<${Button} kind="text" disabled=${!!state.busy} onClick=${() => ask('example', {}, 'Reading the files')}>Try it with the synthetic files<//>`}
      <${Button} kind=${s ? 'secondary' : 'primary'} disabled=${!!state.busy} onClick=${() => chooseFiles()}>${s && !s.example ? 'Add files' : 'Choose files'}<//></div></div>
    ${s && html`<ul class="loaded" aria-label="Loaded files">${s.files.map((f) => html`<li key=${f.name}>${f.title}
        <button type="button" aria-label=${`Remove ${f.title}`} title="Remove" disabled=${!!state.busy} onClick=${() => removeFiles([f.name])}>×</button></li>`)}
      ${n > 1 && html`<li class="loaded__all"><${Button} kind="text" disabled=${!!state.busy} onClick=${() => removeFiles(s.files.map((f) => f.name))}>Remove all<//></li>`}</ul>`}
  </div>`;
}

const LIMIT = 4; // with more files, the values are summarised

export function Files() {
  const s = state.session, [technical, setTechnical] = useState(false), [find, setFind] = useState('');
  const top = html`<div class="stack"><h1>Files</h1><p class="muted">Load your files, then choose which keywords to import as annotation. Nothing is imported until you tick it.</p></div><${Drop} />`;
  if (!s) return top;
  const notice = s.notice && html`<div class="wa-callout wa-callout--neutral" role="alert"><p class="wa-callout__title">The files name their markers differently</p>
    <p class="wa-callout__body">${s.notice} Remove files of another panel, or go on if only the spelling differs.</p></div>`;
  const few = s.files.length <= LIMIT, { imported, own } = state;
  const wanted = find.trim().toLowerCase();
  const rows = s.keywords.filter((k) => (technical || !k.technical || imported[k.id])
    && (!wanted || `${k.label} ${k.id} ${k.values.join(' ')}`.toLowerCase().includes(wanted)));
  const chosen = s.keywords.filter((k) => imported[k.id]);
  const same = (k) => k.values.every((v) => v === k.values[0]);
  const setOwn = (i, patch) => update({ own: own.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  return html`${top}${notice}
    <section class="stack stack--8">
      <div class="row row--split"><h2>1. Choose the keywords</h2><div class="row">
        ${technical && html`<input class="wa-field__control short" type="search" aria-label="Find a keyword" placeholder="Find a keyword" value=${find} onInput=${(e) => setFind(e.target.value)} />`}
        <${Check} on=${technical} onChange=${(v) => { setTechnical(v); setFind(''); }}>Show technical keywords<//></div></div>
      <div class="wa-table-wrap keys"><table class="wa-table tight"><thead><tr><th scope="col">Import</th><th scope="col">Keyword</th>
        ${few ? s.files.map((f) => html`<th scope="col" key=${f.name}>${f.short}</th>`) : html`<th scope="col">Values</th>`}
        ${s.files.length > 1 && html`<th scope="col">Between files</th>`}</tr></thead>
      <tbody>${rows.map((k) => html`<tr key=${k.id}>
        <td><input type="checkbox" aria-label=${`Import ${k.label}`} checked=${!!imported[k.id]} onChange=${() => update({ imported: { ...imported, [k.id]: !imported[k.id] } })} /></td>
        <th scope="row">${k.label} <span class="muted" style="font-weight: 400">${k.origin}</span></th>
        ${few ? k.values.map((v, i) => html`<td key=${i}>${v || html`<span class="muted">empty</span>`}</td>`)
          : html`<td>${[...new Set(k.values.map((v) => v || 'empty'))].slice(0, 3).join(', ')}${new Set(k.values).size > 3 ? ' …' : ''}</td>`}
        ${s.files.length > 1 && html`<td class="muted">${same(k) ? 'Same' : few ? 'Different' : `${new Set(k.values).size} different values`}</td>`}</tr>`)}
      ${!rows.length && html`<tr><td colspan=${LIMIT + 3} class="muted">No keyword matches.</td></tr>`}</tbody></table></div>
    </section>
    <section class="stack stack--8">
      <div class="row row--split"><h2>2. Check the annotation</h2><span class="muted" role="status">${count(chosen.length, 'keyword', 'keywords')} imported</span></div>
      <div class="wa-table-wrap"><table class="wa-table tight"><thead><tr><th scope="col">File</th>
        ${chosen.map((k) => html`<th scope="col" key=${k.id}>${k.label}</th>`)}
        ${own.map((c, i) => html`<th scope="col" key=${`own${i}`}><input class="wa-field__control short" aria-label="Name of your own column" value=${c.name} onInput=${(e) => setOwn(i, { name: e.target.value })} /></th>`)}</tr></thead>
      <tbody>${s.files.map((f, r) => html`<tr key=${f.name}><th scope="row">${f.title}</th>
        ${chosen.map((k) => html`<td key=${k.id}>${k.values[r]}</td>`)}
        ${own.map((c, i) => html`<td key=${`own${i}`}><input class="wa-field__control short" aria-label=${`${c.name || 'Your column'} for ${f.short}`}
          placeholder=${`Add a ${(c.name || 'value').toLowerCase()}`} value=${c.values[r]} onInput=${(e) => setOwn(i, { values: c.values.map((v, j) => (j === r ? e.target.value : v)) })} /></td>`)}</tr>`)}
      </tbody></table></div>
    </section>
    <div class="row"><${Button} kind="primary" onClick=${() => go('Cells')}>Continue to cells<//>
      <${Button} onClick=${() => update({ own: [...own, { name: '', values: s.files.map(() => '') }] })}>Add your own column<//>
      ${own.length > 0 && html`<${Button} kind="text" onClick=${() => update({ own: own.slice(0, -1) })}>Remove the last column<//>`}</div>`;
}
