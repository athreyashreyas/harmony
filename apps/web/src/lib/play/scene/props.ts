// The bay's moving parts and set dressing: boats, cars, palms, lamps, the far
// shore. Shapes that never change are Path2D built once from the same poster
// geometry the first version of the scene used (horizonArt.ts).

import { CLOUDS_LOW, FAR, GROUND, LAMPS, PALMS } from './horizonArt';
import { css, mix, rgb, type Light, type RGB } from './sky';

const path = (d: string): Path2D => new Path2D(d);

/** Built on first use, so importing this never needs a browser. */
function lazy<T>(make: () => T): () => T {
  let made: T | null = null;
  return () => (made ??= make());
}

/** Fair-weather clouds: puffs piled on a flat base, [x, base, length, height]. */
function cumulus(list: Array<[number, number, number, number]>): Path2D {
  const p = new Path2D();
  let s = 41;
  const r = () => (s = (s * 1103515 + 12345) % 2147483647) / 2147483647;
  for (const [x, base, len, h] of list) {
    p.moveTo(x, base);
    p.quadraticCurveTo(x - 2, base - 2.4, x + 5, base - 2.4);
    p.lineTo(x + len - 5, base - 2.4);
    p.quadraticCurveTo(x + len + 2, base - 2.4, x + len, base);
    p.closePath();
    for (let at = 7; at < len - 6; at += 5 + r() * 5) {
      const swell = Math.sin((Math.PI * at) / len) ** 0.8;
      const rad = 2.2 + h * swell * (0.55 + r() * 0.45);
      // The top of a circle resting on the base, so nothing hangs below it.
      p.moveTo(x + at - rad, base - 1);
      p.arc(x + at, base - 1, rad, Math.PI, 0);
      p.closePath();
    }
  }
  return p;
}

const shapes = lazy(() => {
  const lamp = LAMPS[0];
  const lampPost = new Path2D();
  lampPost.addPath(path(lamp.post), new DOMMatrix().translate(-204, -GROUND));
  const lampGlobes = new Path2D();
  lampGlobes.addPath(path(lamp.globes), new DOMMatrix().translate(-204, -GROUND));
  return {
    cloudsHigh: cumulus([[30, 40, 92, 9], [168, 24, 60, 6], [268, 46, 120, 10], [452, 30, 100, 8]]),
    cloudsLow: path(CLOUDS_LOW),
    lampPost,
    lampGlobes,
    hull: path('M-6 0h13l-2.2 2h-8.4Z'),
    sails: path('M0.4 -0.6V-13L7 -0.6Z M-0.4 -0.6V-11L-6 -0.6Z'),
    cruiser: path('M0 0L2.6 -4H7V-6.4H30L33 -4H37L42 0.2C41 2 39.6 3 38 3H3C1.4 3 0.4 1.6 0 0Z M14 -6.4V-9H18V-6.4Z'),
    boat: path('M0 -1.2H10.4C13 -1.2 15.6 -0.4 18 0.9C16.8 2.6 15 3.2 12.8 3.2H1.2C0.4 1.8 0 0.4 0 -1.2Z'),
    boatScreen: path('M7 -1.2L9.4 -3.6H10.2L12 -1.2Z'),
    plane: path('M-6 -0.4L-7.4 -3H-6.2L-4 -0.9L5.6 -1.2C7.6 -1.2 9 -0.5 9 0.2C9 0.9 7.4 1.4 5.4 1.4H-3.6C-5 1.2 -5.8 0.6 -6 -0.4Z M-0.8 0.5H3.6L2 3H0.4Z M-0.6 -3.4H4V-2.8H-0.6Z M0.6 -3V-1H1V-3Z M2.8 -3V-1H3.2V-3Z'),
    chopper: path('M-3 -1.6C-1.6 -3 2 -3 3.6 -1.2C4.4 0 3.8 1.2 2.4 1.4H-2C-3 1.2 -3.4 0 -3 -1.6Z M-3 -1.1L-10 -1.8V-3.4H-10.8L-10.6 0L-3 0.4Z M-0.2 -3.4H0.2V-2H-0.2Z M-2.6 2.2H3V2.6H-2.6Z M-1.6 1.2H-1.2V2.4H-1.6Z M1.8 1.2H2.2V2.4H1.8Z'),
    // The convertible, side on, nose to the right.
    car: path('M-13 -1.2C-13.2 -3.4 -12.4 -4.4 -10.4 -4.8L-4.6 -5.2L-3.8 -5H4.2L12 -3.9C13.4 -3.6 14 -2.6 13.8 -1.2L13.4 -0.6H-12.6Z'),
    carGlass: path('M3 -5L0.4 -8.2H1.4L5.4 -5Z'),
    carSeat: path('M-4 -5C-4 -6.8 -2.4 -6.8 -2.2 -5Z M-1.4 -5C-1.4 -7 0.2 -7 0.4 -5Z'),
    rider: path('M-0.9 -7.6A1.2 1.2 0 1 0 -0.9 -7.7Z M-1.8 -6.2H0.4L0.8 -4.8H-2Z'),
  };
});

export const PATHS = new Proxy({} as ReturnType<typeof shapes>, {
  get: (_, k: string) => shapes()[k as keyof ReturnType<typeof shapes>],
});

/** Scene units between cars on the causeway. */
export const BRIDGE_CAR_GAP = 41;

/** The far shore's towers, as one repeating stretch. */
export const FAR_TILE = 600;
export const farTile = lazy(() => {
  const windows = new Path2D();
  let s = 77;
  const r = () => (s = (s * 1103515 + 12345) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) {
    const left = r() < 0.55;
    const x = left ? 16 + r() * 228 : 394 + r() * 196;
    windows.rect(x, 104 - 2 - r() * r() * 34, 0.8, 0.8);
  }
  return { body: path(FAR.body), lit: path(FAR.lit), windows };
});

export interface PalmArt {
  trunk: Path2D;
  rings: Path2D;
  rim: Path2D;
  crown: { spines: Path2D; leaves: Path2D; nuts: Path2D };
  /** Where it stands in the repeating stretch, how far it leans, its height. */
  at: number;
  lean: number;
  height: number;
  s: number;
  key: number;
}

export const palmsOf = lazy((): PalmArt[] =>
  // Two clumps and a loner from the poster, re-rooted at the origin.
  ([[0, 8], [1, 98], [2, 116], [5, 204], [7, 222]] as const).map(([i, at]) => {
    const p = PALMS[i];
    const x = [26, 146, 163, 180, 292, 442, 462, 480, 582][i];
    const root = new DOMMatrix().translate(-x, -GROUND);
    const top = new DOMMatrix().translate(-p.top[0], -p.top[1]);
    const moved = (d: string, m: DOMMatrix) => {
      const q = new Path2D();
      q.addPath(path(d), m);
      return q;
    };
    return {
      trunk: moved(p.trunk, root),
      rings: moved(p.rings, root),
      rim: moved(p.rim, root),
      crown: { spines: moved(p.spines, top), leaves: moved(p.leaves, top), nuts: moved(p.nuts, top) },
      at,
      lean: p.top[0] - x,
      height: GROUND - p.top[1],
      s: p.s,
      key: i,
    };
  }),
);

export function drawPalmTrunk(g: CanvasRenderingContext2D, p: PalmArt, x: number, ground: number, k: number, l: Light): void {
  g.save();
  g.translate(x, ground);
  g.scale(k, k);
  g.fillStyle = css(l.near);
  g.fill(p.trunk);
  g.strokeStyle = css(mix(l.near, l.nearLit, 0.4));
  g.lineWidth = 0.32 * p.s;
  g.stroke(p.rings);
  g.strokeStyle = css(l.nearLit, 0.85);
  g.lineWidth = 0.5 * p.s;
  g.stroke(p.rim);
  g.restore();
}

const crowns = new Map<string, { img: HTMLCanvasElement; r: number } | null>();

/** A palm's crown as a picture, so it can be turned by the wind cheaply. */
export function crownSprite(p: PalmArt, k: number, color: string, lit: string): { img: HTMLCanvasElement; r: number } | null {
  const id = `${p.key}|${k.toFixed(2)}|${color}`;
  const known = crowns.get(id);
  if (known !== undefined) return known;
  const r = 31 * p.s;
  const img = document.createElement('canvas');
  img.width = img.height = Math.max(1, Math.ceil(r * 2 * k));
  const g = img.getContext('2d');
  if (g) {
    g.setTransform(k, 0, 0, k, r * k, r * k);
    g.lineCap = 'round';
    // The lit copy, a hair up, leaves a rim of light along each frond.
    g.save();
    g.translate(0, -0.35 * p.s);
    g.fillStyle = lit;
    g.fill(p.crown.leaves);
    g.restore();
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineWidth = 0.9 * p.s;
    g.stroke(p.crown.spines);
    g.fill(p.crown.leaves);
    g.fill(p.crown.nuts);
  }
  if (crowns.size > 40) crowns.clear();
  const made = g ? { img, r } : null;
  crowns.set(id, made);
  return made;
}

/** The speedboat: a wake that spreads and fades, spray at the bow, and its
 *  own shape broken up in the water under it. */
export function drawSpeedboat(g: CanvasRenderingContext2D, x: number, y: number, u: number, power: number, t: number, l: Light, stripe: string): void {
  const color = rgb(/^#/.test(stripe) ? stripe : '#ff3d7f');
  g.save();
  g.translate(x, y);
  g.scale(u, u);
  // Wake: two foam lines opening out behind, and a churned strip between.
  const len = 34 + power * 46;
  const wake = g.createLinearGradient(0, 0, -len, 0);
  wake.addColorStop(0, css([255, 255, 255], 0.85));
  wake.addColorStop(0.35, css(mix(color, [255, 255, 255], 0.5), 0.45 * power + 0.15));
  wake.addColorStop(1, css([255, 255, 255], 0));
  g.fillStyle = wake;
  g.beginPath();
  g.moveTo(2, 1.6);
  for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    g.lineTo(-len * k, 2 + k * (3.4 + power * 2.4) + Math.sin(t * 9 + i * 1.3) * 0.5 * k);
  }
  for (let i = 12; i >= 0; i--) {
    const k = i / 12;
    g.lineTo(-len * k, 2.6 - k * (1 + power * 1.2) + Math.sin(t * 8 + i) * 0.3 * k);
  }
  g.fill();
  g.strokeStyle = css([255, 255, 255], 0.75);
  g.lineWidth = 0.5;
  g.beginPath();
  g.moveTo(4, 3);
  g.quadraticCurveTo(-len * 0.3, 3.4, -len * 0.9, 6.4 + power * 2.4);
  g.moveTo(4, 2);
  g.quadraticCurveTo(-len * 0.3, 1.6, -len * 0.9, 0.2 - power);
  g.stroke();
  // Its reflection.
  g.save();
  g.translate(0, 6.6);
  g.scale(1, -0.8);
  g.globalAlpha = 0.28;
  g.fillStyle = css(l.near);
  g.fill(PATHS.boat);
  g.restore();
  // The boat, nose up when it is really moving.
  g.rotate(-0.05 - power * 0.075);
  g.fillStyle = css(mix(l.near, [255, 255, 255], l.lit > 0.9 ? 0.72 : 0.94));
  g.fill(PATHS.boat);
  g.fillStyle = css(color);
  g.fillRect(0.8, 0.5, 14.6, 1);
  g.fillStyle = css(mix(l.waterBottom, [180, 230, 255], 0.5), 0.9);
  g.fill(PATHS.boatScreen);
  g.fillStyle = css(l.near);
  g.save();
  g.translate(6, 3.4);
  g.scale(0.8, 0.8);
  g.fill(PATHS.rider);
  g.restore();
  // Spray thrown off the bow.
  for (let i = 0; i < 9; i++) {
    const k = (t * 2.6 + i / 9) % 1;
    g.fillStyle = css([255, 255, 255], (1 - k) * (0.4 + power * 0.5));
    const sx = 15 - k * (9 + power * 12) + Math.sin(i * 9) * 2;
    const sy = 1.4 - Math.sin(k * Math.PI) * (1.6 + power * 4.6) * (0.5 + ((i * 37) % 10) / 14);
    g.fillRect(sx, sy, 0.9, 0.9);
  }
  if (l.lit > 0.85) {
    g.fillStyle = css([255, 246, 214]);
    g.fillRect(17, 0.2, 1, 0.8);
  }
  g.restore();
}

/** The convertible from the side, with its pool of light after dark. */
export function drawCar(g: CanvasRenderingContext2D, x: number, y: number, k: number, dir: 1 | -1, t: number, l: Light, paint: string): void {
  g.save();
  g.translate(x, y + Math.sin(t * 11) * 0.08 * k);
  g.scale(k * dir, k);
  if (l.lit > 0.6) {
    const beam = g.createLinearGradient(13, 0, 52, 0);
    beam.addColorStop(0, css([255, 244, 206], 0.55 * l.lit));
    beam.addColorStop(1, css([255, 244, 206], 0));
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(13.4, -3.2);
    g.lineTo(52, -6);
    g.lineTo(52, 2.6);
    g.lineTo(13.4, -1.6);
    g.fill();
    const under: RGB = rgb(paint);
    g.fillStyle = css(under, 0.35);
    g.fillRect(-12, 0.6, 24, 0.9);
  }
  const body = g.createLinearGradient(0, -6, 0, 0);
  const c = rgb(paint);
  const dim = l.lit > 0.9 ? 0.34 : 0.1;
  body.addColorStop(0, css(mix(mix(c, l.near, dim), [255, 255, 255], 0.3)));
  body.addColorStop(0.45, css(mix(c, l.near, dim)));
  body.addColorStop(1, css(mix(c, l.near, 0.62)));
  g.fillStyle = css(mix(l.near, [30, 20, 30], 0.5));
  g.fill(PATHS.carSeat);
  g.fill(PATHS.rider);
  g.fillStyle = body;
  g.fill(PATHS.car);
  g.fillStyle = css(mix(l.sky[3], [255, 255, 255], 0.4), 0.75);
  g.fill(PATHS.carGlass);
  g.fillStyle = css([255, 255, 255], 0.5);
  g.fillRect(-10, -4.1, 21, 0.35);
  for (const wx of [-8, 8.4]) {
    g.fillStyle = '#0a0610';
    g.beginPath();
    g.arc(wx, -0.8, 2.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgb(226 226 236)';
    g.beginPath();
    g.arc(wx, -0.8, 1.15, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgb(255 60 84)';
  g.fillRect(-13.1, -3.4, 0.8, 1.2);
  g.fillStyle = 'rgb(255 246 214)';
  g.fillRect(12.9, -3.2, 0.9, 1.1);
  g.restore();
}
