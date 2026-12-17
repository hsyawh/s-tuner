import { PitchDetector } from './pitch.js';
import { midiToFreq } from './music.js';

const MESSAGES = {
  NotAllowedError: 'Il microfono è bloccato. Consentilo nelle impostazioni del sito, poi riprova.',
  NotFoundError: 'Nessun microfono trovato. Collegane uno e riprova.',
  NotReadableError: 'Il microfono è occupato da un’altra app. Chiudila e riprova.',
  OverconstrainedError: 'Il microfono scelto non è collegato. Selezionane un altro nel menu.',
};

export class AudioInput {
  constructor() { this.ctx = null; this.kind = null; this.toneUntil = 0; this.onended = null; }

  async context() {
    this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    return this.ctx;
  }

  // Finestra lunga per le corde gravi, corta per seguire la voce.
  setMode(mode) {
    this.mode = mode;
    if (!this.analyser) return;
    const size = 2 ** Math.round(Math.log2(this.ctx.sampleRate * (mode === 'tuner' ? 0.085 : 0.043)));
    this.analyser.fftSize = size;
    this.buf = new Float32Array(size);
    this.detector = new PitchDetector(size, this.ctx.sampleRate);
  }

  async startMic(deviceId) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Il microfono funziona solo su pagine https o su localhost.');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: {
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      } });
    } catch (e) {
      throw new Error(MESSAGES[e.name] || 'Non riesco ad aprire il microfono: ' + e.message);
    }
    this.stop();
    this.stream = stream;
    stream.getAudioTracks()[0].onended = () => { if (this.stream === stream) { this.stop(); this.onended?.(); } };
    const ctx = await this.context();
    this.connect(ctx.createMediaStreamSource(stream), 'mic');
  }

  async startDemo() {
    const ctx = await this.context();
    this.stop();
    this.osc = ctx.createOscillator();
    this.osc.type = 'sawtooth';
    const gain = ctx.createGain();
    gain.gain.value = 0.2;
    this.osc.connect(gain);
    this.osc.start();
    this.demoGain = gain;
    this.demoStart = performance.now();
    this.connect(gain, 'demo');
  }

  connect(node, kind) {
    this.source = node;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.smoothingTimeConstant = 0;
    node.connect(this.analyser);
    this.kind = kind;
    this.setMode(this.mode);
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.osc?.stop();
    this.source?.disconnect();
    this.stream = this.osc = this.source = this.analyser = this.kind = null;
  }

  // Segnale sintetico: una corda che viene accordata, oppure una melodia con vibrato.
  driveDemo(a4) {
    const t = (performance.now() - this.demoStart) / 1000;
    let midi, level = 0.2;
    if (this.mode === 'tuner') {
      const strings = [40, 45, 50, 55, 59, 64];
      const u = t % 6;
      midi = strings[Math.floor(t / 6) % 6] - 0.42 * Math.exp(-u * 0.9);
      if (u > 5.6) level = 0;
    } else {
      const melody = [[57, 1], [59, .5], [60, 1], [64, 1.5], [62, .5], [60, .5], [59, 1.2], [null, .5], [60, .5], [62, .5], [64, 1], [65, .5], [64, 1.8], [null, .7]];
      let u = t % melody.reduce((s, n) => s + n[1], 0), i = 0;
      while (u >= melody[i][1]) u -= melody[i++][1];
      const [n, len] = melody[i];
      if (n === null) { level = 0; midi = 60; }
      else midi = n - 0.8 * Math.exp(-u * 14) + (len >= 1 ? 0.3 * Math.min(1, u / .6) * Math.sin(u * 34) : 0) - 0.07;
    }
    this.osc.frequency.setValueAtTime(midiToFreq(midi, a4), this.ctx.currentTime);
    this.demoGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.01);
  }

  read(s) {
    if (this.kind === 'demo') this.driveDemo(s.a4);
    if (performance.now() < this.toneUntil) return NaN; // non ascoltare la nota di riferimento
    this.analyser.getFloatTimeDomainData(this.buf);
    const range = this.mode === 'tuner' ? { fmin: 28, fmax: 1500 } : { fmin: 60, fmax: 2000 };
    return this.detector.detect(this.buf, { ...range, gateDb: s.gate }).freq;
  }

  async playTone(freq, seconds = 1.8) {
    const ctx = await this.context();
    this.tone?.stop();
    const osc = (this.tone = ctx.createOscillator()), g = ctx.createGain(), t = ctx.currentTime;
    // Armoniche in più perché anche i piccoli altoparlanti rendano udibili le note gravi.
    osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .6, .4, .25, .12, .06])));
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
    this.toneUntil = performance.now() + seconds * 1000 + 150;
  }
}
