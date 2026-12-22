// Geometry for the bay (bay.ts, props.ts): SVG path strings for the clouds,
// far shore, lamps and palms, built once when the module loads. Colours are
// not decided here.
//
// Drawn on a poster 600 x 140 units; the bay repeats and re-roots the pieces
// along a shore of any length.

const W = 600;
/** Far shore: where sky, bridge and hotels meet the water. */
const SHORE = 104;
/** Where palms, lamps and the lifeguard tower stand. */
export const GROUND = 132;
const SUN_X = 330;

type Pt = [number, number];

/** A small seeded generator, so the scene is identical on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const f = (n: number) => Math.round(n * 10) / 10;
const rect = (x: number, y: number, w: number, h: number) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
const circle = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
/** Which side of a shape faces the sun, so its edge can catch the light. */
const sunSide = (cx: number) => (cx < SUN_X ? 1 : -1);

/* ------------------------------------------------------------------ sky */


/** A thin streak of cloud, pointed at both ends, the kind that crosses a low sun. */
function streak(x: number, y: number, len: number, thick: number) {
  return `M${f(x)} ${f(y)}Q${f(x + len * 0.45)} ${f(y - thick)} ${f(x + len)} ${f(y)}Q${f(x + len * 0.55)} ${f(y + thick * 0.45)} ${f(x)} ${f(y)}Z`;
}

/** Low streaks that cross the sun. */
export const CLOUDS_LOW = [
  streak(262, 80, 92, 2.2),
  streak(300, 86.5, 118, 1.8),
  streak(282, 92, 70, 1.3),
  streak(340, 96.5, 60, 1),
  streak(236, 89, 40, 0.9),
  streak(372, 77, 48, 1.1),
].join('');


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


/* ------------------------------------------------------------ promenade */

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
  return { trunk, rings, rim, spines, leaves, nuts, s, top };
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
