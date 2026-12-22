// Nine kinds of player, and a year of their lives. Used to measure how Open
// World is paced: how often something good happens, how long it goes quiet, how
// long the screen holds someone, and what a returning player finds.
//
// What this can and cannot say. The game's side is exact: it is the shipped
// engine. The people are assumptions, so the numbers that matter most are the
// ones that depend on the rules and not on the psychology. Nothing here
// measures how anyone feels.

import type { Area, Habit, Log } from '@harmony/shared';
import { isHabitDueOn } from '@harmony/shared';
import { cityOf, floorsLeft } from '../../apps/web/src/lib/play/city';
import { computePlay, type PlayInput, type PlayState } from '../../apps/web/src/lib/play/engine';
import { rewardForTick } from '../../apps/web/src/lib/play/reward';
import { holdMs, momentsFor } from '../../apps/web/src/lib/play/queue';
import { addDaysISO } from '../../apps/web/src/lib/time/dates';
import { makeArea, makeHabit } from '../fixtures';

export interface Persona {
  id: string;
  /** Habits as [area, how many days a week, hour it tends to happen]. */
  plan: Array<[area: number, perWeek: number, hour: number]>;
  /** Chance of doing a due habit on an ordinary day, week by week. */
  p: (day: number) => number;
  /** Days they are simply not there. */
  away?: (day: number) => boolean;
  /** Minutes between ticks: some tick as they go, some all at once at night. */
  gap: number;
}

const wave = (base: number, swing: number, period: number) => (d: number) => base + swing * Math.sin((d / period) * Math.PI * 2);

export const PERSONAS: Persona[] = [
  { id: 'new starter', plan: [[0, 7, 8], [1, 7, 21]], p: (d) => 0.5 + 0.25 * (1 - Math.exp(-d / 40)), gap: 200 },
  { id: 'one small habit', plan: [[0, 3, 18]], p: () => 0.7, gap: 60 },
  { id: 'busy parent', plan: [[0, 4, 6], [1, 7, 22], [2, 7, 19]], p: wave(0.42, 0.12, 30), gap: 120 },
  { id: 'night owl', plan: [[0, 5, 23], [1, 7, 23], [3, 5, 22], [1, 7, 23]], p: () => 0.6, gap: 1 },
  { id: 'early bird', plan: [[0, 7, 6], [1, 7, 6], [2, 5, 7], [3, 7, 7], [0, 3, 8]], p: () => 0.82, gap: 12 },
  { id: 'all or nothing', plan: [[0, 7, 7], [1, 7, 8], [2, 7, 13], [3, 7, 18], [0, 7, 20], [1, 7, 22]], p: (d) => (d % 24 < 13 ? 0.97 : 0.12), gap: 45 },
  { id: 'comes and goes', plan: [[0, 7, 9], [1, 5, 20], [2, 7, 21]], p: () => 0.62, away: (d) => d % 38 > 25, gap: 90 },
  { id: 'low ebb', plan: [[0, 7, 11], [1, 7, 15], [2, 7, 20]], p: wave(0.2, 0.1, 50), gap: 240 },
  { id: 'steady hand', plan: [[0, 6, 7], [1, 7, 21], [2, 3, 19], [3, 5, 17]], p: () => 0.78, gap: 150 },
];

const NAMES = ['Body', 'Mind', 'People', 'Craft'];

function seeded(seed: number): () => number {
  let s = (seed % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** One tick, as the player met it. */
export interface Tick {
  day: number;
  xp: number;
  /** Everything beyond the plain float: what made this one different. */
  kinds: string[];
  /** Milliseconds the screen plays moments after it. */
  hold: number;
  head: string;
}

export interface Life {
  id: string;
  ticks: Tick[];
  activeDays: number[];
  /** Per active day, the fewest jobs to the next thing worth having. */
  reach: number[];
  /** Per active day, total moment time. */
  show: number[];
  comebacks: Array<{ gap: number; first: string[]; xp: number; heist: boolean }>;
  /** Weeks, and weeks the heist was pulled off. */
  weeks: number;
  end: PlayState;
  levelDays: number[];
}

/** Jobs until the nearest roof, stat level, heist stage or level. */
export function nearest(s: PlayState): number {
  const out = cityOf(s).map((d) => floorsLeft(d.rising));
  for (const x of s.stats) out.push(x.need - x.into);
  if (s.heist) {
    const next = s.heist.thresholds.find((t) => t > s.heist!.done);
    if (next) out.push(next - s.heist.done);
  }
  out.push(Math.ceil((s.need - s.into) / 12));
  return Math.min(...out);
}

/** Whether the week's heist can still be pulled off from here. */
function winnable(s: PlayState, habits: Habit[], date: string): boolean {
  if (!s.heist) return true;
  let left = 0;
  for (let d = date; d <= s.heist.endsOn; d = addDaysISO(d, 1)) left += habits.filter((h) => isHabitDueOn(h, d)).length;
  // At the pace of someone finding their feet: two jobs in three.
  return s.heist.done + left * 0.67 >= s.heist.goal;
}

export function live(p: Persona, days: number, seed = 1): Life {
  const r = seeded(seed * 7919 + p.id.length * 31);
  const start = '2027-01-03';
  const areas: Area[] = [...new Set(p.plan.map((x) => x[0]))].map((i) =>
    makeArea({ id: `a${i}`, name: NAMES[i], order: i, importance: i === p.plan[0][0] ? 'core' : 'matters' }),
  );
  const habits: Habit[] = p.plan.map(([a, per], i) =>
    makeHabit({
      id: `h${i}`,
      areaId: `a${a}`,
      startDate: start,
      createdAt: Date.parse(`${start}T00:00:00`),
      cadence: per >= 7 ? { kind: 'daily' } : { kind: 'specific-days', days: [1, 3, 5, 0, 2, 4, 6].slice(0, per) as never },
    }),
  );
  const logs: Log[] = [];
  const life: Omit<Life, 'end'> = { id: p.id, ticks: [], activeDays: [], reach: [], show: [], comebacks: [], levelDays: [], weeks: Math.ceil(days / 7) };
  const base: Omit<PlayInput, 'logs'> = { areas, habits, rituals: [], seed: `${p.id}:${seed}` };
  let state: PlayState | null = null;
  for (let day = 0; day < days; day++) {
    if (p.away?.(day)) continue;
    const date = addDaysISO(start, day);
    const todo = habits.map((h, i) => ({ h, hour: p.plan[i][2] })).filter(({ h }) => isHabitDueOn(h, date) && r() < p.p(day));
    if (todo.length === 0) continue;
    todo.sort((a, b) => a.hour - b.hour);
    const input = { ...base, today: date };
    state = computePlay({ ...input, logs });
    life.reach.push(nearest(state));
    const last = life.activeDays.at(-1);
    let clock = 0;
    let show = 0;
    todo.forEach(({ h, hour }, n) => {
      const at = Math.max(new Date(`${date}T00:00:00`).getTime() + hour * 3600_000 + r() * 1500_000, clock + p.gap * 60_000 * (0.5 + r()));
      clock = Math.min(at, new Date(`${date}T23:59:00`).getTime());
      const reward = rewardForTick({ ...input, logs }, h, clock, state!);
      const queue = momentsFor(reward);
      const hold = queue.reduce((ms, m) => ms + holdMs(m), 0);
      show += hold;
      const kinds = [...queue.map((m) => m.kind as string), ...reward.trophies.map(() => 'trophy')];
      if (reward.bounty) kinds.push('bounty');
      if (reward.chain >= 2) kinds.push('combo');
      if (reward.rested) kinds.push('rested');
      if (reward.event) kinds.push('event');
      life.ticks.push({ day, xp: reward.xp, kinds, hold, head: queue[0]?.kind ?? '' });
      if (reward.levelUp) life.levelDays.push(day);
      if (n === 0 && last !== undefined && state!.today.away > 0) life.comebacks.push({ gap: day - last, first: kinds, xp: reward.xp, heist: winnable(state!, habits, date) });
      logs.push({ id: `l${logs.length}`, userId: 'user-1', habitId: h.id, areaId: h.areaId, date, loggedAt: clock, note: null });
      state = reward.after;
    });
    life.activeDays.push(day);
    life.show.push(show);
  }
  return { ...life, end: state! };
}

const at = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;

/** The pacing of a life, in the numbers worth arguing about. */
export function pacing(l: Life) {
  const big = (t: Tick) => t.kinds.some((k) => ['comeback', 'roof', 'levelup', 'heistdone', 'sweep', 'turf', 'mission', 'trophy', 'statup', 'heist', 'loot'].includes(k));
  let dry = 0;
  let dryest = 0;
  for (const t of l.ticks) {
    dry = big(t) ? 0 : dry + 1;
    dryest = Math.max(dryest, dry);
  }
  const share = (k: string) => l.ticks.filter((t) => t.kinds.includes(k)).length / l.ticks.length;
  const holds = l.ticks.map((t) => t.hold);
  const half = Math.floor(l.ticks.length / 2);
  const rate = (ts: Tick[]) => ts.filter(big).length / Math.max(1, ts.length);
  return {
    jobs: l.ticks.length,
    level: l.end.level,
    /** Share of ticks with something beyond the plain float. */
    lively: rate(l.ticks),
    early: rate(l.ticks.slice(0, 20)),
    late: rate(l.ticks.slice(half)),
    /** Longest run of plain ticks. */
    dryest,
    /** Share of active days that open with something within two jobs. */
    near: l.reach.filter((x) => x <= 2).length / l.reach.length,
    /** Screen time after one tick: typical, busy, worst. Seconds. */
    wait50: at(holds, 0.5) / 1000,
    wait95: at(holds, 0.95) / 1000,
    waitMax: Math.max(...holds) / 1000,
    /** Moments per active day, seconds. */
    showDay: at(l.show, 0.5) / 1000,
    roofs: share('roof'),
    sweeps: share('sweep'),
    levelGap: l.levelDays.length > 1 ? Math.max(...l.levelDays.slice(1).map((d, i) => d - l.levelDays[i])) : NaN,
    heists: l.end.totals.heists / l.weeks,
    grand: l.ticks.filter((t) => t.hold >= 3500).length / l.ticks.length,
    /** How often a tick's headline is the same as the one before it. */
    same: l.ticks.slice(1).filter((t, i) => t.head !== '' && t.head === l.ticks[i].head).length / l.ticks.length,
    back: l.comebacks.length,
    backHeist: l.comebacks.filter((c) => c.heist).length / Math.max(1, l.comebacks.length),
    backXp: l.comebacks.reduce((n, c) => n + c.xp, 0) / Math.max(1, l.comebacks.length),
    backBig: l.comebacks.filter((c) => c.first.some((k) => k === 'comeback')).length / Math.max(1, l.comebacks.length),
  };
}
