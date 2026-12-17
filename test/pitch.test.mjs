import test from 'node:test';
import assert from 'node:assert/strict';
import { PitchDetector } from '../js/pitch.js';
import { freqToMidi, midiToFreq, parseNote, parseTuning, formatCents } from '../js/music.js';

// amps: ampiezza di ogni armonica; noise: rumore bianco
function tone(f, size, sr, amps, noise = 0, phase = 0.7) {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Float32Array.from({ length: size }, (_, i) =>
    0.2 * amps.reduce((s, a, h) => s + a * Math.sin((2 * Math.PI * f * (h + 1) * i) / sr + phase * h), 0) + noise * rnd());
}
const RICH = [1, 0.7, 0.5, 0.35, 0.2, 0.1];
const WEAK = [0.15, 1, 0.8, 0.5, 0.3]; // fondamentale debole, come dal microfono del telefono

function worst(size, sr, lo, hi, amps, noise, opt) {
  const d = new PitchDetector(size, sr);
  let w = 0, at = 0;
  for (let m = lo; m <= hi; m += 0.37) {
    const f = midiToFreq(m);
    const r = d.detect(tone(f, size, sr, amps, noise), opt);
    const e = Math.abs(100 * (freqToMidi(r.freq) - m));
    if (!(e <= w)) { w = e; at = m; }
  }
  return { w, at };
}

for (const sr of [44100, 48000]) {
  for (const [label, amps] of [['ricco', RICH], ['fondamentale debole', WEAK], ['sinusoide', [1]]]) {
    test(`accordatore ${sr} Hz, timbro ${label}: errore sotto 1 centesimo`, (t) => {
      const { w, at } = worst(4096, sr, 28, 76, amps, 0, { fmin: 28, fmax: 1500 });
      t.diagnostic(`errore massimo ${w.toFixed(3)} cent (MIDI ${at.toFixed(1)})`);
      assert.ok(w < 1);
    });
    test(`voce ${sr} Hz, timbro ${label}: errore sotto 2 centesimi`, (t) => {
      const { w, at } = worst(2048, sr, 40, 86, amps, 0, { fmin: 60, fmax: 2000 });
      t.diagnostic(`errore massimo ${w.toFixed(3)} cent (MIDI ${at.toFixed(1)})`);
      assert.ok(w < 2);
    });
  }
}
test('con rumore di fondo resta sotto 3 centesimi', (t) => {
  const { w } = worst(4096, 48000, 40, 76, RICH, 0.02, { fmin: 28, fmax: 1500 });
  t.diagnostic(`errore massimo ${w.toFixed(3)} cent`);
  assert.ok(w < 3);
});
test('silenzio e rumore non danno una nota', () => {
  const d = new PitchDetector(4096, 48000);
  assert.ok(Number.isNaN(d.detect(new Float32Array(4096)).freq));
  assert.ok(Number.isNaN(d.detect(tone(1, 4096, 48000, [0], 0.3)).freq));
});
test('lettura dei nomi e formato dei centesimi', () => {
  assert.equal(parseNote('E2'), 40);
  assert.equal(parseNote('mi2'), 40);
  assert.equal(parseNote('Fa#3'), 54);
  assert.equal(parseNote('Bb1'), 34);
  assert.equal(parseNote('H2'), null);
  assert.deepEqual(parseTuning('D2 A2, Re3'), [38, 45, 50]);
  assert.equal(parseTuning('E2 pippo'), null);
  assert.equal(formatCents(-3.14, 1), '−3,1');
  assert.equal(formatCents(-0.04, 1), '0,0');
});
