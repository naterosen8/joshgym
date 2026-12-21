import * as C from '../calc.js';
import { uid } from '../store.js';
import { S, commit, change, today, U, r0, r1, val, wt, weights, nowKg, goals, eatenOn, macroText, weekCount, fmtDay } from '../state.js';
import { esc, icon, numAttrs } from '../ui.js';
import { MEALS, foodPicker, amount, guessMeal } from '../picker.js';
import { mealForm } from './meals.js';
import { startRoutine } from './workouts.js';

const NAMES = { p: 'Protein', c: 'Carbs', f: 'Fat' };

export function barbell(eaten, t) {
  return `<div class="sleeve" aria-hidden="true">${['p', 'c', 'f'].map(k => {
    const per = k === 'f' ? 9 : 4, n = Math.max(1, Math.round((t[k] * per) / 120)), filled = t[k] ? (eaten[k] / t[k]) * n : 0;
    return Array.from({ length: n }, (_, i) => {
      const h = Math.max(0, Math.min(1, filled - i));
      return `<span class="plate k-${k}${h === 1 ? ' full' : ''}"><i style="height:${h * 100}%"></i></span>`;
    }).join('');
  }).join('')}</div>`;
}
const macroRow = (eaten, t) => `<div class="macros">${['p', 'c', 'f'].map(k => { const d = Math.round(t[k] - eaten[k]); return `<div class="k-${k}"><b>${NAMES[k]}</b><p><span class="num">${r0(eaten[k])}</span> / ${t[k]} g</p><small>${d < 0 ? `${-d} g over` : `${d} g left`}</small></div>`; }).join('')}</div>`;

function week(t) {
  const from = C.weekStart(S.day);
  return `<div class="week">${Array.from({ length: 7 }, (_, n) => {
    const k = C.addDays(from, n), e = eatenOn(k).kcal, d = C.parseDay(k), h = Math.min(1, e / t.kcal);
    return `<button data-do="goto" data-day="${k}" class="${k === S.day ? 'on' : ''}${k === today() ? ' now' : ''}" aria-label="${esc(d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}, ${r0(e)} kcal"${k === S.day ? ' aria-current="date"' : ''}><span>${d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span><i><u style="height:${h * 100}%"></u></i><b>${d.getDate()}</b></button>`;
  }).join('')}</div>`;
}

function mealCard(m, items) {
  const own = items.filter(i => i.meal === m);
  return `<div class="meal"><div class="top"><div><h3>${m}</h3>${own.length ? `<span class="muted small">${macroText(C.sum(own))}</span>` : ''}</div>
    <button class="iconb" data-do="add" data-meal="${m}" aria-label="Add food to ${m}">${icon('plus')}</button></div>
    ${own.length ? `<ul class="list">${own.map(i => `<li><button class="pick" data-do="edit" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${r1(i.qty)} × ${esc(i.serving)}</span></button><span class="num kc">${r0(i.kcal * i.qty)}</span><button class="iconb quiet" data-do="del" data-id="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">${icon('x')}</button></li>`).join('')}</ul>
    <button class="link" data-do="savemeal" data-meal="${m}">Save as a usual meal</button>` : ''}</div>`;
}

export function view() {
  const { db, day } = S, t = goals(), items = db.log[day] || [], eaten = C.sum(items), left = t.kcal - Math.round(eaten.kcal);
  const ws = weights(), next = C.nextRoutine(db.routines, db.workouts), w = db.weights[day], done = weekCount();
  const lastW = ws.at(-1), logged = Object.values(db.log).filter(d => d.length).length;
  const stale = logged >= 14 && (!db.backupAt || C.daysBetween(db.backupAt, today()) > 30);
  return `<header class="hero"><div class="in">
    <div class="top"><h1>${esc(fmtDay(day))}</h1><div class="row">${day !== today() ? `<button data-do="goto" data-day="${today()}">Today</button>` : ''}
      <button class="iconb" data-do="goto" data-day="${C.addDays(day, -7)}" aria-label="Previous week">${icon('left')}</button><button class="iconb" data-do="goto" data-day="${C.addDays(day, 7)}" aria-label="Next week">${icon('right')}</button></div></div>
    ${week(t)}
    <div class="left"><span class="num">${r0(Math.abs(left))}</span><p><b>kcal ${Math.round(left) < 0 ? 'over' : 'left'}</b><br>${r0(eaten.kcal)} of ${r0(t.kcal)} eaten</p></div>
    ${barbell(eaten, t)}${macroRow(eaten, t)}</div></header>
  <div class="page cols"><div>
    <section class="card"><div class="top"><h2>Usual meals</h2>${db.meals.length ? '<a href="#meals">Manage</a>' : ''}</div>
      ${db.meals.length ? `<div class="rail">${db.meals.map(m => { const s = C.sum(m.items); return `<button data-do="logmeal" data-id="${esc(m.id)}"><b>${esc(m.name)}</b><span class="num">${r0(s.kcal)}</span><small>${r0(s.p)} g protein</small></button>`; }).join('')}</div>`
      : '<p class="muted">Save the meals you eat most, then log each one in a single tap.</p><button data-do="newmeal">Create a usual meal</button>'}</section>
    <section class="card"><div class="top"><h2>Food</h2><button class="main" data-do="add">${icon('plus')}Add food</button></div>
      ${MEALS.map(m => mealCard(m, items)).join('')}
      ${!items.length && (db.log[C.addDays(day, -1)] || []).length ? `<button class="wide" data-do="copy">Copy everything from ${esc(fmtDay(C.addDays(day, -1)).replace(/^(Today|Yesterday|Tomorrow)$/, x => x.toLowerCase()))}</button>` : ''}</section>
  </div><div>
    <section class="card"><h2>Training</h2>
      ${db.active ? `<p class="lead">${esc(db.active.name)} is in progress</p><a class="btn main" href="#workouts">Continue workout</a>`
      : next ? `<p class="lead">Up next: ${esc(next.name)}</p><p class="muted">${next.ex.slice(0, 4).map(esc).join(', ')}${next.ex.length > 4 ? ` and ${next.ex.length - 4} more` : ''}</p><button class="main" data-do="startnext" data-id="${esc(next.id)}">Start ${esc(next.name)}</button>`
      : '<a class="btn main" href="#workouts">Start a workout</a>'}
      <div class="pips" aria-hidden="true">${Array.from({ length: Math.max(db.profile.perWeek, done) }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div><p class="muted small">${done} of ${db.profile.perWeek} workouts this week</p></section>
    <section class="card"><h2>Weight</h2><p class="lead">${wt(w ?? lastW.kg)} <span class="muted">${w ? '' : `last logged ${esc(fmtDay(lastW.date).toLowerCase().replace(/^\w{3},/, ''))}`}</span></p>
      <form data-form="weigh" class="row"><input name="w" id="weigh" aria-label="Weight in ${U()} for ${esc(fmtDay(day))}" placeholder="${w ? 'Change' : 'New weight'}" ${numAttrs('', val(20), val(500))}><span>${U()}</span><button class="main">Save</button></form>
      <p class="muted small">${wt(Math.abs(nowKg() - db.profile.goalKg))} from your goal of ${wt(db.profile.goalKg)}</p></section>
    ${stale ? '<section class="card"><h2>Back up your log</h2><p class="muted">Everything is stored on this device only. A backup takes one tap.</p><button data-do="export">Download backup</button></section>' : ''}
  </div></div>`;
}

export const forms = {
  weigh: d => { if (S.day > today()) return; S.db.weights[S.day] = C.toKg(+d.w, U()); commit('Weight saved'); },
};
const push = (...i) => (S.db.log[S.day] ||= []).push(...i);
export const actions = {
  goto: d => { S.day = d.day; S.draw(); },
  add: d => foodPicker(d.meal ? `Add to ${d.meal.toLowerCase()}` : 'Add food', (i, meal) => { push({ ...i, id: uid(), meal }); commit(`${i.name} added`); }, d.meal || true),
  edit: d => { const i = S.db.log[S.day].find(x => x.id === d.id); amount(i, (n, meal) => { Object.assign(i, n, { meal }); commit('Updated'); }, i.meal, i); },
  del: d => change('Removed', () => { S.db.log[S.day] = S.db.log[S.day].filter(i => i.id !== d.id); }),
  copy: () => change('Copied', () => push(...S.db.log[C.addDays(S.day, -1)].map(i => ({ ...i, id: uid() })))),
  logmeal: d => {
    const m = S.db.meals.find(x => x.id === d.id), at = m.meal || guessMeal();
    if (location.hash === '#meals') S.day = today();
    change(`${m.name} added to ${at.toLowerCase()}`, () => push(...m.items.map(i => ({ ...i, id: uid(), meal: at }))));
  },
  savemeal: d => mealForm({ id: uid(), name: '', meal: d.meal, items: S.db.log[S.day].filter(i => i.meal === d.meal).map(({ id, meal, ...i }) => i) }),
  startnext: d => { startRoutine(d.id); location.hash = 'workouts'; },
};
