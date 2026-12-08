// Open World: the game-mode themes, shared by the web app and the push worker.
//
// Choosing an Open World theme is the whole switch. The theme id already lives
// on the synced settings row, so the worker learns someone is playing from the
// column it can already read, and both sides agree without a new column or a
// migration. Everything here is pure: no I/O, no clock, no randomness, so the
// app and the worker always land on the same bounty and the same words.

import type { Habit } from './types';
import { isHabitDueOn, safeCadence } from './scheduling';
import { daysBetween, todayISO } from './time';

/** The theme ids that turn on Open World. Day half first, after-dark second. */
export const PLAY_THEME_IDS = ['golden-hour', 'neon-nights'] as const;

export function isPlayTheme(themeId: string | null | undefined): boolean {
  return themeId != null && (PLAY_THEME_IDS as readonly string[]).includes(themeId);
}

/** FNV-1a, 32-bit. Small, fast, and stable across runtimes, which is the point:
 *  a bounty or a loot roll must come out the same on every device. */
export function stableHash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Whether a habit can carry the day's bounty. Flexible "times a week" habits
 *  never do: they show every day, so a bounty on one would sit there all week. */
export function canCarryBounty(habit: Habit, dateISO: string): boolean {
  if (habit.polarity === 'ease') return false;
  if (safeCadence(habit.cadence).kind === 'times-per-week') return false;
  return isHabitDueOn(habit, dateISO);
}

/** From this day on, the bounty goes to the job left longest. Days before it
 *  keep the bounty they always had, so nothing already paid ever moves. */
export const OVERDUE_BOUNTY_FROM = '2026-12-09';

/** How far back the bounty looks for when a job was last done. Anything older
 *  counts as this far back, so a short window and a full history agree. */
export const BOUNTY_LOOKBACK_DAYS = 90;

/** How long a job has been left on a given day: `missed` is how many of its
 *  due days have gone by since it was last done (since it began, if never),
 *  and `days` how many calendar days that is. Both stop at the lookback. */
export interface Overdue {
  missed: number;
  days: number;
}

/** A tick, as far as the bounty cares: which habit, which day, and when it was
 *  written down. */
export interface DoneMark {
  habitId: string;
  date: string;
  loggedAt: number;
}

function isoMinusDays(dateISO: string, n: number): string {
  const d = new Date(`${dateISO}T00:00:00`);
  d.setDate(d.getDate() - n);
  return todayISO(d);
}

/** How overdue a habit is on `dateISO`. `lastDone` is the last day it was done
 *  before then, or null; `madeOn` the day it was made. The day it was made is
 *  never a miss, since it may have been added in the evening. */
export function bountyOverdue(habit: Habit, dateISO: string, lastDone: string | null, madeOn: string): Overdue {
  const floor = isoMinusDays(dateISO, BOUNTY_LOOKBACK_DAYS);
  const since = lastDone ?? (habit.startDate > madeOn ? habit.startDate : madeOn);
  let missed = 0;
  // Walk back from the day before, stopping at the last tick (or the day it
  // was made) or at the lookback, whichever comes first.
  const d = new Date(`${dateISO}T00:00:00`);
  for (;;) {
    d.setDate(d.getDate() - 1);
    const iso = todayISO(d);
    if (iso <= since || iso < floor) break;
    if (isHabitDueOn(habit, iso)) missed++;
  }
  return { missed, days: Math.min(BOUNTY_LOOKBACK_DAYS, Math.max(0, daysBetween(since, dateISO))) };
}

/** The last day each habit was done before `dateISO`, as it was known when
 *  the day's first tick landed, so a day filled in afterwards never moves a
 *  bounty that was already claimed. Before any tick, everything counts. */
export function lastDoneBefore(marks: DoneMark[], dateISO: string): Map<string, string> {
  let firstAt = Infinity;
  for (const m of marks) if (m.date === dateISO && m.loggedAt < firstAt) firstAt = m.loggedAt;
  const last = new Map<string, string>();
  for (const m of marks) {
    if (m.date >= dateISO || m.loggedAt >= firstAt) continue;
    const known = last.get(m.habitId);
    if (known == null || m.date > known) last.set(m.habitId, m.date);
  }
  return last;
}

/** The one job that pays double on a given day. From OVERDUE_BOUNTY_FROM on,
 *  with `overdue` given, it is the job that has missed the most due days since
 *  it was last done, and between two that have missed as many, the one left
 *  longer. When nothing is overdue, or before that day, it is the due habit
 *  whose hash with the date is lowest, so it moves around. Picking by hash,
 *  rather than by index into the list, means adding or archiving some other
 *  habit rarely moves the bounty. */
export function pickBountyId(candidates: Habit[], dateISO: string, overdue?: (habit: Habit) => Overdue): string | null {
  const weigh = overdue && dateISO >= OVERDUE_BOUNTY_FROM ? overdue : null;
  let best: string | null = null;
  let bestMissed = -1;
  let bestDays = -1;
  let bestHash = Infinity;
  for (const h of candidates) {
    const o = weigh ? weigh(h) : { missed: 0, days: 0 };
    // Time away only breaks ties between jobs that have actually slipped.
    const days = o.missed > 0 ? o.days : 0;
    const hash = stableHash(`bounty:${dateISO}:${h.id}`);
    if (
      o.missed > bestMissed ||
      (o.missed === bestMissed && (days > bestDays || (days === bestDays && hash < bestHash)))
    ) {
      best = h.id;
      bestMissed = o.missed;
      bestDays = days;
      bestHash = hash;
    }
  }
  return best;
}

/** The day's bounty, drawn the way the app draws it: from habits made before
 *  the day, so one added later can never take a bounty already paid. Only
 *  when every candidate is new (someone's first day) are the new ones used.
 *  `madeOn` gives a habit's creation day in the person's own timezone; leave
 *  it out to draw from every habit. `marks` are recent ticks (at least
 *  BOUNTY_LOOKBACK_DAYS of them), for sending the bounty to the job left
 *  longest; leave them out and every job counts as on time. */
export function bountyForDay(
  habits: Habit[],
  dateISO: string,
  madeOn?: (habit: Habit) => string,
  marks?: DoneMark[],
): string | null {
  const candidates = habits.filter((h) => canCarryBounty(h, dateISO));
  const settled = madeOn ? candidates.filter((h) => madeOn(h) < dateISO) : candidates;
  const last = marks ? lastDoneBefore(marks, dateISO) : null;
  const overdue = last
    ? (h: Habit) => bountyOverdue(h, dateISO, last.get(h.id) ?? null, madeOn ? madeOn(h) : h.startDate)
    : undefined;
  return pickBountyId(settled.length > 0 ? settled : candidates, dateISO, overdue);
}

// ── The game voice for notifications ─────────────────────────────────────────
// Same house rules as the calm voice: the person's own words come back exactly
// as they wrote them, and there are no em dashes anywhere.

const PLAY_REMINDERS = [
  (name: string) => `New job: ${name}. +10 XP on the table.`,
  (name: string) => `${name} just lit up on your radar.`,
  (name: string) => `Your next move: ${name}. Easy XP.`,
  (name: string) => `Job's live: ${name}. Go get it.`,
  (name: string) => `${name} is waiting on the map. Stats don't level themselves.`,
];

const PLAY_BOUNTY_REMINDERS = [
  (name: string) => `Bounty's up: ${name} pays double today.`,
  (name: string) => `${name} carries today's bounty. Double XP, plus a bonus stat point.`,
];

export function playReminderText(name: string, seed: string, isBounty = false): string {
  const lines = isBounty ? PLAY_BOUNTY_REMINDERS : PLAY_REMINDERS;
  return lines[stableHash(seed) % lines.length](name);
}

/** The evening round-up. Only promise the clean sweep when clearing these
 *  really earns it: a times-per-week habit may already have met its quota for
 *  the week, and then it is no longer one of the day's jobs. */
export function playSummaryText(names: string[], sweepable = true): string {
  if (names.length === 1) {
    return sweepable
      ? `One job still open: ${names[0]}. Close it out for the clean sweep.`
      : `Still open tonight: ${names[0]}. Easy XP before the day is done.`;
  }
  if (names.length <= 3) {
    return sweepable
      ? `Still on the board: ${names.join(', ')}. Clear them for the sweep bonus.`
      : `Still on the board: ${names.join(', ')}. Every one is XP in the bank.`;
  }
  return `${names.length} jobs still open tonight. Even one is XP in the bank.`;
}

const dayCount = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

const PLAY_DRIFT = [
  (area: string, days: number) => `${area} has gone quiet for ${dayCount(days)}. Your turf misses you.`,
  (area: string) => `Radar check: ${area} has gone dark. One job lights it back up.`,
  (area: string) => `${area} is up for grabs. Go take it back.`,
  (area: string) => `Turf alert in ${area}. A small job reclaims it.`,
  (area: string, days: number) => `${dayCount(days)} off the map in ${area}. Easy to pick back up.`,
];

export function playDriftText(areaName: string, daysSince: number, seed: string): string {
  const days = Math.max(1, Math.round(daysSince));
  return PLAY_DRIFT[stableHash(seed) % PLAY_DRIFT.length](areaName, days);
}
