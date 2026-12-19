import { PitchDetector } from './pitch.js';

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
    this.source?.disconnect();
    this.stream = this.source = this.analyser = this.kind = null;
  }

  read(s) {
    this.level = 0;
    if (performance.now() < this.toneUntil) return NaN; // non ascoltare la nota di riferimento
    this.analyser.getFloatTimeDomainData(this.buf);
    const range = this.mode === 'tuner' ? { fmin: 28, fmax: 1500 } : { fmin: 60, fmax: 2000 };
    const { freq, db } = this.detector.detect(this.buf, { ...range, gateDb: s.gate });
    this.level = Math.max(0, Math.min(1, (db - s.gate) / 35)); // intensità sopra la soglia
    return freq;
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
