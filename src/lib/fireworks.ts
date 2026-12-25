// Canvas firework show with sound synthesised in the browser (no recorded samples, so no licences needed).
const COLORS = ['#ffc247', '#ff8a2b', '#fff3d6', '#ffffff', '#ff5a4a'];
interface P { x: number; y: number; vx: number; vy: number; life: number; age: number; c: string; w: number }
interface Rocket { x: number; y: number; ty: number; t0: number; c: string; big: number }

export class Show {
  private ctx: CanvasRenderingContext2D; private ps: P[] = []; private rs: Rocket[] = []; private raf = 0; private last = 0; private queue: number[] = [];
  private audio: AudioContext | null = null; private w = 0; private h = 0; private ro: ResizeObserver;
  private t = 0;
  constructor(private cv: HTMLCanvasElement, private opts: { loop: boolean; at?: number[]; maxY?: number; gap?: number }) {
    this.ctx = cv.getContext('2d')!;
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(cv); this.size();
  }
  private size() {
    const d = Math.min(devicePixelRatio, 2); this.w = this.cv.clientWidth; this.h = this.cv.clientHeight;
    this.cv.width = this.w * d; this.cv.height = this.h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  start() { cancelAnimationFrame(this.raf); this.ps = []; this.rs = []; this.t = 0; this.last = performance.now(); this.queue = this.opts.at ? [...this.opts.at] : [0.1]; this.frame(this.last); }
  stop() { cancelAnimationFrame(this.raf); this.ro.disconnect(); const a = this.audio; this.audio = null; if (a) setTimeout(() => void a.close(), 50); }
  /** Call from a tap or click; browsers block sound before that. */
  enableSound() { this.audio ??= new AudioContext(); void this.audio.resume(); }
  private launch() {
    const n = this.rs.length + this.ps.length;
    this.rs.push({ x: this.w * (0.15 + Math.random() * 0.7), y: this.h, ty: this.h * (0.12 + Math.random() * (this.opts.maxY ?? 0.33)), t0: this.t, c: COLORS[(Math.random() * COLORS.length) | 0], big: 0.7 + Math.random() * 0.6 });
    if (n < 4000) this.whistle();
  }
  private burst(r: Rocket) {
    const n = Math.round(90 * r.big), v = Math.min(this.w, this.h * 0.7) * 0.42 * r.big;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1, s = v * (0.35 + 0.65 * Math.sqrt(Math.random()));
      this.ps.push({ x: r.x, y: r.ty, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.3 + Math.random() * 0.9, age: 0, c: Math.random() < 0.15 ? '#ffffff' : r.c, w: 1 + Math.random() * 1.3 });
    }
    this.boom(r.big);
  }
  private frame = (now: number) => {
    const dt = Math.min(0.04, (now - this.last) / 1000), x = this.ctx; this.last = now; this.t += dt;
    if (this.opts.loop && this.queue.length === 0) this.queue.push(this.t + (this.opts.gap ?? 0.9) * (1 + Math.random() * 1.8));
    while (this.queue.length && this.queue[0] <= this.t) { this.queue.shift(); this.launch(); }
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.0009, dt)})`; x.fillRect(0, 0, this.w, this.h);
    x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    this.rs = this.rs.filter(r => {
      const k = Math.min(1, (this.t - r.t0) / 0.65), e = 1 - (1 - k) ** 2, y = this.h + (r.ty - this.h) * e;
      x.strokeStyle = '#ffd9a0'; x.globalAlpha = 0.8 * (1 - k * 0.7); x.lineWidth = 1.6; x.beginPath(); x.moveTo(r.x, r.y); x.lineTo(r.x, y); x.stroke(); r.y = y;
      if (k >= 1) { this.burst(r); return false; } return true;
    });
    const drag = Math.pow(0.16, dt);
    this.ps = this.ps.filter(p => {
      const ox = p.x, oy = p.y; p.age += dt; p.vx *= drag; p.vy = p.vy * drag + 62 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.age / p.life; if (a <= 0) return false;
      x.globalAlpha = Math.min(1, a * 1.5); x.strokeStyle = p.c; x.lineWidth = p.w; x.beginPath(); x.moveTo(ox, oy); x.lineTo(p.x, p.y); x.stroke(); return true;
    });
    x.globalAlpha = 1;
    this.raf = requestAnimationFrame(this.frame);
  };
  private whistle() {
    const a = this.audio; if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(1700, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.65);
  }
  private noise(t: number, len: number, freq: number, q: number, vol: number) {
    const a = this.audio!, b = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.4;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(a.destination); s.start(t);
  }
  private boom(big: number) {
    const a = this.audio; if (!a) return; const t = a.currentTime;
    this.noise(t, 1.1, 260, 0.7, 0.55 * big);
    const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.5);
    g.gain.setValueAtTime(0.4 * big, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.65);
    for (let i = 0; i < 14; i++) this.noise(t + 0.25 + Math.random() * 0.9, 0.03, 6500, 1, 0.07);
  }
}
