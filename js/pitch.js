// Rilevatore di altezza: metodo McLeod (NSDF) con autocorrelazione via FFT.
// Modulo puro, senza dipendenze dal browser, così si può provare con Node.

export class PitchDetector {
  constructor(size, sampleRate) {
    this.size = size;
    this.sampleRate = sampleRate;
    const n = (this.n = size * 2);
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    this.x = new Float64Array(size);
    this.nsdf = new Float64Array((size >> 1) + 2);
    this.cos = new Float64Array(n / 2);
    this.sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n);
      this.sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.rev[i] = (this.rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  }

  fft() {
    const { re, im, n, cos, sin, rev } = this;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0, w = 0; k < half; k++, w += step) {
          const a = i + k, b = a + half;
          const tr = re[b] * cos[w] - im[b] * sin[w];
          const ti = re[b] * sin[w] + im[b] * cos[w];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }

  // Restituisce { freq, clarity, db }. freq vale NaN se non c'è un suono intonato.
  detect(buf, { fmin = 50, fmax = 1500, minClarity = 0.85, gateDb = -55 } = {}) {
    const { size, x, re, im, n, nsdf, sampleRate } = this;
    let mean = 0;
    for (let i = 0; i < size; i++) mean += buf[i];
    mean /= size;
    let energy = 0;
    for (let i = 0; i < size; i++) { x[i] = buf[i] - mean; energy += x[i] * x[i]; }
    const db = 10 * Math.log10(energy / size + 1e-12);
    const none = { freq: NaN, clarity: 0, db };
    if (db < gateDb) return none;

    re.fill(0); im.fill(0); re.set(x);
    this.fft();
    for (let i = 0; i < n; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
    this.fft(); // lo spettro di potenza è reale e pari: la trasformata diretta equivale all'inversa
    const last = size >> 1;
    let m = 2 * energy;
    for (let t = 0; t <= last; t++) {
      if (t) m -= x[t - 1] * x[t - 1] + x[size - t] * x[size - t];
      nsdf[t] = m > 1e-12 ? (2 * re[t]) / n / m : 0;
    }

    // Massimi principali: il più alto di ogni tratto positivo dopo il primo attraversamento dello zero.
    const maxLag = Math.min(last - 1, Math.ceil(sampleRate / fmin));
    const minLag = Math.max(2, Math.floor(sampleRate / fmax));
    const peaks = [];
    let t = 1, top = 0;
    while (t < maxLag && nsdf[t] > 0) t++;
    while (t < maxLag) {
      while (t < maxLag && nsdf[t] <= 0) t++;
      let best = -1;
      while (t < maxLag && nsdf[t] > 0) {
        if (nsdf[t] >= nsdf[t - 1] && nsdf[t] > nsdf[t + 1] && (best < 0 || nsdf[t] > nsdf[best])) best = t;
        t++;
      }
      if (best >= minLag) { peaks.push(best); top = Math.max(top, nsdf[best]); }
    }
    const first = peaks.find((p) => nsdf[p] >= 0.9 * top);
    if (first === undefined || nsdf[first] < minClarity) return { ...none, clarity: first ? nsdf[first] : 0 };

    // Precisione sotto il campione: parabola sul picco, poi sui multipli del periodo.
    let period = this.vertex(first);
    for (let k = 2; k * period < last - 2; k *= 2) {
      let p = Math.round(k * period);
      for (let s = 0; s < 3; s++) {
        if (nsdf[p + 1] > nsdf[p]) p++;
        else if (nsdf[p - 1] > nsdf[p]) p--;
      }
      const isPeak = nsdf[p] >= nsdf[p - 1] && nsdf[p] >= nsdf[p + 1];
      if (!isPeak || nsdf[p] < 0.9 * nsdf[first]) break;
      period = this.vertex(p) / k;
    }
    return { freq: sampleRate / period, clarity: Math.min(1, nsdf[first]), db };
  }

  vertex(p) {
    const a = this.nsdf[p - 1], b = this.nsdf[p], c = this.nsdf[p + 1];
    const d = a - 2 * b + c;
    return d ? p + (a - c) / (2 * d) : p;
  }
}
