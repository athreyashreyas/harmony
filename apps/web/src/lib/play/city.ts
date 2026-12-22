// The city your habits build. Every area of life is a district by the bay, and
// every point its stat earns is one floor on whatever is going up there. The
// numbers are the engine's own stat points, so the city, like XP, is worked
// out from the logs, is the same on every device, and never loses a floor for
// a missed day.
//
// Two things here come from research rather than taste. Each building is a goal
// close enough to see the top of (people push harder the nearer a finish line
// is), and every district opens with a beach house already standing, because a
// start that is already under way is likelier to be carried on.

import { stableHash } from '@harmony/shared';
import type { PlayState, StatLine } from './engine';

export type BuildingStyle = 'house' | 'tiered' | 'rounded' | 'tower' | 'block' | 'fins';

export interface Building {
  id: string;
  name: string;
  style: BuildingStyle;
  /** Floors when finished, and how many are up. */
  floors: number;
  built: number;
  done: boolean;
  /** Width in scene units. */
  width: number;
  /** The day its last floor went on; null while rising, or for the free one. */
  toppedOn: string | null;
}

export interface District {
  areaId: string;
  areaName: string;
  stat: string;
  color: string;
  /** Floors put up in all, the beach house aside. */
  floors: number;
  buildings: Building[];
  /** What is going up now. Always the last building. */
  rising: Building;
  /** Whether a job in this area was ticked today: its lights are on. */
  lit: boolean;
}

/** Floors of the free beach house every district opens with. */
export const HOUSE_FLOORS = 2;
/** Floors of each building in turn. The first few come quickly, then tall ones
 *  and small ones alternate: a long build is always followed by one whose roof
 *  is in sight, and the skyline never flattens out. */
const PLAN = [4, 6, 9, 7, 13, 10, 18, 8, 22, 14, 26, 11, 19, 28, 9, 24, 15, 21] as const;
/** Once the plan runs out, its later stretch repeats. */
const PLAN_LOOP = 7;
export const MAX_FLOORS = 28;

const NAMES = [
  'Marlin', 'Coral', 'Azure', 'Lantern', 'Tidewater', 'Palmetto', 'Meridian', 'Conch', 'Solana', 'Driftwood',
  'Mirador', 'Pelican', 'Harbour', 'Starfish', 'Vista', 'Lagoon', 'Citrine', 'Breakwater', 'Orchid', 'Beacon',
  'Seaglass', 'Halcyon', 'Mangrove', 'Zephyr',
] as const;
const STYLES: readonly BuildingStyle[] = ['tiered', 'rounded', 'block', 'tower', 'fins'];

/** How many floors a district's nth building has. */
export function floorsOf(n: number): number {
  if (n < PLAN.length) return PLAN[n];
  return PLAN[PLAN_LOOP + ((n - PLAN.length) % (PLAN.length - PLAN_LOOP))];
}

function plan(areaId: string, n: number): Omit<Building, 'built' | 'done' | 'toppedOn'> {
  const h = stableHash(`city:${areaId}`);
  const k = stableHash(`city:${areaId}:${n}`);
  const start = h % NAMES.length;
  // Step through the names by a stride that shares no factor with the list,
  // so a district uses every name once before one comes round again.
  const name = NAMES[(start + n * 7) % NAMES.length];
  const style = STYLES[(h + n * 2) % STYLES.length];
  return { id: `${areaId}:${n}`, name, style, floors: floorsOf(n), width: style === 'tower' ? 9 + (k % 3) : 13 + (k % 6) };
}

/** A district's buildings for a number of stat points. `toppedAt` gives the
 *  day a running total of points was first reached, when it is known. */
export function buildingsFor(areaId: string, points: number, toppedAt?: (total: number) => string | null): Building[] {
  const out: Building[] = [
    { id: `${areaId}:house`, name: 'Beach house', style: 'house', floors: HOUSE_FLOORS, built: HOUSE_FLOORS, done: true, width: 15, toppedOn: null },
  ];
  let left = Math.max(0, Math.floor(points));
  let total = 0;
  for (let n = 0; ; n++) {
    const p = plan(areaId, n);
    const built = Math.min(left, p.floors);
    const done = built === p.floors;
    total += p.floors;
    out.push({ ...p, built, done, toppedOn: done ? (toppedAt?.(total) ?? null) : null });
    if (!done) return out;
    left -= built;
  }
}

function districtOf(s: StatLine, points: number, lit: boolean, toppedAt?: (total: number) => string | null): District {
  const buildings = buildingsFor(s.areaId, points, toppedAt);
  return {
    areaId: s.areaId,
    areaName: s.areaName,
    stat: s.name,
    color: s.color,
    floors: points,
    buildings,
    rising: buildings[buildings.length - 1],
    lit,
  };
}

/** The whole city as it stands, in the order of the areas. */
export function cityOf(state: PlayState): District[] {
  // Each district's running total, day by day, to date its buildings.
  const steps = new Map<string, Array<{ total: number; date: string }>>();
  const litToday = new Set<string>();
  for (const a of state.awards.values()) {
    const list = steps.get(a.areaId) ?? [];
    list.push({ total: (list[list.length - 1]?.total ?? 0) + a.statGain, date: a.date });
    steps.set(a.areaId, list);
    if (a.date === state.today.date) litToday.add(a.areaId);
  }
  return state.stats.map((s) =>
    districtOf(s, s.points, litToday.has(s.areaId), (total) => steps.get(s.areaId)?.find((x) => x.total >= total)?.date ?? null),
  );
}

export interface CityFrame {
  date: string;
  points: Map<string, number>;
}

/** The city's history for the time-lapse: each area's points at the end of
 *  every day something was done, first to last. */
export function cityFrames(state: PlayState): CityFrame[] {
  const out: CityFrame[] = [];
  let points = new Map<string, number>();
  for (const a of state.awards.values()) {
    const last = out[out.length - 1];
    if (!last || last.date !== a.date) {
      points = new Map(points);
      out.push({ date: a.date, points });
    }
    points.set(a.areaId, (points.get(a.areaId) ?? 0) + a.statGain);
  }
  return out;
}

/** The city as it stood at a frame of the time-lapse. */
export function cityAt(state: PlayState, frame: CityFrame | null): District[] {
  return state.stats.map((s) => districtOf(s, frame?.points.get(s.areaId) ?? 0, true));
}

/** The building a job finished, when the floor it added was the last one. */
export function toppedOutBetween(areaId: string, before: number, after: number): Building | null {
  if (after <= before) return null;
  const was = buildingsFor(areaId, before).filter((b) => b.done).length;
  const now = buildingsFor(areaId, after).filter((b) => b.done);
  return now.length > was ? now[now.length - 1] : null;
}

export function floorsLeft(b: Building): number {
  return Math.max(0, b.floors - b.built);
}

export function plural(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}
