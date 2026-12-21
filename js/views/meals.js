import * as C from '../calc.js';
import { uid } from '../store.js';
import { STARTER_FOODS } from '../foods.js';
import { S, commit, change, r1, macroText } from '../state.js';
import { $, esc, icon, openDialog, field, buttons, toast, options } from '../ui.js';
import { MEALS, foodPicker, foodForm, amount, totals } from '../picker.js';

export function view() {
  const { meals, foods } = S.db;
  return `<div class="page"><div class="top title"><h1>Meals</h1></div><div class="cols"><section class="card"><div class="top"><h2>Usual meals</h2><button class="main" data-do="newmeal">${icon('plus')}New meal</button></div>
    ${meals.length ? `<ul class="list">${meals.map(m => `<li><button class="pick" data-do="editmeal" data-id="${esc(m.id)}"><b>${esc(m.name)}</b><span>${m.items.map(i => esc(i.name)).join(', ')}</span><span>${macroText(C.sum(m.items))}</span></button><button data-do="logmeal" data-id="${esc(m.id)}">Log today</button></li>`).join('')}</ul>`
    : '<p class="muted">Build the breakfast, lunch or shake you have most days. It then shows on Today as a one-tap button.</p>'}</section>
  <section class="card"><div class="top"><h2>My foods</h2><button data-do="newfood">New food</button></div>
    ${foods.length ? `<ul class="list">${foods.map(f => `<li><button class="pick" data-do="editfood" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><span>${esc(f.serving)} · ${macroText(f)}</span></button><button class="iconb quiet" data-do="delfood" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">${icon('x')}</button></li>`).join('')}</ul>`
    : `<p class="muted">Foods you add, scan or look up are kept here. ${STARTER_FOODS.length} everyday foods are already built in.</p>`}</section></div></div>`;
}

export function mealForm(meal) {
  const draft = structuredClone(meal), isNew = !S.db.meals.some(m => m.id === meal.id);
  const show = () => {
    openDialog(`<h2>${isNew ? 'New usual meal' : 'Edit meal'}</h2><div class="fields">${field('Name', 'name', `required maxlength="60" value="${esc(draft.name)}" placeholder="Weekday breakfast"`, 'full')}
      <label class="full">Log it to<select name="meal" id="f-meal">${options([['', 'Whichever meal fits the time of day'], ...MEALS], draft.meal || '')}</select></label></div>
      <ul class="list">${draft.items.map((i, n) => `<li><button type="button" class="pick" data-e="${n}"><b>${esc(i.name)}</b><span>${r1(i.qty)} × ${esc(i.serving)} · ${macroText(C.sum([i]))}</span></button><button type="button" class="iconb quiet" data-n="${n}" aria-label="Remove ${esc(i.name)}">${icon('x')}</button></li>`).join('')}</ul>
      <button type="button" class="wide" id="more">${icon('plus')}Add food</button><div class="live">${totals(C.sum(draft.items))}</div>
      ${buttons('Save meal', isNew ? '' : '<button class="danger" value="delete" formnovalidate>Delete</button>')}`,
    (d, action) => {
      if (action === 'delete') return change('Meal deleted', () => { S.db.meals = S.db.meals.filter(m => m.id !== meal.id); });
      if (!draft.items.length) { toast('Add at least one food first.'); return false; }
      draft.name = d.name.trim() || 'Meal'; draft.meal = d.meal;
      const at = S.db.meals.findIndex(m => m.id === draft.id);
      if (at < 0) S.db.meals.push(draft); else S.db.meals[at] = draft;
      commit('Meal saved');
    });
    const keep = () => { draft.name = $('#f-name').value; draft.meal = $('#f-meal').value; };
    $('#more').onclick = () => { keep(); foodPicker('Add to meal', i => { draft.items.push(i); show(); return false; }); };
    $('#dlg .list').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      keep();
      if (b.dataset.n) { draft.items.splice(+b.dataset.n, 1); show(); }
      else amount(draft.items[b.dataset.e], i => { draft.items[b.dataset.e] = i; show(); return false; }, null, draft.items[b.dataset.e]);
    };
  };
  show();
}

export const actions = {
  newmeal: () => mealForm({ id: uid(), name: '', items: [] }),
  editmeal: d => mealForm(S.db.meals.find(m => m.id === d.id)),
  newfood: () => foodForm(null),
  editfood: d => foodForm(S.db.foods.find(f => f.id === d.id)),
  delfood: d => change('Food deleted', () => { S.db.foods = S.db.foods.filter(f => f.id !== d.id); }),
};
