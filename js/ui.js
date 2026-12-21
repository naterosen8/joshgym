// Page helpers: escaping, icons, dialogs, form fields and messages.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const paths = {
  today: '<path d="M2 12h3M19 12h3M9 12h6"/><rect x="5" y="6" width="4" height="12" rx="1.2"/><rect x="15" y="6" width="4" height="12" rx="1.2"/>',
  meals: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.500S15.500 3 17 3z"/>',
  workouts: '<circle cx="12" cy="14" r="7"/><path d="M12 14V10M9.500 3h5M12 3v4M18 7l1.500-1.500"/>',
  progress: '<path d="M3 20h18M4 15l5-5 4 3 7-8M15.500 5H20v4.500"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.500 3.600-7 8-7s7.400 2.500 8 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8"/>',
};
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${paths[n]}</svg>`;

export const options = (list, sel) => list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
export const field = (label, name, attrs, cls = '') => `<label class="${cls}">${label}<input name="${name}" id="f-${name}" ${attrs}></label>`;
export const numAttrs = (v = '', min = 0, max = 100000) => `type="number" inputmode="decimal" step="any" min="${min}" max="${max}" required value="${v}"`;
export const buttons = (label, extra = '') => `<div class="foot"><button class="main" value="ok">${label}</button><button value="cancel" formnovalidate>Cancel</button>${extra}</div>`;
export const macroFields = (f = {}) => field('Calories', 'kcal', numAttrs(f.kcal)) + field('Protein (g)', 'p', numAttrs(f.p)) + field('Carbs (g)', 'c', numAttrs(f.c)) + field('Fat (g)', 'f', numAttrs(f.f));
export const readMacros = d => ({ kcal: +d.kcal, p: +d.p, c: +d.c, f: +d.f });

const dlg = $('#dlg');
export const closeDialog = () => dlg.close();
/** Show a dialog. onSubmit gets the form values; return false to keep it open. */
export function openDialog(html, onSubmit) {
  dlg.innerHTML = `<form method="dialog">${html}</form>`;
  const f = $('form', dlg);
  f.onsubmit = e => {
    e.preventDefault();
    if (e.submitter?.value === 'cancel') return dlg.close();
    if (onSubmit && onSubmit(Object.fromEntries(new FormData(f)), e.submitter?.value) !== false && f.isConnected) dlg.close();
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return dlg;
}
dlg.addEventListener('click', e => {
  if (e.target !== dlg) return;
  const r = dlg.getBoundingClientRect();
  // A tap outside closes only dialogs with nothing typed in them.
  if ((e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) && !$('input:not([type=search])', dlg)) dlg.close();
});

const toastEl = $('#toast');
let timer;
export function toast(msg, undo) {
  clearTimeout(timer);
  toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  // As a popover it also shows above an open dialog.
  const hide = () => { if (toastEl.hidePopover) { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } else toastEl.hidden = true; };
  if (toastEl.showPopover) { hide(); toastEl.showPopover(); } else toastEl.hidden = false;
  if (undo) $('button', toastEl).onclick = () => { hide(); undo(); };
  timer = setTimeout(hide, undo ? 7000 : 4000);
}
