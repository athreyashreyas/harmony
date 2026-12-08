// The Open World effects layer: one fixed overlay holding a particle canvas and
// whatever short-lived text is rising off the screen. Imperative on purpose.
// These effects last a second or two, fire from tap handlers, and should never
// cost a React render of the screen underneath.
//
// Reduced motion: particles, flashes and shakes are skipped; the reward lines
// still appear (they carry the information), they just rise and fade.

const reduced = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Shape = 'confetti' | 'spark' | 'star' | 'ring' | 'coin';

interface Particle {
  shape: Shape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  drag: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  born: number;
  ttl: number;
  seed: number;
  width: number;
}

const MAX_PARTICLES = 900;
const STAR = typeof Path2D !== 'undefined'
  ? new Path2D('M0 -20 C2 -6 6 -2 20 0 C6 2 2 6 0 20 C-2 6 -6 2 -20 0 C-6 -2 -2 -6 0 -20Z')
  : null;

let layer: HTMLDivElement | null = null;
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let parts: Particle[] = [];
let running = false;
let W = 0;
let H = 0;
let DPR = 1;

function resize(): void {
  if (!canvas) return;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
}

function ensureLayer(): HTMLDivElement {
  if (layer && document.body.contains(layer)) return layer;
  layer = document.createElement('div');
  layer.className = 'pw-fx';
  layer.setAttribute('aria-hidden', 'true');
  canvas = document.createElement('canvas');
  layer.appendChild(canvas);
  document.body.appendChild(layer);
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  return layer;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

function frame(): void {
  if (!ctx) {
    running = false;
    return;
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const now = performance.now();
  parts = parts.filter((p) => now - p.born < p.ttl);
  for (const p of parts) {
    const t = (now - p.born) / p.ttl;
    p.vy += p.g;
    p.vx *= p.drag;
    p.vy *= p.drag;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    ctx.globalAlpha = Math.max(0, Math.min(1, (1 - t) * 2.2));
    switch (p.shape) {
      case 'confetti':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(now / 140 + p.seed));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        ctx.restore();
        break;
      case 'spark':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -1.5, p.size * 2, 3);
        ctx.restore();
        break;
      case 'star':
        if (STAR) {
          const s = (p.size / 20) * (0.6 + 0.4 * Math.sin(now / 110 + p.seed));
          ctx.setTransform(s * DPR, 0, 0, s * DPR, p.x * DPR, p.y * DPR);
          ctx.fillStyle = p.color;
          ctx.fill(STAR);
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        }
        break;
      case 'coin':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(Math.cos(now / 90 + p.seed), 1);
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.stroke();
        ctx.restore();
        break;
      case 'ring': {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.1 + t * 1.1), 0, Math.PI * 2);
        ctx.lineWidth = Math.max(0.5, p.width * (1 - t));
        ctx.strokeStyle = p.color;
        ctx.stroke();
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
  if (parts.length) requestAnimationFrame(frame);
  else running = false;
}

function add(p: Partial<Particle> & Pick<Particle, 'shape' | 'x' | 'y' | 'color'>): void {
  ensureLayer();
  if (parts.length >= MAX_PARTICLES) parts.splice(0, parts.length - MAX_PARTICLES + 1);
  parts.push({
    vx: 0,
    vy: 0,
    g: 0,
    drag: 1,
    rot: 0,
    vr: 0,
    size: 10,
    born: performance.now(),
    ttl: 1400,
    seed: Math.random() * 10,
    width: 8,
    ...p,
  });
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}

// ── Particle recipes ──────────────────────────────────────────────────────────

export function burst(
  x: number,
  y: number,
  colors: readonly string[],
  { count = 36, power = 8, shape = 'confetti' as Shape, sparks = 0 } = {},
): void {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(power * 0.3, power);
    add({
      shape,
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - rand(1, 3),
      g: 0.18,
      drag: 0.975,
      size: rand(6, 12),
      color: pick(colors),
      rot: rand(0, Math.PI),
      vr: rand(-0.2, 0.2),
      ttl: rand(900, 1500),
    });
  }
  for (let i = 0; i < sparks; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(power * 0.7, power * 1.6);
    add({ shape: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.93, g: 0.04, size: rand(5, 11), color: pick(colors), ttl: rand(400, 800) });
  }
}

export function ring(x: number, y: number, color: string, size = 120, width = 8, ttl = 700): void {
  if (reduced()) return;
  add({ shape: 'ring', x, y, color, size, width, ttl });
}

/** Confetti from both top corners and a light fall across the top. */
export function confettiStorm(colors: readonly string[], count = 160, spreadMs = 900): void {
  if (reduced()) return;
  ensureLayer();
  for (let i = 0; i < count; i++) {
    window.setTimeout(() => {
      const left = i % 2 === 0;
      const fromTop = i % 5 === 0;
      add({
        shape: 'confetti',
        x: fromTop ? rand(0, W) : left ? rand(-10, 30) : rand(W - 30, W + 10),
        y: fromTop ? -20 : rand(H * 0.05, H * 0.35),
        vx: fromTop ? rand(-1, 1) : (left ? 1 : -1) * rand(3, 9),
        vy: fromTop ? rand(1, 3) : rand(-9, -3),
        g: 0.14,
        drag: 0.985,
        size: rand(8, 13),
        color: pick(colors),
        rot: rand(0, Math.PI),
        vr: rand(-0.15, 0.15),
        ttl: rand(2400, 3400),
      });
    }, rand(0, spreadMs));
  }
}

/** A fountain of spinning coins from the bottom corners: the payday shower. */
export function coinFountain(colors: readonly string[], count = 60): void {
  if (reduced()) return;
  ensureLayer();
  for (let i = 0; i < count; i++) {
    window.setTimeout(() => {
      const left = i % 2 === 0;
      add({
        shape: 'coin',
        x: left ? rand(-10, 40) : rand(W - 40, W + 10),
        y: H + 20,
        vx: (left ? 1 : -1) * rand(2, 6),
        vy: rand(-17, -11),
        g: 0.32,
        drag: 0.99,
        size: rand(12, 20),
        color: pick(colors),
        ttl: rand(1800, 2600),
      });
    }, rand(0, 900));
  }
}

/** Stars thrown out from a point: used behind the level-up number. */
export function starBurst(x: number, y: number, colors: readonly string[], count = 70): void {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(3, 13);
    add({ shape: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.95, g: 0.05, size: rand(10, 24), color: pick(colors), ttl: rand(1300, 2100) });
  }
}

// ── Screen effects ────────────────────────────────────────────────────────────

function transient(className: string, ms: number, style?: Partial<CSSStyleDeclaration>): void {
  const host = ensureLayer();
  const el = document.createElement('div');
  el.className = className;
  if (style) Object.assign(el.style, style);
  host.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}

export function flash(color: string, ms = 600): void {
  if (reduced()) return;
  transient('pw-flash', ms + 50, { background: color, animationDuration: `${ms}ms` });
}

export function siren(): void {
  if (reduced()) return;
  transient('pw-siren', 2100);
}

export function shake(level: 1 | 2 = 1): void {
  if (reduced()) return;
  const root = document.getElementById('root');
  if (!root) return;
  root.classList.remove('pw-shake-1', 'pw-shake-2');
  void root.offsetWidth; // restart the animation if one is already running
  root.classList.add(`pw-shake-${level}`);
  window.setTimeout(() => root.classList.remove(`pw-shake-${level}`), 1100);
}

export function haptic(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore: vibration is a nicety (and absent on iOS)
  }
}

// ── Rising text ───────────────────────────────────────────────────────────────

export interface FloatLine {
  text: string;
  color: string;
  size: 'big' | 'mid' | 'small';
  /** A quiet line (an undo) with no outline or shadow. */
  quiet?: boolean;
}

/** A stack of lines rising off a point, staggered so they read one by one. */
export function floatLines(origin: { x: number; y: number }, lines: FloatLine[], stagger = 110): void {
  if (lines.length === 0) return;
  const host = ensureLayer();
  const el = document.createElement('div');
  el.className = 'pw-float';
  // Keep the stack on screen: nudge it in from the right edge on narrow phones.
  el.style.left = `${Math.min(origin.x, window.innerWidth - 190)}px`;
  el.style.top = `${Math.max(origin.y, 90)}px`;
  lines.forEach((line, i) => {
    const span = document.createElement('span');
    span.className = `pw-float-line ${line.size}${line.quiet ? ' undo' : ''}`;
    span.textContent = line.text;
    span.style.color = line.color;
    span.style.animationDelay = `${i * stagger}ms`;
    el.appendChild(span);
  });
  host.appendChild(el);
  window.setTimeout(() => el.remove(), 2100 + lines.length * stagger);
}

/** The calm themes' version: one soft serif line in the area's colour. */
export function whisper(origin: { x: number; y: number }, text: string, color: string): void {
  const host = ensureLayer();
  const el = document.createElement('div');
  el.className = 'pw-whisper';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${Math.min(origin.x, window.innerWidth - 160)}px`;
  el.style.top = `${origin.y}px`;
  host.appendChild(el);
  window.setTimeout(() => el.remove(), 1700);
}

/** Where on screen a rect's centre is, as a point for the effects above. */
export function centreOf(rect: DOMRect | null | undefined): { x: number; y: number } {
  if (!rect) return { x: window.innerWidth / 2, y: window.innerHeight * 0.45 };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// ── Spoken rewards ────────────────────────────────────────────────────────────

let live: HTMLDivElement | null = null;

/** Says a reward out loud to a screen reader. Everything above is aria-hidden
 *  theatre; this is the same news in words, through one polite live region
 *  kept outside the effects layer. */
export function announce(text: string): void {
  if (typeof document === 'undefined' || !text) return;
  if (!live || !document.body.contains(live)) {
    live = document.createElement('div');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.className = 'sr-only';
    document.body.appendChild(live);
  }
  // Clear first so the same words twice in a row are still read.
  live.textContent = '';
  const el = live;
  window.setTimeout(() => {
    el.textContent = text;
  }, 60);
}
