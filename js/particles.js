// Particelle che reagiscono al suono: l'altezza segue l'intensità, la posizione orizzontale lo scarto.
// Calante a sinistra, crescente a destra; intonata, una gaussiana stretta al centro.
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Posizione (0–1) del gruppo: gli scarti piccoli sono ingranditi, per vederli bene.
export function offsetFor(cents) {
  return 0.5 + Math.sign(cents) * 0.38 * Math.min(1, Math.abs(cents) / 50) ** 0.6;
}
export function spreadFor(cents, tolerance) {
  const off = clamp((Math.abs(cents) - tolerance) / 30, 0, 1);
  return 0.028 + 0.06 * off;
}

export class Particles {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.level = 0;
    this.mu = 0.5;
    this.sigma = 0.25;
    this.hue = Math.random() * 360;
    this.list = Array.from({ length: 420 }, (_, i) => {
      const p = { main: i % 4 !== 0, x: Math.random(), y: 0 };
      this.spawn(p);
      p.life = Math.random();
      return p;
    });
  }

  // Colore prevalente casuale, ben distinto dal precedente.
  newHue() { this.hue = (this.hue + 70 + Math.random() * 220) % 360; }

  spawn(p) {
    p.life = 0;
    p.span = 0.7 + Math.random() * 1.6;
    p.lag = 0.06 + Math.random() * 0.2;
    p.r = 0.7 + Math.random() ** 2 * 2.6;
    p.u = Math.random();
    p.phase = Math.random() * 6.28;
    p.k = p.main ? clamp(gauss(), -2.6, 2.6) : Math.random();
    p.hue = p.main ? this.hue + gauss() * 14 : 10 + p.k * 300;
  }

  // cents: NaN se non c'è una nota; level: intensità 0–1. Restituisce true finché c'è movimento.
  draw(cents, level, tolerance, dt) {
    const { c, g } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return false;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tuned = Number.isFinite(cents), ease = (tau) => 1 - Math.exp(-dt / tau);
    this.level += (level - this.level) * ease(level > this.level ? 0.05 : 0.45);
    this.mu += ((tuned ? offsetFor(cents) : 0.5) - this.mu) * ease(0.12);
    this.sigma += ((tuned ? spreadFor(cents, tolerance) : 0.25) - this.sigma) * ease(0.18);
    this.hue = (this.hue + dt * 7) % 360;

    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    const floor = h - 8, top = floor - 12, L = this.level;
    g.fillStyle = 'rgba(255,255,255,.16)';
    for (const ct of [-50, -25, -10, 0, 10, 25, 50]) g.fillRect(Math.round(offsetFor(ct) * w), ct ? h * 0.12 : 0, ct ? 1 : 2, h);

    g.globalCompositeOperation = 'lighter';
    const glow = (x, rx, ry, hue, a) => {
      if (ry < 2) return;
      g.save();
      g.translate(x, floor);
      g.scale(rx, ry);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `hsla(${hue},85%,55%,${a})`);
      gr.addColorStop(0.5, `hsla(${hue},85%,50%,${a * 0.45})`);
      gr.addColorStop(1, `hsla(${hue},85%,50%,0)`);
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    for (let i = 0; i < 6; i++) glow(((i + 0.5) / 6) * w, w * 0.17, top * 0.42 * L, 10 + ((i + 0.5) / 6) * 300, 0.22);
    glow(this.mu * w, this.sigma * 3 * w + 14, top * L * 1.05, this.hue, 0.6);

    const now = performance.now() / 1000;
    for (const p of this.list) {
      p.life += dt / p.span;
      if (p.life >= 1) this.spawn(p);
      const tx = p.main ? this.mu + p.k * this.sigma : p.k;
      const env = p.main ? Math.exp((-p.k * p.k) / 3) : 0.36 + 0.1 * Math.sin(now * 2 + p.k * 14);
      p.x += (tx - p.x) * ease(p.lag);
      p.y += (p.u * env * L - p.y) * ease(p.lag);
      const x = clamp(p.x * w + Math.sin(now * 2 + p.phase) * 2, 3, w - 3), y = floor - p.y * top + Math.cos(now * 1.7 + p.phase) * 2;
      g.globalAlpha = Math.sin(Math.PI * Math.min(1, p.life)) * (p.main ? 0.95 : 0.6) * (0.25 + 0.75 * Math.min(1, L * 3));
      g.fillStyle = `hsl(${p.hue},90%,64%)`;
      g.beginPath();
      g.arc(x, y, p.r, 0, 6.284);
      g.fill();
    }
    g.globalAlpha = 1;
    return L > 0.01;
  }
}
