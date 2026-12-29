import { FIELDS, cellKey, nextEmpty, mergeResult, toPlainText, toReviewPrompt } from '../shared/core.mjs';
import { Recorder } from './recorder.js';

const $ = (id) => document.getElementById(id);
const api = window.hazi;
const LANG = { hu: 'magyar', en: 'angol' };
const newRow = () => ({ id: crypto.randomUUID(), hu: '', en: '' });

let all = [];
let current = null;
let modelReady = false;
let live = null; // { cell, single, before }
let recorder = null;
let opening = false;
const jobs = new Map(); // mező -> { state: 'busy' | 'error', message, retry }
const fixed = new Map(); // mező -> { raw, text, fixes }: automatikus helyesírás-javítás
const timers = new Map();

/* ---------- mentés ---------- */
function flush(hw) {
  clearTimeout(timers.get(hw.id));
  timers.delete(hw.id);
  const error = api.save(hw);
  if (error) toast(`Nem sikerült menteni: ${error}`);
}
function changed(hw) {
  clearTimeout(timers.get(hw.id));
  timers.set(hw.id, setTimeout(() => flush(hw), 400));
}
window.addEventListener('beforeunload', () => all.filter((h) => timers.has(h.id)).forEach(flush));

/* ---------- megjelenítés ---------- */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const dateText = (iso) => new Date(iso).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' });

function renderList() {
  $('list').replaceChildren(...all.map((hw) => {
    const b = el('button', { onclick: () => open(hw) }, hw.title || 'Névtelen házi', el('small', { textContent: dateText(hw.created) }));
    if (hw === current) b.setAttribute('aria-current', 'true');
    return b;
  }));
}

function micIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3');
  for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

const fit = (area) => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; };

function renderRows() {
  $('rows').replaceChildren(...current.rows.map((row, i) => {
    const tr = el('tr', {}, el('td', { className: 'num', textContent: i + 1 }));
    for (const field of FIELDS) {
      const area = el('textarea', { rows: 1, value: row[field], lang: field, spellcheck: false });
      area.setAttribute('aria-label', `${i + 1}. mondat, ${LANG[field]}`);
      const hw = current;
      area.oninput = () => { row[field] = area.value; if (fixed.delete(td.dataset.key)) renderState(); tr.classList.toggle('empty', !row.hu.trim() && !row.en.trim()); fit(area); changed(hw); };
      const redo = el('button', { className: 'redo', title: 'Újradiktálás', onclick: () => redictate(row.id, field) }, micIcon());
      redo.setAttribute('aria-label', `${i + 1}. mondat, ${LANG[field]}: újradiktálás`);
      const td = el('td', { className: 'cell' }, area, redo);
      td.dataset.key = cellKey(row.id, field);
      tr.append(td);
    }
    const del = el('button', { className: 'del quiet', textContent: '×', title: 'Sor törlése', onclick: () => removeRow(row) });
    del.setAttribute('aria-label', `${i + 1}. sor törlése`);
    tr.append(el('td', { className: 'end' }, del));
    tr.classList.toggle('empty', !row.hu.trim() && !row.en.trim());
    return tr;
  }));
  document.querySelectorAll('textarea').forEach(fit);
  renderState();
}

function renderState() {
  for (const td of document.querySelectorAll('td.cell')) {
    const job = jobs.get(td.dataset.key);
    const isLive = live && cellKey(live.cell.rowId, live.cell.field) === td.dataset.key;
    td.classList.toggle('live', Boolean(isLive));
    td.querySelector('.note')?.remove();
    if (isLive) td.append(el('span', { className: 'note', textContent: 'Figyelek…' }));
    else if (job?.state === 'busy') td.append(el('span', { className: 'note', textContent: 'Leírom…' }));
    else if (job) td.append(el('span', { className: 'note bad', textContent: job.message }, el('button', { textContent: 'Újra', onclick: job.retry })));
    else if (fixed.has(td.dataset.key)) td.append(fixNote(td.dataset.key));
  }
  $('mic').textContent = live ? 'Leállítás (Esc)' : 'Diktálás indítása';
  $('mic').setAttribute('aria-pressed', String(Boolean(live)));
  $('mic').disabled = !modelReady || opening;
  if (live) {
    const n = current.rows.findIndex((r) => r.id === live.cell.rowId) + 1;
    status(`Mondd a(z) ${n}. mondatot: ${LANG[live.cell.field].toUpperCase()}. ${live.single ? 'Szóköz: kész.' : 'Szóköz: következő mező.'}`);
    document.querySelector('td.live')?.scrollIntoView({ block: 'nearest' });
  }
}
function fixNote(key) {
  const { fixes } = fixed.get(key);
  return el('span', { className: 'note' }, `Javítva: ${fixes.map((f) => `${f.from} → ${f.to}`).join(', ')}`,
    el('button', { textContent: 'Vissza', title: 'Az eredetileg felismert szöveg visszaállítása', onclick: () => undoFix(key) }));
}
function undoFix(key) {
  const { raw, text } = fixed.get(key);
  const [rowId, field] = key.split(':');
  const row = rowOf(current, rowId);
  row[field] = row[field].replace(text, () => raw);
  fixed.delete(key);
  changed(current);
  renderRows();
}
const status = (text) => { $('status').textContent = text; };
const idle = () => status(modelReady ? 'Az első üres mezőnél kezdem. Szóközzel lépsz tovább.' : 'A diktáláshoz előbb töltsd le a nyelvi modellt.');

let toastTimer;
function toast(text, undo) {
  const [span, button] = $('toast').children;
  span.textContent = text;
  button.hidden = !undo;
  button.onclick = () => { undo(); $('toast').hidden = true; };
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

/* ---------- házik és sorok ---------- */
function open(hw) {
  if (hw !== current) stop();
  current = hw;
  $('title').value = hw.title;
  $('date').textContent = dateText(hw.created);
  renderList();
  renderRows();
}
function create() {
  const now = new Date();
  const hw = { id: crypto.randomUUID(), title: `Angol házi, ${now.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' })}`, created: now.toISOString(), rows: [newRow()] };
  all.unshift(hw);
  flush(hw);
  open(hw);
}
function removeRow(row) {
  const hw = current;
  if (live?.cell.rowId === row.id) cancel();
  const at = hw.rows.indexOf(row);
  hw.rows.splice(at, 1);
  if (!hw.rows.length) hw.rows.push(newRow());
  changed(hw);
  renderRows();
  if (row.hu || row.en) toast('Sor törölve', () => { hw.rows.splice(at, 0, row); changed(hw); if (hw === current) renderRows(); });
}

/* ---------- diktálás ---------- */
function firstFree(after) {
  const free = nextEmpty(current.rows, new Set(jobs.keys()), after);
  if (free) return free;
  const row = newRow();
  current.rows.push(row);
  changed(current);
  renderRows();
  return { rowId: row.id, field: 'hu' };
}
const rowOf = (hw, id) => hw.rows.find((r) => r.id === id);

function listen(cell, single) {
  live = { cell, single, before: rowOf(current, cell.rowId)[cell.field] };
  recorder.begin();
  renderState();
}

async function begin(getCell, single) {
  if (!modelReady || opening) return;
  document.activeElement?.blur();
  const hw = current;
  opening = true;
  renderState();
  const next = new Recorder((v) => { $('level').value = v; });
  try {
    await next.open();
  } catch (e) {
    next.close();
    status(e.name === 'NotAllowedError'
      ? 'A Windows nem engedi a mikrofont. Gépház → Adatvédelem → Mikrofon: engedélyezd az asztali alkalmazásoknak.'
      : 'Nem találok működő mikrofont. Csatlakoztass egyet, és próbáld újra.');
    return;
  } finally {
    opening = false;
    renderState();
  }
  const cell = hw === current && getCell();
  if (!cell) { next.close(); return; }
  recorder = next;
  // Ha a mikrofont menet közben kihúzzák, ne úgy tegyünk, mintha figyelnénk.
  next.stream.getAudioTracks()[0].onended = () => { if (recorder === next) { cancel(); status('A mikrofon lecsatlakozott.'); } };
  listen(cell, single);
}

async function redictate(rowId, field) {
  if (jobs.get(cellKey(rowId, field))?.state === 'busy') return;
  stop();
  await begin(() => rowOf(current, rowId) && { rowId, field }, true);
}

// Lezárja az aktuális mondatot. false: csend volt, nincs mit felismerni.
function finishSentence() {
  if (recorder.silent) return false;
  const { cell, before } = live;
  recognize(current, cell, before, recorder.end());
  return true;
}

function recognize(hw, cell, before, audio) {
  const key = cellKey(cell.rowId, cell.field);
  const run = async () => {
    jobs.set(key, { state: 'busy' });
    fixed.delete(key);
    renderState();
    try {
      const { raw, text, fixes } = await api.transcribe(await audio, cell.field);
      jobs.delete(key);
      if (fixes.length) fixed.set(key, { raw, text, fixes });
      const row = rowOf(hw, cell.rowId);
      if (row) {
        row[cell.field] = mergeResult(before, row[cell.field], text);
        changed(hw);
        const area = document.querySelector(`td[data-key="${key}"] textarea`);
        if (area) { area.value = row[cell.field]; fit(area); area.closest('tr').classList.toggle('empty', !row.hu.trim() && !row.en.trim()); }
      }
    } catch {
      jobs.set(key, { state: 'error', message: 'Nem sikerült leírni.', retry: run });
    }
    renderState();
  };
  run();
}

function advance() {
  if (!finishSentence()) { status('Nem hallottam semmit. Mondd el a mondatot, aztán nyomj szóközt.'); return; }
  if (live.single) { cancel(); return; }
  listen(firstFree(live.cell), false);
}
function stop() {
  if (!live) return;
  finishSentence();
  cancel();
}
function cancel() {
  recorder?.close();
  recorder = null;
  live = null;
  idle();
  renderState();
}

document.addEventListener('keydown', (e) => {
  if (!live) return;
  if (e.key === 'Escape') { e.preventDefault(); stop(); return; }
  if (e.code !== 'Space' || e.target.matches('input, textarea')) return;
  e.preventDefault();
  if (!e.repeat) advance();
});
// A gombok a szóköz felengedésére kattannának.
document.addEventListener('keyup', (e) => { if (live && e.code === 'Space' && !e.target.matches('input, textarea')) e.preventDefault(); });

/* ---------- gombok ---------- */
$('mic').onclick = () => (live ? stop() : begin(() => firstFree(null), false));
$('new').onclick = create;
$('add').onclick = () => { current.rows.push(newRow()); changed(current); renderRows(); $('rows').lastElementChild.querySelector('textarea').focus(); };
$('title').oninput = () => { current.title = $('title').value; changed(current); renderList(); };
$('copy').onclick = async () => { await api.copy(toPlainText(current)); toast('A házi a vágólapon van.'); };
$('review').onclick = async () => { await api.copy(toReviewPrompt(current)); toast('Kimásolva. Illeszd be a Claude-ba, és ellenőrzi.'); };
$('print').onclick = () => { stop(); window.print(); };
$('delete').onclick = async () => {
  const hw = current;
  if (!window.confirm(`A Lomtárba kerüljön ez a házi: „${hw.title || 'Névtelen házi'}”?`)) return;
  if (live) cancel();
  flush(hw);
  try { await api.trash(hw.id); } catch { toast('Nem sikerült törölni.'); return; }
  all = all.filter((h) => h !== hw);
  if (all.length) open(all[0]); else create();
};
window.addEventListener('resize', () => document.querySelectorAll('textarea').forEach(fit));
window.addEventListener('beforeprint', () => document.querySelectorAll('textarea').forEach(fit));

/* ---------- modell és frissítés ---------- */
api.onModelProgress((p) => { $('model-bar').value = p; $('model-text').textContent = p < 1 ? `Nyelvi modell letöltése: ${Math.floor(p * 100)}%` : 'Letöltött fájl ellenőrzése…'; });
$('model-go').onclick = async () => {
  $('model-go').hidden = true;
  $('model-bar').hidden = false;
  try {
    await api.modelDownload();
    modelReady = true;
    $('model').hidden = true;
    idle();
    renderState();
  } catch {
    $('model-text').textContent = 'A letöltés megszakadt. Ellenőrizd az internetet, onnan folytatom, ahol abbamaradt.';
    $('model-go').textContent = 'Folytatás';
    $('model-go').hidden = false;
  }
};
let bigBusy = false;
async function showEngine(v) {
  const big = await api.bigReady();
  $('engine').textContent = { gpu: `Felismerés: videokártyán${big ? ', pontosabb modell' : ''}`, cpu: 'Felismerés: processzoron' }[v] ?? '';
  if (!bigBusy) $('big').hidden = big || v !== 'gpu' || later;
}
let later = false;
$('big-no').onclick = () => { later = true; $('big').hidden = true; };
api.onBigProgress((p) => { $('big-bar').value = p; $('big-text').textContent = p < 1 ? `Pontosabb modell letöltése: ${Math.floor(p * 100)}%. Közben nyugodtan diktálhatsz.` : 'Letöltött fájl ellenőrzése…'; });
$('big-go').onclick = async () => {
  bigBusy = true;
  $('big-go').hidden = $('big-no').hidden = true;
  $('big-bar').hidden = false;
  try {
    await api.bigDownload();
    $('big').hidden = true;
    toast('Kész, mostantól a pontosabb modell ismeri fel a mondatokat.');
  } catch {
    $('big-text').textContent = 'A letöltés megszakadt. Ellenőrizd az internetet, onnan folytatom, ahol abbamaradt.';
    $('big-go').textContent = 'Folytatás';
    $('big-go').hidden = $('big-no').hidden = false;
  }
  bigBusy = false;
};
api.onEngine(showEngine);
api.engine().then(showEngine);
api.onUpdate(({ state, version }) => {
  $('update-note').textContent = { checking: '· frissítés keresése…', downloading: `· ${version} letöltése…`, current: '· naprakész', error: '· frissítés nem elérhető', ready: '' }[state];
  if (state === 'ready') { $('update').firstElementChild.textContent = `Elkészült az új verzió: ${version}.`; $('update').hidden = false; }
});
$('update-go').onclick = () => { stop(); all.filter((h) => timers.has(h.id)).forEach(flush); api.installUpdate(); };

/* ---------- indulás ---------- */
all = await api.list();
modelReady = await api.modelReady();
$('model').hidden = modelReady;
$('version').textContent = `Verzió: ${await api.version()}`;
if (all.length) open(all[0]); else create();
idle();
api.ready();
