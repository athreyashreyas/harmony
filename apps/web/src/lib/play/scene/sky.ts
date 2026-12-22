// The light over the bay, hour by hour. Six palettes sit at fixed times of day
// and everything between them is blended, so the sky on the player card is the
// sky outside: pink at dawn, teal at noon, gold before sunset, neon after.

export type RGB = [number, number, number];

export interface Light {
  /** Sky from the top down to the horizon. */
  sky: [RGB, RGB, RGB, RGB, RGB];
  sun: RGB;
  rim: RGB;
  cloud: RGB;
  cloudLit: RGB;
  /** The hazy far shore, and its sunlit edges. */
  far: RGB;
  farLit: RGB;
  bridge: RGB;
  /** The base colour of the buildings, and how far their area's own colour
   *  shows through it. */
  wall: RGB;
  tint: number;
  shade: RGB;
  window: RGB;
  waterTop: RGB;
  waterBottom: RGB;
  glint: RGB;
  /** The promenade and its palms, nearest and darkest. */
  near: RGB;
  nearLit: RGB;
  /** 0 to 1: windows, neon, lamps, stars, how much of a mirror the bay is. */
  lit: number;
  neon: number;
  stars: number;
  mirror: number;
}

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const sky = (a: string, b: string, c: string, d: string, e: string): Light['sky'] => [hex(a), hex(b), hex(c), hex(d), hex(e)];

const NIGHT: Light = {
  sky: sky('#080418', '#160a38', '#321052', '#6a1a6a', '#c23a7c'),
  sun: hex('#fff3dc'), rim: hex('#cfd0ff'), cloud: hex('#2a0f45'), cloudLit: hex('#b03a86'),
  far: hex('#4a1a5e'), farLit: hex('#8a2f7a'), bridge: hex('#2a0d3a'),
  wall: hex('#26103a'), tint: 0.3, shade: hex('#12061f'), window: hex('#ffd58c'),
  waterTop: hex('#8a2a72'), waterBottom: hex('#10062a'), glint: hex('#ffd9ec'),
  near: hex('#07030f'), nearLit: hex('#5e1a4c'), lit: 1, neon: 1, stars: 0.95, mirror: 0.72,
};
const DAWN: Light = {
  sky: sky('#2c2a6a', '#6a4a9a', '#c46aa4', '#ff9d9a', '#ffd9a8'),
  sun: hex('#fff6d6'), rim: hex('#ffb07a'), cloud: hex('#a8609e'), cloudLit: hex('#ffc9b4'),
  far: hex('#d592ae'), farLit: hex('#ffd2c0'), bridge: hex('#a0608e'),
  wall: hex('#d8a0b6'), tint: 0.52, shade: hex('#7a4a86'), window: hex('#ffe6bd'),
  waterTop: hex('#ffc0a8'), waterBottom: hex('#7a5aa4'), glint: hex('#fff0dc'),
  near: hex('#2c1a4a'), nearLit: hex('#d87a92'), lit: 0.4, neon: 0.25, stars: 0.12, mirror: 0.55,
};
const DAY: Light = {
  sky: sky('#0a5c92', '#1487b4', '#3fb4c8', '#9adcd6', '#ffe9cf'),
  sun: hex('#fffbe8'), rim: hex('#ffe9a8'), cloud: hex('#f4fbff'), cloudLit: hex('#ffffff'),
  far: hex('#9fd0d8'), farLit: hex('#e6fbf6'), bridge: hex('#dff0ea'),
  wall: hex('#fff3e6'), tint: 0.5, shade: hex('#7aa8b4'), window: hex('#5fb0c4'),
  waterTop: hex('#6fd6d2'), waterBottom: hex('#0c6e9a'), glint: hex('#ffffff'),
  near: hex('#0b3a48'), nearLit: hex('#4fc0a4'), lit: 0.75, neon: 0.12, stars: 0, mirror: 0.42,
};
const GOLD: Light = {
  sky: sky('#2a1a5e', '#6a2478', '#d13d7c', '#ff7e5c', '#ffd28a'),
  sun: hex('#fff2bc'), rim: hex('#ff8a44'), cloud: hex('#c24a86'), cloudLit: hex('#ffcf9e'),
  far: hex('#ec9aa4'), farLit: hex('#ffdcb4'), bridge: hex('#a84a80'),
  wall: hex('#d9708e'), tint: 0.52, shade: hex('#7a2a6a'), window: hex('#ffe6bd'),
  waterTop: hex('#ffb884'), waterBottom: hex('#8a2f7a'), glint: hex('#fff4d8'),
  near: hex('#34103c'), nearLit: hex('#ff8a7a'), lit: 0.55, neon: 0.35, stars: 0, mirror: 0.6,
};
const DUSK: Light = {
  sky: sky('#120a3a', '#3a1262', '#8e1d74', '#f04a72', '#ffa260'),
  sun: hex('#ffcf90'), rim: hex('#ff5f5a'), cloud: hex('#5a1660'), cloudLit: hex('#ff7a86'),
  far: hex('#92306e'), farLit: hex('#d85a80'), bridge: hex('#4e154c'),
  wall: hex('#54205a'), tint: 0.42, shade: hex('#260d36'), window: hex('#ffd492'),
  waterTop: hex('#ff7e6a'), waterBottom: hex('#2e0f48'), glint: hex('#ffc8a0'),
  near: hex('#12061c'), nearLit: hex('#a82e62'), lit: 0.95, neon: 1, stars: 0.4, mirror: 0.7,
};

/** A paint job's sky is the paint, so only what stands in front is lit. */
export const PAINTED: Light = { ...NIGHT, far: hex('#1a1424'), farLit: hex('#2c2438'), bridge: hex('#120d1a'), wall: hex('#171020'), tint: 0.18, waterTop: hex('#241a30'), waterBottom: hex('#0a0612'), nearLit: hex('#3a2c44') };

const STOPS: Array<[number, Light]> = [
  [0, NIGHT], [5, NIGHT], [6.4, DAWN], [9, DAY], [15.5, DAY], [17.6, GOLD], [18.4, GOLD], [19.3, DUSK], [20.6, NIGHT], [24, NIGHT],
];

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const num = (a: number, b: number, t: number) => a + (b - a) * t;
export const css = (c: RGB, alpha = 1): string =>
  alpha >= 1 ? `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})` : `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${Math.max(0, alpha).toFixed(3)})`;
export const rgb = (color: string): RGB => (/^#[0-9a-f]{6}$/i.test(color) ? hex(color) : [255, 77, 141]);

/** The two palettes an hour falls between, and how far along it is. */
export function stopsAt(hour: number): { a: Light; b: Light; t: number } {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [h0, a] = STOPS[i];
    const [h1, b] = STOPS[i + 1];
    if (h >= h0 && h <= h1) return { a, b, t: h1 === h0 ? 0 : (h - h0) / (h1 - h0) };
  }
  return { a: NIGHT, b: NIGHT, t: 0 };
}

export function lightAt(hour: number): Light {
  const { a, b, t } = stopsAt(hour);
  if (a === b || t <= 0) return a;
  if (t >= 1) return b;
  const c = (k: 'sun' | 'rim' | 'cloud' | 'cloudLit' | 'far' | 'farLit' | 'bridge' | 'wall' | 'shade' | 'window' | 'waterTop' | 'waterBottom' | 'glint' | 'near' | 'nearLit') => mix(a[k], b[k], t);
  return {
    sky: a.sky.map((s, i) => mix(s, b.sky[i], t)) as Light['sky'],
    sun: c('sun'), rim: c('rim'), cloud: c('cloud'), cloudLit: c('cloudLit'), far: c('far'), farLit: c('farLit'),
    bridge: c('bridge'), wall: c('wall'), shade: c('shade'), window: c('window'), waterTop: c('waterTop'),
    waterBottom: c('waterBottom'), glint: c('glint'), near: c('near'), nearLit: c('nearLit'),
    tint: num(a.tint, b.tint, t), lit: num(a.lit, b.lit, t), neon: num(a.neon, b.neon, t), stars: num(a.stars, b.stars, t), mirror: num(a.mirror, b.mirror, t),
  };
}

/** Where the sun is: across the sky from 0 to 1 and up from the horizon, or
 *  null once it has set. */
export function sunAt(hour: number): { x: number; up: number } | null {
  if (hour < 5.6 || hour > 19.2) return null;
  const t = (hour - 6) / 12.6;
  return { x: 0.16 + 0.52 * t, up: Math.sin(Math.PI * Math.min(1, Math.max(-0.05, t))) };
}

export function moonAt(hour: number): { x: number; up: number } | null {
  const h = hour < 12 ? hour + 24 : hour;
  if (h < 19.4 || h > 29.6) return null;
  const t = (h - 19.4) / 10.2;
  return { x: 0.74 - 0.4 * t, up: 0.35 + 0.5 * Math.sin(Math.PI * t) };
}

/** The hour the scene plays at: the real one, held inside the half of the day
 *  the theme is named for, so Golden Hour picked at midnight is still gold. */
export function sceneHour(now: Date, night: boolean): number {
  const h = now.getHours() + now.getMinutes() / 60;
  if (night) return h >= 18.9 || h < 5.6 ? h : 19.2;
  return h >= 6 && h <= 18.2 ? h : 17.9;
}

/** The hour said the way a clock would. */
export function hourLabel(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 4) * 15;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
