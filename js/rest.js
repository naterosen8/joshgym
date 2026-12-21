// Rest timer: counts down to a clock time, so it stays right if the phone sleeps.
import { $ } from './ui.js';
const el = $('#rest');
let end = 0, total = 0, audio = null;

/** Browsers only allow sound that was set up during a tap. */
export function prime() { try { audio ||= new AudioContext(); audio.resume(); } catch { /* no sound */ } }
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  for (const t of [0, 0.25]) {
    const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + t;
    o.frequency.value = 880; o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    o.start(at); o.stop(at + 0.2);
  }
}
export function startRest(sec) { if (!sec) return; total = sec; end = Date.now() + sec * 1000; el.hidden = false; tickRest(); }
export function stopRest() { end = 0; el.hidden = true; }
export function tickRest() {
  if (!end) return;
  const left = Math.ceil((end - Date.now()) / 1000);
  if (left <= 0) { const late = left < -5; stopRest(); if (!late) beep(); return; }
  $('b', el).textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('i', el).style.width = `${Math.min(100, (left / total) * 100)}%`;
}
el.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rest === 'more') { end += 30000; total += 30; tickRest(); } else stopRest();
});
