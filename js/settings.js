import { TUNINGS, SCALES, noteName, parseTuning, formatNumber } from './music.js';
import { SKINS, customSkin } from './skins.js';

const KEY = 's-tuner.impostazioni'; // copia locale
const COOKIE = 's-tuner';
// Ogni colore ha una variante per il tema scuro e una per il chiaro.
export const ACCENTS = {
  ambra: ['#f2b134', '#9c5800'], verde: ['#5fd0b5', '#0b6f5a'], corallo: ['#ff8f76', '#b8391e'],
  azzurro: ['#86bcff', '#1f5fbf'], rosa: ['#e9a6db', '#94357f'],
};
const opts = (o) => Object.entries(o).map(([k, v]) => [k, v[0]]);

export const SCHEMA = [
  ['Aspetto', [
    { key: 'skin', label: 'Skin', def: 'tolex', type: 'skin', options: [...Object.entries(SKINS).map(([k, v]) => [k, v.name]), ['auto', 'Come il sistema'], ['custom', 'Personale']] },
    { key: 'skinBg', label: 'Sfondo', def: '#26203a', type: 'color', show: (s) => s.skin === 'custom' },
    { key: 'skinAccent', label: 'Colore principale', def: '#ffc857', type: 'color', show: (s) => s.skin === 'custom' && s.accent === 'skin' },
    { key: 'skinDial', label: 'Quadrante', def: '#f4e3ff', type: 'color', show: (s) => s.skin === 'custom' },
    { key: 'skinNeedle', label: 'Lancetta', def: '#b3235a', type: 'color', show: (s) => s.skin === 'custom' },
    { key: 'accent', label: 'Colore dei comandi', def: 'skin', type: 'swatch' },
    { key: 'notation', label: 'Nomi delle note', def: 'it', options: [['it', 'Do Re Mi'], ['en', 'C D E']] },
    { key: 'accidentals', label: 'Alterazioni', def: 'sharp', options: [['sharp', 'Diesis ♯'], ['flat', 'Bemolli ♭']] },
    { key: 'decimals', label: 'Decimali dei centesimi', def: '1', options: [['0', 'Nessuno'], ['1', 'Uno'], ['2', 'Due']] },
    { key: 'showHz', label: 'Mostra gli hertz', def: true },
  ]],
  ['Accordatore', [
    { key: 'gauge', label: 'Indicatore', def: 'needle', options: [['needle', 'Lancetta'], ['led', 'Barra a LED'], ['particles', 'Particelle'], ['none', 'Solo numeri']] },
    { key: 'tuning', label: 'Accordatura', def: 'standard', options: opts(TUNINGS) },
    { key: 'customTuning', label: 'Accordatura personale', def: 'E2 A2 D3 G3 B3 E4', type: 'text',
      help: 'Dalla corda più grave, per esempio D2 A2 D3 oppure Re2 La2 Re3.', show: (s) => s.tuning === 'custom' },
    { key: 'tolerance', label: 'Intonata entro', def: 3, min: 1, max: 10, step: 1, unit: ' cent' },
    { key: 'response', label: 'Risposta', def: 'mid', options: [['fast', 'Veloce'], ['mid', 'Media'], ['slow', 'Lenta e stabile']] },
  ]],
  ['Voce', [
    { key: 'range', label: 'Semitoni visibili', def: 20, min: 8, max: 48, step: 1 },
    { key: 'seconds', label: 'Secondi visibili', def: innerWidth < 640 ? 5 : 10, min: 3, max: 40, step: 1, unit: ' s' },
    { key: 'colorBy', label: 'Colore del tracciato', def: 'tuning', options: [['tuning', 'Secondo l’intonazione'], ['accent', 'Colore scelto']] },
    { key: 'lineWidth', label: 'Spessore', def: 3, min: 1, max: 8, step: 1, unit: ' px' },
    { key: 'blocks', label: 'Blocchi delle note', def: true },
    { key: 'centLines', label: 'Linee a ±25 centesimi', def: false },
    { key: 'timeGrid', label: 'Griglia del tempo', def: 'sec', options: [['sec', 'Secondi'], ['beat', 'Battute']] },
    { key: 'bpm', label: 'Tempo', def: 90, min: 40, max: 220, step: 1, unit: ' bpm', show: (s) => s.timeGrid === 'beat' },
    { key: 'meter', label: 'Movimenti per battuta', def: 4, min: 2, max: 7, step: 1, show: (s) => s.timeGrid === 'beat' },
    { key: 'scale', label: 'Scala evidenziata', def: 'none', options: opts(SCALES) },
    { key: 'root', label: 'Tonica', def: '0', options: (s) => Array.from({ length: 12 }, (_, i) => [String(i), noteName(i, s)]), show: (s) => s.scale !== 'none' },
  ]],
  ['Audio', [
    { key: 'a4', label: 'La4 di riferimento', def: 440, min: 400, max: 480, step: 0.1, unit: ' Hz', type: 'number' },
    { key: 'gate', label: 'Soglia del silenzio', def: -55, min: -75, max: -25, step: 1, unit: ' dB', help: 'Alzala se il rumore della stanza viene letto come una nota.' },
    { key: 'device', label: 'Microfono', def: '', type: 'device' },
  ]],
];
const FIELDS = SCHEMA.flatMap(([, f]) => f);
const DEFAULTS = Object.fromEntries(FIELDS.map((f) => [f.key, f.def]));

function valid(f, v) {
  if (typeof v !== typeof f.def) return false;
  if (f.min !== undefined) return Number.isFinite(v) && v >= f.min && v <= f.max;
  if (f.type === 'swatch') return v === 'skin' || v in ACCENTS;
  if (f.type === 'color') return /^#[0-9a-f]{6}$/i.test(v);
  if (f.type === 'text') return !!parseTuning(v);
  if (Array.isArray(f.options)) return f.options.some(([k]) => k === v);
  return true;
}

export const settings = { ...DEFAULTS };
const systemLight = matchMedia('(prefers-color-scheme: light)');
export const skinFor = (id) => (id === 'custom' ? customSkin(settings) : SKINS[id === 'auto' ? (systemLight.matches ? 'avorio' : 'tolex') : id]);
export const currentSkin = () => skinFor(settings.skin);

function load() {
  try {
    const local = JSON.parse(localStorage.getItem(KEY)) || {};
    const raw = document.cookie.split('; ').find((c) => c.startsWith(COOKIE + '='));
    const saved = raw ? { device: local.device, ...JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1))) } : local;
    // Impostazioni delle versioni precedenti
    if (saved.theme) {
      saved.skin ??= { light: 'avorio', auto: 'auto' }[saved.theme] || 'tolex';
      if (saved.accent === 'ambra') saved.accent = 'skin';
    }
    if (saved.gauge === 'strobe') saved.gauge = 'particles';
    return saved;
  } catch { return {}; /* memoria assente o illeggibile: restano i valori iniziali */ }
}
const saved = load();
for (const f of FIELDS) if (valid(f, saved[f.key])) settings[f.key] = saved[f.key];
save(); // rinnova la scadenza del cookie a ogni visita

function save() {
  const { device, ...rest } = settings; // l'identificativo del microfono resta solo sul dispositivo
  const path = location.pathname.replace(/[^/]*$/, '');
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  try { document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(rest))}; Path=${path}; Max-Age=31536000; SameSite=Lax${secure}`; } catch { /* cookie bloccati */ }
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* navigazione privata */ }
}

const listeners = [];
export const onChange = (fn) => listeners.push(fn);
export function setSetting(key, value) {
  settings[key] = value;
  commit(key);
}
export function resetSettings() {
  Object.assign(settings, DEFAULTS);
  commit(null);
}
function commit(key) {
  save();
  listeners.forEach((fn) => fn(key));
}

// Costruisce il menu dallo schema; la funzione restituita lo riallinea ai valori correnti.
export function buildMenu(form) {
  const sync = [];
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const setDevices = { fn: () => {} };
  form.onsubmit = (e) => e.preventDefault();
  for (const [title, fields] of SCHEMA) {
    const set = el('fieldset', {}, el('legend', { textContent: title }));
    for (const f of fields) {
      const id = 'set-' + f.key;
      const text = el('label', { htmlFor: id, textContent: f.label });
      const box = el('div', { className: 'field' }, text);
      const help = f.help && el('p', { className: 'help', id: id + '-help', textContent: f.help });
      let input;
      if (f.type === 'swatch') {
        input = el('div', { className: 'swatches', id, role: 'group', ariaLabel: f.label });
        for (const name of ['skin', ...Object.keys(ACCENTS)]) {
          const title = name === 'skin' ? 'della skin' : name;
          const b = el('button', { type: 'button', ariaLabel: title, title, onclick: () => setSetting(f.key, name) });
          input.append(b);
          sync.push(() => {
            b.setAttribute('aria-pressed', settings.accent === name);
            b.style.background = name === 'skin' ? currentSkin().accent : ACCENTS[name][document.documentElement.dataset.theme === 'light' ? 1 : 0];
          });
        }
      } else if (f.type === 'skin') {
        box.classList.add('wide');
        input = el('div', { className: 'skins', id, role: 'group', ariaLabel: f.label });
        for (const [k, name] of f.options) {
          const art = el('span'), b = el('button', { type: 'button', onclick: () => setSetting(f.key, k) }, art, name);
          input.append(b);
          sync.push(() => {
            const c = skinFor(k);
            b.setAttribute('aria-pressed', settings.skin === k);
            art.innerHTML = `<svg viewBox="0 0 90 52" aria-hidden="true"><rect width="90" height="52" fill="${c.bg}"/><rect x="9" y="7" width="72" height="27" rx="4" fill="${c.dial}"/><path d="M45 34 57 12" stroke="${c.needle}" stroke-width="2.5"/><rect x="9" y="40" width="30" height="6" rx="3" fill="${c.accent}"/><rect x="44" y="40" width="37" height="6" rx="3" fill="${c.panel}"/></svg>`;
          });
        }
      } else if (f.type === 'color') {
        input = el('input', { id, type: 'color', oninput: () => setSetting(f.key, input.value) });
        sync.push(() => { input.value = settings[f.key]; });
      } else if (f.options || f.type === 'device') {
        input = el('select', { id, onchange: () => setSetting(f.key, input.value) });
        const fill = (list) => {
          input.replaceChildren(...list.map(([v, t]) => el('option', { value: v, textContent: t })));
          input.value = settings[f.key];
          if (input.selectedIndex < 0) input.selectedIndex = 0;
        };
        if (f.type === 'device') { setDevices.fn = fill; fill([['', 'Predefinito']]); sync.push(() => { input.value = settings.device; if (input.selectedIndex < 0) input.selectedIndex = 0; }); }
        else sync.push(() => fill(typeof f.options === 'function' ? f.options(settings) : f.options));
      } else if (typeof f.def === 'boolean') {
        input = el('input', { id, type: 'checkbox', onchange: () => setSetting(f.key, input.checked) });
        sync.push(() => { input.checked = settings[f.key]; });
      } else if (f.type === 'text') {
        input = el('input', { id, type: 'text', autocomplete: 'off', spellcheck: false });
        input.oninput = () => {
          const ok = !!parseTuning(input.value);
          help.textContent = ok ? f.help : 'Nota non riconosciuta. Scrivi nome e ottava, per esempio E2 o Mi2.';
          help.classList.toggle('error', !ok);
          input.setAttribute('aria-invalid', !ok);
          if (ok) setSetting(f.key, input.value);
        };
        sync.push(() => { if (document.activeElement !== input) input.value = settings[f.key]; });
      } else {
        const range = f.type !== 'number';
        input = el('input', { id, type: range ? 'range' : 'number', min: f.min, max: f.max, step: f.step });
        const out = el('output', { htmlFor: id });
        text.append(' ', out);
        const commitValue = () => {
          const v = input.valueAsNumber;
          if (valid(f, v)) setSetting(f.key, v);
          else if (!range) input.value = settings[f.key];
        };
        if (range) input.oninput = commitValue; else input.onchange = commitValue;
        sync.push(() => {
          input.value = settings[f.key];
          out.textContent = range ? formatNumber(settings[f.key], 0).replace('-', '−') + (f.unit || '') : '(Hz)';
        });
      }
      box.append(input);
      if (help) { box.append(help); input.setAttribute('aria-describedby', help.id); }
      if (f.show) sync.push(() => { box.hidden = !f.show(settings); });
      set.append(box);
    }
    form.append(set);
  }
  return { sync: () => sync.forEach((fn) => fn()), setDevices: (list) => setDevices.fn(list) };
}
