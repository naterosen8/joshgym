// Shell: routing, drawing, and passing events to the views.
import * as store from './store.js';
import { S, commit, today } from './state.js';
import { $, $$, icon, closeDialog } from './ui.js';
import { tickRest } from './rest.js';
import * as todayView from './views/today.js';
import * as meals from './views/meals.js';
import * as workouts from './views/workouts.js';
import * as progress from './views/progress.js';
import * as profile from './views/profile.js';

const views = { today: todayView, meals, workouts, progress, profile };
const actions = Object.assign({}, ...Object.values(views).map(v => v.actions));
const forms = { ...todayView.forms, ...profile.forms };
const app = $('#app'), nav = $('#nav');
const route = () => (Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'today');
$$('a[href^="#"]', nav).forEach(a => a.insertAdjacentHTML('afterbegin', icon(a.hash.slice(1))));

const focusKey = e => e && (e.id ? `#${CSS.escape(e.id)}` : e.dataset?.do ? Object.entries(e.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('') : '');
let shown = '';
S.draw = () => {
  const now = S.db.profile ? route() : 'setup', key = focusKey(app.contains(document.activeElement) ? document.activeElement : null);
  nav.hidden = !S.db.profile;
  app.innerHTML = now === 'setup' ? profile.viewSetup() : views[now].view();
  app.classList.toggle('enter', now !== shown); // animate only on arrival
  shown = now;
  $$('a[href^="#"]', nav).forEach(a => (a.hash === '#' + now ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  profile.wire(); progress.drawCharts(); workouts.tick();
  if (key) $(key, app)?.focus({ preventScroll: true });
  wake();
};

app.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) { e.preventDefault(); actions[b.dataset.do](b.dataset); } });
app.addEventListener('submit', e => { e.preventDefault(); forms[e.target.dataset.form](Object.fromEntries(new FormData(e.target)), e.target); });
app.addEventListener('input', e => { if (e.target.dataset.set) workouts.input(e.target); });
app.addEventListener('change', e => {
  if (e.target.id === 'lift') { S.lift = e.target.value; progress.drawCharts(); }
  if (e.target.id === 'restlen') { S.db.profile.rest = +e.target.value; commit('', { draw: false }); }
});

addEventListener('hashchange', () => { S.draw(); scrollTo(0, 0); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; progress.drawCharts(); } });
setInterval(() => { tickRest(); workouts.tick(); }, 1000);

// Keep the screen on during a workout, where the browser allows it.
let lock = null;
async function wake() {
  const want = !!S.db.active && shown === 'workouts' && !document.hidden;
  try {
    if (want && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    else if (!want && lock) { lock.release(); lock = null; }
  } catch { /* low battery or unsupported */ }
}
// Left open overnight: move on to the new day unless you were looking at an older one.
let seen = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  tickRest(); wake();
  if (seen === today()) return;
  if (S.day === seen) S.day = today();
  seen = today();
  if (!$('#dlg').open && S.db.profile) S.draw();
});
store.onOtherTab(() => { closeDialog(); S.db = store.load(); S.draw(); });

S.draw();
document.fonts?.ready.then(() => progress.drawCharts());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
