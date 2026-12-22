// The weekly heist: one big job a week, planned around the habits someone
// already has. It asks for a share of the week's planned jobs, in four stages,
// and pays at each stage and big at the end. It is the same real habits, seen
// as a week rather than a day: a quiet Monday can be made up on Thursday.
//
// The plan is drawn from the habits that existed before the week began, as
// they stood then. A habit added mid-week joins next week's plan, never this
// one's, and one archived or ended mid-week still counts for the whole week,
// so neither can move a stage someone has already reached (and take back XP
// it paid). A new habit's ticks still count towards the score straight away.

import { stableHash } from '@harmony/shared';
import { weekdayOf } from '../time/dates';
import { HEIST_FLOOR, HEIST_MIN, HEIST_SHARE, HEIST_STAGES, XP } from './rules';

export interface Heist {
  /** The Sunday the heist week starts, and the Saturday it ends. */
  week: string;
  endsOn: string;
  name: string;
  /** Jobs the score needs, and how many are done. */
  goal: number;
  done: number;
  /** Stages reached, 0 to HEIST_STAGES. */
  stage: number;
  /** The job count each stage is reached at. */
  thresholds: number[];
}

const NAMES = [
  'The Sunrise Job',
  'Operation Clean Slate',
  'The Long Game',
  'The Glow Up Gambit',
  'The Midweek Move',
  'Operation Main Character',
  'The Comeback Caper',
  'The Quiet Score',
  'The Seven Day Switch',
  'Operation Daylight',
  'The Big Turnaround',
  'The Slow Burn',
] as const;

/** What each stage is called, in order. The last is the score itself. */
export const HEIST_STAGE_NAMES = ['Scout it', 'Gear up', 'Crew in', 'The score'] as const;

/** Jobs a week's heist asks for, from the jobs it planned; 0 means no heist. */
export function heistGoal(planned: number): number {
  if (planned < HEIST_MIN) return 0;
  return Math.min(planned, Math.max(HEIST_FLOOR, Math.round(planned * HEIST_SHARE)));
}

/** The most a heist asks of someone who has been doing `pace` jobs a week. */
export function heistReach(pace: number): number {
  return Math.max(HEIST_FLOOR, Math.floor(pace));
}

/** The job count at which each stage is reached. A small heist can reach two
 *  stages on the same job; the last always lands exactly on the goal. */
export function heistThresholds(goal: number): number[] {
  if (goal <= 0) return [];
  return Array.from({ length: HEIST_STAGES }, (_, i) => Math.max(1, Math.ceil((goal * (i + 1)) / HEIST_STAGES)));
}

/** The plan redrawn for someone back after some days away: what is in stays in
 *  (and stays paid), and the stages still ahead close up over a smaller goal.
 *  No stage ever moves further off. */
export function heistRedrawn(thresholds: number[], done: number, goal: number): number[] {
  const ahead = thresholds.filter((t) => t > done).length;
  if (ahead === 0 || goal >= thresholds[thresholds.length - 1]) return thresholds;
  const to = Math.max(goal, done + 1);
  return thresholds.map((t, i) => {
    if (t <= done) return t;
    const n = i - (thresholds.length - ahead) + 1;
    return Math.min(t, done + Math.max(1, Math.ceil(((to - done) * n) / ahead)));
  });
}

export function heistStage(done: number, thresholds: number[]): number {
  return thresholds.filter((t) => done >= t).length;
}

/** What the job that brings the count to `n` pays, and the highest stage it
 *  reaches (0 when it reaches none). */
export function heistPayAt(n: number, thresholds: number[]): { xp: number; stage: number } {
  let xp = 0;
  let stage = 0;
  thresholds.forEach((t, i) => {
    if (t !== n) return;
    xp += i === thresholds.length - 1 ? XP.heistFinale : XP.heistStage;
    stage = i + 1;
  });
  return { xp, stage };
}

/** The next payout ahead of `done`: the job count it lands at, what it pays,
 *  and the name of the furthest stage reached there. In a small heist two
 *  stages can land on the same job (a goal of 3 is [1, 2, 3, 3]), and that job
 *  pays both, so this sums them rather than naming only the first. */
export function heistNext(done: number, thresholds: number[]): { at: number; xp: number; name: string } | null {
  const at = thresholds.find((t) => done < t);
  if (at == null) return null;
  const { xp, stage } = heistPayAt(at, thresholds);
  return { at, xp, name: HEIST_STAGE_NAMES[stage - 1] ?? HEIST_STAGE_NAMES[HEIST_STAGE_NAMES.length - 1] };
}

/** When the next heist drops, the way the copy says it: "on Sunday" from
 *  Monday on, "next Sunday" on a Sunday, when this week's is already planned. */
export function nextHeistDay(today: string): string {
  return weekdayOf(today) === 0 ? 'next Sunday' : 'on Sunday';
}

/** A week's plan, from the jobs it planned. */
export function heistFor(planned: number): { goal: number; thresholds: number[] } {
  const goal = heistGoal(planned);
  return { goal, thresholds: heistThresholds(goal) };
}

/** The XP a whole heist pays, every stage included. */
export const HEIST_TOTAL_XP = XP.heistStage * (HEIST_STAGES - 1) + XP.heistFinale;

export function heistName(week: string, seed = ''): string {
  // From here on they take turns, so a name comes round every twelve weeks.
  if (week >= '2026-12-27') {
    const n = Math.round(new Date(`${week}T12:00:00Z`).getTime() / (7 * 86_400_000));
    return NAMES[(stableHash(`heist:${seed}`) + n * 5) % NAMES.length];
  }
  return NAMES[stableHash(`heist:${seed}:${week}`) % NAMES.length];
}
