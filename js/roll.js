import { noteName, octave, isBlack, pitchClass, midiToFreq, formatCents, formatNumber, SCALES } from './music.js';
import { settings as s } from './settings.js';

const KEYS = 58, HEAD = 92, RULER = 22;   // tastiera, spazio dopo il presente, righello
const MAX_SECONDS = 1200;
const MIN = 24, MAX = 100;

export class Roll {
  constructor(canvas, requestDraw) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.requestDraw = requestDraw;
    this.center = 60;
    this.follow = true;
    this.live = true;
    this.clear();
    new ResizeObserver(() => { this.resize(); this.draw(); }).observe(canvas);
    this.bindPointer();
  }

  clear() { this.points = []; this.now = 0; this.viewEnd = 0; this.recent = []; this.quant = NaN; this.inspect = null; this.voiced = NaN; }

  colors() {
    const st = getComputedStyle(document.documentElement);
    this.k = Object.fromEntries(['bg', 'panel', 'line', 'text', 'soft', 'accent', 'ok', 'warn', 'bad', 'row', 'row-black', 'row-scale', 'row-root']
      .map((n) => [n, st.getPropertyValue('--' + n).trim()]));
    this.font = getComputedStyle(document.body).fontFamily;
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.w = this.c.clientWidth;
    this.h = this.c.clientHeight;
    this.c.width = Math.round(this.w * dpr);
    this.c.height = Math.round(this.h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Aggiunge una lettura; dt in secondi dall'ultima.
  push(midi, dt) {
    if (dt > 0.25) { this.points.push({ t: this.now, m: NaN, q: NaN }); this.recent = []; } // scheda rimasta in secondo piano
    this.now += dt;
    this.recent.push(midi);
    if (this.recent.length > 3) this.recent.shift();
    const ok = this.recent.filter(Number.isFinite);
    const m = !Number.isFinite(midi) || ok.length < 2 ? NaN : ok.length === 2 ? ok[1] : ok.sort((a, b) => a - b)[1];
    if (!Number.isFinite(m)) this.quant = NaN;
    else if (!(Math.abs(m - this.quant) < 0.6)) this.quant = Math.round(m);
    this.voiced = m;
    this.points.push({ t: this.now, m, q: this.quant });
    if (this.points.length > 2000 && this.points[1000].t < this.now - MAX_SECONDS) this.points.splice(0, 1000);
    if (this.live) this.viewEnd = this.now;
    if (this.follow && Number.isFinite(m)) {
      const off = m - this.center, edge = s.range * 0.22;
      if (Math.abs(off) > edge) this.setCenter(this.center + (off - Math.sign(off) * edge) * (1 - Math.exp(-Math.min(dt, .1) * 6)));
    }
  }

  setCenter(v) { this.center = Math.max(MIN, Math.min(MAX, v)); }
  get pps() { return Math.max(20, this.w - KEYS - HEAD) / s.seconds; }
  x(t) { return this.w - HEAD - (this.viewEnd - t) * this.pps; }
  y(m) { return RULER + (this.h - RULER) / 2 - (m - this.center) * this.rowH; }
  get rowH() { return (this.h - RULER) / s.range; }
  midiAt(y) { return this.center - (y - RULER - (this.h - RULER) / 2) / this.rowH; }

  indexAt(t) { // primo punto con tempo >= t
    let a = 0, b = this.points.length;
    while (a < b) { const i = (a + b) >> 1; if (this.points[i].t < t) a = i + 1; else b = i; }
    return a;
  }

  colorFor(m, q) {
    if (s.colorBy === 'accent') return this.k.accent;
    const d = Math.abs(m - q) * 100;
    return d <= 12 ? this.k.ok : d <= 30 ? this.k.warn : this.k.bad;
  }

  draw() {
    if (!this.w || !this.h) return;
    if (!this.k) this.colors();
    const { g, w, h, k, rowH } = this;
    const lo = Math.floor(this.midiAt(h)), hi = Math.ceil(this.midiAt(RULER));
    const scale = SCALES[s.scale][1];
    g.fillStyle = k.bg;
    g.fillRect(0, 0, w, h);

    // Righe dei semitoni
    for (let m = lo; m <= hi; m++) {
      const deg = pitchClass(m - Number(s.root)), top = this.y(m + 0.5);
      g.fillStyle = scale ? (deg === 0 ? k['row-root'] : scale.includes(deg) ? k['row-scale'] : k['row-black']) : isBlack(m) ? k['row-black'] : k.row;
      g.fillRect(KEYS, top, w - KEYS, rowH + 0.5);
      g.fillStyle = k.line;
      g.globalAlpha = pitchClass(m) === 0 ? 1 : 0.5;
      g.fillRect(KEYS, Math.round(this.y(m - 0.5)), w - KEYS, 1);
      if (s.centLines && rowH > 14) {
        g.globalAlpha = 0.3;
        g.fillRect(KEYS, Math.round(this.y(m + 0.25)), w - KEYS, 1);
        g.fillRect(KEYS, Math.round(this.y(m - 0.25)), w - KEYS, 1);
      }
      g.globalAlpha = 1;
    }

    g.fillStyle = k.bg; // la riga più alta non deve coprire il righello
    g.fillRect(0, 0, w, RULER);

    // Griglia del tempo
    const beat = s.timeGrid === 'beat';
    const unit = beat ? 60 / s.bpm : 1;
    const major = beat ? s.meter : s.seconds > 20 ? 5 : 1;
    const tLeft = this.viewEnd - (w - KEYS - HEAD) / this.pps;
    g.font = `12px ${this.font}`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    let lastLabel = -99;
    for (let i = Math.max(0, Math.ceil(tLeft / unit)); i * unit <= this.viewEnd + HEAD / this.pps; i++) {
      const x = Math.round(this.x(i * unit)), main = i % major === 0;
      g.fillStyle = k.line;
      g.globalAlpha = main && beat ? 1 : 0.6;
      g.fillRect(x, RULER, main && beat ? 2 : 1, h);
      g.globalAlpha = 1;
      if (main && x - lastLabel > 34) {
        g.fillStyle = k.soft;
        g.fillText(beat ? String(i / major + 1) : `${Math.floor(i / 60)}:${String(i % 60).padStart(2, '0')}`, x + 4, RULER / 2);
        lastLabel = x;
      }
    }

    g.save();
    g.beginPath();
    g.rect(KEYS, RULER, w - KEYS, h - RULER);
    g.clip();
    const pts = this.points;
    const from = Math.max(0, this.indexAt(tLeft - 1) - 1), to = Math.min(pts.length, this.indexAt(this.viewEnd + HEAD / this.pps) + 1);

    if (s.blocks) {
      g.fillStyle = k.accent;
      g.globalAlpha = 0.26;
      for (let i = from; i < to;) {
        const q = pts[i].q;
        let j = i + 1;
        while (j < to && pts[j].q === q) j++;
        if (Number.isFinite(q) && pts[j - 1].t - pts[i].t >= 0.09) {
          g.beginPath();
          g.roundRect(this.x(pts[i].t), this.y(q + 0.5) + 1, (pts[j - 1].t - pts[i].t) * this.pps, rowH - 2, Math.min(4, rowH / 4));
          g.fill();
        }
        i = j;
      }
      g.globalAlpha = 1;
    }

    // Tracciato continuo, spezzato nei silenzi e nei salti
    g.lineWidth = s.lineWidth;
    g.lineCap = g.lineJoin = 'round';
    let color = null;
    for (let i = from + 1; i < to; i++) {
      const a = pts[i - 1], b = pts[i];
      if (!Number.isFinite(a.m) || !Number.isFinite(b.m) || Math.abs(a.m - b.m) > 2.5) { if (color) g.stroke(); color = null; continue; }
      const c = this.colorFor(b.m, b.q);
      if (c !== color) {
        if (color) g.stroke();
        color = g.strokeStyle = c;
        g.beginPath();
        g.moveTo(this.x(a.t), this.y(a.m));
      }
      g.lineTo(this.x(b.t), this.y(b.m));
    }
    if (color) g.stroke();

    const label = (p) => {
      const x = this.x(p.t), y = this.y(p.m);
      g.fillStyle = k.text;
      g.beginPath(); g.arc(x, y, s.lineWidth + 2.5, 0, 7); g.fill();
      const text = `${noteName(p.q, s)}${octave(p.q)} ${formatCents((p.m - p.q) * 100, Number(s.decimals))}`;
      g.font = `600 14px ${this.font}`;
      const tw = g.measureText(text).width + 14;
      const lx = Math.min(x + 10, w - tw - 2), ly = Math.max(RULER + 14, Math.min(h - 14, lx < x + 8 ? y - 26 : y));
      g.fillStyle = k.panel;
      g.beginPath(); g.roundRect(lx, ly - 13, tw, 26, 6); g.fill();
      g.strokeStyle = k.line; g.lineWidth = 1; g.stroke();
      g.fillStyle = k.text;
      g.fillText(text, lx + 7, ly + 1);
    };
    if (this.live) {
      g.fillStyle = k.soft;
      g.fillRect(Math.round(this.x(this.now)), RULER, 1, h);
      const p = pts[pts.length - 1];
      if (p && Number.isFinite(p.m)) label(p);
    } else if (this.inspect !== null) {
      g.fillStyle = k.soft;
      g.fillRect(Math.round(this.inspect), RULER, 1, h);
      const p = this.inspected();
      if (p) label(p);
    }
    g.restore();

    this.drawKeys(lo, hi);
  }

  inspected() {
    if (this.live || this.inspect === null) return null;
    const p = this.points[this.indexAt(this.viewEnd - (this.w - HEAD - this.inspect) / this.pps)];
    return p && Number.isFinite(p.m) ? p : null;
  }

  drawKeys(lo, hi) {
    const { g, h, k, rowH } = this;
    const light = document.documentElement.dataset.theme === 'light';
    const white = light ? '#ffffff' : '#dfe6df', black = light ? '#2b3a35' : '#0c1412';
    const sounding = this.live && Number.isFinite(this.voiced) ? this.quant : NaN;
    g.save();
    g.beginPath(); g.rect(0, RULER, KEYS, h); g.clip();
    g.font = `600 ${Math.min(13, Math.max(9, rowH * 0.72))}px ${this.font}`;
    g.textAlign = 'right';
    for (let m = lo; m <= hi; m++) {
      const top = this.y(m + 0.5), on = m === sounding, b = isBlack(m);
      g.fillStyle = on ? k.accent : b ? black : white;
      g.fillRect(0, top, KEYS, rowH + 0.5);
      g.fillStyle = light ? '#bccac2' : '#8fa096';
      g.fillRect(0, Math.round(top + rowH), KEYS, 1);
      if (rowH >= 12 || pitchClass(m) === 0) {
        g.fillStyle = on ? (light ? '#fff' : '#10201c') : b ? '#c9d5cd' : '#17231f';
        g.fillText(noteName(m, s) + (pitchClass(m) === 0 ? octave(m) : ''), KEYS - 6, top + rowH / 2 + 1);
      }
    }
    g.restore();
    g.textAlign = 'left';
  }

  bindPointer() {
    const c = this.c;
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      if (e.offsetX < KEYS && e.offsetY > RULER) { this.onkey?.(Math.round(this.midiAt(e.offsetY))); return; }
      drag = { x: e.offsetX, y: e.offsetY, center: this.center, end: this.viewEnd, moved: false };
      this.setInspect(e.offsetX);
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag) { this.setInspect(e.offsetX); return; }
      const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      if (Math.abs(dy) > 5) this.setFollow(false);
      if (!this.follow) this.setCenter(drag.center + dy / this.rowH);
      if (!this.live) this.pan(drag.end - dx / this.pps);
      this.setInspect(e.offsetX);
      this.requestDraw();
    });
    const end = () => { drag = null; };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { if (!drag) this.setInspect(-1); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const k = e.deltaMode === 1 ? 16 : 1;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.shiftKey) {
        this.setFollow(false);
        this.setCenter(this.center - (e.deltaY * k) / this.rowH / 2);
      } else if (!this.live) this.pan(this.viewEnd + ((e.deltaX || e.deltaY) * k) / this.pps);
      this.requestDraw();
    }, { passive: false });
  }

  pan(end) {
    const first = this.points[0]?.t ?? 0;
    this.viewEnd = Math.max(Math.min(this.now, first + s.seconds), Math.min(this.now, end));
  }
  setInspect(x) { this.inspect = x > KEYS ? x : null; if (!this.live) this.requestDraw(); }
  setFollow(on) { if (this.follow !== on) { this.follow = on; this.onfollow?.(on); } }
  setLive(on) { this.live = on; if (on) { this.viewEnd = this.now; this.inspect = null; } }
}
