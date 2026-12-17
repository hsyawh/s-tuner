import { settings as s, onChange, setSetting, resetSettings, buildMenu, ACCENTS } from './settings.js';
import { freqToMidi, midiToFreq, noteName, octave, formatCents, formatNumber, TUNINGS } from './music.js';
import { AudioInput } from './audio.js';
import { Tuner } from './tuner.js';
import { Roll } from './roll.js';

const $ = (id) => document.getElementById(id);
const audio = new AudioInput();
const systemLight = matchMedia('(prefers-color-scheme: light)');
let mode = 'tuner', paused = false, frame = 0, last = 0, wakeLock = null;

applyTheme();
const tuner = new Tuner();
const roll = new Roll($('roll'), requestDraw);
const menu = buildMenu($('settings'));

function applyTheme() {
  const light = s.theme === 'light' || (s.theme === 'auto' && systemLight.matches);
  const root = document.documentElement;
  root.dataset.theme = light ? 'light' : 'dark';
  root.style.setProperty('--accent', ACCENTS[s.accent][light ? 1 : 0]);
  document.querySelector('meta[name=theme-color]').content = light ? '#e6ece8' : '#14201d';
}

function applySettings(key) {
  applyTheme();
  if (key === 'tuning' || key === 'customTuning' || key === null) { tuner.locked = null; tuner.reset(); }
  tuner.apply();
  roll.colors();
  menu.sync();
  $('quickTuning').value = s.tuning;
  $('vHz').hidden = !s.showHz;
  if ((key === 'device' || key === null) && audio.kind === 'mic') start('mic');
  requestDraw();
}

/* Ciclo di disegno: continuo durante l'ascolto, altrimenti solo quando serve. */
function requestDraw() { frame ||= requestAnimationFrame(tick); }
function tick(ts) {
  frame = 0;
  const dt = last ? (ts - last) / 1000 : 0.016;
  const listening = audio.kind && !(paused && mode === 'voice');
  if (listening) {
    const midi = freqToMidi(audio.read(s), s.a4);
    if (mode === 'tuner') tuner.push(midi, Math.min(dt, 0.1));
    else roll.push(midi, dt);
  }
  let moving = false;
  if (mode === 'tuner') moving = tuner.paint(Math.min(dt, 0.1));
  else { roll.draw(); paintVoice(); }
  if (listening || moving) { last = ts; requestDraw(); } else last = 0;
}

function paintVoice() {
  const p = roll.live ? { m: roll.voiced, q: roll.quant } : roll.inspected();
  const has = p && Number.isFinite(p.m);
  const cents = has ? (p.m - p.q) * 100 : 0;
  $('vNote').textContent = has ? noteName(p.q, s) : '–';
  $('vOct').textContent = has ? octave(p.q) : '';
  $('vCents').textContent = has ? formatCents(cents, Number(s.decimals)) : '–';
  $('vCents').className = !has ? '' : Math.abs(cents) <= 12 ? 'good' : Math.abs(cents) <= 30 ? 'near' : 'far';
  $('vHz').textContent = has && s.showHz ? formatNumber(midiToFreq(p.m, s.a4), 1) + ' Hz' : '';
}

function setMode(m) {
  mode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('tuner').hidden = m !== 'tuner';
  $('voice').hidden = m !== 'voice';
  audio.setMode(m);
  tuner.reset();
  last = 0;
  roll.recent = []; roll.voiced = roll.quant = NaN;
  setPaused(m === 'tuner' ? true : !audio.kind);
  updateControls();
  requestDraw();
}

// In pausa (o a microfono spento) la griglia si può sfogliare all'indietro.
function setPaused(on) {
  if (!on && paused) { roll.recent = []; roll.points.push({ t: roll.now, m: NaN, q: NaN }); last = 0; }
  paused = on;
  roll.setLive(!on);
  $('pause').textContent = on && audio.kind ? 'Riprendi' : 'Pausa';
  requestDraw();
}

function updateControls(error) {
  const k = audio.kind;
  $('start').textContent = k === 'mic' ? 'Spegni il microfono' : 'Attiva il microfono';
  $('demo').textContent = k === 'demo' ? 'Ferma la demo' : 'Prova la demo';
  $('pause').disabled = !k;
  $('pause').textContent = paused && k ? 'Riprendi' : 'Pausa';
  $('follow').setAttribute('aria-pressed', roll.follow);
  $('status').className = error ? 'error' : '';
  $('status').textContent = error ||
    (k === 'demo' ? 'Demo: il segnale è sintetico, il microfono è spento.'
      : k === 'mic' ? (mode === 'voice' ? 'In ascolto. Metti in pausa per sfogliare il tracciato.' : 'In ascolto.')
      : 'L’audio resta sul tuo dispositivo e non viene registrato.');
}

let starting = false;
async function start(kind) {
  if (starting) return;
  starting = true;
  let error;
  try {
    if (kind === 'mic') { $('status').textContent = 'Consenti l’uso del microfono…'; await audio.startMic(s.device); listDevices(); }
    else await audio.startDemo();
    tuner.reset();
    last = 0;
    if (mode === 'voice') setPaused(false);
    navigator.wakeLock?.request('screen').then((l) => { wakeLock?.release(); wakeLock = l; if (!audio.kind) l.release(); }, () => {});
  } catch (e) { error = e.message; }
  starting = false;
  updateControls(error);
  requestDraw();
}
function stop() {
  audio.stop();
  wakeLock?.release(); wakeLock = null;
  tuner.reset();
  if (mode === 'voice') setPaused(true);
  updateControls();
  requestDraw();
}

async function listDevices() {
  try {
    const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default');
    menu.setDevices([['', 'Predefinito'], ...mics.map((d, i) => [d.deviceId, d.label || `Microfono ${i + 1}`])]);
  } catch { /* elenco non disponibile */ }
}

$('quickTuning').append(...Object.entries(TUNINGS).map(([k, v]) => new Option(v[0], k)));
$('quickTuning').onchange = (e) => setSetting('tuning', e.target.value);
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
$('start').onclick = () => (audio.kind === 'mic' ? stop() : start('mic'));
$('demo').onclick = () => (audio.kind === 'demo' ? stop() : start('demo'));
$('playNote').onclick = () => audio.playTone(midiToFreq(tuner.reference(), s.a4));
$('pause').onclick = () => { setPaused(!paused); updateControls(); };
$('clear').onclick = () => { roll.clear(); requestDraw(); };
$('follow').onclick = () => { roll.setFollow(!roll.follow); requestDraw(); };
roll.onfollow = () => updateControls();
roll.onkey = (m) => audio.playTone(midiToFreq(m, s.a4), 1.2);
tuner.onchange = requestDraw;
audio.onended = () => { stop(); updateControls('Il microfono è stato scollegato.'); };
$('openMenu').onclick = () => $('menu').showModal();
$('closeMenu').onclick = () => $('menu').close();
$('menu').onclick = (e) => { if (e.target === $('menu') && e.clientX < $('menu').getBoundingClientRect().left) $('menu').close(); };
$('reset').onclick = () => resetSettings();
systemLight.addEventListener('change', () => applySettings('theme'));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && audio.kind) { audio.context().catch(() => {}); navigator.wakeLock?.request('screen').then((l) => { wakeLock = l; }, () => {}); }
});

onChange(applySettings);
applySettings();
setMode('tuner');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
