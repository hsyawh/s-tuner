// Ogni skin nasce da pochi colori; gli altri si ricavano, correggendo quelli poco leggibili.
export const SKINS = {
  tolex:    { name: 'Tolex', bg: '#14201d', panel: '#1c2b27', text: '#e9f0e8', accent: '#f2b134', dial: '#f6e9bd', needle: '#c2321d' },
  valvole:  { name: 'Valvole', bg: '#20130f', panel: '#2f1d17', text: '#f6e7dc', accent: '#ff8f45', dial: '#ffcb85', needle: '#7c1508' },
  palco:    { name: 'Palco', bg: '#11152a', panel: '#1b213d', text: '#e8ebfa', accent: '#8fb4ff', dial: '#222a4e', needle: '#ff6b84' },
  vinile:   { name: 'Vinile', bg: '#171717', panel: '#242424', text: '#f1f1f1', accent: '#ff6f5e', dial: '#dfdfdf', needle: '#171717' },
  sunburst: { name: 'Sunburst', bg: '#3b1509', panel: '#51200f', text: '#ffeeda', accent: '#ffb938', dial: '#f5bd55', needle: '#5a1206' },
  avorio:   { name: 'Avorio', bg: '#e6ece8', panel: '#f8faf8', text: '#17231f', accent: '#9c5800', dial: '#f6e9bd', needle: '#c2321d' },
  surf:     { name: 'Surf', bg: '#c8e6dd', panel: '#e6f5f0', text: '#10302b', accent: '#a8322a', dial: '#fffaf0', needle: '#a8322a' },
};

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const y = rgb(b); return hex(rgb(a).map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pole = (bg) => (contrast('#ffffff', bg) >= contrast('#000000', bg) ? '#ffffff' : '#000000');
// Sposta un colore verso il bianco o il nero finché si legge su tutti gli sfondi dati.
function readable(color, min, ...bgs) {
  const to = pole(bgs[0]);
  for (let t = 0; t < 1; t += 0.05) {
    const c = mix(color, to, t);
    if (bgs.every((b) => contrast(c, b) >= min)) return c;
  }
  return to;
}

export const isLight = (skin) => pole(skin.bg) === '#000000';

export function customSkin(s) {
  const to = pole(s.skinBg);
  // Il pannello si allontana dal testo, così il contrasto può solo crescere.
  const panel = mix(s.skinBg, to === '#ffffff' ? '#000000' : '#ffffff', 0.3);
  return { name: 'Personale', bg: s.skinBg, panel, text: mix(to, s.skinBg, 0.04), accent: s.skinAccent, dial: s.skinDial, needle: s.skinNeedle };
}

export function skinVars({ bg, panel, text, accent, dial, needle }, accentOverride) {
  const light = isLight({ bg });
  const a = readable(accentOverride || accent, 4.5, bg, panel);
  const row = light ? mix(bg, '#ffffff', 0.6) : mix(bg, '#ffffff', 0.05);
  return {
    bg, panel, accent: a,
    text: readable(text, 4.5, bg, panel),
    soft: readable(mix(text, bg, 0.35), 4.5, bg, panel),
    line: mix(bg, text, 0.2),
    'on-accent': pole(a),
    ok: readable(light ? '#157a48' : '#57cf8d', 4.5, bg, panel),
    warn: readable(light ? '#a85f00' : '#f2a03d', 4.5, bg, panel),
    bad: readable(light ? '#bd341d' : '#ff7a63', 4.5, bg, panel),
    row, 'row-black': mix(row, light ? text : '#000000', light ? 0.08 : 0.22),
    'row-scale': mix(row, a, 0.13), 'row-root': mix(row, a, 0.28),
    dial, 'dial-ink': mix(pole(dial), dial, 0.12),
    'dial-ok': readable('#2f8a57', 3, dial),
    needle: readable(needle, 3, dial),
    stage: light ? mix(text, '#000000', 0.35) : mix(bg, '#000000', 0.35),
  };
}
