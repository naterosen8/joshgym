import * as C from '../calc.js';
import * as store from '../store.js';
import { S, commit, change, today, r0, r1, nowKg, goals, fmtDay } from '../state.js';
import { $, $$, esc, openDialog, options, numAttrs, macroFields, readMacros, buttons, toast } from '../ui.js';
import { barbell } from './today.js';

let step = 1;
const num2 = (kg, u) => +C.toDisplay(kg, u).toFixed(2);

function formHtml(p) {
  const u = p?.units || 'lb', inches = p ? Math.round((p.heightCm / 2.54) * 2) / 2 : 0;
  return `<fieldset data-step="1"><legend>About you</legend><div class="fields">
    <label class="full">Units<select name="units" id="p-units">${options([['lb', 'Pounds, feet and inches'], ['kg', 'Kilograms and centimetres']], u)}</select></label>
    <label>Birth date<input type="date" name="born" id="p-born" required min="1910-01-01" max="${C.addDays(today(), -13 * 366)}" value="${esc(p?.born || '')}"></label>
    <label>Sex<select name="sex" id="p-sex" required>${p ? '' : '<option value="">Choose</option>'}${options([['male', 'Male'], ['female', 'Female']], p?.sex)}</select></label>
    <label class="imp">Height (ft)<input name="ft" id="p-ft" ${numAttrs(p ? Math.floor(inches / 12) : '', 3, 8)}></label><label class="imp">Height (in)<input name="in" id="p-in" ${numAttrs(p ? inches % 12 : '', 0, 11.9)}></label>
    <label class="met full">Height (cm)<input name="cm" id="p-cm" ${numAttrs(p ? r1(p.heightCm) : '', 100, 250)}></label>
    ${p ? '' : `<label class="full">Weight now (<span class="u">${u}</span>)<input name="now" id="p-now" data-w ${numAttrs()}></label>`}</div>
    <p class="muted small">Sex and age are used only in the calorie formula.</p></fieldset>
  <fieldset data-step="2"><legend>Your goal</legend><div class="choices">${Object.entries(C.GOALS).map(([k, v]) => `<label><input type="radio" name="goal" value="${k}" id="p-goal-${k}"${k === (p?.goal || 'lose') ? ' checked' : ''}><span>${v.label}</span></label>`).join('')}</div>
    <div class="fields"><label>Goal weight (<span class="u">${u}</span>)<input name="goalw" id="p-goalw" data-w ${numAttrs(p ? r1(C.toDisplay(p.goalKg, u)) : '')}></label>
    <label id="pace">Pace (<span class="u">${u}</span> a week)<input name="pace" id="p-pace" data-w ${numAttrs(p ? num2(p.paceKg, u) : '1', 0.1, 4)}></label>
    <label class="full">Activity, including workouts<select name="activity" id="p-activity">${options(Object.entries(C.ACTIVITY).map(([k, v]) => [k, v.label]), p?.activity || 'moderate')}</select></label>
    <label class="full">Workouts a week<input name="perWeek" id="p-perWeek" ${numAttrs(p?.perWeek ?? 4, 0, 14)}></label></div></fieldset>`;
}

/** Form values -> { profile, now, err } */
function read(d) {
  const old = S.db.profile, heightCm = d.units === 'lb' ? (+d.ft * 12 + +d.in) * 2.54 : +d.cm;
  const now = old ? nowKg() : C.toKg(+d.now, d.units), goalKg = C.toKg(+d.goalw, d.units);
  const err = now < 25 || now > 450 ? 'Check your current weight.'
    : !d.goalw || goalKg < 25 || goalKg > 450 ? 'Check your goal weight.'
    : d.goal === 'lose' && goalKg >= now ? 'To lose fat, set a goal weight below your current weight.'
    : d.goal === 'gain' && goalKg <= now ? 'To build muscle, set a goal weight above your current weight.'
    : goalKg < now && C.bmi(goalKg, heightCm) < 18.5 ? `That goal is under a BMI of 18.5. The lowest healthy weight at your height is ${r1(C.toDisplay(C.kgAtBmi(18.5, heightCm), d.units))} ${d.units}.` : '';
  const profile = { ...old, units: d.units, sex: d.sex, born: d.born, heightCm, activity: d.activity, goal: d.goal, goalKg, paceKg: d.pace == null ? old?.paceKg ?? 0.45 : C.toKg(+d.pace, d.units), perWeek: Math.round(+d.perWeek), override: old?.override ?? null };
  // A measured burn belongs to the body and routine it was measured on.
  if (old && (old.activity !== profile.activity || old.sex !== profile.sex || old.born !== profile.born)) profile.burn = null;
  return { profile, now, err };
}
const values = () => Object.fromEntries(new FormData($('#pform')));

export function viewSetup() {
  step = 1;
  return `<div class="setup"><header class="hero"><div class="in"><h1>Eat, lift and see it working.</h1><p>Set up takes a minute. Your targets come from your own stats.</p>${barbell({ p: 105, c: 150, f: 30 }, { p: 170, c: 240, f: 70 })}</div></header>
  <div class="page"><form data-form="profile" id="pform" data-units="lb" novalidate><div class="steps" aria-hidden="true"><i></i><i></i><i></i></div>${formHtml(null)}
    <fieldset data-step="3"><legend>Your daily targets</legend><div id="preview"></div></fieldset>
    <p id="perr" role="alert"></p><div class="foot"><button class="main" id="next">Continue</button><button type="button" id="back">Back</button></div></form>
    <p class="muted small">Everything you enter stays on this device. <button class="link" data-do="import">Restore a backup</button></p></div></div>`;
}

export function view() {
  const { db } = S, p = db.profile, t = goals();
  return `<div class="page"><div class="top title"><h1>Profile</h1></div><div class="cols"><section class="card"><form data-form="profile" id="pform" data-units="${p.units}">${formHtml(p)}<p id="perr" role="alert"></p><button class="main">Save profile</button></form></section><div>
  <section class="card"><h2>Daily targets</h2><p class="lead"><span class="num huge">${r0(t.kcal)}</span> kcal</p><p>${t.p} g protein, ${t.c} g carbs, ${t.f} g fat</p>
    <p class="muted">${p.override ? 'You set these yourself.' : `Based on ${r0(t.tdee)} kcal burned a day, ${p.burn ? 'measured from your own log' : 'estimated from your stats'}. They adjust as your weight changes.`}</p>
    ${p.override ? '' : t.notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}
    <div class="row wrap"><button data-do="targets">Set my own</button>${p.override || p.burn ? '<button data-do="autotargets">Go back to the estimate</button>' : ''}</div>
    <p class="muted small">Estimates use the Mifflin-St Jeor formula and aren’t medical advice. After two weeks of logging, Check-in on the Progress page corrects them from your results.</p></section>
  <section class="card"><h2>Your data</h2><p class="muted">Stored on this device only, with no account. Clearing browser data erases it. A backup file also moves it to another device.</p>
    <p><b>Last backup:</b> ${db.backupAt ? esc(fmtDay(db.backupAt, { month: 'long', day: 'numeric', year: 'numeric' })) : 'never'}</p>
    <div class="row wrap"><button class="main" data-do="export">Download backup</button><button data-do="import">Restore backup</button><button class="danger" data-do="erase">Erase everything</button></div></section></div></div></div>`;
}

/** Attach the parts of the form that react while you fill it in. */
export function wire() {
  const f = $('#pform'); if (!f) return;
  const setup = !S.db.profile;
  const show = () => {
    const imp = f.dataset.units === 'lb';
    for (const [cls, on] of [['.imp', imp], ['.met', !imp]]) $$(cls, f).forEach(l => { l.hidden = !on; $('input', l).disabled = !on; });
    $$('.u', f).forEach(s => { s.textContent = f.dataset.units; });
    const paced = ['lose', 'gain'].includes(f.goal.value);
    $('#pace').hidden = !paced; f.pace.disabled = !paced;
    if (!setup) return;
    $$('fieldset', f).forEach(s => { s.hidden = +s.dataset.step !== step; });
    $$('.steps i').forEach((s, i) => s.classList.toggle('on', i < step));
    $('#back').hidden = step === 1; $('#next').textContent = step === 3 ? 'Start tracking' : 'Continue';
    if (step === 3) {
      const { profile, now } = read(values()), t = C.targets(profile, now, today()), b = C.bmi(now, profile.heightCm);
      $('#preview').innerHTML = `<p class="lead"><span class="num huge">${r0(t.kcal)}</span> kcal</p><div class="live">${[['p', 'protein'], ['c', 'carbs'], ['f', 'fat']].map(([k, n]) => `<div class="k-${k}"><b class="num">${t[k]} g</b><span>${n}</span></div>`).join('')}</div>
        <p>You burn an estimated ${r0(t.tdee)} kcal a day. Your BMI is ${b.toFixed(1)}.</p>${t.notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}<p class="muted small">These are estimates, not medical advice. You can change any number later.</p>`;
    }
  };
  f.units.onchange = () => {
    const from = f.dataset.units, to = f.units.value; if (from === to) return;
    $$('[data-w]', f).forEach(i => { if (i.value) i.value = +C.toDisplay(C.toKg(+i.value, from), to).toFixed(i.name === 'pace' ? 2 : 1); });
    if (to === 'kg' && f.ft.value) f.cm.value = r1((+f.ft.value * 12 + +f.in.value) * 2.54);
    if (to === 'lb' && f.cm.value) { const n = Math.round((f.cm.value / 2.54) * 2) / 2; f.ft.value = Math.floor(n / 12); f.in.value = n % 12; }
    f.dataset.units = to; show();
  };
  $$('[name=goal]', f).forEach(r => { r.onchange = show; });
  f.showStep = n => { step = n; $('#perr').textContent = ''; show(); $('.steps').scrollIntoView({ block: 'nearest' }); };
  f.addEventListener('input', () => { $('#perr').textContent = ''; });
  if (setup) $('#back').onclick = () => f.showStep(step - 1);
  show();
}

export const forms = {
  profile: (d, f) => {
    const setup = !S.db.profile;
    if (setup && step < 3) {
      const bad = $$(`fieldset[data-step="${step}"] :is(input,select):not(:disabled)`, f).find(i => !i.checkValidity());
      if (bad) return bad.reportValidity();
      const { now, err } = read(d);
      const e = step === 2 ? err : now < 25 || now > 450 ? 'Check your current weight.' : '';
      if (e) { $('#perr').textContent = e; return; }
      return f.showStep(step + 1);
    }
    const { profile, now, err } = read(d);
    $('#perr').textContent = err;
    if (err) return;
    S.db.profile = profile;
    if (setup) { S.db.weights[today()] = now; navigator.storage?.persist?.().catch(() => {}); location.hash = 'today'; scrollTo(0, 0); }
    commit(setup ? 'Your targets are ready' : 'Profile saved');
  },
};
export const actions = {
  targets: () => {
    openDialog(`<h2>Set my own targets</h2><div class="fields">${macroFields(goals())}</div><p class="note" id="calc"></p>${buttons('Save targets')}`,
      d => { S.db.profile.override = Object.fromEntries(Object.entries(readMacros(d)).map(([k, v]) => [k, Math.round(v)])); commit('Targets saved'); });
    const show = () => { const v = k => +$('#f-' + k).value; $('#calc').textContent = `Those macros add up to ${r0(v('p') * 4 + v('c') * 4 + v('f') * 9)} kcal.`; };
    $('#dlg form').oninput = show; show();
  },
  autotargets: () => change('Using the estimate', () => { S.db.profile.override = null; S.db.profile.burn = null; }),
  export: () => {
    S.db.backupAt = today();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.db, null, 1)], { type: 'application/json' }));
    a.download = `joshgym-backup-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    commit('Backup downloaded');
  },
  import: () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => {
      let d = null;
      try { d = store.validate(JSON.parse(await i.files[0].text())); } catch { /* not JSON */ }
      if (!d) return toast('That file isn’t a valid backup. Nothing was changed.');
      change('Backup restored', () => { S.db = d; });
    };
    i.click();
  },
  erase: () => openDialog('<h2>Erase everything?</h2><p>This deletes your profile, food log, workouts and weigh-ins from this device. Download a backup first if you may want them.</p><div class="foot"><button class="danger" value="ok">Erase everything</button><button value="cancel">Keep my data</button></div>',
    () => { change('Erased', () => { S.db = store.empty(); }); }),
};
