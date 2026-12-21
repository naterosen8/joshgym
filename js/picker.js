// Finding and adding food: search, recent items, packaged foods, barcodes, manual entry.
import * as C from './calc.js';
import { uid } from './store.js';
import { STARTER_FOODS } from './foods.js';
import { searchFoods, byBarcode } from './lookup.js';
import { S, commit, r1, macroText } from './state.js';
import { $, esc, icon, openDialog, field, numAttrs, buttons, macroFields, readMacros, options, toast, closeDialog } from './ui.js';

export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
export const guessMeal = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snacks' : h < 22 ? 'Dinner' : 'Snacks'; };
const mealSelect = sel => `<label class="full">Meal<select name="meal" id="f-meal">${options(MEALS, sel)}</select></label>`;
const asItem = f => ({ name: f.name, serving: f.serving, g: f.g || 0, kcal: f.kcal, p: f.p, c: f.c, f: f.f });
const remember = f => { if (f.id?.startsWith('off') && !S.db.foods.some(x => x.id === f.id)) S.db.foods.unshift(f); };

/** The last 20 different things logged, newest first, with the amount used. */
function recents() {
  const out = new Map();
  for (const k of Object.keys(S.db.log).sort().reverse().slice(0, 30)) {
    for (const i of S.db.log[k].toReversed()) if (i.serving !== 'entry' && !out.has(i.name)) out.set(i.name, i);
    if (out.size >= 20) break;
  }
  return [...out.values()].slice(0, 20);
}

/** done(item, meal). Pass meal (or true to guess) to ask which meal it belongs to. */
export function foodPicker(title, done, meal) {
  const askMeal = meal === true ? guessMeal() : meal;
  openDialog(`<div class="top"><h2>${esc(title)}</h2><button class="iconb" value="cancel" aria-label="Close">${icon('x')}</button></div>
    <div class="searchbar"><input id="q" type="search" placeholder="Food, brand or barcode number" aria-label="Search foods" autocomplete="off" enterkeyhint="search">
    ${navigator.mediaDevices?.getUserMedia ? `<button type="button" class="iconb main" id="scan" aria-label="Scan a barcode">${icon('scan')}</button>` : ''}</div>
    <div class="chips"><button type="button" id="new">New food</button><button type="button" id="quick">Quick add numbers</button></div>
    <div id="res"></div>`);
  const mine = [...S.db.foods, ...STARTER_FOODS], recent = recents();
  let online = null, list = [], busy = false;
  const q = $('#q'), res = $('#res');
  const pick = f => amount(f, (i, m) => { remember(f); return done(i, m); }, askMeal);
  const row = f => { const n = list.push(f) - 1; return `<li><button type="button" class="pick" data-n="${n}"><b>${esc(f.name)}</b><span>${f.qty ? `${r1(f.qty)} × ` : ''}${esc(f.serving)} · ${macroText(f.qty ? C.sum([f]) : f)}</span></button>${f.qty ? `<button type="button" class="iconb" data-again="${n}" aria-label="Add ${esc(f.name)} again">${icon('plus')}</button>` : ''}</li>`; };
  const group = (h, a) => (a.length ? `<h3>${h}</h3><ul class="list">${a.map(row).join('')}</ul>` : '');
  const show = () => {
    list = [];
    const text = q.value.trim(), words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const has = f => words.every(w => f.name.toLowerCase().includes(w));
    const r = recent.filter(has), names = new Set(r.map(f => f.name));
    const m = mine.filter(f => has(f) && !names.has(f.name));
    res.innerHTML = group('Recent', r) + group(words.length ? 'Matches' : 'All foods', m)
      + (text && !online && !r.length && !m.length ? '<p class="muted" style="margin-top:16px">Nothing saved under that name.</p>' : '')
      + (online ? group('Packaged foods', online) + (online.length ? '' : '<p class="note">No packaged food with full nutrition found. Try fewer words, or add it with New food.</p>')
        + '<p class="muted small" style="margin-top:12px">From Open Food Facts, a public database anyone can edit. Check against the label.</p>'
        : text.length > 1 ? `<button type="button" id="web" class="wide"${busy ? ' disabled' : ''}>${busy ? 'Searching…' : `Search packaged foods for “${esc(text)}”`}</button>` : '');
  };
  const search = async () => {
    const text = q.value.trim(); if (busy || text.length < 2) return;
    busy = true; show();
    let found = null;
    try {
      if (/^\d{8,14}$/.test(text)) { const f = await byBarcode(text); found = f ? [f] : []; } else found = await searchFoods(text);
    } catch { /* offline or service down */ }
    busy = false;
    if (!res.isConnected) return;
    if (q.value.trim() !== text) return show();
    online = found; show();
    if (!found) toast('Couldn’t reach the food database. Check your connection and try again.');
    else res.querySelector('h3:last-of-type')?.scrollIntoView({ block: 'nearest' });
  };
  q.oninput = () => { online = null; show(); };
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search(); } };
  res.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'web') return search();
    if (b.dataset.again) { const f = list[b.dataset.again]; if (done({ ...asItem(f), qty: f.qty }, askMeal) !== false) closeDialog(); return; }
    pick(list[b.dataset.n]);
  };
  $('#new').onclick = () => foodForm(null, pick, q.value);
  $('#quick').onclick = () => openDialog(`<h2>Quick add</h2><div class="fields">${field('Name', 'name', 'value="Quick add" required maxlength="80"', 'full')}${macroFields()}${askMeal ? mealSelect(askMeal) : ''}</div>${buttons('Add')}`,
    d => done({ name: d.name, serving: 'entry', g: 0, qty: 1, ...readMacros(d) }, d.meal));
  if ($('#scan')) $('#scan').onclick = () => scan(async code => {
    foodPicker(title, done, meal);
    $('#q').value = code; $('#q').dispatchEvent(new Event('input'));
    $('#q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  }, () => foodPicker(title, done, meal));
  show();
}

/** Amount in servings or grams, with live totals. */
export function amount(f, done, meal, current) {
  openDialog(`<h2>${esc(f.name)}</h2><p class="muted">Per ${esc(f.serving)}${f.g && !f.serving.includes(' g') ? ` (${r1(f.g)} g)` : ''}: ${macroText(f)}</p>
    <div class="fields">${field('Amount', 'qty', numAttrs(current ? +current.qty.toFixed(3) : f.qty ? +f.qty.toFixed(3) : 1, 0.001))}
    <label>Unit<select name="unit" id="f-unit"><option value="s">servings</option>${f.g ? '<option value="g">grams</option>' : ''}</select></label>
    ${meal ? mealSelect(meal) : ''}</div><div class="live" id="calc"></div>${buttons(current ? 'Save' : 'Add')}`,
  d => done({ ...asItem(f), qty: d.unit === 'g' ? +d.qty / f.g : +d.qty }, d.meal));
  const q = $('#f-qty'), u = $('#f-unit');
  const show = () => { $('#calc').innerHTML = totals(C.sum([{ ...f, qty: u.value === 'g' ? q.value / f.g : +q.value }])); };
  q.oninput = show;
  u.onchange = () => { q.value = u.value === 'g' ? r1(q.value * f.g) : +(q.value / f.g).toFixed(3); show(); };
  show(); q.select();
}
export const totals = t => [['kcal', 'kcal'], ['p', 'protein'], ['c', 'carbs'], ['f', 'fat']].map(([k, n]) => `<div class="k-${k}"><b class="num">${Math.round(t[k])}${k === 'kcal' ? '' : ' g'}</b><span>${n}</span></div>`).join('');

export function foodForm(f, done, name = '') {
  openDialog(`<h2>${f ? 'Edit food' : 'New food'}</h2><p class="muted">Copy the numbers for one serving from the label.</p><div class="fields">${field('Name', 'name', `required maxlength="80" value="${esc(f?.name ?? name)}"`, 'full')}
    ${field('Serving, e.g. 1 cup', 'serving', `required maxlength="40" value="${esc(f?.serving ?? '1 serving')}"`)}${field('Grams (optional)', 'g', numAttrs(f?.g || '').replace('required', ''))}${macroFields(f || {})}</div>${buttons('Save food')}`,
  d => {
    const food = { id: f?.id || uid(), name: d.name.trim() || 'Food', serving: d.serving.trim() || '1 serving', g: +d.g || 0, ...readMacros(d) };
    if (f) S.db.foods[S.db.foods.findIndex(x => x.id === f.id)] = food; else S.db.foods.unshift(food);
    commit(done ? '' : 'Food saved');
    if (done) { done(food); return false; }
  });
}

let zxing;
const loadScanner = () => (zxing ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'js/vendor/zxing.min.js';
  s.onload = () => ok(globalThis.ZXing); s.onerror = () => { zxing = null; no(new Error('scanner')); };
  document.head.append(s);
}));
async function scan(found, back) {
  const dlg = openDialog(`<div class="top"><h2>Scan a barcode</h2><button class="iconb" type="button" id="stop" aria-label="Close scanner">${icon('x')}</button></div>
    <div class="cam"><video id="cam" muted playsinline></video><i></i></div><p class="muted" id="cammsg">Starting the camera…</p>`);
  let reader = null, over = false;
  const stop = () => { over = true; reader?.reset(); dlg.removeEventListener('close', stop); };
  dlg.addEventListener('close', stop);
  $('#stop').onclick = () => { stop(); back(); };
  try {
    const Z = await loadScanner();
    if (over) return;
    const T = Z.BarcodeFormat;
    reader = new Z.BrowserMultiFormatReader(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [T.EAN_13, T.EAN_8, T.UPC_A, T.UPC_E]]]), 250);
    await reader.decodeFromConstraints({ video: { facingMode: 'environment', width: { ideal: 1280 } } }, 'cam', r => {
      if (!r || over) return;
      stop(); navigator.vibrate?.(60); found(r.getText());
    });
    if (over) reader.reset(); else $('#cammsg').textContent = 'Hold the barcode inside the frame.';
  } catch {
    if (!over) $('#cammsg').textContent = 'The camera isn’t available. Allow camera access for this site, or close this and type the number under the barcode.';
  }
}
