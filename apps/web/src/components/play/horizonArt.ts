// Geometry for the sunset scene on the Open World card (SunsetHorizon.tsx).
// Everything here is pure and built once when the module loads: SVG path
// strings for each layer of the poster, from the sky down to the promenade.
// Colours are not decided here; the component paints these shapes with the
// theme's --hz-* tokens.
//
// The canvas is 600 x 140 user units. The story sits in the middle 400 so a
// phone-width card shows sun, bridge and both palm groups; wider cards get
// more shoreline at the edges.

export const W = 600;
export const H = 140;
/** Far shore: where sky, bridge and hotels meet the water. */
export const SHORE = 104;
/** Top of the sea wall; the promenade runs below it. */
export const WALL = 124;
/** Where palms, lamps and the lifeguard tower stand. */
export const GROUND = 132;
export const SUN_X = 330;
export const SUN_R = 26;

type Pt = [number, number];

/** A small seeded generator, so the scene is identical on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export const f = (n: number) => Math.round(n * 10) / 10;
const rect = (x: number, y: number, w: number, h: number) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
const circle = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const ellipse = (x: number, y: number, rx: number, ry: number) =>
  `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
/** Which side of a shape faces the sun, so its edge can catch the light. */
const sunSide = (cx: number) => (cx < SUN_X ? 1 : -1);

/* ------------------------------------------------------------------ sky */

/** Stars for after dark: [x, y, radius, twinkles]. */
export const STARS: [number, number, number, boolean][] = (() => {
  const r = seeded(3);
  const out: [number, number, number, boolean][] = [];
  for (let i = 0; i < 64; i++) {
    out.push([f(r() * W), f(2 + r() ** 1.4 * 50), r() < 0.12 ? 0.75 : 0.4, r() < 0.3]);
  }
  return out;
})();

/**
 * A cumulus bank: a flat base with a scalloped top, built big in the middle
 * and small at the ends. A second, shorter row sits on top for volume. The
 * component draws it twice, the lit copy shifted down, so the flat base glows.
 */
function cumulus(x0: number, base: number, len: number, height: number, seed: number) {
  const r = seeded(seed);
  const row = (from: number, to: number, y: number, hMax: number) => {
    let d = `M${f(from)} ${f(y)}`;
    let x = from;
    while (x < to - 1) {
      const t = (x - from) / (to - from);
      const w = Math.min(to - x, 5 + r() * 9 * (0.4 + Math.sin(Math.PI * t)));
      const h = hMax * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t + w / (to - from) / 2))) * (0.75 + 0.25 * r());
      d += `a${f(w / 2)} ${f(h)} 0 0 1 ${f(w)} 0`;
      x += w;
    }
    return `${d}Z`;
  };
  return row(x0, x0 + len, base, height) + row(x0 + len * 0.22, x0 + len * 0.7, base - height * 0.55, height * 0.75);
}

/** A thin streak of cloud, pointed at both ends, the kind that crosses a low sun. */
function streak(x: number, y: number, len: number, thick: number) {
  return `M${f(x)} ${f(y)}Q${f(x + len * 0.45)} ${f(y - thick)} ${f(x + len)} ${f(y)}Q${f(x + len * 0.55)} ${f(y + thick * 0.45)} ${f(x)} ${f(y)}Z`;
}

/** High banks drift slowly; low streaks cross the sun. */
export const CLOUDS_HIGH = [cumulus(62, 46, 120, 7, 41), cumulus(452, 36, 112, 6.5, 43), cumulus(226, 66, 56, 4, 47)].join('');
export const CLOUDS_LOW = [
  streak(262, 80, 92, 2.2),
  streak(300, 86.5, 118, 1.8),
  streak(282, 92, 70, 1.3),
  streak(340, 96.5, 60, 1),
  streak(236, 89, 40, 0.9),
  streak(372, 77, 48, 1.1),
].join('');

/** A loose line of gulls heading home. */
export const GULLS = [
  [268, 66, 1.3],
  [276, 63, 1],
  [262, 70, 0.9],
  [283, 68, 0.8],
  [255, 64, 0.7],
]
  .map(([x, y, s]) => `M${f(x - 2.4 * s)} ${f(y)}Q${f(x - 1.2 * s)} ${f(y - 1.5 * s)} ${f(x)} ${f(y)}Q${f(x + 1.2 * s)} ${f(y - 1.5 * s)} ${f(x + 2.4 * s)} ${f(y)}`)
  .join('');

/* ------------------------------------------------------------ far shore */

/** The far shore: a low strip everywhere, glass towers away from the sun. */
export const FAR = (() => {
  const r = seeded(11);
  let body = '';
  let lit = '';
  const lights: Pt[] = [];
  for (let x = -4; x < W; ) {
    const w = 4 + Math.round(r() * 7);
    const h = Math.abs(x - SUN_X) < 50 ? 1.5 + r() * 2 : 3 + r() * 5;
    body += rect(x, SHORE - h, w, h);
    x += w;
  }
  const towers = (from: number, to: number) => {
    for (let x = from; x < to; ) {
      const w = 6 + Math.round(r() * 6);
      const h = 16 + r() * 34;
      const top = SHORE - h;
      const kind = r();
      if (kind < 0.3) {
        // A slanted crown, rising away from the sun.
        const rise = 4 + r() * 3;
        body += sunSide(x) > 0
          ? `M${x} ${f(top)}L${x + w} ${f(top + rise)}V${SHORE}H${x}Z`
          : `M${x} ${f(top + rise)}L${x + w} ${f(top)}V${SHORE}H${x}Z`;
      } else {
        body += rect(x, top, w, h);
        if (kind > 0.75) {
          body += rect(x + w / 2 - 0.3, top - 7, 0.6, 7);
          lights.push([x + w / 2, top - 7]);
        }
      }
      lit += rect(sunSide(x) > 0 ? x + w - 0.8 : x, top + 1, 0.8, h - 1);
      x += w + (r() < 0.35 ? 3 + r() * 6 : 0);
    }
  };
  towers(14, 250);
  towers(392, 596);
  return { body, lit, lights };
})();

/** The causeway: a long low bridge across the bay, passing under the sun. */
export const BRIDGE = (() => {
  const x0 = 214;
  const x1 = 452;
  const deckY = (x: number) => SHORE - 3.2 - 3.6 * Math.sin((Math.PI * (x - x0)) / (x1 - x0));
  let top = '';
  let bottom = '';
  for (let x = x0; x <= x1; x += 4) {
    top += `${top ? 'L' : 'M'}${x} ${f(deckY(x))}`;
    bottom = `L${x} ${f(deckY(x) + 1.3)}` + bottom;
  }
  let deck = `${top}${bottom}Z`;
  // Piers and the shallow arches between them.
  for (let x = x0 + 6; x < x1; x += 7) {
    const y = deckY(x) + 1.2;
    deck += rect(x - 0.35, y, 0.7, SHORE - y);
  }
  const lamps: Pt[] = [];
  for (let x = x0 + 10; x < x1; x += 14) lamps.push([x, deckY(x) - 0.9]);
  return { deck, lamps };
})();

/* --------------------------------------------------------------- hotels */

type Style = 'tiered' | 'rounded' | 'tower' | 'block';

/** The deco strip: [left, width, height, style]. */
const HOTELS: [number, number, number, Style][] = [
  [64, 18, 30, 'block'],
  [84, 14, 42, 'tiered'],
  [100, 9, 54, 'tower'],
  [111, 17, 36, 'rounded'],
  [192, 15, 40, 'tiered'],
  [209, 11, 28, 'rounded'],
  [236, 18, 22, 'block'],
  [398, 16, 34, 'rounded'],
  [416, 10, 50, 'tower'],
  [428, 18, 40, 'tiered'],
  [450, 20, 28, 'block'],
  [516, 14, 44, 'tiered'],
  [532, 18, 32, 'rounded'],
  [552, 9, 48, 'tower'],
];

/**
 * Each hotel gives: a body silhouette, a sunlit edge, overhanging "eyebrow"
 * ledges, a window grid, and a neon line along its crown for after dark.
 */
export const HOTEL_ART = (() => {
  const r = seeded(19);
  let body = '';
  let lit = '';
  let face = '';
  let ledges = '';
  let windows = '';
  let neonPink = '';
  let neonPeach = '';
  const lights: Pt[] = [];
  for (const [x, w, h, style] of HOTELS) {
    const top = SHORE - h;
    const cx = x + w / 2;
    const side = sunSide(cx);
    if (style === 'tiered') {
      body += rect(x, top, w, h);
      body += rect(x + w * 0.12, top - 4, w * 0.76, 4);
      body += rect(x + w * 0.3, top - 7.5, w * 0.4, 3.5);
      body += rect(cx - 0.8, top - 15, 1.6, 7.5);
      body += `M${f(cx - 0.8)} ${f(top - 15)}L${f(cx)} ${f(top - 21)}L${f(cx + 0.8)} ${f(top - 15)}Z`;
      neonPink += `M${x} ${top}H${f(x + w * 0.12)}V${top - 4}H${f(x + w * 0.88)}V${top}H${x + w}`;
    } else if (style === 'rounded') {
      // The corner facing the sun is rounded, the Miami signature.
      const rr = w * 0.38;
      body +=
        side > 0
          ? `M${x} ${SHORE}V${top}H${f(x + w - rr)}A${f(rr)} ${f(rr)} 0 0 1 ${x + w} ${f(top + rr)}V${SHORE}Z`
          : `M${x + w} ${SHORE}V${top}H${f(x + rr)}A${f(rr)} ${f(rr)} 0 0 0 ${x} ${f(top + rr)}V${SHORE}Z`;
      body += rect(cx - 1.1, top - 11, 2.2, 11);
      body += circle(cx, top - 12.2, 1.6);
      neonPeach += `M${f(cx)} ${top - 10}V${f(top + h * 0.6)}`;
    } else if (style === 'tower') {
      body += rect(x, top, w, h);
      body += rect(x + w * 0.15, top - 2.5, w * 0.7, 2.5);
      body += rect(x + w * 0.3, top - 5, w * 0.4, 2.5);
      body += rect(cx - 0.3, top - 14, 0.6, 9);
      lights.push([cx, top - 14]);
      neonPink += `M${f(x + w * 0.15)} ${top}V${top - 2.5}H${f(x + w * 0.85)}V${top}`;
    } else {
      body += rect(x, top, w, h);
      body += rect(x + 1, top - 1.6, w - 2, 1.6);
      // A vertical blade sign, lettered in neon dots.
      const sx = side > 0 ? x + w * 0.72 : x + w * 0.16;
      body += rect(sx, top - 11, 2.6, 15);
      for (let i = 0; i < 4; i++) neonPeach += rect(sx + 0.7, top - 9.5 + i * 3.2, 1.2, 2);
    }
    // The side wall turned towards the sun: a lighter plane, then a bright edge.
    const fw = w * 0.32;
    face += rect(side > 0 ? x + w - fw : x, top, fw, h);
    lit += rect(side > 0 ? x + w - 0.8 : x, top + 0.5, 0.8, h - 0.5);
    // Eyebrows: thin ledges that overhang the facade, every few floors.
    for (let y = top + 4.5; y < SHORE - 2.5; y += 5) {
      ledges += rect(x - 0.6, y, w + 1.2, 0.7);
      for (let wx = x + 1.6; wx < x + w - 2; wx += 2.6) {
        if (r() < 0.36) windows += rect(wx, y + 1.5, 1.1, 1.7);
      }
    }
  }
  return { body, lit, face, ledges, windows, neonPink, neonPeach, lights };
})();

/* ---------------------------------------------------------------- water */

/**
 * The sun's path on the water: broken bands, narrow at the horizon and
 * widening towards us. Each band is one path; alternate bands shimmer apart.
 */
export const GLINTS = (() => {
  const r = seeded(31);
  const bands: { d: string; o: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const y = SHORE + 1.4 + i * 2.15;
    const half = 7 + i * 3.4 + r() * 3;
    let d = '';
    let x = SUN_X - half;
    while (x < SUN_X + half) {
      const len = 2 + r() * (6 + i);
      d += rect(x, y, Math.min(len, SUN_X + half - x), 0.7);
      x += len + 1.2 + r() * 3;
    }
    bands.push({ d, o: f(1 - i * 0.07) });
  }
  return bands;
})();

/** A sailboat far out on the right. */
export const SAILBOAT = {
  hull: 'M500 107h12l-2 1.6h-8Z',
  sails: 'M506.2 106.6V95.5L512 106.6Z M505.5 106.6V97.5L500.6 106.6Z',
};

/** A speedboat, drawn at the origin; the component moves it across the bay. */
export const SPEEDBOAT = {
  hull: 'M0 -1H10L15.5 0.4L12.6 2.6H1Z',
  cabin: 'M4 -1L6.8 -3.6H8.4L10.2 -1Z',
  stripe: 'M1.2 0.9H12.8',
  wake: 'M0 0.6L-34 -0.9M0 2L-36 4.4M-2 1.3L-18 1.6',
  spray: ellipse(15, 1.2, 2.2, 0.8),
};

/* ------------------------------------------------------------ promenade */

/** Sea wall and its railing, the line between the bay and the promenade. */
export const RAILING = (() => {
  let d = rect(0, WALL - 4.5, W, 0.9);
  for (let x = 1; x < W; x += 3.2) d += rect(x, WALL - 4.5, 0.6, 4.5);
  return d;
})();

/** A lifeguard tower on stilts, with a ramp, a flag and a lit window. */
export const LIFEGUARD = (() => {
  const x = 262;
  const structure = [
    rect(x + 2, 112.6, 0.9, GROUND - 112.6),
    rect(x + 12.6, 112.6, 0.9, GROUND - 112.6),
    rect(x, 105, 15.5, 7.6),
    rect(x - 1, 112.4, 17.5, 1.1),
    `M${x - 2} 105.2L${x + 7.75} 100.4L${x + 17.5} 105.2Z`,
    rect(x + 15, 94.5, 0.5, 10.5),
  ].join('');
  const braces = `M${x + 2.4} 115L${x + 13} 127M${x + 13} 115L${x + 2.4} 127M${x} 113L${x - 12} ${GROUND}`;
  const window = rect(x + 3, 106.8, 9.5, 2.8);
  const flag = `M${x + 15.5} 94.6L${x + 21} 96L${x + 15.5} 97.4Z`;
  return { structure, braces, window, flag };
})();

/** Double-globe street lamps on the promenade. */
export const LAMPS = [204, 392].map((x) => ({
  post: [rect(x - 0.5, 108, 1, GROUND - 108), rect(x - 1.4, GROUND - 2.2, 2.8, 2.2), rect(x - 4.2, 109, 8.4, 0.7), circle(x, 106.6, 0.8)].join(''),
  globes: [circle(x - 4.2, 107.6, 1.5), circle(x + 4.2, 107.6, 1.5)].join(''),
  glow: [x, 107.6] as Pt,
}));

/* ---------------------------------------------------------------- palms */

const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];
const quadTangent = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const x = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
  const y = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
  const len = Math.hypot(x, y) || 1;
  return [x / len, y / len];
};
const norm = ([x, y]: Pt): Pt => {
  const m = Math.hypot(x, y) || 1;
  return [x / m, y / m];
};

/** The crown: [angle in degrees (0 is right, negative is up), length, droop]. */
const FRONDS: [number, number, number][] = [
  [-164, 0.95, 0.8],
  [-142, 0.82, 0.5],
  [-118, 0.66, 0.24],
  [-98, 0.55, 0.1],
  [-78, 0.56, 0.1],
  [-56, 0.7, 0.28],
  [-32, 0.88, 0.55],
  [-8, 1, 0.9],
  [-178, 1, 0.95],
  [22, 0.74, 0.9],
  [158, 0.72, 0.9],
];
/** Old fronds hanging straight down under the crown. */
const SKIRT: [number, number, number][] = [
  [72, 0.42, 0.15],
  [94, 0.48, 0.05],
  [114, 0.42, 0.15],
];

/**
 * One palm: a tapering trunk with a gentle S, growth rings and a sunlit edge,
 * and a crown of arching fronds whose leaflets curve and taper to a point.
 */
function palm(x: number, height: number, lean: number) {
  const base: Pt = [x, GROUND];
  const top: Pt = [x + lean, GROUND - height];
  const ctrl: Pt = [x - lean * 0.4, GROUND - height * 0.5];
  const s = height / 90;
  const side = sunSide(x);

  const left: Pt[] = [];
  const right: Pt[] = [];
  let rings = '';
  let rim = '';
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = quad(base, ctrl, top, t);
    const [tx, ty] = quadTangent(base, ctrl, top, t);
    const w = s * (2.1 - 1.0 * t + 1.5 * (1 - t) ** 6);
    const nx = -ty * w;
    const ny = tx * w;
    left.push([p[0] + nx, p[1] + ny]);
    right.push([p[0] - nx, p[1] - ny]);
    if (i > 1 && i < n - 1) {
      rings += `M${f(p[0] + nx * 0.85)} ${f(p[1] + ny * 0.85)}Q${f(p[0] + tx * 0.6)} ${f(p[1] + ty * 0.6 + 0.4)} ${f(p[0] - nx * 0.85)} ${f(p[1] - ny * 0.85)}`;
    }
    // The light catches the side of the trunk facing the sun.
    if (i > 0 && i < n) {
      const e = side > 0 ? -1 : 1;
      rim += `${rim ? 'L' : 'M'}${f(p[0] + e * nx * 0.7)} ${f(p[1] + e * ny * 0.7)}`;
    }
  }
  const trunk = `M${[...left, ...right.reverse()].map(([a, b]) => `${f(a)} ${f(b)}`).join('L')}Z`;

  let spines = '';
  let leaves = '';
  const reach = 27 * s;
  const frond = ([deg, l, droop]: [number, number, number], from: Pt, leafScale: number) => {
    const a = (deg * Math.PI) / 180;
    const L = reach * l;
    const dir: Pt = [Math.cos(a), Math.sin(a)];
    const c: Pt = [from[0] + dir[0] * L * 0.55, from[1] + dir[1] * L * 0.55 - L * 0.17];
    const end: Pt = [from[0] + dir[0] * L, from[1] + dir[1] * L + droop * L * 0.7];
    spines += `M${f(from[0])} ${f(from[1])}Q${f(c[0])} ${f(c[1])} ${f(end[0])} ${f(end[1])}`;
    const k = 14;
    for (let i = 2; i < k; i++) {
      const t = i / k;
      const p = quad(from, c, end, t);
      const tan = quadTangent(from, c, end, t);
      const len = L * 0.34 * leafScale * Math.sin(Math.PI * t) ** 0.7 * (1 - 0.3 * t);
      const bw = 0.55 * s * (1 - 0.45 * t);
      for (const sgn of [1, -1]) {
        const ang = (sgn * 58 * Math.PI) / 180;
        const d = norm([tan[0] * Math.cos(ang) - tan[1] * Math.sin(ang), tan[0] * Math.sin(ang) + tan[1] * Math.cos(ang) + 0.8]);
        const nrm: Pt = [-d[1], d[0]];
        const tip: Pt = [p[0] + d[0] * len, p[1] + d[1] * len];
        const mid = norm([tan[0] + d[0], tan[1] + d[1]]);
        const cm: Pt = [p[0] + mid[0] * len * 0.5, p[1] + mid[1] * len * 0.5];
        leaves +=
          `M${f(p[0] + nrm[0] * bw)} ${f(p[1] + nrm[1] * bw)}` +
          `Q${f(cm[0] + nrm[0] * bw * 0.7)} ${f(cm[1] + nrm[1] * bw * 0.7)} ${f(tip[0])} ${f(tip[1])}` +
          `Q${f(cm[0] - nrm[0] * bw * 0.7)} ${f(cm[1] - nrm[1] * bw * 0.7)} ${f(p[0] - nrm[0] * bw)} ${f(p[1] - nrm[1] * bw)}Z`;
      }
    }
  };
  for (const fr of FRONDS) frond(fr, top, 1);
  for (const fr of SKIRT) frond(fr, [top[0], top[1] + 2 * s], 0.55);

  const nuts = [circle(top[0] - 1.3 * s, top[1] + 2.2 * s, 1.3 * s), circle(top[0] + 1.2 * s, top[1] + 2.5 * s, 1.2 * s), circle(top[0], top[1] + 3.4 * s, 1.1 * s)].join('');
  return { trunk, rings, rim, spines, leaves, nuts, s };
}

/** Two groves either side of the sun, a lone palm by the tower, two for wide cards. */
export const PALMS = [
  palm(26, 92, 8),
  palm(146, 104, 11),
  palm(163, 76, -8),
  palm(180, 56, 5),
  palm(292, 50, 4),
  palm(442, 110, -13),
  palm(462, 82, 8),
  palm(480, 60, -4),
  palm(582, 98, -10),
];
