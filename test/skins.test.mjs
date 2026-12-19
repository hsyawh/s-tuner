import test from 'node:test';
import assert from 'node:assert/strict';
import { SKINS, skinVars, customSkin, contrast } from '../js/skins.js';
import { offsetFor, spreadFor } from '../js/particles.js';

function check(name, v) {
  for (const k of ['text', 'soft', 'accent', 'ok', 'warn', 'bad']) for (const bg of ['bg', 'panel'])
    assert.ok(contrast(v[k], v[bg]) >= 4.5, `${name}: ${k} su ${bg} ${contrast(v[k], v[bg]).toFixed(2)}`);
  assert.ok(contrast(v['on-accent'], v.accent) >= 4.5, name + ' on-accent');
  assert.ok(contrast(v.needle, v.dial) >= 3, name + ' lancetta');
  assert.ok(contrast(v['dial-ink'], v.dial) >= 3, name + ' quadrante');
}
test('tutte le skin sono leggibili', () => {
  for (const [k, s] of Object.entries(SKINS)) check(k, skinVars(s));
});
test('anche una skin personale con colori difficili resta leggibile', () => {
  const c = ['#000000', '#ffffff', '#777777', '#ff0000', '#00ff00', '#0000ff', '#808000'];
  for (const a of c) for (const b of c) check(a + b, skinVars(customSkin({ skinBg: a, skinAccent: b, skinDial: b, skinNeedle: b })));
});
test('particelle: calante a sinistra, crescente a destra, stretta al centro', () => {
  assert.equal(offsetFor(0), 0.5);
  assert.ok(offsetFor(-10) < 0.4 && offsetFor(10) > 0.6);
  assert.ok(offsetFor(300) < 0.95);
  assert.ok(spreadFor(0, 3) < spreadFor(30, 3) / 2);
});
