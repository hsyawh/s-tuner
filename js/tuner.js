import { noteName, octave, midiToFreq, formatCents, formatNumber, TUNINGS, parseTuning } from './music.js';
import { settings as s } from './settings.js';
import { Particles } from './particles.js';

const $ = (id) => document.getElementById(id);
const CX = 320, CY = 330, R = 250, DEG = 0.9; // gradi per centesimo
const LEDS = 41;
const RESPONSE = { fast: 0.03, mid: 0.11, slow: 0.35 };

export const tuningNotes = () => (s.tuning === 'custom' ? parseTuning(s.customTuning) : TUNINGS[s.tuning][1]) || [];

export class Tuner {
  constructor() {
    this.locked = null;
    this.raw = [];
    this.value = NaN;
    this.needle = 0;
    this.particles = new Particles($('particleGauge'));
    this.leds = Array.from({ length: LEDS }, (_, i) => {
      const n = document.createElement('i');
      if (i === LEDS >> 1) n.className = 'mid';
      $('ledGauge').append(n);
      return n;
    });
    this.apply();
  }

  apply() {
    const at = (c, r) => {
      const a = (c * DEG * Math.PI) / 180;
      return `${(CX + r * Math.sin(a)).toFixed(1)} ${(CY - r * Math.cos(a)).toFixed(1)}`;
    };
    const arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 0 1 ${at(b, r)}`;
    let svg = `<path class="zone" d="${arc(-s.tolerance, s.tolerance, R + 6)}"/><path class="arc" d="${arc(-50, 50, R)}"/>`;
    for (let c = -50; c <= 50; c += 2) {
      const big = c % 10 === 0;
      svg += `<path class="tick" stroke-width="${big ? 3 : 1.3}" d="M${at(c, R)}L${at(c, R - (big ? 20 : 10))}"/>`;
      if (big) svg += `<text transform="translate(${at(c, R + 22)})">${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)}</text>`;
    }
    svg += `<g id="needle"><line x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - R + 8}"/></g><circle class="hub" cx="${CX}" cy="${CY}" r="46"/>`;
    $('needleGauge').innerHTML = svg;
    this.needleEl = $('needle');
    $('dial').dataset.gauge = s.gauge;

    const notes = tuningNotes();
    if (this.locked !== null && this.locked >= notes.length) this.locked = null;
    this.buttons = notes.map((m, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      const num = document.createElement('small');
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = 'corda ';
      num.append(word, String(notes.length - i));
      b.append(noteName(m, s) + octave(m), num);
      b.onclick = () => { this.locked = this.locked === i ? null : i; this.reset(); this.paint(); this.onchange?.(); };
      return b;
    });
    $('strings').replaceChildren(...this.buttons);
    $('strings').style.setProperty('--cols', notes.length > 8 ? Math.ceil(notes.length / 2) : notes.length || 1);
    $('strings').hidden = !notes.length;
    this.paint();
  }

  reset() { this.raw = []; this.value = NaN; this.silent = 0; }

  // midi: altezza letta adesso (NaN se c'è silenzio)
  push(midi, dt) {
    if (!Number.isFinite(midi)) {
      this.silent += dt;
      if (this.silent > 0.15) this.raw = [];
      if (this.silent > 2.5) this.value = NaN; // l'ultima lettura resta visibile per un attimo
      return;
    }
    if (this.silent > 0.15) this.fresh = true; // nuovo attacco
    this.silent = 0;
    this.raw.push(midi);
    if (this.raw.length > 5) this.raw.shift();
    if (this.raw.length < 3) return;
    const med = [...this.raw].sort((a, b) => a - b)[this.raw.length >> 1];
    if (!(Math.abs(med - this.value) < 0.6)) this.value = med;
    else this.value += (med - this.value) * (1 - Math.exp(-dt / RESPONSE[s.response]));
  }

  target() {
    const notes = tuningNotes();
    if (this.locked !== null) return { midi: notes[this.locked], index: this.locked };
    if (!Number.isFinite(this.value)) return null;
    if (notes.length) {
      let index = 0;
      notes.forEach((m, i) => { if (Math.abs(m - this.value) < Math.abs(notes[index] - this.value)) index = i; });
      return { midi: notes[index], index };
    }
    // Isteresi: vicino al confine tra due semitoni la nota non sfarfalla.
    if (!(Math.abs(this.value - this.chroma) < 0.55)) this.chroma = Math.round(this.value);
    return { midi: this.chroma, index: -1 };
  }

  // Nota da suonare come riferimento
  reference() { return this.target()?.midi ?? tuningNotes()[0] ?? 69; }

  // Aggiorna lo schermo; dt in secondi. Restituisce true finché la lancetta si muove.
  paint(dt = 0, level = 0) {
    const t = this.target();
    const has = t && Number.isFinite(this.value);
    const cents = has ? (this.value - t.midi) * 100 : 0;
    const idle = !has || this.silent > 0.3;
    $('tuner').classList.toggle('idle', idle);
    $('tNote').textContent = t ? noteName(t.midi, s) : '–';
    $('tOct').textContent = t ? octave(t.midi) : '';
    $('tCents').textContent = has ? formatCents(cents, Number(s.decimals)) : '–';
    const good = has && Math.abs(cents) <= s.tolerance;
    const cls = !has ? '' : good ? 'good' : Math.abs(cents) <= 20 ? 'near' : 'far';
    $('tCents').className = cls;
    $('tHint').className = 'hint ' + cls;
    const hint = has ? (good ? 'Intonata' : cents < 0 ? 'Troppo bassa: tendi la corda' : 'Troppo alta: allenta la corda')
      : this.locked !== null ? 'Corda bloccata: toccala di nuovo per sbloccarla' : 'Suona una corda alla volta';
    if ($('tHint').textContent !== hint) $('tHint').textContent = hint;
    $('tHz').textContent = !s.showHz || !t ? '' :
      (has ? `${formatNumber(midiToFreq(this.value, s.a4), 2)} Hz, ` : '') + `obiettivo ${formatNumber(midiToFreq(t.midi, s.a4), 2)} Hz`;
    this.buttons.forEach((b, i) => {
      b.setAttribute('aria-pressed', i === this.locked);
      b.classList.toggle('near-string', !!t && t.index === i);
    });

    const goal = has ? Math.max(-53, Math.min(53, cents)) : -53;
    this.needle += (goal - this.needle) * (dt ? 1 - Math.exp(-dt / 0.06) : 1);
    this.needleEl.setAttribute('transform', `rotate(${(this.needle * DEG).toFixed(2)} ${CX} ${CY})`);
    if (s.gauge === 'led') {
      const on = Math.round(Math.max(-50, Math.min(50, cents)) / 2.5) + (LEDS >> 1);
      this.leds.forEach((n, i) => {
        const mid = LEDS >> 1;
        n.classList.toggle('on', !idle && (i === on || (i > mid && i < on) || (i < mid && i > on)));
        n.classList.toggle('good', good);
      });
    }
    let alive = false;
    if (s.gauge === 'particles') {
      if (has && (this.fresh || t.midi !== this.lastMidi)) { this.particles.newHue(); this.fresh = false; this.lastMidi = t.midi; }
      alive = this.particles.draw(has ? cents : NaN, level, s.tolerance, dt);
    }
    return alive || Math.abs(goal - this.needle) > 0.05;
  }
}
