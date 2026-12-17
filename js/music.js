const IT = { sharp: ['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'],
             flat:  ['Do','Re♭','Re','Mi♭','Mi','Fa','Sol♭','Sol','La♭','La','Si♭','Si'] };
const EN = { sharp: ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'],
             flat:  ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'] };
const BASE = { do:0, re:2, mi:4, fa:5, sol:7, la:9, si:11, c:0, d:2, e:4, f:5, g:7, a:9, b:11 };

export const freqToMidi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
export const midiToFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
export const pitchClass = (m) => ((m % 12) + 12) % 12;
export const isBlack = (m) => [1, 3, 6, 8, 10].includes(pitchClass(m));
export const octave = (m) => Math.floor(m / 12) - 1;
export const noteName = (m, s) => (s.notation === 'it' ? IT : EN)[s.accidentals][pitchClass(m)];

export function formatNumber(v, decimals) {
  return v.toFixed(decimals).replace('.', ',');
}
export function formatCents(c, decimals) {
  const abs = formatNumber(Math.abs(c), decimals);
  if (!/[1-9]/.test(abs)) return abs;
  return (c < 0 ? '−' : '+') + abs;
}

export function parseNote(text) {
  const m = /^(do|re|mi|fa|sol|la|si|[a-g])([#♯b♭]?)(\d)$/i.exec(text.trim());
  if (!m) return null;
  const alt = m[2] === '' ? 0 : '#♯'.includes(m[2]) ? 1 : -1;
  return 12 * (Number(m[3]) + 1) + BASE[m[1].toLowerCase()] + alt;
}
// Elenco di note separate da spazi o virgole; null se una non è valida.
export function parseTuning(text) {
  const notes = text.split(/[\s,]+/).filter(Boolean).map(parseNote);
  return notes.length && notes.length <= 12 && !notes.includes(null) ? notes : null;
}

export const TUNINGS = {
  standard: ['Chitarra standard', [40, 45, 50, 55, 59, 64]],
  dropd:    ['Chitarra drop D', [38, 45, 50, 55, 59, 64]],
  half:     ['Chitarra mezzo tono sotto', [39, 44, 49, 54, 58, 63]],
  whole:    ['Chitarra un tono sotto', [38, 43, 48, 53, 57, 62]],
  dadgad:   ['Chitarra DADGAD', [38, 45, 50, 55, 57, 62]],
  openg:    ['Chitarra open G', [38, 43, 50, 55, 59, 62]],
  opend:    ['Chitarra open D', [38, 45, 50, 54, 57, 62]],
  seven:    ['Chitarra 7 corde', [35, 40, 45, 50, 55, 59, 64]],
  bass:     ['Basso 4 corde', [28, 33, 38, 43]],
  bass5:    ['Basso 5 corde', [23, 28, 33, 38, 43]],
  ukulele:  ['Ukulele', [67, 60, 64, 69]],
  chromatic:['Cromatico (tutte le note)', []],
  custom:   ['Personalizzata', null],
};

export const SCALES = {
  none: ['Nessuna', null],
  major: ['Maggiore', [0, 2, 4, 5, 7, 9, 11]],
  minor: ['Minore naturale', [0, 2, 3, 5, 7, 8, 10]],
  harmonic: ['Minore armonica', [0, 2, 3, 5, 7, 8, 11]],
  pentaMaj: ['Pentatonica maggiore', [0, 2, 4, 7, 9]],
  pentaMin: ['Pentatonica minore', [0, 3, 5, 7, 10]],
  blues: ['Blues', [0, 3, 5, 6, 7, 10]],
  dorian: ['Dorica', [0, 2, 3, 5, 7, 9, 10]],
};
