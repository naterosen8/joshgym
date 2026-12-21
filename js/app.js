import * as C from './calc.js';
import * as store from './store.js';
import { STARTER_FOODS, EXERCISES } from './foods.js';
import { lineChart, barChart } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r0 = n => Math.round(n).toLocaleString();
const r1 = n => String(+(+n).toFixed(1));
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const NAMES = { p: 'Protein', c: 'Carbs', f: 'Fat' };
const app = $('#app'), dlg = $('#dlg'), toastEl = $('#toast');

let db = store.load();
let day = C.dayKey();
let seenToday = day;
let lift = '';

const today = () => C.dayKey();
const U = () => db.profile.units;
const wt = kg => `${r1(C.toDisplay(kg, U()))} ${U()}`;
const val = kg => r1(C.toDisplay(kg, U()));
const weights = () => Object.keys(db.weights).sort().map(date => ({ date, kg: db.weights[date] }));
const nowKg = () => weights().at(-1).kg;
const goals = () => C.targets(db.profile, nowKg(), today());
const foods = () => [...db.foods, ...STARTER_FOODS];
const nice = (k, o = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  k === today() ? 'Today' : k === C.addDays(today(), -1) ? 'Yesterday' : C.parseDay(k).toLocaleDateString(undefined, o);
const macroText = t => `${r0(t.kcal)} kcal · ${r0(t.p)}p ${r0(t.c)}c ${r0(t.f)}f`;
const guessMeal = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snacks' : h < 22 ? 'Dinner' : 'Snacks'; };
const options = (list, sel) => list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`; }).join('');

let toastTimer;
function toast(msg, undo) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  toastEl.hidden = false;
  if (undo) $('button', toastEl).onclick = () => { toastEl.hidden = true; undo(); };
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 6000);
}
function commit(msg, { undoable = false, before = null, draw = true } = {}) {
  const ok = store.save(db);
  if (draw) render();
  if (!ok) toast('This browser would not save that. Free up space or leave private browsing.');
  else if (msg) toast(msg, undoable ? () => { db = JSON.parse(before); commit(); } : null);
}
/** Change the data, save, and offer an undo. */
function change(msg, fn) { const before = JSON.stringify(db); fn(); commit(msg, { undoable: true, before }); }

function openDialog(html, onSubmit) {
  dlg.innerHTML = `<form method="dialog">${html}</form>`;
  $('form', dlg).onsubmit = e => {
    e.preventDefault();
    if (e.submitter?.value === 'cancel') return dlg.close();
    if (onSubmit && onSubmit(Object.fromEntries(new FormData(e.target)), e.submitter?.value) !== false) dlg.close();
  };
  if (!dlg.open) dlg.showModal();
}
const buttons = (label, extra = '') => `<div class="row"><button class="main" value="ok">${label}</button><button value="cancel" formnovalidate>Cancel</button>${extra}</div>`;
const field = (label, name, attrs, cls = '') => `<label class="${cls}">${label}<input name="${name}" id="f-${name}" ${attrs}></label>`;
const numAttrs = (v = '', min = 0, max = 100000) => `type="number" inputmode="decimal" step="any" min="${min}" max="${max}" required value="${v}"`;

// ---------- Today ----------
function plates(eaten, t) {
  return ['p', 'c', 'f'].map(k => {
    const per = { p: 4, c: 4, f: 9 }[k], n = Math.max(1, Math.round((t[k] * per) / 120));
    const filled = t[k] ? (eaten[k] / t[k]) * n : 0;
    return Array.from({ length: n }, (_, i) => {
      const h = Math.max(0, Math.min(1, filled - i));
      return `<span class="plate k-${k}${h === 1 ? ' full' : ''}"><i style="height:${h * 100}%"></i></span>`;
    }).join('');
  }).join('');
}
function viewToday() {
  const t = goals(), items = db.log[day] || [], eaten = C.sum(items), left = t.kcal - eaten.kcal;
  const w = db.weights[day];
  return `
  <div class="row between"><h1>${esc(nice(day))}</h1>
    <div class="row"><button data-do="day" data-n="-1" aria-label="Previous day">‹</button>
    ${day !== today() ? '<button data-do="day" data-n="0">Today</button>' : ''}
    <button data-do="day" data-n="1" aria-label="Next day">›</button></div></div>
  <div class="bar-hero">
    <div class="row wrap" style="align-items:baseline"><span class="num big">${r0(Math.abs(left))}</span>
      <span>kcal ${left < 0 ? 'over' : 'left'}<br><span class="muted">${r0(eaten.kcal)} of ${r0(t.kcal)} eaten</span></span></div>
    <div class="sleeve" aria-hidden="true">${plates(eaten, t)}</div>
    <div class="macros">${['p', 'c', 'f'].map(k => { const d = t[k] - eaten[k]; return `<div class="k-${k}"><b>${NAMES[k]}</b><span class="num">${r0(eaten[k])}</span> <span class="muted">/ ${t[k]} g</span><br><span class="muted small">${Math.round(d) < 0 ? r0(-d) + ' g over' : r0(d) + ' g left'}</span></div>`; }).join('')}</div>
  </div>
  <div class="cols"><div>
    <section><h2>Usual meals</h2>${db.meals.length ? `<div class="chips">${db.meals.map(m => `<button data-do="logmeal" data-id="${esc(m.id)}">${esc(m.name)}<small>${macroText(C.sum(m.items))}</small></button>`).join('')}</div>`
      : `<div class="empty"><p>Save the meals you eat most and log them in one tap.</p><p style="margin-top:12px"><button data-do="newmeal">Add a usual meal</button></p></div>`}</section>
    <section><div class="row between"><h2>Food</h2><button class="main" data-do="add">Add food</button></div>
    ${items.length ? MEALS.map(m => {
      const own = items.filter(i => i.meal === m);
      if (!own.length) return '';
      return `<div class="meal"><div class="row between"><h3>${m}</h3><span class="muted small">${macroText(C.sum(own))}</span></div>
      <ul class="list">${own.map(i => `<li><button class="pick" data-do="edit" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><br><span class="muted small">${r1(i.qty)} × ${esc(i.serving)} · ${macroText(C.sum([i]))}</span></button><button class="plain" data-do="del" data-id="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">✕</button></li>`).join('')}</ul>
      <button class="plain small flush" data-do="savemeal" data-meal="${m}">Save as a usual meal</button></div>`;
    }).join('') : `<div class="empty"><p>Nothing logged ${day === today() ? 'yet' : 'this day'}.</p></div>`}
    ${(db.log[C.addDays(day, -1)] || []).length ? '<p style="margin-top:12px"><button data-do="copy">Copy the day before</button></p>' : ''}
    </section></div><div>
    <section><h2>Weight</h2><form data-form="weigh" class="row" style="margin-top:12px">
      <input name="w" id="weigh" aria-label="Weight in ${U()}" placeholder="${val(nowKg())}" ${numAttrs(w ? val(w) : '', val(20), val(500))}><span>${U()}</span><button class="main">${w ? 'Update' : 'Save'}</button></form></section>
    <section><h2>Training</h2><p class="muted" style="margin:6px 0 12px">${weekCount()} of ${db.profile.perWeek} workouts this week</p>
      <a class="btn" style="display:inline-block;text-decoration:none" href="#workouts">${db.active ? 'Continue workout' : 'Start a workout'}</a></section>
  </div></div>`;
}
const weekCount = (from = C.weekStart(today())) => db.workouts.filter(w => w.date >= from && w.date < C.addDays(from, 7)).length;

/** Search foods and pick one with an amount. done(item, meal) */
function foodPicker(title, done, askMeal) {
  openDialog(`<div class="row between"><h2>${title}</h2><button class="plain" value="cancel">Close</button></div>
    <input id="q" type="search" placeholder="Search foods" aria-label="Search foods" style="margin-top:14px" autocomplete="off">
    <p class="row wrap" style="margin-top:10px"><button type="button" id="new">New food</button><button type="button" id="quick">Quick add numbers</button></p>
    <ul class="list" id="res"></ul>`);
  const recent = [...new Set(Object.keys(db.log).sort().slice(-14).reverse().flatMap(k => db.log[k].map(i => i.name)))];
  const rank = f => { const i = recent.indexOf(f.name); return i < 0 ? 999 : i; };
  const all = foods().map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i).map(x => x.f);
  const show = () => {
    const words = $('#q').value.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = all.filter(f => words.every(w => f.name.toLowerCase().includes(w)));
    $('#res').innerHTML = hit.map(f => `<li><button type="button" class="pick" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><br><span class="muted small">${esc(f.serving)} · ${macroText(f)}</span></button></li>`).join('')
      || '<li class="muted">No match. Use New food to add it.</li>';
  };
  $('#q').oninput = show; show();
  $('form', dlg).onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'q') { e.preventDefault(); $('#res button')?.click(); } };
  $('#res').onclick = e => { const b = e.target.closest('button'); if (b) amount(all.find(f => f.id === b.dataset.id), done, askMeal); };
  $('#new').onclick = () => foodForm(null, f => amount(f, done, askMeal), $('#q').value);
  $('#quick').onclick = () => openDialog(`<h2>Quick add</h2><div class="fields">${field('Name', 'name', 'value="Quick add" required maxlength="80"', 'full')}${macroFields()}${askMeal ? mealSelect(guessMeal()) : ''}</div>${buttons('Add')}`,
    d => done({ name: d.name, serving: 'entry', g: 0, qty: 1, ...readMacros(d) }, d.meal));
}
const mealSelect = sel => `<label class="full">Meal<select name="meal" id="f-meal">${options(MEALS, sel)}</select></label>`;
const macroFields = (f = {}) => field('Calories', 'kcal', numAttrs(f.kcal)) + field('Protein (g)', 'p', numAttrs(f.p)) + field('Carbs (g)', 'c', numAttrs(f.c)) + field('Fat (g)', 'f', numAttrs(f.f));
const readMacros = d => ({ kcal: +d.kcal, p: +d.p, c: +d.c, f: +d.f });

function amount(f, done, askMeal, current) {
  openDialog(`<h2>${esc(f.name)}</h2><p class="muted">Per ${esc(f.serving)}${f.g ? ` (${r1(f.g)} g)` : ''}: ${macroText(f)}</p>
    <div class="fields">${field('Amount', 'qty', numAttrs(current ? current.qty : 1, 0.01))}
    <label>Unit<select name="unit" id="f-unit"><option value="s">servings</option>${f.g ? '<option value="g">grams</option>' : ''}</select></label>
    ${askMeal ? mealSelect(current?.meal || guessMeal()) : ''}</div><p id="calc" class="note" style="margin-bottom:16px"></p>${buttons(current ? 'Save' : 'Add')}`,
  d => done({ name: f.name, serving: f.serving, g: f.g || 0, kcal: f.kcal, p: f.p, c: f.c, f: f.f, qty: d.unit === 'g' ? +d.qty / f.g : +d.qty }, d.meal));
  const q = $('#f-qty'), u = $('#f-unit');
  const show = () => { $('#calc').textContent = macroText(C.sum([{ ...f, qty: u.value === 'g' ? q.value / f.g : +q.value }])); };
  q.oninput = show;
  u.onchange = () => { q.value = u.value === 'g' ? r1(q.value * f.g) : +(q.value / f.g).toFixed(2); show(); };
  show(); q.select();
}
function foodForm(f, done, name = '') {
  openDialog(`<h2>${f ? 'Edit food' : 'New food'}</h2><div class="fields">${field('Name', 'name', `required maxlength="80" value="${esc(f?.name ?? name)}"`, 'full')}
    ${field('Serving, e.g. 1 cup', 'serving', `required maxlength="40" value="${esc(f?.serving ?? '1 serving')}"`)}${field('Grams per serving (optional)', 'g', numAttrs(f?.g || '').replace('required', ''))}${macroFields(f || {})}</div>${buttons('Save food')}`,
  d => {
    const food = { id: f?.id || store.uid(), name: d.name.trim() || 'Food', serving: d.serving.trim() || '1 serving', g: +d.g || 0, ...readMacros(d) };
    if (f) db.foods[db.foods.findIndex(x => x.id === f.id)] = food; else db.foods.unshift(food);
    commit();
    if (done) { done(food); return false; }
  });
}

// ---------- Meals and foods ----------
function viewMeals() {
  return `<h1>Meals</h1><div class="cols"><section><div class="row between"><h2>Usual meals</h2><button class="main" data-do="newmeal">New meal</button></div>
    ${db.meals.length ? `<ul class="list" style="margin-top:8px">${db.meals.map(m => `<li><button class="pick" data-do="editmeal" data-id="${esc(m.id)}"><b>${esc(m.name)}</b><br><span class="muted small">${m.items.map(i => esc(i.name)).join(', ')}<br>${macroText(C.sum(m.items))}</span></button><button data-do="logmeal" data-id="${esc(m.id)}">Log</button></li>`).join('')}</ul>`
    : '<div class="empty">Build a meal from foods here, or log one on Today and choose “Save as a usual meal”.</div>'}</section>
  <section><div class="row between"><h2>My foods</h2><button data-do="newfood">New food</button></div>
    ${db.foods.length ? `<ul class="list" style="margin-top:8px">${db.foods.map(f => `<li><button class="pick" data-do="editfood" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><br><span class="muted small">${esc(f.serving)} · ${macroText(f)}</span></button><button class="plain" data-do="delfood" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">✕</button></li>`).join('')}</ul>`
    : `<div class="empty">Add the brands you buy, using the numbers on the label. ${STARTER_FOODS.length} common foods are already searchable, with approximate values.</div>`}</section></div>`;
}
function mealForm(meal) {
  const draft = structuredClone(meal);
  const isNew = !db.meals.some(m => m.id === meal.id);
  const show = () => {
    openDialog(`<h2>${isNew ? 'New usual meal' : 'Edit meal'}</h2><div class="fields">${field('Name', 'name', `required maxlength="60" value="${esc(draft.name)}" placeholder="Weekday breakfast"`, 'full')}</div>
      <ul class="list">${draft.items.map((i, n) => `<li><span class="grow"><b>${esc(i.name)}</b><br><span class="muted small">${r1(i.qty)} × ${esc(i.serving)} · ${macroText(C.sum([i]))}</span></span><button type="button" class="plain" data-n="${n}" aria-label="Remove ${esc(i.name)}">✕</button></li>`).join('')}</ul>
      <p class="row between" style="margin:14px 0"><button type="button" id="more">Add food</button><b>${macroText(C.sum(draft.items))}</b></p>
      ${buttons('Save meal', isNew ? '' : '<button class="plain danger" value="delete" formnovalidate>Delete</button>')}`,
    (d, action) => {
      if (action === 'delete') return change('Meal deleted', () => { db.meals = db.meals.filter(m => m.id !== meal.id); });
      if (!draft.items.length) { toast('Add at least one food first.'); $('#more').focus(); return false; }
      draft.name = d.name.trim() || 'Meal';
      const at = db.meals.findIndex(m => m.id === draft.id);
      if (at < 0) db.meals.push(draft); else db.meals[at] = draft;
      commit('Meal saved');
    });
    const keep = () => { draft.name = $('#f-name').value; };
    $('#more').onclick = () => { keep(); foodPicker('Add to meal', i => { draft.items.push(i); show(); return false; }); };
    $('.list', dlg).onclick = e => { const b = e.target.closest('[data-n]'); if (b) { keep(); draft.items.splice(+b.dataset.n, 1); show(); } };
  };
  show();
}

// ---------- Workouts ----------
const describe = x => x.kind === 'cardio' ? `${r1(x.min)} min${x.km ? ` · ${dist(x.km)}` : ''}`
  : x.sets.filter(s => s.done && s.reps).map(s => `${s.kg ? val(s.kg) : 'BW'}×${s.reps}`).join(', ');
const MI = 1.609344;
const distUnit = () => (U() === 'lb' ? 'mi' : 'km');
const dist = km => `${(U() === 'lb' ? km / MI : km).toFixed(2)} ${distUnit()}`;
function newExercise(name, kind) {
  if (kind === 'cardio') return { name, kind, min: 0, km: 0 };
  const last = C.liftHistory(db.workouts, name).at(-1);
  return { name, kind: 'lift', sets: last ? last.sets.map(s => ({ kg: s.kg, reps: s.reps, done: false })) : [1, 2, 3].map(() => ({ kg: 0, reps: 0, done: false })) };
}
function viewWorkouts() {
  if (db.active) return viewActive();
  const hist = [...db.workouts].sort((a, b) => (a.date < b.date ? 1 : -1));
  return `<div class="row between"><h1>Workouts</h1><button class="main" data-do="start">Start empty</button></div>
  <p class="muted" style="margin-top:6px">${weekCount()} of ${db.profile.perWeek} this week</p>
  <div class="cols"><section><div class="row between"><h2>Routines</h2><button data-do="newroutine">New routine</button></div>
  <ul class="list" style="margin-top:8px">${db.routines.map(r => `<li><button class="pick" data-do="editroutine" data-id="${esc(r.id)}"><b>${esc(r.name)}</b><br><span class="muted small">${r.ex.map(esc).join(', ')}</span></button><button data-do="start" data-id="${esc(r.id)}">Start</button></li>`).join('')}</ul></section>
  <section><h2>History</h2>${hist.length ? `<ul class="list" id="history" style="margin-top:8px">${hist.map(w => `<li><div class="grow"><b>${esc(w.name)}</b> <span class="muted small">${esc(nice(w.date))}</span>${w.ex.map(x => `<br><span class="small">${esc(x.name)}: <span class="muted">${esc(describe(x))}</span></span>`).join('')}${C.volume(w) ? `<br><span class="muted small">${r0(C.toDisplay(C.volume(w), U()))} ${U()} lifted in total</span>` : ''}</div>
    <button class="plain" data-do="editworkout" data-id="${esc(w.id)}">Edit</button><button class="plain" data-do="delworkout" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">✕</button></li>`).join('')}</ul>` : '<div class="empty">Finished workouts appear here. Next time, each lift starts from what you did last.</div>'}</section></div>`;
}
function viewActive() {
  const a = db.active;
  return `<div class="row between"><h1>${esc(a.name)}</h1><button class="main" data-do="finish">Finish</button></div>
  <p class="row" style="margin-top:10px"><label class="row">Date <input type="date" data-set="date" id="a-date" max="${today()}" value="${esc(a.date)}" style="margin:0"></label></p>
  ${a.ex.map((x, i) => {
    const last = x.kind === 'lift' ? C.liftHistory(db.workouts.filter(w => w.id !== a.id), x.name).at(-1) : null;
    return `<div class="ex"><div class="row between"><h2>${esc(x.name)}</h2><button class="plain small" data-do="rmex" data-i="${i}">Remove</button></div>
    ${x.kind === 'cardio' ? `<div class="fields"><label>Minutes<input id="x${i}-min" data-set="min" data-i="${i}" ${numAttrs(x.min || '', 0, 1440)}></label><label>Distance (${distUnit()})<input id="x${i}-km" data-set="km" data-i="${i}" ${numAttrs(x.km ? +(U() === 'lb' ? x.km / MI : x.km).toFixed(2) : '', 0, 1000)}></label></div>`
    : `<p class="muted small">${last ? `Last time, ${esc(nice(last.date))}: ${esc(describe({ kind: 'lift', sets: last.sets }))}` : 'First time logging this lift'}</p>
    <div class="set muted small"><span>Set</span><span>${U()}</span><span>Reps</span><span>Done</span><span></span></div>
    ${x.sets.map((s, j) => `<div class="set"><b>${j + 1}</b><input id="x${i}-${j}-kg" aria-label="Set ${j + 1} weight" data-set="kg" data-i="${i}" data-j="${j}" ${numAttrs(s.kg ? val(s.kg) : '', 0, 2000)}><input id="x${i}-${j}-reps" aria-label="Set ${j + 1} reps" data-set="reps" data-i="${i}" data-j="${j}" ${numAttrs(s.reps || '', 0, 500)}><input type="checkbox" id="x${i}-${j}-done" aria-label="Set ${j + 1} done" data-set="done" data-i="${i}" data-j="${j}"${s.done ? ' checked' : ''}><button class="plain" data-do="rmset" data-i="${i}" data-j="${j}" aria-label="Remove set ${j + 1}">✕</button></div>`).join('')}
    <p style="margin-top:10px"><button data-do="addset" data-i="${i}">Add set</button></p>`}</div>`;
  }).join('')}
  <p class="row wrap" style="margin-top:18px"><button data-do="addex">Add exercise</button><button class="plain danger" data-do="discard">Discard workout</button></p>`;
}
function exercisePicker(done) {
  const used = db.workouts.flatMap(w => w.ex).map(x => [x.name, x.kind]);
  const all = [...new Map([...EXERCISES.lift.map(n => [n, 'lift']), ...EXERCISES.cardio.map(n => [n, 'cardio']), ...used])];
  openDialog(`<div class="row between"><h2>Add exercise</h2><button class="plain" value="cancel">Close</button></div>
    <input id="q" type="search" aria-label="Search exercises" placeholder="Search or type a new one" style="margin-top:14px" autocomplete="off"><ul class="list" id="res"></ul>`);
  const show = () => {
    const q = $('#q').value.trim(), hit = all.filter(([n]) => n.toLowerCase().includes(q.toLowerCase()));
    const li = (n, k, t) => `<li><button type="button" class="pick" data-n="${esc(n)}" data-k="${k}"><b>${esc(t)}</b> <span class="muted small">${k === 'lift' ? 'Strength' : 'Cardio'}</span></button></li>`;
    $('#res').innerHTML = hit.map(([n, k]) => li(n, k, n)).join('')
      + (q && !all.some(([n]) => n.toLowerCase() === q.toLowerCase()) ? li(q, 'lift', `Add “${q}”`) + li(q, 'cardio', `Add “${q}”`) : '');
  };
  $('#q').oninput = show; show();
  $('form', dlg).onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'q') e.preventDefault(); };
  $('#res').onclick = e => { const b = e.target.closest('button'); if (b) { dlg.close(); done(b.dataset.n, b.dataset.k); } };
}
function routineForm(r) {
  const draft = structuredClone(r), isNew = !db.routines.some(x => x.id === r.id);
  openDialog('');
  const show = () => {
    openDialog(`<h2>${isNew ? 'New routine' : 'Edit routine'}</h2><div class="fields">${field('Name', 'name', `required maxlength="60" value="${esc(draft.name)}"`, 'full')}</div>
    <ul class="list">${draft.ex.map((n, i) => `<li><span class="grow">${esc(n)}</span>${i ? `<button type="button" class="plain" data-up="${i}" aria-label="Move ${esc(n)} up">↑</button>` : ''}<button type="button" class="plain" data-n="${i}" aria-label="Remove ${esc(n)}">✕</button></li>`).join('')}</ul>
    <p style="margin:14px 0"><button type="button" id="more">Add exercise</button></p>${buttons('Save routine', isNew ? '' : '<button class="plain danger" value="delete" formnovalidate>Delete</button>')}`,
    (d, action) => {
      if (action === 'delete') return change('Routine deleted', () => { db.routines = db.routines.filter(x => x.id !== r.id); });
      if (!draft.ex.length) { toast('Add at least one exercise first.'); return false; }
      draft.name = d.name.trim() || 'Routine';
      const at = db.routines.findIndex(x => x.id === r.id);
      if (at < 0) db.routines.push(draft); else db.routines[at] = draft;
      commit('Routine saved');
    });
    const keep = () => { draft.name = $('#f-name').value; };
    $('#more').onclick = () => { keep(); exercisePicker(n => { draft.ex.push(n); show(); }); };
    $('.list', dlg).onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      keep();
      if (b.dataset.up) { const i = +b.dataset.up; [draft.ex[i - 1], draft.ex[i]] = [draft.ex[i], draft.ex[i - 1]]; } else draft.ex.splice(+b.dataset.n, 1);
      show();
    };
  };
  show();
}

// ---------- Progress ----------
function lastDays(n) { return Array.from({ length: n }, (_, i) => C.addDays(today(), i - n + 1)); }
function loggedLifts() { return [...new Set(db.workouts.flatMap(w => w.ex.filter(x => x.kind === 'lift' && C.bestSet(x.sets)).map(x => x.name)))].sort(); }
function viewProgress() {
  const P = db.profile, ws = weights(), kg = nowKg(), b = C.bmi(kg, P.heightCm), t = goals();
  const rate = C.weeklyRate(ws), when = C.projectGoal(kg, P.goalKg, rate, today());
  const days = lastDays(7).filter(d => db.log[d]?.length), avg = k => days.reduce((s, d) => s + C.sum(db.log[d])[k], 0) / (days.length || 1);
  const pct = C.progress(ws[0].kg, kg, P.goalKg), pos = v => Math.max(0, Math.min(100, ((v - 15) / 25) * 100));
  const adult = C.ageOn(P.born, today()) >= 20, lifts = loggedLifts();
  if (!lifts.includes(lift)) lift = lifts[0] || '';
  return `<h1>Progress</h1>
  <div class="cols"><div><section><div class="row between"><h2>Weight</h2><button data-do="weigh">Log weight</button></div>
    <div class="stats"><div><span class="num">${val(kg)} <small>${U()}</small></span><br><span class="muted">Now</span></div>
    <div><span class="num">${val(P.goalKg)} <small>${U()}</small></span><br><span class="muted">Goal</span></div>
    <div><span class="num">${rate == null ? '–' : (rate > 0 ? '+' : '') + val(rate)} <small>${U()}</small></span><br><span class="muted">${rate == null ? 'Weekly rate needs 4 weigh-ins over 10 days' : 'Per week lately'}</span></div></div>
    <div class="chart" id="wchart"></div><p class="muted small">Line: smoothed trend. Dots: each weigh-in.</p>
    <div style="margin-top:14px"><b>${Math.round(pct * 100)}% of the way from ${wt(ws[0].kg)} to ${wt(P.goalKg)}</b><div class="meter"><i style="width:${pct * 100}%"></i></div>
    ${when ? `<p class="muted" style="margin-top:8px">At your recent rate, you’d reach it around ${C.parseDay(when).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}.</p>` : ''}</div>
    <details style="margin-top:12px"><summary>All weigh-ins</summary><ul class="list">${[...ws].reverse().map(w => `<li><span class="grow">${esc(nice(w.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</span><b>${wt(w.kg)}</b>${ws.length > 1 ? `<button class="plain" data-do="delweight" data-id="${esc(w.date)}" aria-label="Delete weigh-in">✕</button>` : ''}</li>`).join('')}</ul></details></section>
    <section><h2>Calories, last 14 days</h2><div class="chart" id="kchart"></div><p class="muted small">Dashed line: your target of ${r0(t.kcal)} kcal.</p>
      ${days.length ? `<p style="margin-top:8px">7-day average: <b>${r0(avg('kcal'))} kcal</b>, <b>${r0(avg('p'))} g protein</b> across ${days.length} logged ${days.length === 1 ? 'day' : 'days'}.</p>` : ''}</section></div>
  <div><section><h2>BMI</h2><div class="stats"><div><span class="num">${b.toFixed(1)}</span><br><span class="muted">${adult ? C.bmiCategory(b) : 'Under 20, BMI is read from age charts'}</span></div></div>
    ${adult ? `<div class="scale" aria-hidden="true"><span style="left:${pos(18.5)}%;width:${pos(25) - pos(18.5)}%"></span><i style="left:${pos(b)}%"></i>${[18.5, 25, 30].map(v => `<small style="left:${pos(v)}%">${v}</small>`).join('')}</div>
    <p class="muted small">Healthy range at your height: ${val(C.kgAtBmi(18.5, P.heightCm))} to ${val(C.kgAtBmi(24.9, P.heightCm))} ${U()}. BMI can’t tell muscle from fat, so read it alongside your lifts and measurements.</p>` : ''}</section>
    <section><h2>Workouts a week</h2>${[3, 2, 1, 0].map(n => { const from = C.addDays(C.weekStart(today()), -7 * n), c = weekCount(from); return `<div style="margin-top:10px"><div class="row between small"><span>${n ? 'Week of ' + C.parseDay(from).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'This week'}</span><b>${c} of ${P.perWeek}</b></div><div class="meter"><i style="width:${P.perWeek ? Math.min(100, (c / P.perWeek) * 100) : 100}%"></i></div></div>`; }).join('')}</section>
    <section><div class="row between"><h2>Goals</h2><button data-do="newgoal">Add goal</button></div>${db.goals.length ? db.goals.map(goalRow).join('') : '<div class="empty">Set a lift to hit or a measurement to reach, such as a bench press or your waist.</div>'}</section>
  </div></div>
  <section><h2>Strength</h2>${lift ? `<label style="max-width:320px;margin-top:10px">Lift<select id="lift">${options(lifts, lift)}</select></label><div class="chart" id="lchart"></div><p class="muted small">Estimated one-rep max from your best set each session.</p>` : '<div class="empty">Finish a workout to see strength over time.</div>'}</section>`;
}
function goalRow(g) {
  let start, now, fmt;
  if (g.kind === 'lift') {
    const h = C.liftHistory(db.workouts, g.name).map(x => C.e1rm(x.set.kg, x.set.reps));
    start = 0; now = h.length ? Math.max(...h) : 0; fmt = wt;
  } else {
    const k = Object.keys(g.entries).sort();
    start = g.entries[k[0]]; now = g.entries[k.at(-1)]; fmt = v => `${r1(v)} ${g.unit}`;
  }
  const p = C.progress(start, now, g.target);
  return `<div style="margin-top:16px"><div class="row between"><b>${esc(g.name)}</b><span>${g.kind === 'measure' ? `<button class="plain" data-do="measure" data-id="${esc(g.id)}">Update</button>` : ''}<button class="plain" data-do="delgoal" data-id="${esc(g.id)}" aria-label="Delete goal ${esc(g.name)}">✕</button></span></div>
  <div class="meter"><i style="width:${p * 100}%"></i></div><p class="muted small" style="margin-top:4px">${p >= 1 ? 'Reached: ' : ''}${esc(fmt(now))} now, goal ${esc(fmt(g.target))}${g.kind === 'lift' ? ' (estimated one-rep max)' : `, started at ${esc(fmt(start))}`}</p></div>`;
}
function drawCharts() {
  if (!$('#wchart')) return; // not on the Progress view
  const ws = C.trend(weights()), u = kg => C.toDisplay(kg, U());
  lineChart($('#wchart'), { pts: ws.map(w => ({ date: w.date, y: u(w.trend), dot: u(w.kg) })), goal: u(db.profile.goalKg), label: 'Weight over time', fmt: p => `${r1(p.dot)} ${U()}, trend ${r1(p.y)}` });
  barChart($('#kchart'), { days: lastDays(14).map(date => ({ date, v: C.sum(db.log[date] || []).kcal })), target: goals().kcal, label: 'Calories per day for 14 days' });
  if (lift) {
    const best = new Map();
    for (const h of C.liftHistory(db.workouts, lift)) { const v = C.e1rm(h.set.kg, h.set.reps); if (!(best.get(h.date)?.v >= v)) best.set(h.date, { v, set: h.set }); }
    lineChart($('#lchart'), { pts: [...best].map(([date, o]) => ({ date, y: u(o.v), set: o.set })), label: `${lift} strength over time`, fmt: p => `${r1(p.y)} ${U()} (${val(p.set.kg)}×${p.set.reps})` });
  }
}

// ---------- Profile and first setup ----------
function profileForm() {
  const p = db.profile, u = p?.units || 'lb', d = kg => (kg ? r1(C.toDisplay(kg, u)) : '');
  const totalIn = p ? Math.round((p.heightCm / 2.54) * 2) / 2 : 0;
  return `<form data-form="profile" id="pform" data-units="${u}"><div class="fields">
    <label class="full">Units<select name="units" id="p-units">${options([['lb', 'Pounds, feet and inches'], ['kg', 'Kilograms and centimetres']], u)}</select></label>
    <label>Birth date<input type="date" name="born" id="p-born" required min="1910-01-01" max="${C.addDays(today(), -13 * 366)}" value="${esc(p?.born || '')}"></label>
    <label>Sex, for the calorie formula<select name="sex" id="p-sex" required>${p ? '' : '<option value="">Choose</option>'}${options([['male', 'Male'], ['female', 'Female']], p?.sex)}</select></label>
    <label class="imp">Height, feet<input name="ft" id="p-ft" ${numAttrs(p ? Math.floor(totalIn / 12) : '', 3, 8)}></label><label class="imp">Inches<input name="in" id="p-in" ${numAttrs(p ? totalIn % 12 : '', 0, 11.9)}></label>
    <label class="met full">Height (cm)<input name="cm" id="p-cm" ${numAttrs(p ? r1(p.heightCm) : '', 100, 250)}></label>
    ${p ? '' : `<label>Current weight (<span class="u">${u}</span>)<input name="now" id="p-now" data-w ${numAttrs()}></label>`}
    <label${p ? ' class="full"' : ''}>Goal weight (<span class="u">${u}</span>)<input name="goalw" id="p-goalw" data-w ${numAttrs(d(p?.goalKg))}></label>
    <label class="full">Activity, including workouts<select name="activity" id="p-activity">${options(Object.entries(C.ACTIVITY).map(([k, v]) => [k, v.label]), p?.activity || 'moderate')}</select></label>
    <label class="full">Goal<select name="goal" id="p-goal">${options(Object.entries(C.GOALS).map(([k, v]) => [k, v.label]), p?.goal || 'lose')}</select></label>
    <label id="pace">Pace (<span class="u">${u}</span> a week)<input name="pace" id="p-pace" data-w ${numAttrs(p ? +C.toDisplay(p.paceKg, u).toFixed(2) : '1', 0, 4)}></label>
    <label>Workouts a week<input name="perWeek" id="p-perWeek" ${numAttrs(p?.perWeek ?? 4, 0, 14)}></label></div>
    <p id="perr" role="alert" style="margin-bottom:12px"></p><button class="main">${p ? 'Save profile' : 'Set my targets'}</button></form>`;
}
function wireProfile() {
  const f = $('#pform'); if (!f) return;
  const show = () => {
    const imp = f.dataset.units === 'lb';
    for (const [cls, on] of [['.imp', imp], ['.met', !imp]]) f.querySelectorAll(cls).forEach(l => { l.hidden = !on; $('input', l).disabled = !on; });
    f.querySelectorAll('.u').forEach(s => { s.textContent = f.dataset.units; });
    const paced = ['lose', 'gain'].includes(f.goal.value);
    $('#pace').hidden = !paced; f.pace.disabled = !paced;
  };
  f.units.onchange = () => {
    const from = f.dataset.units, to = f.units.value; if (from === to) return;
    f.querySelectorAll('[data-w]').forEach(i => { if (i.value) i.value = +C.toDisplay(C.toKg(+i.value, from), to).toFixed(i.name === 'pace' ? 2 : 1); });
    if (to === 'kg' && f.ft.value) f.cm.value = r1((+f.ft.value * 12 + +f.in.value) * 2.54);
    if (to === 'lb' && f.cm.value) { const n = Math.round((f.cm.value / 2.54) * 2) / 2; f.ft.value = Math.floor(n / 12); f.in.value = n % 12; }
    f.dataset.units = to; show();
  };
  f.goal.onchange = show; show();
}
function saveProfile(d) {
  const heightCm = d.units === 'lb' ? (+d.ft * 12 + +d.in) * 2.54 : +d.cm;
  const now = db.profile ? nowKg() : C.toKg(+d.now, d.units), goalKg = C.toKg(+d.goalw, d.units);
  const err = now < 25 || now > 450 ? 'Check your current weight.'
    : goalKg < 25 || goalKg > 450 ? 'Check your goal weight.'
    : d.goal === 'lose' && goalKg >= now ? 'To lose fat, set a goal weight below your current weight.'
    : d.goal === 'gain' && goalKg <= now ? 'To build muscle, set a goal weight above your current weight.'
    : goalKg < now && C.bmi(goalKg, heightCm) < 18.5 ? `That goal is under a BMI of 18.5. The lowest healthy-range weight at your height is ${r1(C.toDisplay(C.kgAtBmi(18.5, heightCm), d.units))} ${d.units}.` : '';
  $('#perr').textContent = err;
  if (err) return;
  const first = !db.profile;
  db.profile = { units: d.units, sex: d.sex, born: d.born, heightCm, activity: d.activity, goal: d.goal, goalKg, paceKg: d.pace == null ? db.profile?.paceKg ?? 0.45 : C.toKg(+d.pace, d.units), perWeek: Math.round(+d.perWeek), override: db.profile?.override ?? null };
  if (first) { db.weights[today()] = now; navigator.storage?.persist?.().catch(() => {}); location.hash = 'today'; }
  commit(first ? 'Your targets are ready' : 'Profile saved');
}
function viewSetup() {
  return `<h1>Set up your tracker</h1><p style="margin-top:10px;max-width:60ch">Your stats set your daily calories and macros, and you can change any number later. Everything you enter stays in this browser.</p>
  <div style="max-width:600px">${profileForm()}<p style="margin-top:18px"><button class="plain" data-do="import" style="padding-left:0">Restore from a backup instead</button></p></div>`;
}
function viewProfile() {
  const t = goals();
  return `<h1>Profile</h1><div class="cols"><section><h2>You and your goal</h2>${profileForm()}</section><div>
  <section><h2>Daily targets</h2><p class="num" style="font-size:52px;margin-top:12px">${r0(t.kcal)} <small style="font-size:22px">kcal</small></p><p>${t.p} g protein · ${t.c} g carbs · ${t.f} g fat</p>
    <p class="muted small" style="margin-top:8px">${db.profile.override ? 'You set these yourself.' : `Based on about ${r0(t.tdee)} kcal burned a day. They adjust as your weight changes.`}</p>
    ${db.profile.override ? '' : t.notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}
    <p class="row wrap" style="margin-top:12px"><button data-do="targets">Set my own</button>${db.profile.override ? '<button data-do="autotargets">Use calculated</button>' : ''}</p>
    <p class="muted small" style="margin-top:12px">These are estimates from the Mifflin-St Jeor formula, not medical advice. After two or three weeks, compare them with your weight trend and adjust.</p></section>
  <section><h2>Your data</h2><p style="margin:8px 0 12px">Saved only in this browser on this device. Clearing browser data erases it, so download a backup now and then. You can restore it on another device.</p>
    <p class="row wrap"><button class="main" data-do="export">Download backup</button><button data-do="import">Restore backup</button><button class="plain danger" data-do="erase">Erase everything</button></p></section></div></div>`;
}

// ---------- Actions ----------
const actions = {
  day: d => { day = d.n === '0' ? today() : C.addDays(day, +d.n); render(); },
  add: () => foodPicker('Add food', (i, meal) => { (db.log[day] ||= []).push({ ...i, id: store.uid(), meal }); commit(`${i.name} added`); }, true),
  edit: d => {
    const i = db.log[day].find(x => x.id === d.id);
    amount(i, (n, meal) => { Object.assign(i, n, { meal }); commit('Updated'); }, true, i);
  },
  del: d => change('Removed', () => { db.log[day] = db.log[day].filter(i => i.id !== d.id); }),
  copy: () => change('Copied', () => { (db.log[day] ||= []).push(...db.log[C.addDays(day, -1)].map(i => ({ ...i, id: store.uid() }))); }),
  logmeal: d => {
    const m = db.meals.find(x => x.id === d.id), at = guessMeal();
    if (route() !== 'today') day = today();
    change(`${m.name} logged to ${at.toLowerCase()}`, () => { (db.log[day] ||= []).push(...m.items.map(i => ({ ...i, id: store.uid(), meal: m.meal || at }))); });
  },
  savemeal: d => mealForm({ id: store.uid(), name: '', meal: d.meal, items: db.log[day].filter(i => i.meal === d.meal).map(({ id, meal, ...i }) => i) }),
  newmeal: () => mealForm({ id: store.uid(), name: '', items: [] }),
  editmeal: d => mealForm(db.meals.find(m => m.id === d.id)),
  newfood: () => foodForm(null),
  editfood: d => foodForm(db.foods.find(f => f.id === d.id)),
  delfood: d => change('Food deleted', () => { db.foods = db.foods.filter(f => f.id !== d.id); }),
  start: d => {
    const r = db.routines.find(x => x.id === d.id);
    db.active = { id: store.uid(), date: today(), name: r?.name || 'Workout', ex: (r?.ex || []).map(n => newExercise(n, EXERCISES.cardio.includes(n) || db.workouts.some(w => w.ex.some(x => x.name === n && x.kind === 'cardio')) ? 'cardio' : 'lift')) };
    commit();
  },
  addex: () => exercisePicker((n, k) => { db.active.ex.push(newExercise(n, k)); commit(); }),
  rmex: d => change('Exercise removed', () => db.active.ex.splice(+d.i, 1)),
  addset: d => { const s = db.active.ex[+d.i].sets, l = s.at(-1); s.push({ kg: l?.kg || 0, reps: l?.reps || 0, done: false }); commit(); },
  rmset: d => change('Set removed', () => db.active.ex[+d.i].sets.splice(+d.j, 1)),
  discard: () => change('Workout discarded', () => { if (db.active.old) db.workouts.push(db.active.old); db.active = null; }),
  finish: () => {
    const { old, ...a } = db.active;
    const ex = a.ex.map(x => (x.kind === 'lift' ? { ...x, sets: x.sets.filter(s => s.done && s.reps > 0) } : x)).filter(x => (x.kind === 'lift' ? x.sets.length : x.min > 0));
    if (!ex.length) return toast('Tick at least one set as done, or enter cardio minutes.');
    const prs = ex.filter(x => x.kind === 'lift').filter(x => {
      const prev = C.liftHistory(db.workouts, x.name).map(h => C.e1rm(h.set.kg, h.set.reps)), b = C.bestSet(x.sets);
      return prev.length && C.e1rm(b.kg, b.reps) > Math.max(...prev) + 0.01;
    }).map(x => x.name);
    change(prs.length ? `Saved. New best: ${prs.join(', ')}` : 'Workout saved', () => { db.workouts.push({ ...a, ex }); db.active = null; });
  },
  editworkout: d => {
    const w = db.workouts.find(x => x.id === d.id);
    db.workouts = db.workouts.filter(x => x !== w);
    db.active = { ...structuredClone(w), old: w }; commit(); scrollTo(0, 0);
  },
  delworkout: d => change('Workout deleted', () => { db.workouts = db.workouts.filter(w => w.id !== d.id); }),
  newroutine: () => routineForm({ id: store.uid(), name: '', ex: [] }),
  editroutine: d => routineForm(db.routines.find(r => r.id === d.id)),
  weigh: () => openDialog(`<h2>Log weight</h2><div class="fields">${field('Date', 'date', `type="date" required max="${today()}" value="${today()}"`)}${field(`Weight (${U()})`, 'w', numAttrs('', val(20), val(500)))}</div>${buttons('Save')}`,
    d => { db.weights[d.date] = C.toKg(+d.w, U()); commit('Weight saved'); }),
  delweight: d => change('Weigh-in deleted', () => { delete db.weights[d.id]; }),
  newgoal: () => {
    openDialog(`<h2>New goal</h2><div class="fields"><label class="full">Type<select name="kind" id="f-kind"><option value="lift">Lift a weight</option><option value="measure">Reach a measurement</option></select></label>
      <label class="full lf">Lift<select name="lift" id="f-lift">${options([...new Set([...loggedLifts(), ...EXERCISES.lift])])}</select></label>
      ${field('What, e.g. waist', 'name', 'required maxlength="60"', 'mf')}${field('Unit, e.g. in', 'unit', 'required maxlength="12"', 'mf')}${field('Now', 'now', numAttrs(), 'mf')}
      ${field('Target', 'target', numAttrs('', 0.1))}</div><p class="muted small lf" style="margin-bottom:12px">Lift targets are in ${U()} and compare with your estimated one-rep max.</p>${buttons('Add goal')}`,
    d => {
      db.goals.push(d.kind === 'lift' ? { id: store.uid(), kind: 'lift', name: d.lift, target: C.toKg(+d.target, U()) }
        : { id: store.uid(), kind: 'measure', name: d.name.trim() || 'Measurement', unit: d.unit.trim(), target: +d.target, entries: { [today()]: +d.now } });
      commit('Goal added');
    });
    const show = () => { const L = $('#f-kind').value === 'lift'; dlg.querySelectorAll('.lf,.mf').forEach(e => { const on = e.classList.contains('lf') === L; e.hidden = !on; const i = $('input,select', e); if (i) i.disabled = !on; }); };
    $('#f-kind').onchange = show; show();
  },
  measure: d => { const g = db.goals.find(x => x.id === d.id); openDialog(`<h2>${esc(g.name)}</h2><div class="fields">${field(`Now (${esc(g.unit)})`, 'v', numAttrs(), 'full')}</div>${buttons('Save')}`, f => { g.entries[today()] = +f.v; commit('Updated'); }); },
  delgoal: d => change('Goal deleted', () => { db.goals = db.goals.filter(g => g.id !== d.id); }),
  targets: () => {
    const t = goals();
    openDialog(`<h2>Set my own targets</h2><div class="fields">${macroFields(t)}</div><p class="note" id="calc" style="margin-bottom:16px"></p>${buttons('Save targets')}`,
      d => { const o = readMacros(d); db.profile.override = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)])); commit('Targets saved'); });
    const show = () => { const v = k => +$('#f-' + k).value; $('#calc').textContent = `Those macros add up to ${r0(v('p') * 4 + v('c') * 4 + v('f') * 9)} kcal.`; };
    $('form', dlg).oninput = show; show();
  },
  autotargets: () => change('Using calculated targets', () => { db.profile.override = null; }),
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }));
    a.download = `joshgym-backup-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import: () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => {
      let d = null;
      try { d = store.validate(JSON.parse(await i.files[0].text())); } catch { /* not JSON */ }
      if (!d) return toast('That file is not a valid backup. Nothing was changed.');
      change('Backup restored', () => { db = d; });
    };
    i.click();
  },
  erase: () => openDialog(`<h2>Erase everything?</h2><p style="margin:12px 0 18px">This deletes your profile, food log, workouts and weigh-ins from this browser. Download a backup first if you may want them.</p><div class="row"><button class="danger" value="ok">Erase everything</button><button value="cancel">Keep my data</button></div>`,
    () => { change('Erased', () => { db = store.empty(); }); }),
};

app.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) { e.preventDefault(); actions[b.dataset.do](b.dataset); } });
app.addEventListener('submit', e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  if (e.target.dataset.form === 'profile') saveProfile(d);
  if (e.target.dataset.form === 'weigh') { db.weights[day] = C.toKg(+d.w, U()); commit('Weight saved'); }
});
// Workout inputs save as you type, without redrawing under your fingers.
app.addEventListener('input', e => {
  const { set, i, j } = e.target.dataset;
  if (!set || !db.active) return;
  const v = Math.max(0, +e.target.value || 0), x = db.active.ex[i];
  if (set === 'date') { if (e.target.value) db.active.date = e.target.value; }
  else if (set === 'min') x.min = v;
  else if (set === 'km') x.km = U() === 'lb' ? v * MI : v;
  else if (set === 'kg') x.sets[j].kg = C.toKg(v, U());
  else if (set === 'reps') x.sets[j].reps = Math.round(v);
  else if (set === 'done') x.sets[j].done = e.target.checked;
  commit('', { draw: false });
});
app.addEventListener('change', e => { if (e.target.id === 'lift') { lift = e.target.value; drawCharts(); } });

// ---------- Routing ----------
const views = { today: viewToday, meals: viewMeals, workouts: viewWorkouts, progress: viewProgress, profile: viewProfile };
const route = () => (Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'today');
function render() {
  $('#nav').hidden = !db.profile;
  app.innerHTML = db.profile ? views[route()]() : viewSetup();
  document.querySelectorAll('#nav a').forEach(a => (a.hash === '#' + route() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  wireProfile(); drawCharts();
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; drawCharts(); } });
// Left open overnight: move on to the new day unless you were looking at an older one.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || seenToday === today()) return;
  if (day === seenToday) day = today();
  seenToday = today();
  if (!dlg.open && db.profile) render();
});
store.onOtherTab(() => { dlg.close(); db = store.load(); render(); });
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
