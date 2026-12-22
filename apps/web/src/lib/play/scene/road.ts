// The coast road, seen from behind your own car. A flat road bent in
// perspective: a point `d` ahead is drawn at 1/d of its size, and the road's
// sideways shape is a slow wave measured against the way the car is facing, so
// the bends swing the horizon the way a real one does. The city you built
// stands at the end of it and comes closer as the trip goes on.
//
// Buildings, palms and signs are pictures drawn once and stamped each frame.

import type { Building, District } from '../city';
import { PW_DISPLAY_FONT } from '../palette';
import { lightsSprite, spriteHeight, wallsSprite, type Sprite } from './buildings';
import { crownSprite, drawPalmTrunk, palmsOf } from './props';
import { css, lightAt, mix, moonAt, rgb, sunAt, type Light, type RGB } from './sky';

export interface RoadState {
  districts: District[];
  hour: number;
  /** The car's paint. */
  accent: string;
  /** 0 to 1: how far along the trip is, which is how near the city stands. */
  along: number;
  /** 0 parked, 1 cruising. */
  speed: number;
  /** Billboards passed on the way, in turn. */
  signs: string[];
  /** On the number plate. */
  plate: string;
  /** How much of the foot of the picture is covered, 0 to 1: the car pulls
   *  ahead to stay in view above it. */
  covered: number;
  /** Fireworks over the city. */
  party: boolean;
}

const HALF = 0.76;
const NEAR = 0.92;
const FAR = 120;
const SLOT = 6.5;
const CRUISE = 13;

const bend = (z: number): number => 7 * Math.sin(z / 42) + 11 * Math.sin(z / 97 + 1.3);
const slope = (z: number): number => (7 / 42) * Math.cos(z / 42) + (11 / 97) * Math.cos(z / 97 + 1.3);

function noise(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const WHITE: RGB = [255, 255, 255];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  color: string;
}

export class Road {
  private g: CanvasRenderingContext2D | null;
  private s: RoadState = { districts: [], hour: 19, accent: '#ff3d7f', along: 0, speed: 0, signs: [], plate: 'HARMONY', covered: 0, party: false };
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private running = false;
  private t = 0;
  private z = 0;
  private pace = 0;
  private near = 0;
  private lead = 1.36;
  private x = 0.36;
  private lean = 0;
  private aim = 0.36;
  private sparks: Spark[] = [];
  private nextShell = 0;
  private light!: Light;
  private lightKey = '';
  private skyline: { walls: HTMLCanvasElement; lights: HTMLCanvasElement; w: number; h: number } | null = null;
  private roadside: Array<{ walls: Sprite; lights: Sprite | null; b: Building }> = [];
  private palms: HTMLCanvasElement[] = [];
  private boards = new Map<string, HTMLCanvasElement>();
  /** Lower when nobody is touching the screen, to go easy on the battery. */
  fps = 60;

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.g = canvas.getContext('2d', { alpha: false });
  }

  resize(w: number, h: number): void {
    if (w < 1 || h < 1) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.lightKey = '';
    this.boards.clear();
    if (!this.running) this.draw();
  }

  set(next: Partial<RoadState>): void {
    const was = this.s;
    this.s = { ...was, ...next };
    if (this.s.districts !== was.districts) this.lightKey = '';
    if (this.still) {
      this.near = this.s.along;
      this.lead = this.leadFor();
      this.draw();
    }
  }

  /** Lean towards a lane: -1 is the sea wall, 1 the verge. */
  steer(to: number): void {
    this.aim = Math.max(-0.42, Math.min(0.5, to * 0.5));
  }

  start(): void {
    if (this.running || this.still) return this.still ? this.draw() : undefined;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  destroy(): void {
    this.stop();
    this.boards.clear();
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const gap = now - this.last;
    if (gap < 1000 / this.fps - 4) return;
    this.last = now;
    const dt = Math.min(0.1, gap / 1000);
    this.t += dt;
    this.pace += (this.s.speed - this.pace) * Math.min(1, dt * 0.9);
    this.near += (this.s.along - this.near) * Math.min(1, dt * 0.8);
    this.lead += (this.leadFor() - this.lead) * Math.min(1, dt * 3);
    this.z += this.pace * CRUISE * dt;
    const pull = this.aim - this.x;
    this.x += pull * Math.min(1, dt * 2.6);
    this.lean += (pull * 0.5 + (slope(this.z + 6) - slope(this.z)) * 1.6 * this.pace - this.lean) * Math.min(1, dt * 5);
    this.draw();
  };

  // ── Pictures ─────────────────────────────────────────────────────────────

  /** How far ahead the car sits, so its wheels clear whatever covers the
   *  foot of the screen. */
  private leadFor(): number {
    const clear = Math.max(0.18, (0.55 - this.s.covered) / 0.55 - 0.04);
    return Math.max(1.36, 1 / clear);
  }

  private repaint(): void {
    const key = `${(Math.round(this.s.hour * 5) / 5).toFixed(1)}|${this.w}`;
    if (key === this.lightKey) return;
    this.lightKey = key;
    this.light = lightAt(this.s.hour);
    this.boards.clear();
    const l = this.light;

    // The skyline: the tallest of each district, highest in the middle.
    const all = this.s.districts.flatMap((d) => d.buildings.filter((b) => b.built > 0).map((b) => ({ b, d })));
    all.sort((a, b) => b.b.built - a.b.built);
    const row: typeof all = [];
    for (const [i, x] of all.slice(0, 17).entries()) i % 2 ? row.push(x) : row.unshift(x);
    // unshift/push puts the tallest inside and the rest out to either side.
    const k = Math.min(4, 2.1 * this.dpr);
    const wide = row.reduce((n, x) => n + x.b.width + 1.4, 0) + 20;
    const tall = Math.max(20, ...row.map((x) => spriteHeight(x.b)));
    const sheet = () => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(wide * k);
      c.height = Math.ceil(tall * k);
      return c;
    };
    const walls = sheet();
    const lights = sheet();
    const gw = walls.getContext('2d');
    const gl = lights.getContext('2d');
    this.roadside = [];
    if (gw && gl) {
      let x = 10;
      const stamp = (g: CanvasRenderingContext2D, s: Sprite | null, b: Building) => {
        if (!s) return;
        const part = b.done ? s.img.height : Math.round((b.built * 2.7 + 1.5) * s.k);
        g.drawImage(s.img, 0, s.img.height - part, s.img.width, part, (x - s.pad) * k, walls.height - part, s.img.width, part);
      };
      for (const { b, d } of row) {
        const ws = wallsSprite(b, d.color, l, k);
        const ls = lightsSprite(b, d.color, l, k);
        stamp(gw, ws, b);
        stamp(gl, ls, b);
        if (ws && b.done && b.style !== 'house') this.roadside.push({ walls: ws, lights: ls, b });
        x += b.width + 1.4;
      }
    }
    this.skyline = { walls, lights, w: wide, h: tall };

    const pk = Math.min(4, 2.4 * this.dpr);
    this.palms = palmsOf()
      .slice(0, 3)
      .map((p) => {
        const c = document.createElement('canvas');
        const r = 33 * p.s;
        c.width = Math.ceil((r * 2 + Math.abs(p.lean)) * pk);
        c.height = Math.ceil((p.height + r) * pk);
        const g = c.getContext('2d');
        if (g) {
          const foot = p.lean > 0 ? r : r - p.lean;
          drawPalmTrunk(g, p, foot * pk, c.height, pk, l);
          const crown = crownSprite(p, pk, css(l.near), css(l.nearLit));
          if (crown) g.drawImage(crown.img, (foot + p.lean) * pk - crown.r * pk, c.height - p.height * pk - crown.r * pk);
        }
        return c;
      });
  }

  /** A billboard, lettered once. */
  private board(text: string): HTMLCanvasElement {
    const known = this.boards.get(text);
    if (known) return known;
    const c = document.createElement('canvas');
    c.width = 520;
    c.height = 300;
    const g = c.getContext('2d');
    if (g) {
      const l = this.light;
      g.fillStyle = css(l.near);
      g.fillRect(0, 0, 520, 300);
      const face = g.createLinearGradient(0, 0, 520, 300);
      const ac = rgb(this.s.accent);
      face.addColorStop(0, css(mix(ac, WHITE, 0.12)));
      face.addColorStop(1, css(mix(ac, [40, 8, 70], 0.62)));
      g.fillStyle = face;
      g.fillRect(12, 12, 496, 276);
      g.strokeStyle = 'rgb(255 255 255 / 0.75)';
      g.lineWidth = 3;
      g.strokeRect(26, 26, 468, 248);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // The largest type that fits in four lines.
      let size = 84;
      let lines: string[] = [];
      for (; size > 26; size -= 6) {
        g.font = `${size}px ${PW_DISPLAY_FONT}`;
        lines = [];
        let line = '';
        for (const word of text.split(/\s+/)) {
          const more = line ? `${line} ${word}` : word;
          if (g.measureText(more).width > 430 && line) {
            lines.push(line);
            line = word;
          } else line = more;
        }
        lines.push(line);
        if (lines.length * size * 1.08 < 226 && lines.every((x) => g.measureText(x).width <= 440)) break;
      }
      lines.forEach((x, i) => g.fillText(x, 260, 153 + (i - (lines.length - 1) / 2) * size * 1.08));
    }
    this.boards.set(text, c);
    return c;
  }

  // ── The picture ──────────────────────────────────────────────────────────

  draw(): void {
    const { g, w, h, dpr } = this;
    if (!g || w < 1) return;
    this.repaint();
    const l = this.light;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const shake = this.pace > 0.1 ? Math.sin(this.t * 1.7) * 1.4 : 0;
    const hz = Math.round(h * 0.45) + shake;
    const G = h - hz;
    const K = G * NEAR;
    const cx = w / 2;
    const turn = slope(this.z);
    /** The road's middle, `d` ahead, in screen pixels. */
    const mid = (d: number) => cx + ((bend(this.z + d) - bend(this.z) - turn * d - this.x * 0.55) * K) / d;
    const at = (d: number, x: number) => mid(d) + (x * K) / d;
    const y = (d: number) => hz + K / d;
    const cityX = cx - turn * K * 0.55;

    this.sky(g, l, hz, cityX);
    this.city(g, l, hz, cityX);
    this.ground(g, l, hz, G, K, at, y);
    this.things(g, l, K, at, y);
    const cd = NEAR * this.lead;
    this.car(g, l, at(cd, this.x), y(cd), (K / cd) * 0.56);
    // A shade at either end, so the words read over any light.
    const top = g.createLinearGradient(0, 0, 0, h * 0.34);
    top.addColorStop(0, 'rgb(8 4 20 / 0.55)');
    top.addColorStop(1, 'rgb(8 4 20 / 0)');
    g.fillStyle = top;
    g.fillRect(0, 0, w, h * 0.34);
  }

  private sky(g: CanvasRenderingContext2D, l: Light, hz: number, cityX: number): void {
    const { w } = this;
    const bg = g.createLinearGradient(0, 0, 0, hz);
    [0, 0.34, 0.6, 0.82, 1].forEach((p, i) => bg.addColorStop(p, css(l.sky[i])));
    g.fillStyle = bg;
    g.fillRect(0, 0, w, hz + 1);
    const pan = (cityX - w / 2) * 0.6;
    if (l.stars > 0.02) {
      for (let i = 0; i < 90; i++) {
        const sx = (((i * 137.5) % 997) / 997) * w * 1.4 - w * 0.2 + pan * 0.5;
        const sy = ((i * 71.3) % 613) / 613;
        g.fillStyle = css(WHITE, l.stars * (1 - sy) * (i % 3 ? 0.9 : 0.55 + 0.4 * Math.sin(this.t * 1.4 + i)));
        const r = i % 11 === 0 ? 1.7 : 1;
        g.fillRect(sx, sy * hz * 0.8, r, r);
      }
    }
    // The sun waits at the end of the road; after dark it is the moon.
    const sun = sunAt(this.s.hour);
    const moon = sun ? null : moonAt(this.s.hour);
    const r = Math.min(w * 0.23, 150) * (sun ? (sun.up < 0.5 ? 1 : 0.5) : 0.26);
    const oy = sun ? hz - Math.min(hz * 0.72, sun.up * hz * 0.9) - r * 0.42 : hz - (0.35 + (moon?.up ?? 0.5) * 0.35) * hz;
    const ox = cityX + (sun ? 0 : w * 0.24);
    const halo = g.createRadialGradient(ox, oy, 0, ox, oy, w * 0.9);
    halo.addColorStop(0, css(l.rim, sun ? 0.65 : 0.3));
    halo.addColorStop(0.35, css(l.rim, sun ? 0.22 : 0.08));
    halo.addColorStop(1, css(l.rim, 0));
    g.fillStyle = halo;
    g.fillRect(0, 0, w, hz);
    const disc = g.createLinearGradient(0, oy - r, 0, oy + r);
    disc.addColorStop(0, css(l.sun));
    disc.addColorStop(1, css(sun ? l.rim : l.sun));
    g.save();
    g.beginPath();
    g.arc(ox, oy, r, 0, Math.PI * 2);
    if (sun && sun.up < 0.5) {
      // Cut into slats that widen towards the water.
      g.clip();
      g.fillStyle = disc;
      let from = oy - r;
      for (let i = 0; i < 7; i++) {
        const cut = oy + r * (0.02 + i * 0.16);
        g.fillRect(ox - r, from, r * 2, cut - from);
        from = cut + r * (0.022 + i * 0.013);
      }
    } else {
      g.fillStyle = disc;
      g.fill();
    }
    g.restore();
    // Long flat clouds.
    for (let i = 0; i < 6; i++) {
      const cw = w * (0.5 + noise(i) * 0.6);
      const x = ((noise(i + 9) * w * 2 + this.t * (2 + i) * 0.8 + pan * 0.8) % (w * 2.2)) - w * 0.6;
      const cy = hz * (0.36 + i * 0.085);
      g.fillStyle = css(mix(l.cloud, l.cloudLit, i / 6), 0.28);
      g.beginPath();
      g.ellipse(x, cy, cw / 2, 3 + noise(i + 4) * 5, 0, 0, Math.PI * 2);
      g.ellipse(x + cw * 0.18, cy + 5, cw / 3, 2.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  private city(g: CanvasRenderingContext2D, l: Light, hz: number, cityX: number): void {
    const { w } = this;
    const c = this.skyline;
    // A far line of hills and trees, so the horizon is never bare.
    g.fillStyle = css(mix(l.far, l.sky[4], 0.35));
    g.beginPath();
    g.moveTo(0, hz + 1);
    for (let x = 0; x <= w + 12; x += 12) {
      const q = (x - cityX) / 90;
      g.lineTo(x, hz - 5 - 5 * (Math.sin(q * 1.3) + Math.sin(q * 2.9 + 2)) * 0.6 - 4);
    }
    g.lineTo(w, hz + 1);
    g.fill();
    if (!c || c.walls.width < 2) return;
    const near = 0.62 + 0.95 * this.near * this.near * (3 - 2 * this.near);
    const k = near * Math.min(1.35, 0.82 + w / 1600);
    const dw = c.w * k;
    const dh = c.h * k;
    if (l.neon > 0.2) {
      const glow = g.createRadialGradient(cityX, hz, 0, cityX, hz, dw * 0.6);
      glow.addColorStop(0, css(rgb(this.s.accent), 0.3 * l.neon));
      glow.addColorStop(1, css(rgb(this.s.accent), 0));
      g.fillStyle = glow;
      g.fillRect(cityX - dw * 0.6, hz - dw * 0.6, dw * 1.2, dw * 0.6);
    }
    g.drawImage(c.walls, cityX - dw / 2, hz - dh + 1, dw, dh);
    if (l.neon > 0.2) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, l.lit);
      g.drawImage(c.lights, cityX - dw / 2, hz - dh + 1, dw, dh);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    // Haze at its feet.
    const haze = g.createLinearGradient(0, hz - 22, 0, hz);
    haze.addColorStop(0, css(l.sky[4], 0));
    haze.addColorStop(1, css(l.sky[4], 0.55));
    g.fillStyle = haze;
    g.fillRect(0, hz - 22, w, 23);
    if (this.s.party) this.fireworks(g, cityX, hz, dh);
  }

  private fireworks(g: CanvasRenderingContext2D, cx: number, hz: number, tall: number): void {
    if (!this.still && this.t > this.nextShell && this.sparks.length < 160) {
      this.nextShell = this.t + 0.45 + Math.random() * 0.5;
      const x = cx + (Math.random() - 0.5) * this.w * 0.8;
      const y = Math.max(60, hz - tall * 0.8 - Math.random() * hz * 0.4);
      const color = [this.s.accent, '#ffd27a', '#4ce0e8', '#ff6be0', '#ffffff'][Math.floor(Math.random() * 5)];
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2;
        const v = 46 + Math.random() * 26;
        this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, color });
      }
    }
    const dt = 1 / this.fps;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineWidth = 1.8;
    for (const s of this.sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.975;
      s.vy = s.vy * 0.975 + 26 * dt;
      g.globalAlpha = Math.max(0, 1 - s.age / 1.5);
      g.strokeStyle = s.color;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(s.x - s.vx * 0.09, s.y - s.vy * 0.09);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    this.sparks = this.sparks.filter((s) => s.age < 1.5);
  }

  private ground(
    g: CanvasRenderingContext2D,
    l: Light,
    hz: number,
    G: number,
    K: number,
    at: (d: number, x: number) => number,
    y: (d: number) => number,
  ): void {
    const { w, h } = this;
    // The sea on the left, all the way to the horizon.
    const sea = g.createLinearGradient(0, hz, 0, h);
    sea.addColorStop(0, css(l.waterTop));
    sea.addColorStop(0.5, css(mix(l.waterTop, l.waterBottom, 0.65)));
    sea.addColorStop(1, css(l.waterBottom));
    g.fillStyle = sea;
    g.fillRect(0, hz, w, G);
    g.fillStyle = css(l.glint, 0.4);
    for (let i = 0; i < 46; i++) {
      const d = 1.4 + ((i * 2.7 - this.z * 0.9) % 90 + 90) % 90;
      const gx = at(d, -2.6 - noise(i) * 26);
      const wide = ((0.5 + noise(i + 50)) * K) / d;
      if (gx < -wide || gx > w) continue;
      g.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(this.t * 1.5 + i));
      g.fillRect(gx - wide / 2, y(d), wide, Math.max(0.7, 14 / d));
    }
    g.globalAlpha = 1;

    // Everything else is drawn as ribbons that follow the road.
    const ds: number[] = [];
    for (let d = NEAR * 0.97; d < FAR; d *= 1.09) ds.push(d);
    const ribbon = (a: number, b: number | null, fill: string | CanvasGradient) => {
      g.fillStyle = fill;
      g.beginPath();
      ds.forEach((d, i) => (i ? g.lineTo(at(d, a), y(d)) : g.moveTo(at(d, a), y(d))));
      if (b == null) {
        g.lineTo(w + 40, hz);
        g.lineTo(w + 40, h + 40);
      } else for (let i = ds.length - 1; i >= 0; i--) g.lineTo(at(ds[i], b), y(ds[i]));
      g.closePath();
      g.fill();
    };
    /** Pieces of a ribbon, spaced along the road. */
    const dashes = (a: number, b: number, every: number, long: number, fill: string, far = 70) => {
      g.fillStyle = fill;
      g.beginPath();
      for (let s = Math.floor(this.z / every) * every; s < this.z + far; s += every) {
        const d0 = Math.max(NEAR * 0.97, s - this.z);
        const d1 = s + long - this.z;
        if (d1 <= d0) continue;
        g.moveTo(at(d0, a), y(d0));
        g.lineTo(at(d0, b), y(d0));
        g.lineTo(at(d1, b), y(d1));
        g.lineTo(at(d1, a), y(d1));
      }
      g.fill();
    };

    const green = mix(l.near, l.nearLit, l.lit > 0.7 && l.neon < 0.2 ? 0.7 : 0.34);
    const land = g.createLinearGradient(0, hz, 0, h);
    land.addColorStop(0, css(mix(green, l.sky[4], 0.45)));
    land.addColorStop(0.25, css(green));
    land.addColorStop(1, css(mix(green, l.near, 0.45)));
    ribbon(-1.2, null, land);
    dashes(1.1, 30, 7, 3.5, css(WHITE, 0.035), 90);
    const sand = mix(mix(l.cloudLit, l.sun, 0.4), l.near, 0.28 + 0.34 * l.neon);
    ribbon(-1.32, -0.8, css(sand));
    ribbon(0.8, 1.12, css(sand));

    const tar = mix(l.near, [96, 88, 122], 0.42);
    const road = g.createLinearGradient(0, hz, 0, h);
    road.addColorStop(0, css(mix(tar, l.sky[4], 0.5)));
    road.addColorStop(0.2, css(tar));
    road.addColorStop(1, css(mix(tar, l.near, 0.4)));
    ribbon(-HALF, HALF, road);
    // The low light lying along it, brightest where the road meets the sky.
    const sx = at(9, 0);
    const shine = g.createRadialGradient(sx, hz, 0, sx, hz, G * 0.62);
    shine.addColorStop(0, css(l.rim, 0.6));
    shine.addColorStop(0.4, css(l.rim, 0.2));
    shine.addColorStop(1, css(l.rim, 0));
    g.globalCompositeOperation = 'lighter';
    ribbon(-HALF, HALF, shine);
    g.globalCompositeOperation = 'source-over';

    dashes(-HALF - 0.06, -HALF, 1.6, 0.8, css(rgb('#ffffff'), 0.9), 34);
    dashes(-HALF - 0.06, -HALF, 1.6, 1.6, css(rgb(this.s.accent), 0.45), 60);
    dashes(HALF, HALF + 0.06, 1.6, 0.8, css(rgb('#ffffff'), 0.9), 34);
    dashes(HALF, HALF + 0.06, 1.6, 1.6, css(rgb(this.s.accent), 0.45), 60);
    dashes(-0.02, 0.02, 3.2, 1.5, css(mix([255, 226, 150], WHITE, 0.3), 0.95), 60);

    if (l.neon > 0.4) {
      // Neon along both kerbs after dark.
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = css(rgb(this.s.accent), 0.5 * l.neon);
      for (const side of [-HALF - 0.06, HALF + 0.06]) {
        g.lineWidth = 2.4;
        g.beginPath();
        ds.forEach((d, i) => (i ? g.lineTo(at(d, side), y(d)) : g.moveTo(at(d, side), y(d))));
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  /** What stands beside the road and what drives on it, furthest first. */
  private things(g: CanvasRenderingContext2D, l: Light, K: number, at: (d: number, x: number) => number, y: (d: number) => number): void {
    const { w } = this;
    const { signs } = this.s;
    const list: Array<{ d: number; draw: () => void }> = [];
    const first = Math.ceil((this.z + NEAR * 0.6) / SLOT);
    const fade = (d: number) => Math.min(1, (FAR * 0.85 - d) / 26);
    for (let i = first; i * SLOT < this.z + FAR * 0.8; i++) {
      const d = i * SLOT - this.z;
      const u = K / d;
      const foot = y(d);
      // The sea side: palms on the wall, and lamps between them.
      if (i % 2 === 0) {
        list.push({ d, draw: () => this.palm(g, i, at(d, -1.12), foot, u * (2.3 + noise(i) * 0.7), fade(d)) });
      } else {
        list.push({ d, draw: () => this.lamp(g, l, at(d, -0.98), foot, u, 1, fade(d)) });
      }
      // The land side: one of your own buildings, a sign, or more palms.
      if (i % 9 === 4 && signs.length > 0) {
        const text = signs[Math.floor(i / 9) % signs.length];
        list.push({
          d: d + 0.02,
          draw: () => {
            const c = this.board(text);
            const bw = u * 1.55;
            const bh = (bw * 300) / 520;
            const x = at(d, 1.02);
            g.globalAlpha = fade(d);
            g.fillStyle = css(l.near);
            g.fillRect(x + bw * 0.16, foot - u * 1.5, u * 0.05, u * 1.5);
            g.fillRect(x + bw * 0.8, foot - u * 1.5, u * 0.05, u * 1.5);
            g.drawImage(c, x, foot - u * 0.62 - bh, bw, bh);
            g.globalAlpha = 1;
          },
        });
      } else if (i % 3 === 0 && this.roadside.length > 0) {
        const s = this.roadside[Math.floor(i / 3) % this.roadside.length];
        list.push({
          d: d + 0.05,
          draw: () => {
            const k = u * 0.105;
            const tall = s.walls.img.height / s.walls.k;
            const wide = s.walls.img.width / s.walls.k;
            const x = at(d, 1.7) - s.walls.pad * k;
            if (x > w) return;
            g.globalAlpha = fade(d);
            g.drawImage(s.walls.img, x, foot - tall * k, wide * k, tall * k);
            if (s.lights && l.neon > 0.2) {
              g.globalCompositeOperation = 'lighter';
              g.globalAlpha = fade(d) * l.lit;
              g.drawImage(s.lights.img, x, foot - tall * k, wide * k, tall * k);
              g.globalCompositeOperation = 'source-over';
            }
            g.globalAlpha = 1;
          },
        });
      } else {
        list.push({ d, draw: () => this.palm(g, i + 7, at(d, 1.3 + noise(i + 3) * 0.5), foot, u * (1.9 + noise(i + 5) * 0.9), fade(d)) });
        if (i % 4 === 1) list.push({ d, draw: () => this.lamp(g, l, at(d, 0.98), foot, u, -1, fade(d)) });
      }
    }
    // Other people out for a drive: three coming the other way, one ahead.
    const paints = ['#4ce0e8', '#ffb938', '#f4f4fa', '#8be04e'];
    for (let i = 0; i < 3; i++) {
      const span = 150 + i * 23;
      const d = span - ((this.t * (7 + this.pace * CRUISE) + i * 61) % span) + 0.5;
      if (d < NEAR * 0.7 || d > 80) continue;
      list.push({ d, draw: () => this.other(g, l, at(d, -0.38), y(d), (K / d) * 0.52, paints[i], true) });
    }
    const ahead = 13 + 5 * Math.sin(this.t * 0.11);
    list.push({ d: ahead, draw: () => this.other(g, l, at(ahead, 0.38), y(ahead), (K / ahead) * 0.52, paints[3], false) });

    list.sort((a, b) => b.d - a.d);
    for (const x of list) x.draw();
  }

  private palm(g: CanvasRenderingContext2D, i: number, x: number, foot: number, tall: number, alpha: number): void {
    const p = this.palms[Math.abs(i) % this.palms.length];
    if (!p) return;
    const k = tall / p.height;
    const wide = p.width * k;
    if (x < -wide || x > this.w + wide) return;
    g.globalAlpha = Math.max(0, alpha);
    g.save();
    g.translate(x, foot);
    // The wind, and every other one facing the other way.
    g.transform(1, 0, Math.sin(this.t * 0.9 + i) * 0.012, 1, 0, 0);
    if (i % 4 < 2) g.scale(-1, 1);
    g.drawImage(p, -wide * 0.44, -tall, wide, tall);
    g.restore();
    g.globalAlpha = 1;
  }

  private lamp(g: CanvasRenderingContext2D, l: Light, x: number, foot: number, u: number, dir: 1 | -1, alpha: number): void {
    const tall = u * 1.5;
    g.globalAlpha = Math.max(0, alpha);
    g.strokeStyle = css(l.near);
    g.lineWidth = Math.max(0.8, u * 0.028);
    g.beginPath();
    g.moveTo(x, foot);
    g.lineTo(x, foot - tall * 0.9);
    g.quadraticCurveTo(x, foot - tall, x + dir * u * 0.3, foot - tall);
    g.stroke();
    if (l.neon > 0.2) {
      const lx = x + dir * u * 0.3;
      const r = Math.max(2, u * 0.42);
      const glow = g.createRadialGradient(lx, foot - tall, 0, lx, foot - tall, r);
      glow.addColorStop(0, css([255, 236, 190], 0.95 * l.neon));
      glow.addColorStop(0.16, css([255, 214, 140], 0.45 * l.neon));
      glow.addColorStop(1, css([255, 190, 120], 0));
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = glow;
      g.fillRect(lx - r, foot - tall - r, r * 2, r * 2);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }

  private other(g: CanvasRenderingContext2D, l: Light, x: number, foot: number, wide: number, paint: string, facing: boolean): void {
    if (x < -wide * 2 || x > this.w + wide * 2) return;
    const k = wide / 100;
    g.save();
    g.translate(x, foot);
    g.scale(k, k);
    g.fillStyle = 'rgb(0 0 0 / 0.35)';
    g.beginPath();
    g.ellipse(0, 0, 54, 6, 0, 0, Math.PI * 2);
    g.fill();
    const c = mix(rgb(paint), l.near, 0.15 + 0.3 * l.neon);
    g.fillStyle = css(mix(l.near, [10, 6, 16], 0.6));
    g.fillRect(-45, -14, 16, 14);
    g.fillRect(29, -14, 16, 14);
    g.fillStyle = css(mix(l.sky[3], l.near, 0.3));
    g.beginPath();
    g.moveTo(-34, -36);
    g.lineTo(-25, -56);
    g.lineTo(25, -56);
    g.lineTo(34, -36);
    g.fill();
    g.fillStyle = css(mix(c, WHITE, 0.12));
    g.fillRect(-26, -58, 52, 4);
    g.fillStyle = css(c);
    g.beginPath();
    g.roundRect(-49, -37, 98, 28, 8);
    g.fill();
    const lamp: RGB = facing ? [255, 246, 214] : [255, 50, 80];
    g.fillStyle = css(lamp);
    g.fillRect(-45, -30, 17, 7);
    g.fillRect(28, -30, 17, 7);
    if (l.lit > 0.5) {
      g.globalCompositeOperation = 'lighter';
      for (const lx of [-36, 36]) {
        const r = facing ? 74 : 30;
        const glow = g.createRadialGradient(lx, -26, 0, lx, -26, r);
        glow.addColorStop(0, css(lamp, 0.75 * l.lit));
        glow.addColorStop(0.2, css(lamp, 0.26 * l.lit));
        glow.addColorStop(1, css(lamp, 0));
        g.fillStyle = glow;
        g.fillRect(lx - r, -26 - r, r * 2, r * 2);
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }

  /** Your car: a low, wide convertible in the paint you are wearing. */
  private car(g: CanvasRenderingContext2D, l: Light, x: number, foot: number, wide: number): void {
    const k = wide / 100;
    const ac = rgb(this.s.accent);
    const dim = 0.06 + 0.24 * l.neon;
    const bounce = this.pace > 0.05 ? Math.sin(this.t * 13) * 0.35 + Math.sin(this.t * 7.3) * 0.4 : Math.sin(this.t * 22) * 0.16;
    g.save();
    g.translate(x, foot);
    g.scale(k, k);

    // Light on the road: shadow, underglow, and the beams ahead.
    if (l.lit > 0.5) {
      g.globalCompositeOperation = 'lighter';
      // Two pools of headlight on the road ahead.
      for (const s of [-24, 24]) {
        g.save();
        g.translate(s, -66);
        g.scale(1, 1.5);
        const beam = g.createRadialGradient(0, 0, 0, 0, 0, 40);
        beam.addColorStop(0, css([255, 240, 200], 0.34 * l.neon));
        beam.addColorStop(1, css([255, 240, 200], 0));
        g.fillStyle = beam;
        g.fillRect(-40, -40, 80, 80);
        g.restore();
      }
      const under = g.createRadialGradient(0, 0, 10, 0, 0, 84);
      under.addColorStop(0, css(ac, 0.75 * l.neon));
      under.addColorStop(1, css(ac, 0));
      g.fillStyle = under;
      g.save();
      g.scale(1, 0.24);
      g.fillRect(-84, -84, 168, 168);
      g.restore();
      g.globalCompositeOperation = 'source-over';
    }
    g.fillStyle = 'rgb(0 0 0 / 0.5)';
    g.beginPath();
    g.ellipse(0, -1, 53, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = '#0a0610';
      g.beginPath();
      g.roundRect(s > 0 ? 29 : -46, -17, 17, 18, 3);
      g.fill();
    }

    g.rotate(Math.max(-0.06, Math.min(0.06, this.lean * 0.09)));
    g.translate(0, bounce);

    const lit = css(mix(mix(ac, l.near, dim), WHITE, 0.42));
    const body = g.createLinearGradient(0, -50, 0, -8);
    body.addColorStop(0, lit);
    body.addColorStop(0.28, css(mix(ac, l.near, dim)));
    body.addColorStop(1, css(mix(ac, l.near, 0.6)));

    // The windscreen, with the sky in it.
    const glass = g.createLinearGradient(0, -70, 0, -46);
    glass.addColorStop(0, css(mix(l.sky[2], WHITE, 0.25), 0.7));
    glass.addColorStop(1, css(l.sky[4], 0.4));
    g.beginPath();
    g.moveTo(-34, -47);
    g.lineTo(-27, -67);
    g.quadraticCurveTo(0, -71, 27, -67);
    g.lineTo(34, -47);
    g.closePath();
    g.fillStyle = glass;
    g.fill();
    g.strokeStyle = css(mix(l.near, WHITE, 0.25));
    g.lineWidth = 1.8;
    g.stroke();

    // Two seats, and someone in one of them with the wind in their hair.
    const dark = css(mix(l.near, [24, 14, 26], 0.5));
    g.fillStyle = dark;
    g.beginPath();
    g.roundRect(-24, -61, 15, 16, 4);
    g.roundRect(9, -61, 15, 16, 4);
    g.fill();
    const sway = Math.sin(this.t * 5) * 1.2 * (0.3 + this.pace);
    g.beginPath();
    g.moveTo(-23, -58);
    g.quadraticCurveTo(-25, -74, -16.5, -74);
    g.quadraticCurveTo(-8, -74, -10, -60);
    g.quadraticCurveTo(-6 + sway, -54, -11 + sway, -51);
    g.lineTo(-22, -51);
    g.quadraticCurveTo(-27 + sway, -53, -23, -58);
    g.fillStyle = css(mix([52, 26, 30], l.rim, 0.14));
    g.fill();
    g.strokeStyle = css(l.rim, 0.8);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(-16.5, -66, 7.8, -Math.PI * 0.95, -Math.PI * 0.1);
    g.stroke();

    // Body, deck and tail.
    g.beginPath();
    g.moveTo(-50, -17);
    g.lineTo(-49, -32);
    g.quadraticCurveTo(-47, -39, -39, -41);
    g.lineTo(-33, -48);
    g.quadraticCurveTo(0, -51, 33, -48);
    g.lineTo(39, -41);
    g.quadraticCurveTo(47, -39, 49, -32);
    g.lineTo(50, -17);
    g.quadraticCurveTo(49, -9, 42, -9);
    g.lineTo(-42, -9);
    g.quadraticCurveTo(-49, -9, -50, -17);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = css(l.rim, 0.75);
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-39, -41);
    g.lineTo(-33, -48);
    g.quadraticCurveTo(0, -51, 33, -48);
    g.lineTo(39, -41);
    g.stroke();
    g.fillStyle = css(WHITE, 0.22);
    g.beginPath();
    g.moveTo(-30, -46);
    g.lineTo(-4, -47.6);
    g.lineTo(-10, -41);
    g.lineTo(-35, -41);
    g.fill();

    // The light bar, edge to edge.
    g.fillStyle = '#16060f';
    g.beginPath();
    g.roundRect(-45, -36, 90, 10, 3);
    g.fill();
    const on = 0.72 + 0.28 * Math.max(0, 1 - this.pace);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = css([255, 40 + i * 8, 84], on - i * 0.1);
        g.fillRect(s > 0 ? 42 - (i + 1) * 7.4 : -42 + i * 7.4 + 0.6, -34, 6.6, 6);
      }
    }
    g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      const glow = g.createRadialGradient(s * 30, -31, 0, s * 30, -31, 36);
      glow.addColorStop(0, css([255, 40, 90], (0.3 + 0.35 * l.neon) * on));
      glow.addColorStop(1, css([255, 40, 90], 0));
      g.fillStyle = glow;
      g.fillRect(s * 30 - 36, -67, 72, 72);
    }
    g.globalCompositeOperation = 'source-over';

    // Plate, bumper, pipes.
    g.fillStyle = css(mix(l.near, [20, 12, 24], 0.4));
    g.beginPath();
    g.roundRect(-44, -18, 88, 8, 3);
    g.fill();
    g.fillStyle = '#fdf6e8';
    g.beginPath();
    g.roundRect(-14, -25, 28, 9.5, 1.6);
    g.fill();
    g.fillStyle = '#c4114f';
    g.font = `7px ${PW_DISPLAY_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(this.s.plate, 0, -19.8, 25);
    g.fillStyle = 'rgb(200 200 212)';
    for (const px of [-30, -24, 24, 30]) {
      g.beginPath();
      g.arc(px, -10.5, 2.1, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}
