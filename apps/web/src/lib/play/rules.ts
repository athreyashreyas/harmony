// The rules of Open World. Every number the game plays by lives here, so tuning
// the economy is a one-file change and the engine, the HUD and the guide can
// never disagree about what a job pays.
//
// The economy keeps Harmony's promise: nothing is ever taken away. XP, levels
// and stats only climb. Missing a day costs nothing, and coming back after a
// few days away is rewarded (the rested bonus), because returning is the point.
// Tugs raise heat, which is honest about the drag, and heat cools by itself.

export const XP = {
  /** Every tend habit, every time. */
  base: 10,
  /** The day's bounty job pays this on top, so double. */
  bounty: 10,
  /** Each job past the first in a combo. */
  comboStep: 5,
  /** What a growing combo stopped at, before EVEN_PAY_FROM. */
  comboCap: 25,
  /** On top of base for each of the first few jobs after time away. */
  rested: 10,
  /** Every required job of the day done. */
  sweep: 50,
  /** A ritual whose every step was tended in one day. */
  ritual: 25,
  /** The first job inside the day's city event (rush hour, night shift). */
  event: 10,
  /** The first job of a Payday. */
  payday: 20,
  /** Each of the weekly heist's first three stages. */
  heistStage: 15,
  /** The heist's last stage: the score itself. */
  heistFinale: 100,
} as const;

/** From this day a combo pays the same for every job, rush hour and the night
 *  shift pay once, and a comeback needs days away that asked for something.
 *  Before it, saving five ticks up for one go in the evening paid three times
 *  what ticking them as they were done did, which is the wrong thing to teach.
 *  Days before keep what they paid. */
export const EVEN_PAY_FROM = '2026-12-23';

/** Jobs logged within this long of each other chain into a combo. */
export const COMBO_WINDOW_MS = 3 * 60 * 1000;

/** Coming back to a day whose previous active day is at least this many days
 *  earlier (so two or more empty days between) makes you rested. */
export const RESTED_GAP_DAYS = 3;
/** How many jobs the rested bonus covers on the day you come back. */
export const RESTED_JOBS = 3;

/** Percent chance that a live job drops loot, rolled once per habit per day so
 *  untapping and retapping cannot reroll it. */
export const LOOT_CHANCE = 12;
/** What a drop can hold. Drawn evenly, so small is common and 50 is rare. */
export const LOOT_TABLE = [5, 5, 5, 10, 10, 10, 15, 15, 20, 25, 30, 50] as const;

/** City events. Rush hour pays for jobs done before this hour, the night
 *  shift for jobs done from this one on, and lucky streets roll loot at this
 *  chance instead of the usual. */
export const RUSH_BEFORE_HOUR = 9;
export const NIGHT_FROM_HOUR = 19;
export const LUCKY_LOOT_CHANCE = 24;

/** The weekly heist asks for this share of the week's planned jobs, in four
 *  stages. A week that plans fewer than HEIST_MIN jobs has no heist: there is
 *  too little to plan one around. */
export const HEIST_SHARE = 0.6;
export const HEIST_MIN = 3;
/** The smallest heist there is. */
export const HEIST_FLOOR = 2;
/** And never more than someone's own recent pace, this many weeks back. A goal
 *  set from what a person has actually been doing is one they can win by
 *  carrying on, in a slow month as in a good one. */
export const HEIST_PACE_WEEKS = 4;
export const HEIST_STAGES = 4;

/** A bounty claimed on a job left at least this many days is a cold case
 *  closed, which the Cold Case trophy counts. */
export const COLD_CASE_DAYS = 7;

/** Heat reads tugs over this many days, each fading linearly to nothing. */
export const HEAT_WINDOW_DAYS = 7;
export const HEAT_MAX = 5;

/** XP needed to go from `level` to the next one. Gentle at the start (a new
 *  player levels every couple of days), steadier later (weekly by level 20). */
export function xpToNext(level: number): number {
  return 100 + 50 * (Math.max(1, level) - 1);
}

/** Total XP at which `level` begins. Closed form of summing xpToNext. */
export function xpAtLevel(level: number): number {
  const n = Math.max(1, level) - 1;
  return 100 * n + 25 * n * (n - 1);
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  // The closed form gets close; the loop settles the boundary exactly.
  const n = Math.floor((-75 + Math.sqrt(75 * 75 + 100 * Math.max(0, xp))) / 50);
  level = Math.max(1, n + 1);
  while (xpAtLevel(level + 1) <= xp) level++;
  while (level > 1 && xpAtLevel(level) > xp) level--;
  return { level, into: xp - xpAtLevel(level), need: xpToNext(level) };
}

/** Stat points needed to reach stat level L is 3(L-1)². A daily habit takes a
 *  stat to level 4 in about a month and level 7 in about three and a half. */
export const STAT_MAX_LEVEL = 99;
export function statLevel(points: number): { level: number; into: number; need: number } {
  const p = Math.max(0, points);
  const level = Math.min(STAT_MAX_LEVEL, Math.floor(Math.sqrt(p / 3)) + 1);
  const floor = 3 * (level - 1) ** 2;
  const ceil = 3 * level ** 2;
  return { level, into: p - floor, need: ceil - floor };
}

export interface Rank {
  min: number;
  name: string;
}

/** Ranks by level. Original names: a climb from arriving to owning the place. */
export const RANKS: Rank[] = [
  { min: 1, name: 'New in Town' },
  { min: 3, name: 'On the Come Up' },
  { min: 5, name: 'Hustler' },
  { min: 8, name: 'Shot Caller' },
  { min: 12, name: 'Big Deal' },
  { min: 16, name: 'Boss' },
  { min: 20, name: 'Mogul' },
  { min: 25, name: 'Icon' },
  { min: 30, name: 'Legend' },
  { min: 40, name: 'Main Character' },
];

export function rankFor(level: number): { rank: Rank; next: Rank | null } {
  let i = 0;
  while (i + 1 < RANKS.length && RANKS[i + 1].min <= level) i++;
  return { rank: RANKS[i], next: RANKS[i + 1] ?? null };
}
