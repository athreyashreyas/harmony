// Open World: the game-mode themes, shared by the web app and the push worker.
//
// Choosing an Open World theme is the whole switch. The theme id already lives
// on the synced settings row, so the worker learns someone is playing from the
// column it can already read, and both sides agree without a new column or a
// migration. Everything here is pure: no I/O, no clock, no randomness, so the
// app and the worker always land on the same bounty and the same words.

import type { Habit } from './types';
import { isHabitDueOn, safeCadence } from './scheduling';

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

/** The one job that pays double on a given day: the due habit whose hash with
 *  the date is lowest. Picking by lowest hash, rather than by index into the
 *  list, means adding or archiving some other habit rarely moves the bounty. */
export function pickBountyId(candidates: Habit[], dateISO: string): string | null {
  let best: string | null = null;
  let bestHash = Infinity;
  for (const h of candidates) {
    const v = stableHash(`bounty:${dateISO}:${h.id}`);
    if (v < bestHash) {
      bestHash = v;
      best = h.id;
    }
  }
  return best;
}

/** The day's bounty, drawn the way the app draws it: from habits made before
 *  the day, so one added later can never take a bounty already paid. Only
 *  when every candidate is new (someone's first day) are the new ones used.
 *  `madeOn` gives a habit's creation day in the person's own timezone; leave
 *  it out to draw from every habit. */
export function bountyForDay(habits: Habit[], dateISO: string, madeOn?: (habit: Habit) => string): string | null {
  const candidates = habits.filter((h) => canCarryBounty(h, dateISO));
  const settled = madeOn ? candidates.filter((h) => madeOn(h) < dateISO) : candidates;
  return pickBountyId(settled.length > 0 ? settled : candidates, dateISO);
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
