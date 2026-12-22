// The deco hotels of the bay, drawn once each into small offscreen canvases
// and stamped from there every frame. One picture holds the walls in a given
// light, another everything that glows (windows, neon, the rooftop sign), so
// dusk can bring the lights up without redrawing a single window.

import type { Building } from '../city';
import { PW_DISPLAY_FONT } from '../palette';
import { css, mix, rgb, type Light, type RGB } from './sky';

/** Heights in scene units. */
export const FLOOR_H = 2.7;
const CROWN_H = 15;
const PAD = 5;

export const bodyHeight = (b: Building, floors = b.floors): number => floors * FLOOR_H + 1.5;
export const spriteHeight = (b: Building): number => bodyHeight(b) + CROWN_H;

export interface Sprite {
  img: HTMLCanvasElement;
  /** Device pixels per scene unit, and the padding each side in units. */
  k: number;
  pad: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seeded(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sheet(b: Building, k: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil((b.width + PAD * 2) * k));
  c.height = Math.max(1, Math.ceil(spriteHeight(b) * k));
  const g = c.getContext('2d');
  if (!g) return null;
  // Draw in scene units, with the ground at y = 0 and up as negative.
  g.setTransform(k, 0, 0, k, PAD * k, c.height);
  return { c, g };
}

/** The outline of the finished building, walls and crown. */
function outline(b: Building): Path2D {
  const p = new Path2D();
  const w = b.width;
  const top = -bodyHeight(b);
  const cx = w / 2;
  switch (b.style) {
    case 'house':
      p.rect(0.6, top + 1, w - 1.2, -top - 1);
      p.moveTo(-1, top + 1.2);
      p.lineTo(cx, top - 4.2);
      p.lineTo(w + 1, top + 1.2);
      p.closePath();
      break;
    case 'tiered':
      p.rect(0, top, w, -top);
      p.rect(w * 0.12, top - 3, w * 0.76, 3.1);
      p.rect(w * 0.3, top - 5.6, w * 0.4, 2.7);
      p.moveTo(cx - 0.9, top - 5.5);
      p.lineTo(cx, top - 14);
      p.lineTo(cx + 0.9, top - 5.5);
      p.closePath();
      break;
    case 'rounded': {
      const r = w * 0.4;
      p.moveTo(0, 0);
      p.lineTo(0, top);
      p.lineTo(w - r, top);
      p.arc(w - r, top + r, r, -Math.PI / 2, 0);
      p.lineTo(w, 0);
      p.closePath();
      p.rect(w * 0.18, top - 2, w * 0.36, 2.1);
      break;
    }
    case 'tower':
      p.rect(0, top, w, -top);
      p.rect(w * 0.14, top - 2.4, w * 0.72, 2.5);
      p.rect(w * 0.3, top - 4.6, w * 0.4, 2.3);
      p.rect(cx - 0.25, top - 14, 0.5, 9.5);
      break;
    case 'fins':
      p.rect(0, top, w, -top);
      p.moveTo(0, top + 0.1);
      p.lineTo(w * 0.46, top - 6.5);
      p.lineTo(w * 0.46, top + 0.1);
      p.closePath();
      break;
    default:
      p.rect(0, top, w, -top);
      p.rect(1, top - 1.4, w - 2, 1.5);
  }
  return p;
}

/** The walls in one light. */
export function wallsSprite(b: Building, area: string, l: Light, k: number): Sprite | null {
  const s = sheet(b, k);
  if (!s) return null;
  const { c, g } = s;
  const w = b.width;
  const h = bodyHeight(b);
  const hue = rgb(area);
  const r = seeded(hash(b.id));
  const wall = mix(mix(l.wall, hue, l.tint), [255, 255, 255], (r() - 0.5) * 0.1);
  const shade = mix(l.shade, hue, l.tint * 0.35);

  const shape = outline(b);
  g.save();
  g.clip(shape);
  const face = g.createLinearGradient(0, 0, w, 0);
  face.addColorStop(0, css(mix(wall, shade, 0.34)));
  face.addColorStop(0.62, css(wall));
  face.addColorStop(0.64, css(mix(wall, l.cloudLit, 0.3)));
  face.addColorStop(1, css(mix(wall, l.cloudLit, 0.46)));
  g.fillStyle = face;
  g.fillRect(-PAD, -h - CROWN_H, w + PAD * 2, h + CROWN_H);
  // The foot of the building sinks into its own shade.
  const foot = g.createLinearGradient(0, -Math.min(h, 26), 0, 0);
  foot.addColorStop(0, css(shade, 0));
  foot.addColorStop(1, css(shade, 0.6));
  g.fillStyle = foot;
  g.fillRect(-PAD, -h, w + PAD * 2, h);
  g.restore();

  // Floors: a ledge under each, and dark glass the lights come on behind.
  const ledge = css(mix(wall, shade, 0.62));
  const glass = css(mix(l.window, shade, 0.42), 0.55);
  forWindows(b, (x, y, ww, hh) => {
    g.fillStyle = glass;
    g.fillRect(x, y, ww, hh);
  });
  g.fillStyle = ledge;
  const step = b.style === 'tower' ? 3 : 1;
  for (let f = 1; f < b.floors; f += step) {
    const over = b.style === 'rounded' || b.style === 'tiered' ? 0.7 : 0.25;
    g.fillRect(-over, -f * FLOOR_H - 0.35, w + over * 2, 0.5);
  }
  if (b.style === 'fins' || b.style === 'tower') {
    g.fillStyle = css(mix(wall, l.cloudLit, 0.36));
    for (const x of [w * 0.2, w * 0.46, w * 0.72]) g.fillRect(x, -h, 0.6, h);
  }
  // A sunlit edge.
  g.fillStyle = css(l.farLit, 0.7);
  if (b.style !== 'rounded' && b.style !== 'house') g.fillRect(w - 0.55, -h, 0.55, h);
  return { img: c, k, pad: PAD };
}

function forWindows(b: Building, draw: (x: number, y: number, w: number, h: number, lit: number) => void): void {
  const r = seeded(hash(`${b.id}w`));
  const w = b.width;
  if (b.style === 'house') {
    draw(2.4, -4.4, 2.6, 2.2, 0);
    draw(w - 5, -4.4, 2.6, 2.2, 0);
    return;
  }
  const cols = Math.max(3, Math.floor((w - 2) / 2.5));
  const gap = (w - 2) / cols;
  for (let f = 0; f < b.floors; f++) {
    const y = -(f + 1) * FLOOR_H + 0.75;
    for (let c = 0; c < cols; c++) draw(1 + c * gap + 0.35, y, gap - 0.75, 1.35, r());
  }
}

/** Everything that glows. */
export function lightsSprite(b: Building, area: string, l: Light, k: number): Sprite | null {
  const s = sheet(b, k);
  if (!s) return null;
  const { c, g } = s;
  const w = b.width;
  const top = -bodyHeight(b);
  const hue = mix(rgb(area), [255, 255, 255], 0.22);
  const other: RGB = hash(b.id) % 2 ? [255, 79, 154] : [76, 224, 232];
  forWindows(b, (x, y, ww, hh, lit) => {
    if (lit > 0.52) return;
    g.fillStyle = css(lit < 0.05 ? [150, 226, 255] : mix(l.window, [255, 150, 90], lit), 0.5 + (0.52 - lit) * 0.9);
    g.fillRect(x, y, ww, hh);
  });

  const tube = (color: RGB, width: number, draw: () => void) => {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = css(color);
    g.shadowColor = css(color);
    g.lineWidth = width * 1.5;
    g.shadowBlur = 3.2 * k;
    g.beginPath();
    draw();
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = css(mix(color, [255, 255, 255], 0.6));
    g.lineWidth = width * 0.55;
    g.stroke();
    g.restore();
  };
  if (b.style === 'house') {
    tube(hue, 0.5, () => {
      g.moveTo(-0.8, top + 1.1);
      g.lineTo(w / 2, top - 4);
      g.lineTo(w + 0.8, top + 1.1);
    });
    return { img: c, k, pad: PAD };
  }
  tube(hue, 0.6, () => {
    if (b.style === 'tiered') {
      g.moveTo(0, top);
      g.lineTo(w * 0.12, top);
      g.lineTo(w * 0.12, top - 3);
      g.lineTo(w * 0.3, top - 3);
      g.lineTo(w * 0.3, top - 5.6);
      g.lineTo(w * 0.7, top - 5.6);
      g.lineTo(w * 0.7, top - 3);
      g.lineTo(w * 0.88, top - 3);
      g.lineTo(w * 0.88, top);
      g.lineTo(w, top);
    } else if (b.style === 'rounded') {
      const r = w * 0.4;
      g.moveTo(0, top);
      g.lineTo(w - r, top);
      g.arc(w - r, top + r, r, -Math.PI / 2, 0);
      g.lineTo(w, top + bodyHeight(b) * 0.55);
    } else if (b.style === 'fins') {
      g.moveTo(0, top);
      g.lineTo(w * 0.46, top - 6.5);
      g.lineTo(w * 0.46, top * 0.35);
    } else {
      g.moveTo(0, top);
      g.lineTo(w, top);
    }
  });
  if (b.style === 'tower') tube(other, 0.45, () => {
    g.moveTo(w / 2, top + 2);
    g.lineTo(w / 2, top * 0.3);
  });
  // The name in lights: down the side of a tall one, along the roof of the rest.
  const label = b.name.toUpperCase();
  g.save();
  g.fillStyle = css(mix(other, [255, 255, 255], 0.45));
  g.shadowColor = css(other);
  g.shadowBlur = 2.6 * k;
  g.textBaseline = 'middle';
  if (b.style === 'block' || b.style === 'rounded' || b.style === 'fins') {
    const size = Math.min(4.2, (w * 1.9) / label.length);
    g.font = `400 ${size}px ${PW_DISPLAY_FONT}`;
    g.textAlign = 'center';
    g.fillText(label, w / 2, top - 1.7 - size / 2 - (b.style === 'fins' ? 5.6 : b.style === 'rounded' ? 1.6 : 0));
  } else if (b.floors >= 10) {
    g.font = `400 3px ${PW_DISPLAY_FONT}`;
    g.textAlign = 'center';
    [...label].forEach((ch, i) => g.fillText(ch, b.style === 'tower' ? w * 0.84 : w * 0.14, top + 3.6 + i * 3.1));
  }
  g.restore();
  return { img: c, k, pad: PAD };
}
