import * as C from '../calc.js';
import { uid } from '../store.js';
import { EXERCISES, BARBELL } from '../foods.js';
import { S, commit, change, today, U, r0, r1, val, weekCount, fmtDay, describe, distUnit, distOut, distIn } from '../state.js';
import { $, esc, icon, openDialog, closeDialog, field, numAttrs, buttons, options, toast } from '../ui.js';
import { startRest, stopRest, prime } from '../rest.js';

const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const kindOf = n => (EXERCISES.cardio.includes(n) || S.db.workouts.some(w => w.ex.some(x => x.name === n && x.kind === 'cardio')) ? 'cardio' : 'lift');
function newExercise(name, kind) {
  if (kind === 'cardio') return { name, kind, min: 0, km: 0 };
  const last = C.liftHistory(S.db.workouts, name).at(-1);
  return { name, kind: 'lift', sets: last ? last.sets.map(s => ({ kg: s.kg, reps: s.reps, done: false })) : [1, 2, 3].map(() => ({ kg: 0, reps: 0, done: false })) };
}
export function startRoutine(id) {
  const r = S.db.routines.find(x => x.id === id);
  S.db.active = { id: uid(), rid: r?.id, date: today(), t0: Date.now(), name: r?.name || 'Workout', ex: (r?.ex || []).map(n => newExercise(n, kindOf(n))) };
  commit();
}

export function view() {
  if (S.db.active) return viewActive();
  const { routines, workouts, profile } = S.db, next = C.nextRoutine(routines, workouts), hist = [...workouts].sort(byDate);
  return `<div class="page"><div class="top title"><div><h1>Workouts</h1><p class="muted">${weekCount()} of ${profile.perWeek} this week</p></div><button data-do="start">Start empty</button></div>
  <div class="cols"><section class="card"><div class="top"><h2>Routines</h2><button data-do="newroutine">New routine</button></div>
    <ul class="list">${routines.map(r => `<li><button class="pick" data-do="editroutine" data-id="${esc(r.id)}"><b>${esc(r.name)}${r === next ? ' <em>Up next</em>' : ''}</b><span>${r.ex.map(esc).join(', ')}</span></button><button class="${r === next ? 'main' : ''}" data-do="start" data-id="${esc(r.id)}" aria-label="Start ${esc(r.name)}">Start</button></li>`).join('')}</ul></section>
  <section class="card"><h2>History</h2>${hist.length ? `<ul class="list" id="history">${hist.map(w => `<li class="session"><div class="grow"><div class="top"><div><b>${esc(w.name)}</b><br><span class="muted small">${esc(fmtDay(w.date))}${w.dur ? `, ${w.dur} min` : ''}${C.volume(w) ? `, ${r0(C.toDisplay(C.volume(w), U()))} ${U()} lifted` : ''}</span></div>
    <div class="row"><button class="iconb quiet" data-do="editworkout" data-id="${esc(w.id)}" aria-label="Edit ${esc(w.name)}, ${esc(fmtDay(w.date))}">${icon('edit')}</button><button class="iconb quiet" data-do="delworkout" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}, ${esc(fmtDay(w.date))}">${icon('x')}</button></div></div>
    <dl>${w.ex.map(x => `<dt>${esc(x.name)}</dt><dd>${esc(describe(x))}</dd>`).join('')}</dl></div></li>`).join('')}</ul>`
    : '<p class="muted">Finished workouts appear here. Next time, each lift starts from what you did last.</p>'}</section></div></div>`;
}

function viewActive() {
  const a = S.db.active, sets = a.ex.flatMap(x => x.sets || []);
  return `<div class="live-head"><div class="page"><div class="top"><div><h1>${esc(a.name)}</h1><p><span id="clock"></span><span id="setcount">${sets.filter(s => s.done).length} of ${sets.length} sets done</span></p></div><button class="go" data-do="finish">Finish</button></div></div></div>
  <div class="page narrow">
  ${a.ex.map((x, i) => {
    const last = x.kind === 'lift' ? C.liftHistory(S.db.workouts, x.name).at(-1) : null;
    return `<section class="card ex"><div class="top"><h2>${esc(x.name)}</h2><div class="row">${BARBELL.has(x.name) ? `<button class="small" data-do="plates" data-i="${i}">Plates</button>` : ''}<button class="iconb quiet" data-do="rmex" data-i="${i}" aria-label="Remove ${esc(x.name)}">${icon('x')}</button></div></div>
    ${x.kind === 'cardio' ? `<div class="fields"><label>Minutes<input id="x${i}-min" data-set="min" data-i="${i}" ${numAttrs(x.min || '', 0, 1440)}></label><label>Distance (${distUnit()})<input id="x${i}-km" data-set="km" data-i="${i}" ${numAttrs(x.km ? distOut(x.km) : '', 0, 1000)}></label></div>`
    : `<p class="muted small">${last ? `${esc(fmtDay(last.date))}: ${esc(describe({ kind: 'lift', sets: last.sets }))}` : 'First time logging this lift'}</p>
    <div class="set head"><span>Set</span><span>${U()}</span><span>Reps</span><span></span><span></span></div>
    ${x.sets.map((s, j) => `<div class="set${s.done ? ' did' : ''}"><b class="num">${j + 1}</b><input id="x${i}-${j}-kg" aria-label="${esc(x.name)} set ${j + 1} weight" data-set="kg" data-i="${i}" data-j="${j}" ${numAttrs(s.kg ? val(s.kg) : '', 0, 2000)}><input id="x${i}-${j}-reps" aria-label="${esc(x.name)} set ${j + 1} reps" data-set="reps" data-i="${i}" data-j="${j}" ${numAttrs(s.reps || '', 0, 500)}><label class="tick"><input type="checkbox" id="x${i}-${j}-done" aria-label="${esc(x.name)} set ${j + 1} done" data-set="done" data-i="${i}" data-j="${j}"${s.done ? ' checked' : ''}>${icon('check')}</label><button class="iconb quiet" data-do="rmset" data-i="${i}" data-j="${j}" aria-label="Remove set ${j + 1}">${icon('x')}</button></div>`).join('')}
    <button class="wide" data-do="addset" data-i="${i}">Add set</button>`}</section>`;
  }).join('')}
  <button class="wide big" data-do="addex">${icon('plus')}Add exercise</button>
  <section class="card"><div class="fields"><label>Workout date<input type="date" data-set="date" id="a-date" max="${today()}" value="${esc(a.date)}"></label>
    <label>Rest timer<select id="restlen">${options([[0, 'Off'], [60, '1 min'], [90, '1 min 30'], [120, '2 min'], [180, '3 min'], [300, '5 min']], S.db.profile.rest ?? 90)}</select></label></div>
    <button class="danger" data-do="discard">${a.old ? 'Cancel changes' : 'Discard workout'}</button></section></div>`;
}

/** Runs once a second while the page is open. */
export function tick() {
  const c = $('#clock'), a = S.db.active;
  if (!c || !a) return;
  const m = a.t0 ? Math.floor((Date.now() - a.t0) / 6e4) : -1;
  c.textContent = m >= 0 && m < 240 && a.date === today() ? `${m} min · ` : '';
}

/** Workout inputs save as you type, without redrawing under your fingers. */
export function input(el) {
  const { set, i, j } = el.dataset, a = S.db.active;
  if (!a) return;
  const v = Math.max(0, +el.value || 0), x = a.ex[i];
  if (set === 'date') { if (el.value) a.date = el.value; }
  else if (set === 'min') x.min = v;
  else if (set === 'km') x.km = distIn(v);
  else if (set === 'kg') x.sets[j].kg = C.toKg(v, U());
  else if (set === 'reps') x.sets[j].reps = Math.round(v);
  else if (set === 'done') {
    if (el.checked && !(x.sets[j].reps > 0)) { el.checked = false; $(`#x${i}-${j}-reps`).focus(); return toast('Enter the reps first.'); }
    x.sets[j].done = el.checked;
    el.closest('.set').classList.toggle('did', el.checked);
    const all = a.ex.flatMap(e => e.sets || []);
    $('#setcount').textContent = `${all.filter(s => s.done).length} of ${all.length} sets done`;
    if (el.checked && !a.old && all.some(s => !s.done)) { prime(); startRest(S.db.profile.rest ?? 90); }
  }
  commit('', { draw: false });
}

function exercisePicker(done) {
  const used = S.db.workouts.flatMap(w => w.ex).map(x => [x.name, x.kind]);
  const all = [...new Map([...EXERCISES.lift.map(n => [n, 'lift']), ...EXERCISES.cardio.map(n => [n, 'cardio']), ...used])];
  openDialog(`<div class="top"><h2>Add exercise</h2><button class="iconb" value="cancel" aria-label="Close">${icon('x')}</button></div>
    <div class="searchbar"><input id="q" type="search" aria-label="Search exercises" placeholder="Search or type a new one" autocomplete="off"></div><ul class="list" id="res"></ul>`);
  const show = () => {
    const q = $('#q').value.trim(), hit = all.filter(([n]) => n.toLowerCase().includes(q.toLowerCase()));
    const li = (n, k, t) => `<li><button type="button" class="pick" data-n="${esc(n)}" data-k="${k}"><b>${esc(t)}</b><span>${k === 'lift' ? 'Strength' : 'Cardio'}</span></button></li>`;
    $('#res').innerHTML = hit.map(([n, k]) => li(n, k, n)).join('') + (q && !all.some(([n]) => n.toLowerCase() === q.toLowerCase()) ? li(q, 'lift', `Add “${q}”`) + li(q, 'cardio', `Add “${q}”`) : '');
  };
  $('#q').oninput = show; show();
  $('#q').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  $('#res').onclick = e => { const b = e.target.closest('button'); if (b) { closeDialog(); done(b.dataset.n, b.dataset.k); } };
}

function routineForm(r) {
  const draft = structuredClone(r), isNew = !S.db.routines.some(x => x.id === r.id);
  const show = () => {
    openDialog(`<h2>${isNew ? 'New routine' : 'Edit routine'}</h2><div class="fields">${field('Name', 'name', `required maxlength="60" value="${esc(draft.name)}" placeholder="Upper body"`, 'full')}</div>
    <ul class="list">${draft.ex.map((n, i) => `<li><span class="grow">${esc(n)}</span>${i ? `<button type="button" class="iconb quiet" data-up="${i}" aria-label="Move ${esc(n)} up">${icon('up')}</button>` : ''}<button type="button" class="iconb quiet" data-n="${i}" aria-label="Remove ${esc(n)}">${icon('x')}</button></li>`).join('')}</ul>
    <button type="button" class="wide" id="more">${icon('plus')}Add exercise</button>${buttons('Save routine', isNew ? '' : '<button class="danger" value="delete" formnovalidate>Delete</button>')}`,
    (d, action) => {
      if (action === 'delete') return change('Routine deleted', () => { S.db.routines = S.db.routines.filter(x => x.id !== r.id); });
      if (!draft.ex.length) { toast('Add at least one exercise first.'); return false; }
      draft.name = d.name.trim() || 'Routine';
      const at = S.db.routines.findIndex(x => x.id === r.id);
      if (at < 0) S.db.routines.push(draft); else S.db.routines[at] = draft;
      commit('Routine saved');
    });
    const keep = () => { draft.name = $('#f-name').value; };
    $('#more').onclick = () => { keep(); exercisePicker(n => { draft.ex.push(n); show(); }); };
    $('#dlg .list').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      keep();
      if (b.dataset.up) { const i = +b.dataset.up; [draft.ex[i - 1], draft.ex[i]] = [draft.ex[i], draft.ex[i - 1]]; } else draft.ex.splice(+b.dataset.n, 1);
      show();
    };
  };
  show();
}

function platesDialog(x) {
  const u = U(), s = x.sets.find(q => !q.done) || x.sets.at(-1), bars = u === 'lb' ? [45, 35, 25, 15] : [20, 15, 10, 7];
  openDialog(`<div class="top"><h2>Plates for ${esc(x.name.toLowerCase())}</h2><button class="iconb" value="cancel" aria-label="Close">${icon('x')}</button></div>
    <div class="fields">${field(`Total (${u})`, 'total', numAttrs(s?.kg ? val(s.kg) : bars[0]))}<label>Bar<select id="f-bar">${options(bars.map(b => [b, `${b} ${u}`]), bars[0])}</select></label></div><div id="load"></div>`);
  const show = () => {
    const { side, short } = C.plateLoad(+$('#f-total').value, u, +$('#f-bar').value), max = C.PLATES[u].sizes[0];
    $('#load').innerHTML = `<div class="loadbar" aria-hidden="true">${side.map(p => `<span style="height:${46 + 84 * Math.sqrt(p / max)}px" data-p="${C.PLATES[u].sizes.indexOf(p) % 4}">${p}</span>`).join('')}</div>
      <p class="lead">${side.length ? `${side.join(' + ')} on each side` : 'Just the bar'}</p>${short ? `<p class="muted">${r1(short)} ${u} can’t be made with standard plates.</p>` : ''}`;
  };
  $('#f-total').oninput = $('#f-bar').onchange = show; show();
}

export const actions = {
  start: d => { startRoutine(d.id); scrollTo(0, 0); },
  addex: () => exercisePicker((n, k) => { S.db.active.ex.push(newExercise(n, k)); commit(); }),
  rmex: d => change('Exercise removed', () => S.db.active.ex.splice(+d.i, 1)),
  addset: d => { const s = S.db.active.ex[+d.i].sets, l = s.at(-1); s.push({ kg: l?.kg || 0, reps: l?.reps || 0, done: false }); commit(); },
  rmset: d => change('Set removed', () => S.db.active.ex[+d.i].sets.splice(+d.j, 1)),
  plates: d => platesDialog(S.db.active.ex[+d.i]),
  discard: () => { stopRest(); change(S.db.active.old ? 'Changes cancelled' : 'Workout discarded', () => { if (S.db.active.old) S.db.workouts.push(S.db.active.old); S.db.active = null; }); scrollTo(0, 0); },
  finish: () => {
    const { old, t0, ...a } = S.db.active;
    const ex = a.ex.map(x => (x.kind === 'lift' ? { ...x, sets: x.sets.filter(s => s.done && s.reps > 0) } : x)).filter(x => (x.kind === 'lift' ? x.sets.length : x.min > 0));
    if (!ex.length) return toast('Tick at least one set, or enter cardio minutes.');
    const min = t0 ? Math.round((Date.now() - t0) / 6e4) : 0;
    const w = { ...a, ex, dur: old ? old.dur : a.date === today() && min > 0 && min < 240 ? min : undefined };
    const prs = ex.filter(x => x.kind === 'lift').filter(x => {
      const prev = C.liftHistory(S.db.workouts, x.name).map(h => C.e1rm(h.set.kg, h.set.reps)), b = C.bestSet(x.sets);
      return prev.length && C.e1rm(b.kg, b.reps) > Math.max(...prev) + 0.01;
    });
    stopRest();
    const undo = change(old ? 'Workout updated' : '', () => { S.db.workouts.push(w); S.db.active = null; });
    scrollTo(0, 0);
    if (old) return;
    const sets = ex.flatMap(x => x.sets || []).length, lifted = C.volume(w), done = weekCount(C.weekStart(w.date));
    openDialog(`<div class="done"><h2>${esc(w.name)} done</h2><p class="muted">Workout ${done} of ${S.db.profile.perWeek} ${C.weekStart(w.date) === C.weekStart(today()) ? 'this' : 'that'} week</p>
      <div class="live">${[[sets, sets === 1 ? 'set' : 'sets'], [r0(C.toDisplay(lifted, U())), `${U()} lifted`], [w.dur ?? '–', 'minutes']].map(([n, t]) => `<div><b class="num">${n}</b><span>${t}</span></div>`).join('')}</div>
      ${prs.length ? `<h3>New bests</h3><ul class="list">${prs.map(x => { const b = C.bestSet(x.sets); return `<li><span class="grow"><b>${esc(x.name)}</b></span>${val(b.kg)} ${U()} × ${b.reps}</li>`; }).join('')}</ul>` : ''}
      <div class="foot"><button class="main" value="ok">Done</button><button value="back">Keep editing</button></div></div>`, (_, v) => { if (v === 'back') undo(); });
  },
  editworkout: d => {
    const w = S.db.workouts.find(x => x.id === d.id);
    S.db.workouts = S.db.workouts.filter(x => x !== w);
    S.db.active = { ...structuredClone(w), old: w }; commit(); scrollTo(0, 0);
  },
  delworkout: d => change('Workout deleted', () => { S.db.workouts = S.db.workouts.filter(w => w.id !== d.id); }),
  newroutine: () => routineForm({ id: uid(), name: '', ex: [] }),
  editroutine: d => routineForm(S.db.routines.find(r => r.id === d.id)),
};
