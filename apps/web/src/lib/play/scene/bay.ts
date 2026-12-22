// The living bay: one canvas that paints the whole Open World scene, thirty to
// sixty times a second. Sky by the hour, a sun or moon with its path on the
// water, traffic on the causeway, the city somebody's habits built, boats, and
// palms in the breeze, all sitting at different depths so they slide past each
// other as the view moves.
//
// Everything above the waterline is painted to an offscreen canvas first. The
// bay then shows that same picture upside down, cut into thin slats that sway,
// so fireworks, neon and headlights are all mirrored without being drawn
// twice.
//
// It draws only what it is told: the districts come from city.ts and the
// colours from sky.ts. Nothing here knows about habits.

import { BRIDGE_CAR_GAP, crownSprite, drawCar, drawPalmTrunk, drawSpeedboat, FAR_TILE, farTile, palmsOf, PATHS } from './props';
import type { Building, District } from '../city';
import { FLOOR_H, bodyHeight, lightsSprite, spriteHeight, wallsSprite, type Sprite } from './buildings';
import { css, lightAt, mix, moonAt, PAINTED, rgb, stopsAt, sunAt, type Light, type RGB } from './sky';
import { PW_DISPLAY_FONT } from '../palette';

export interface BayLayout {
  /** Pixels per scene unit. */
  scale: number;
  /** The waterline and the top of the sea wall, in CSS pixels from the top. */
  shore: number;
  wall: number;
  /** How big the promenade's palms and cars stand against the city. */
  front: number;
}

export interface BayState {
  districts: District[];
  hour: number;
  /** Leave the sky out, so a paint job behind the canvas is the sky. */
  painted: boolean;
  /** The colour of the speedboat's stripe and the car on the promenade. */
  accent: string;
  heat: number;
  /** Words towed behind a plane now and then, or null for no plane. */
  banner: string | null;
  /** Shells keep going up while this is on. */
  fireworks: boolean;
}

export interface BayOptions {
  layout: (w: number, h: number) => BayLayout;
  fps: number;
  /** Let the view drift along the shore by itself. */
  drift: boolean;
  still: boolean;
}

interface Shell { x: number; y: number; vy: number; burstY: number; color: RGB }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; ttl: number; color: RGB; size: number }
interface Pulse { areaId: string; color: RGB; age: number }

/** Room between districts, and between buildings, in scene units. */
const DISTRICT_GAP = 26;
const EMPTY: BayState = { districts: [], hour: 18, painted: false, accent: '#ff3d7f', heat: 0, banner: null, fireworks: false };

interface Placed { b: Building; d: District; x: number }

export class Bay {
  private g: CanvasRenderingContext2D | null;
  private above = document.createElement('canvas');
  private ag: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private s: BayState = EMPTY;
  private lay: BayLayout = { scale: 1, shore: 0, wall: 0, front: 1 };
  private placed: Placed[] = [];
  private spans = new Map<string, { from: number; to: number }>();
  private world = 0;
  private sprites = new Map<string, Sprite | null>();
  private t = 40;
  private last = 0;
  private raf = 0;
  private running = false;
  private cam = 0;
  private goal: number | null = null;
  private vel = 0;
  private held = false;
  private shells: Shell[] = [];
  private sparks: Spark[] = [];
  private nextShell = 0;
  private pulses: Pulse[] = [];
  private dash: { color: string; age: number } | null = null;
  private drops = new Map<string, number>();

  constructor(private canvas: HTMLCanvasElement, private o: BayOptions) {
    this.g = canvas.getContext('2d');
    this.ag = this.above.getContext('2d');
  }

  // ── What the outside sets ──────────────────────────────────────────────

  resize(w: number, h: number): void {
    if (w < 2 || h < 2) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.lay = this.o.layout(w, h);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.above.width = this.canvas.width;
    this.above.height = Math.max(1, Math.ceil(this.lay.shore * this.dpr));
    this.sprites.clear();
    this.clampCam();
    this.draw();
  }

  set(next: Partial<BayState>): void {
    const before = this.s;
    this.s = { ...before, ...next };
    if (next.districts && next.districts !== before.districts) this.place(before.districts);
    if (!this.running) this.draw();
  }

  /** A job landed: the district flashes, its new floor drops in, and the
   *  speedboat goes by flat out in its colour. */
  pulse(areaId: string, color: string): void {
    this.pulses.push({ areaId, color: rgb(color), age: 0 });
    this.dash = { color, age: 0 };
  }

  shell(color?: string): void {
    const u = this.lay.scale;
    const hues = this.s.districts.map((d) => d.color);
    const pick = color ?? hues[Math.floor(Math.random() * hues.length)] ?? '#ffc46b';
    this.shells.push({
      x: this.w * (0.12 + Math.random() * 0.76),
      y: this.lay.shore,
      vy: -(this.lay.shore * 0.95),
      burstY: Math.max(20, this.lay.shore - u * (62 + Math.random() * 52)),
      color: Math.random() < 0.3 ? [255, 226, 160] : rgb(pick),
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    if (this.o.still) {
      this.running = false;
      this.draw();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy(): void {
    this.stop();
    this.sprites.clear();
  }

  get element(): HTMLCanvasElement {
    return this.canvas;
  }

  // ── The view ───────────────────────────────────────────────────────────

  private get span(): number {
    return this.w / this.lay.scale;
  }

  private clampCam(): void {
    const max = Math.max(0, this.world - this.span);
    this.cam = this.world < this.span ? (this.world - this.span) / 2 : Math.min(max, Math.max(0, this.cam));
  }

  grab(): void {
    this.held = true;
    this.goal = null;
    this.vel = 0;
  }

  pan(dxPx: number): void {
    const d = -dxPx / this.lay.scale;
    this.cam += d;
    this.vel = d * 60;
    this.clampCam();
    if (this.o.still) this.draw();
  }

  release(): void {
    this.held = false;
  }

  /** Glide to a district. */
  lookAt(areaId: string, jump = false): void {
    const at = this.spans.get(areaId);
    if (!at) return;
    const middle = (at.from + at.to) / 2 - this.span / 2;
    // A district wider than the view shows the end that is going up.
    const to = at.to - at.from > this.span ? at.to - this.span + 8 : middle;
    if (jump || this.o.still) {
      this.cam = to;
      this.clampCam();
      this.draw();
    } else {
      this.goal = Math.min(Math.max(0, this.world - this.span), Math.max(0, to));
      this.vel = 0;
    }
  }

  /** Put one building in the middle of the view. */
  focus(id: string): void {
    const at = this.placed.find((p) => p.b.id === id);
    if (!at) return;
    this.cam = at.x + at.b.width / 2 - this.span / 2;
    this.clampCam();
    this.draw();
  }

  /** Land a finished building's top on it again, for the camera. */
  dropRoof(id: string): void {
    if (!this.o.still) this.drops.set(id, 0);
  }

  /** Move the view to a fraction of the way along the shore. */
  panTo(part: number): void {
    this.goal = null;
    this.vel = 0;
    this.cam = Math.max(0, this.world - this.span) * part;
    this.clampCam();
  }

  /** The district at the middle of the view. */
  centred(): string | null {
    const mid = this.cam + this.span / 2;
    let best: string | null = null;
    let near = Infinity;
    for (const [id, at] of this.spans) {
      const off = mid < at.from ? at.from - mid : mid > at.to ? mid - at.to : 0;
      if (off < near) {
        near = off;
        best = id;
      }
    }
    return best;
  }

  /** The building under a point, if any. */
  hit(px: number, py: number): { building: Building; district: District } | null {
    const u = this.lay.scale;
    const x = px / u + this.cam;
    for (const p of this.placed) {
      const top = this.lay.shore - spriteHeight(p.b) * u;
      if (x >= p.x - 2 && x <= p.x + p.b.width + 2 && py >= top && py <= this.lay.shore + 8) return { building: p.b, district: p.d };
    }
    return null;
  }

  private place(before: District[]): void {
    this.placed = [];
    this.spans.clear();
    let x = 14;
    const had = new Map(before.flatMap((d) => d.buildings.map((b) => [b.id, b.built] as const)));
    for (const d of this.s.districts) {
      const from = x;
      for (const b of d.buildings) {
        this.placed.push({ b, d, x });
        const was = had.get(b.id);
        if (before.length > 0 && b.built > (was ?? 0) && b.style !== 'house') this.drops.set(b.id, 0);
        x += b.width + 1.5 + (b.done ? 0 : 6);
      }
      this.spans.set(d.areaId, { from, to: x });
      x += DISTRICT_GAP;
    }
    this.world = Math.max(1, x - DISTRICT_GAP + 14);
    this.clampCam();
  }

  // ── The loop ───────────────────────────────────────────────────────────

  private tick = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const gap = now - this.last;
    if (gap < 1000 / this.o.fps - 4) return;
    this.last = now;
    this.step(Math.min(0.06, gap / 1000));
    this.draw();
  };

  private step(dt: number): void {
    this.t += dt;
    const room = this.world - this.span;
    if (this.goal != null) {
      this.cam += (this.goal - this.cam) * (1 - Math.exp(-dt * 5));
      if (Math.abs(this.goal - this.cam) < 0.05) this.goal = null;
    } else if (!this.held && Math.abs(this.vel) > 0.5) {
      this.cam += this.vel * dt;
      this.vel *= Math.exp(-dt * 3.2);
      this.clampCam();
    } else if (this.o.drift && !this.held && room > 0) {
      // There and back, easing at each end.
      const period = Math.max(24, room / 3.2);
      this.cam = room * (0.5 - 0.5 * Math.cos((Math.PI * this.t) / period));
    }
    for (const p of this.pulses) p.age += dt;
    this.pulses = this.pulses.filter((p) => p.age < 1.8);
    if (this.dash && (this.dash.age += dt) > 3.4) this.dash = null;
    for (const [id, age] of this.drops) {
      if (age > 0.7) this.drops.delete(id);
      else this.drops.set(id, age + dt);
    }
    if (this.s.fireworks && this.t > this.nextShell) {
      this.shell();
      this.nextShell = this.t + 0.28 + Math.random() * 0.6;
    }
    this.shells = this.shells.filter((s) => {
      s.y += s.vy * dt;
      s.vy *= Math.exp(-dt * 0.7);
      if (s.y > s.burstY) return true;
      this.burst(s);
      return false;
    });
    const drag = Math.exp(-dt * 1.5);
    this.sparks = this.sparks.filter((p) => {
      p.age += dt;
      p.vx *= drag;
      p.vy = p.vy * drag + 34 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.age < p.ttl;
    });
  }

  private burst(s: Shell): void {
    const n = 54;
    const ringed = Math.random() < 0.35;
    const power = this.lay.scale * (30 + Math.random() * 18);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
      const v = power * (ringed ? 1 : 0.35 + Math.random() * 0.75);
      this.sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, ttl: 1.1 + Math.random() * 0.9, color: i % 5 === 0 ? [255, 244, 220] : s.color, size: 1.1 + Math.random() * 1.1 });
    }
    if (this.sparks.length > 700) this.sparks.splice(0, this.sparks.length - 700);
  }

  // ── Painting ───────────────────────────────────────────────────────────

  private draw(): void {
    const { g, ag, w, h, dpr } = this;
    if (!g || !ag || w < 2) return;
    const l = this.s.painted ? PAINTED : lightAt(this.s.hour);
    ag.setTransform(dpr, 0, 0, dpr, 0, 0);
    ag.clearRect(0, 0, w, this.lay.shore);
    if (!this.s.painted) this.sky(ag, l);
    this.farShore(ag, l);
    this.fireworks(ag);
    this.city(ag, l);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(this.above, 0, 0, w, this.above.height / dpr);
    this.water(g, l);
    this.boats(g, l);
    this.promenade(g, l);
  }

  private sky(g: CanvasRenderingContext2D, l: Light): void {
    const { w } = this;
    const { shore, scale: u } = this.lay;
    const bg = g.createLinearGradient(0, 0, 0, shore);
    [0, 0.34, 0.6, 0.82, 1].forEach((at, i) => bg.addColorStop(at, css(l.sky[i])));
    g.fillStyle = bg;
    g.fillRect(0, 0, w, shore + 1);

    if (l.stars > 0.02) {
      for (let i = 0; i < 70; i++) {
        const x = ((i * 137.5) % 997) / 997;
        const y = ((i * 71.3) % 613) / 613;
        const tw = i % 3 === 0 ? 0.55 + 0.45 * Math.sin(this.t * 1.4 + i) : 1;
        g.fillStyle = css([255, 255, 255], l.stars * tw * (1 - y) * 0.95);
        const r = i % 11 === 0 ? 1.6 : 1;
        g.fillRect(x * w, y * shore * 0.72, r, r);
      }
      // One shooting star every so often.
      const cyc = this.t % 23;
      if (cyc < 0.7) {
        const k = cyc / 0.7;
        const x0 = w * (0.9 - k * 0.5);
        const y0 = shore * (0.08 + k * 0.2);
        const tail = g.createLinearGradient(x0, y0, x0 + 46, y0 - 18);
        tail.addColorStop(0, css([255, 255, 255], 0.9 * Math.sin(Math.PI * k)));
        tail.addColorStop(1, css([255, 255, 255], 0));
        g.strokeStyle = tail;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x0 + 46, y0 - 18);
        g.stroke();
      }
    }

    const orb = this.orb();
    if (orb) {
      const halo = g.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, w * 0.75);
      halo.addColorStop(0, css(l.rim, orb.moon ? 0.35 : 0.6));
      halo.addColorStop(0.3, css(l.rim, orb.moon ? 0.12 : 0.24));
      halo.addColorStop(1, css(l.rim, 0));
      g.fillStyle = halo;
      g.fillRect(0, 0, w, shore);
    }
    // High clouds slide slowly; low streaks cross the sun.
    const drift = (this.t * 1.1) % 600;
    this.tile(g, PATHS.cloudsHigh, 600, -this.cam * 0.05 - drift, shore - 104 * u * 1.35, u * 1.35, l.cloud, l.cloudLit, 0.55);
    if (orb) {
      const disc = g.createLinearGradient(0, orb.y - orb.r, 0, orb.y + orb.r);
      disc.addColorStop(0, css(l.sun));
      disc.addColorStop(1, css(orb.moon ? l.sun : l.rim));
      g.fillStyle = disc;
      g.beginPath();
      g.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
      g.fill();
    }
    this.tile(g, PATHS.cloudsLow, 600, -this.cam * 0.08 - drift * 1.5, shore - 104 * u, u, l.cloud, l.cloudLit, 0.8);

    // Gulls, wings going.
    if (l.stars < 0.5) {
      g.strokeStyle = css(l.near, 0.7);
      g.lineWidth = Math.max(0.9, u * 0.5);
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const x = w * 1.15 - ((this.t * 7 + i * 17 + (i % 2) * 9) % (w * 1.4));
        const y = shore - (66 + (i % 3) * 7 + Math.sin(this.t * 0.6 + i) * 2.4) * u * 0.9;
        const s = u * (1.8 + (i % 3) * 0.5);
        const flap = Math.sin(this.t * 7 + i * 1.7) * 0.8;
        g.moveTo(x - 1.6 * s, y - flap * s);
        g.quadraticCurveTo(x - 0.7 * s, y - 0.8 * s, x, y);
        g.quadraticCurveTo(x + 0.7 * s, y - 0.8 * s, x + 1.6 * s, y - flap * s);
      }
      g.stroke();
    }
    this.plane(g, l);
  }

  /** The sun or moon in CSS pixels; null while neither is up. */
  private orb(): { x: number; y: number; r: number; moon: boolean } | null {
    if (this.s.painted) return null;
    const { shore, scale: u } = this.lay;
    const sun = sunAt(this.s.hour);
    const tall = Math.min(shore * 0.72, u * 150);
    if (sun) return { x: this.w * sun.x + this.w * 0.12, y: shore + 6 * u - sun.up * tall * 1.15, r: u * (sun.up < 0.4 ? 24 : 15), moon: false };
    const moon = moonAt(this.s.hour);
    if (moon) return { x: this.w * moon.x, y: shore - moon.up * tall * 0.86, r: u * 9, moon: true };
    return null;
  }

  /** A row of shapes repeated along the shore. `x` is in scene units. */
  private tile(g: CanvasRenderingContext2D, path: Path2D, period: number, x: number, y: number, u: number, fill: RGB, under: RGB | null, alpha: number): void {
    const start = (((x % period) + period) % period) - period;
    for (let at = start; at * u < this.w; at += period) {
      g.save();
      g.translate(at * u, y);
      g.scale(u, u);
      if (under) {
        g.translate(0, 0.9);
        g.fillStyle = css(under, alpha);
        g.fill(path);
        g.translate(0, -0.9);
      }
      g.fillStyle = css(fill, alpha);
      g.fill(path);
      g.restore();
    }
  }

  private plane(g: CanvasRenderingContext2D, l: Light): void {
    const text = this.s.banner;
    if (!text) return;
    const u = this.lay.scale;
    const size = u * 5.4;
    g.save();
    g.font = `400 ${size}px ${PW_DISPLAY_FONT}`;
    const tw = g.measureText(text).width + size;
    const lap = this.w + tw + u * 60;
    const x = ((this.t * u * 11) % (lap * 1.7)) - tw - u * 30;
    if (x > this.w + 10) {
      g.restore();
      return;
    }
    const y = this.lay.shore - u * 112 + Math.sin(this.t * 0.8) * u;
    // The banner ripples: drawn in slices that rise and fall along its length.
    g.textBaseline = 'middle';
    g.fillStyle = 'rgb(255 255 255 / 0.94)';
    const n = 18;
    const wave = (i: number) => Math.sin(this.t * 4 - i * 0.7) * u * 0.7;
    g.beginPath();
    for (let i = 0; i <= n; i++) g.lineTo(x + (tw * i) / n, y - size * 0.8 + wave(i));
    for (let i = n; i >= 0; i--) g.lineTo(x + (tw * i) / n, y + size * 0.8 + wave(i));
    g.fill();
    g.fillStyle = '#c4114f';
    g.fillText(text, x + size / 2, y + size * 0.06);
    const px = x + tw + u * 9;
    g.strokeStyle = css(l.near, 0.6);
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(x + tw, y - size * 0.6 + wave(n));
    g.lineTo(px, y);
    g.lineTo(x + tw, y + size * 0.6 + wave(n));
    g.stroke();
    g.translate(px, y);
    g.scale(u * 1.2, u * 1.2);
    g.fillStyle = css(mix(l.near, [255, 255, 255], 0.12));
    g.fill(PATHS.plane);
    g.fillStyle = css([255, 255, 255], 0.35 + 0.35 * Math.sin(this.t * 40));
    g.fillRect(9.4, -2.6, 0.5, 5.2);
    g.restore();
  }

  private farShore(g: CanvasRenderingContext2D, l: Light): void {
    const { shore, scale: u } = this.lay;
    const y = shore - 104 * u;
    const x = -this.cam * 0.18;
    const far = farTile();
    this.tile(g, far.body, FAR_TILE, x, y, u, l.far, null, 0.9);
    this.tile(g, far.lit, FAR_TILE, x, y, u, l.farLit, null, 0.75);
    if (l.lit > 0.5) this.tile(g, far.windows, FAR_TILE, x, y, u, l.window, null, (l.lit - 0.4) * 0.7);

    // The causeway: a long bridge in the haze, and the traffic on it.
    const bx = -this.cam * 0.34;
    const top = shore - 9.6 * u;
    g.fillStyle = css(l.bridge);
    g.fillRect(0, top, this.w, 1.5 * u);
    const start = ((bx % 14) + 14) % 14;
    for (let at = start - 14; at * u < this.w; at += 14) {
      g.fillRect(at * u, top, 1.5 * u, shore - top);
      g.beginPath();
      g.moveTo((at + 1.5) * u, shore - 1.5 * u);
      g.quadraticCurveTo((at + 7.7) * u, top - 1.4 * u, (at + 14) * u, shore - 1.5 * u);
      g.lineTo((at + 14) * u, top + u);
      g.lineTo((at + 1.5) * u, top + u);
      g.fill();
    }
    const glow = 0.35 + l.lit * 0.65;
    for (let i = 0; i < 26; i++) {
      const out = i % 2 === 0;
      const lane = (i * BRIDGE_CAR_GAP + (out ? 1 : -1) * this.t * (out ? 13 : 10) + bx) % 520;
      const cx = (((lane + 520) % 520) - 40) * u;
      if (cx < -6 || cx > this.w + 6) continue;
      const cy = top - (out ? 0.3 : 0.9) * u;
      const hue: RGB = out ? [255, 74, 90] : [255, 246, 214];
      g.fillStyle = css(hue, 0.28 * glow);
      g.fillRect(out ? cx - 5 * u : cx, cy - 0.2 * u, 5 * u, 0.9 * u);
      g.fillStyle = css(hue, glow);
      g.fillRect(cx - 0.7 * u, cy - 0.4 * u, 1.5 * u, 1 * u);
    }
    // Haze where it all meets the water.
    const haze = g.createLinearGradient(0, shore - 22 * u, 0, shore);
    haze.addColorStop(0, css(l.sky[4], 0));
    haze.addColorStop(1, css(l.sky[4], this.s.painted ? 0.1 : 0.5));
    g.fillStyle = haze;
    g.fillRect(0, shore - 22 * u, this.w, 22 * u);
  }

  private sprite(kind: 'w' | 'l', key: string, p: Placed, l: Light): Sprite | null {
    const id = `${kind}${key}${p.b.id}${p.d.color}`;
    const known = this.sprites.get(id);
    if (known !== undefined) return known;
    const k = this.lay.scale * this.dpr;
    const made = kind === 'w' ? wallsSprite(p.b, p.d.color, l, k) : lightsSprite(p.b, p.d.color, l, k);
    if (this.sprites.size > 420) this.sprites.clear();
    this.sprites.set(id, made);
    return made;
  }

  private city(g: CanvasRenderingContext2D, l: Light): void {
    const { shore, scale: u } = this.lay;
    const two = this.s.painted ? { a: PAINTED, b: PAINTED, t: 0 } : stopsAt(this.s.hour);
    const name = (x: Light) => String(x.sky[0].join() + x.wall.join());
    for (const p of this.placed) {
      const x = (p.x - this.cam) * u;
      if (x > this.w + 30 * u || x + p.b.width * u < -30 * u) continue;
      const pulse = this.pulses.find((q) => q.areaId === p.d.areaId);
      const drop = this.drops.get(p.b.id);
      const shown = p.b.done ? p.b.floors : p.b.built;
      const walls = this.sprite('w', name(two.a), p, two.a);
      if (shown > 0 && walls) this.stamp(g, walls, p, x, shown, 1, drop);
      if (two.t > 0.02 && two.a !== two.b && shown > 0) {
        const next = this.sprite('w', name(two.b), p, two.b);
        if (next) this.stamp(g, next, p, x, shown, two.t, drop);
      }
      // Lights: windows by the hour, full neon where a job landed today.
      const on = Math.min(1, l.lit * (p.d.lit ? 1 : 0.62) + (pulse ? 1 - pulse.age / 1.8 : 0));
      const lights = this.sprite('l', '', p, two.a);
      if (shown > 0 && lights && on > 0.05 && (l.neon > 0.2 || p.d.lit || pulse)) {
        const flick = p.d.lit && l.neon > 0.5 ? 0.94 + 0.06 * Math.sin(this.t * 9 + p.x) : 1;
        g.globalCompositeOperation = l.neon > 0.5 ? 'lighter' : 'source-over';
        this.stamp(g, lights, p, x, shown, on * flick * (l.neon > 0.5 ? 0.95 : 0.7), drop);
        g.globalCompositeOperation = 'source-over';
      }
      if (!p.b.done) this.site(g, l, p, x, pulse);
      if (pulse && !p.b.done) {
        const k = 1 - pulse.age / 1.8;
        const beam = g.createLinearGradient(0, shore - 120 * u, 0, shore);
        beam.addColorStop(0, css(pulse.color, 0));
        beam.addColorStop(1, css(pulse.color, 0.75 * k));
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = beam;
        const bw = p.b.width * u * (1 + (1 - k) * 0.5);
        g.fillRect(x + (p.b.width * u) / 2 - bw / 2, shore - 120 * u, bw, 120 * u);
        g.globalCompositeOperation = 'source-over';
      }
    }
    if (this.s.heat > 0) this.chopper(g, l);
  }

  /** Stamp the bottom `floors` of a building, whole with its crown once done. */
  private stamp(g: CanvasRenderingContext2D, s: Sprite, p: Placed, x: number, floors: number, alpha: number, drop: number | undefined): void {
    const { shore, scale: u } = this.lay;
    const full = p.b.done;
    const tall = full ? spriteHeight(p.b) : bodyHeight(p.b, floors);
    const cut = Math.min(s.img.height, Math.round(tall * s.k));
    const dx = x - s.pad * u;
    const dw = s.img.width / this.dpr;
    g.globalAlpha = alpha;
    if (drop !== undefined && drop < 0.55 && floors > 1) {
      // The new top floor falls the last stretch and lands with a bounce.
      const top = Math.round((full ? tall - bodyHeight(p.b, floors - 1) : FLOOR_H) * s.k);
      const k = drop / 0.55;
      const fall = k < 0.62 ? 1 - (k / 0.62) ** 2 : 0.09 * Math.sin(((k - 0.62) / 0.38) * Math.PI);
      const rest = cut - top;
      g.drawImage(s.img, 0, s.img.height - rest, s.img.width, rest, dx, shore - rest / this.dpr, dw, rest / this.dpr);
      g.drawImage(s.img, 0, s.img.height - cut, s.img.width, top, dx, shore - cut / this.dpr - fall * 34 * u, dw, top / this.dpr);
    } else {
      g.drawImage(s.img, 0, s.img.height - cut, s.img.width, cut, dx, shore - cut / this.dpr, dw, cut / this.dpr);
    }
    g.globalAlpha = 1;
  }

  /** The site: bare columns for the next few floors, and the crane. */
  private site(g: CanvasRenderingContext2D, l: Light, p: Placed, x: number, pulse: Pulse | undefined): void {
    const { shore, scale: u } = this.lay;
    const w = p.b.width * u;
    const up = p.b.built * FLOOR_H * u;
    const ghost = Math.min(3, p.b.floors - p.b.built);
    const steel = css(mix(l.near, l.nearLit, 0.45), 0.9);
    g.strokeStyle = steel;
    g.lineWidth = Math.max(0.8, 0.45 * u);
    g.beginPath();
    for (let c = 0; c <= 3; c++) {
      const cx = x + (w * c) / 3;
      g.moveTo(cx, shore - up);
      g.lineTo(cx, shore - up - ghost * FLOOR_H * u);
    }
    for (let f = 1; f <= ghost; f++) {
      g.moveTo(x, shore - up - f * FLOOR_H * u);
      g.lineTo(x + w, shore - up - f * FLOOR_H * u);
    }
    g.stroke();

    // The crane: a lattice mast, a jib that swings, a block on its cable.
    const mast = x + w + 3 * u;
    const head = shore - up - 17 * u - ghost * FLOOR_H * u * 0.5;
    const swing = Math.sin(this.t * 0.35 + p.x);
    const jib = 19 * u * (0.45 + 0.55 * Math.abs(swing)) * (swing < 0 ? 1 : -1) * -1;
    g.strokeStyle = css(mix([255, 180, 70], l.near, this.s.painted ? 0.2 : 0.25 + (l.lit > 0.9 ? 0.3 : 0)));
    g.lineWidth = Math.max(0.8, 0.4 * u);
    g.beginPath();
    g.moveTo(mast - 0.7 * u, shore);
    g.lineTo(mast - 0.7 * u, head);
    g.moveTo(mast + 0.7 * u, shore);
    g.lineTo(mast + 0.7 * u, head);
    for (let y = shore, i = 0; y > head + 2 * u; y -= 2.4 * u, i++) {
      g.moveTo(mast + (i % 2 ? 0.7 : -0.7) * u, y);
      g.lineTo(mast + (i % 2 ? -0.7 : 0.7) * u, y - 2.4 * u);
    }
    g.moveTo(mast, head - 4 * u);
    g.lineTo(mast - jib, head);
    g.moveTo(mast, head - 4 * u);
    g.lineTo(mast + jib * 0.38, head);
    g.moveTo(mast, head - 4 * u);
    g.lineTo(mast, head);
    g.moveTo(mast + jib * 0.4, head);
    g.lineTo(mast - jib, head);
    const hook = mast - jib * 0.72;
    const drop = (7 + 4 * Math.sin(this.t * 0.5 + p.x)) * u;
    g.moveTo(hook, head);
    g.lineTo(hook, head + drop);
    g.stroke();
    g.fillStyle = css(rgb(p.d.color));
    g.fillRect(hook - 2.2 * u, head + drop, 4.4 * u, 1.6 * u);
    const blink = Math.sin(this.t * 3 + p.x) > 0.2 || pulse ? 1 : 0.2;
    g.fillStyle = css([255, 70, 90], blink);
    g.beginPath();
    g.arc(mast, head - 4.4 * u, 0.9 * u, 0, Math.PI * 2);
    g.fill();
  }

  /** Heat brings a helicopter out: it sweeps the bay and leaves as it cools. */
  private chopper(g: CanvasRenderingContext2D, l: Light): void {
    const { shore, scale: u } = this.lay;
    const x = this.w * (0.5 + 0.38 * Math.sin(this.t * 0.17));
    const y = shore - (96 + 6 * Math.sin(this.t * 0.7)) * u;
    const dir = Math.cos(this.t * 0.17) >= 0 ? 1 : -1;
    const aim = x + Math.sin(this.t * 0.9) * 34 * u;
    const beam = g.createLinearGradient(x, y, aim, shore);
    beam.addColorStop(0, css([236, 244, 255], 0.16 + 0.06 * this.s.heat));
    beam.addColorStop(1, css([236, 244, 255], 0));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(aim - 12 * u, shore);
    g.lineTo(aim + 12 * u, shore);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.translate(x, y);
    g.scale(u * dir, u);
    g.fillStyle = css(l.near);
    g.fill(PATHS.chopper);
    g.fillStyle = css(l.near, 0.55);
    const blade = 7 * Math.abs(Math.cos(this.t * 31)) + 1.5;
    g.fillRect(-blade, -3.4, blade * 2, 0.45);
    g.fillStyle = Math.sin(this.t * 6) > 0 ? 'rgb(255 60 90)' : 'rgb(90 170 255)';
    g.fillRect(-0.5, 1.4, 1, 0.8);
    g.restore();
  }

  private fireworks(g: CanvasRenderingContext2D): void {
    if (this.shells.length === 0 && this.sparks.length === 0) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const s of this.shells) {
      const tail = g.createLinearGradient(0, s.y, 0, s.y + 26);
      tail.addColorStop(0, css([255, 236, 200], 0.95));
      tail.addColorStop(1, css(s.color, 0));
      g.fillStyle = tail;
      g.fillRect(s.x - 1, s.y, 2, 26);
    }
    g.lineCap = 'round';
    for (const p of this.sparks) {
      const k = 1 - p.age / p.ttl;
      const tw = p.age > p.ttl * 0.6 ? 0.5 + 0.5 * Math.sin(p.age * 50 + p.vx) : 1;
      g.strokeStyle = css(p.color, Math.min(1, k * 1.7) * tw);
      g.lineWidth = p.size * (0.6 + k * 0.7);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07);
      g.stroke();
    }
    g.restore();
  }

  private water(g: CanvasRenderingContext2D, l: Light): void {
    const { w, dpr } = this;
    const { shore, wall, scale: u } = this.lay;
    const deep = wall - shore;
    const bg = g.createLinearGradient(0, shore, 0, wall);
    bg.addColorStop(0, css(l.waterTop));
    bg.addColorStop(1, css(l.waterBottom));
    g.fillStyle = bg;
    g.fillRect(0, shore - 0.5, w, deep + 1);

    // The mirror: the picture above, upside down, in slats that sway more the
    // nearer they are.
    const row = Math.max(1.5, u * 1.05);
    const stretch = Math.min(2.4, (shore * 0.9) / deep, 118 * u / deep);
    for (let y = 0; y < deep; y += row) {
      const near = y / deep;
      const src = shore - (y + row) * stretch;
      if (src < 0) break;
      const sway = Math.sin(y * 0.42 / u + this.t * 1.9) * (0.25 + near * 0.9) * u * 0.6 + Math.sin(y * 1.9 / u - this.t * 3.1) * (0.2 + near * 0.7) * u * 0.55;
      g.globalAlpha = l.mirror * (1 - near * 0.62);
      g.drawImage(this.above, 0, src * dpr, this.above.width, Math.max(1, row * stretch * dpr), sway, shore + y, w, row + 0.6);
    }
    g.globalAlpha = 1;

    // The sun's or moon's path, in broken, shimmering bands.
    const orb = this.orb();
    if (orb) {
      g.save();
      g.globalCompositeOperation = l.stars > 0.5 ? 'lighter' : 'source-over';
      const n = Math.ceil(deep / (u * 1.7));
      for (let i = 0; i < n; i++) {
        const near = i / n;
        const y = shore + 1 + i * u * 1.7;
        const half = u * ((orb.moon ? 4 : 9) + near * (orb.moon ? 16 : 34));
        for (let k = 0; k < 5; k++) {
          const ph = this.t * (0.9 + k * 0.23) + i * 1.9 + k * 2.4;
          const cx = orb.x + Math.sin(ph) * half * 0.62 + Math.sin(ph * 0.37 + k) * half * 0.3;
          const len = half * (0.16 + 0.24 * Math.abs(Math.sin(ph * 1.7)));
          g.fillStyle = css(l.glint, (orb.moon ? 0.34 : 0.62) * (1 - near * 0.45) * (0.45 + 0.55 * Math.abs(Math.sin(ph * 0.8))));
          g.fillRect(cx - len, y, len * 2, Math.max(0.8, u * 0.55));
        }
      }
      g.restore();
    }
    // Loose sparkles, and a bright line where the shore meets the bay.
    for (let i = 0; i < 26; i++) {
      const tw = Math.sin(this.t * 2.2 + i * 2.1);
      if (tw < 0.55) continue;
      const x = ((i * 83.7 - this.cam * u * 0.6) % w + w) % w;
      const y = shore + 2 + (((i * 47) % 100) / 100) * (deep - 3);
      g.fillStyle = css(l.glint, (tw - 0.55) * 1.5);
      g.fillRect(x, y, u * 2.2, Math.max(0.8, u * 0.4));
    }
    g.fillStyle = css(l.glint, 0.4);
    g.fillRect(0, shore - 0.4, w, Math.max(0.7, u * 0.35));
  }

  private boats(g: CanvasRenderingContext2D, l: Light): void {
    const { shore, wall, scale: u } = this.lay;
    const deep = wall - shore;
    // A sailboat far out, barely moving.
    const sx = ((((420 - this.cam * 0.7 - this.t * 0.8) % 700) + 700) % 700 - 60) * u;
    g.save();
    g.translate(sx, shore + deep * 0.16);
    g.rotate(Math.sin(this.t * 0.9) * 0.03);
    g.scale(u * 1.3, u * 1.3);
    g.fillStyle = css(l.near, 0.9);
    g.fill(PATHS.hull);
    g.fillStyle = css(mix(l.cloudLit, l.sky[4], 0.4));
    g.fill(PATHS.sails);
    g.restore();

    // A night cruiser strung with lights, the other way.
    const cx = (((this.t * 2.6 + 90 - this.cam * 0.8) % 820 + 820) % 820 - 130) * u;
    g.save();
    g.translate(cx, shore + deep * 0.34);
    g.scale(u * 1.15, u * 1.15);
    g.fillStyle = css(mix(l.cloudLit, l.near, l.lit > 0.9 ? 0.75 : 0.2));
    g.fill(PATHS.cruiser);
    g.fillStyle = css(l.window, 0.35 + 0.65 * l.lit);
    for (let i = 0; i < 9; i++) g.fillRect(5 + i * 3, -3.1, 1.6, 0.9);
    for (let i = 0; i < 6; i++) g.fillRect(9 + i * 3, -5.6, 1.6, 0.9);
    g.restore();

    // The speedboat. Now and then it cruises by; a job sends it past flat out.
    const dash = this.dash;
    const lap = 260;
    const run = dash ? -50 + (dash.age / 3.1) * (this.span + 110) : ((this.t * 17) % lap) - 50;
    if (run < this.span + 60) {
      const bounce = dash ? Math.abs(Math.sin(this.t * 7)) * 2.4 : Math.sin(this.t * 2.4) * 0.5;
      drawSpeedboat(g, run * u, shore + deep * 0.62 - bounce * u, u * (dash ? 1.5 : 1.3), dash ? 1 : 0.5, this.t, l, dash?.color ?? this.s.accent);
    }
  }

  private promenade(g: CanvasRenderingContext2D, l: Light): void {
    const { w, h } = this;
    const { wall, scale: u } = this.lay;
    const k = u * 1.25 * this.lay.front;
    const cam = this.cam * 1.55;
    const ground = wall + 8 * k;
    const near = css(l.near);
    // Railing, then the road along the front.
    g.fillStyle = near;
    g.fillRect(0, wall - 4.4 * k, w, 0.9 * k);
    const post = ((-cam % 3.6) + 3.6) % 3.6;
    for (let x = post * k; x < w; x += 3.6 * k) g.fillRect(x, wall - 4.4 * k, 0.6 * k, 4.6 * k);
    const road = g.createLinearGradient(0, wall, 0, Math.max(wall + 1, h));
    road.addColorStop(0, css(mix(l.near, l.nearLit, 0.16)));
    road.addColorStop(0.5, near);
    road.addColorStop(1, near);
    g.fillStyle = road;
    g.fillRect(0, wall, w, h - wall);
    g.fillStyle = css(l.nearLit, 0.75);
    g.fillRect(0, wall, w, Math.max(0.8, 0.5 * k));

    // A convertible cruising the front, both ways, headlights on after dark.
    const lapA = 330;
    const a = ((this.t * 34) % lapA) - 40;
    drawCar(g, a * k, ground - 1.2 * k, k * 1.25, 1, this.t, l, this.s.accent);
    const b = lapA - ((this.t * 26 + 150) % (lapA * 1.4)) - 20;
    drawCar(g, b * k, ground + 2.2 * k, k * 1.4, -1, this.t, l, '#4ce0e8');

    // Palms and lamps, repeating along the front. Crowns lean with the wind.
    const period = 236;
    for (let base = Math.floor(cam / period) * period - period; (base - cam) * k < w; base += period) {
      for (const lamp of [52, 170]) {
        const x = (base + lamp - cam) * k;
        if (x < -40 * k || x > w + 40 * k) continue;
        if (l.lit > 0.6) {
          const pool = g.createRadialGradient(x, ground - 27 * k, 0, x, ground - 27 * k, 16 * k);
          pool.addColorStop(0, css([255, 226, 176], 0.5 * l.lit));
          pool.addColorStop(1, css([255, 226, 176], 0));
          g.fillStyle = pool;
          g.fillRect(x - 16 * k, ground - 43 * k, 32 * k, 32 * k);
        }
        g.save();
        g.translate(x, ground);
        g.scale(k, k);
        g.fillStyle = near;
        g.fill(PATHS.lampPost);
        g.fillStyle = css(l.lit > 0.6 ? [255, 236, 200] : l.near);
        g.fill(PATHS.lampGlobes);
        g.restore();
      }
      palmsOf().forEach((p, i) => {
        const x = (base + p.at - cam) * k;
        if (x < -60 * k || x > w + 60 * k) return;
        const gust = Math.sin(this.t * 0.9 + i * 1.3) * 0.022 + Math.sin(this.t * 2.3 + i) * 0.012;
        drawPalmTrunk(g, p, x, ground, k, l);
        const crown = crownSprite(p, k * this.dpr, css(l.near), css(l.nearLit, 0.5));
        if (!crown) return;
        g.save();
        g.translate(x + p.lean * k, ground - p.height * k);
        g.rotate(gust);
        g.drawImage(crown.img, -crown.r * k, -crown.r * k, crown.r * 2 * k, crown.r * 2 * k);
        g.restore();
      });
    }
  }
}
