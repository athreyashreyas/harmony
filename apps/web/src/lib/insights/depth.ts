import type { Area, Habit, Log } from '@harmony/shared';
import { addDaysISO, daysBetween, startOfWeekISO, todayISO, weekdayOf } from '../time/dates';

// The closer look behind Insights: a history you can move through, the hours
// you tend in, what follows a quiet spell, what is taking root, and what tends
// to happen together. Pure and derived, like analytics.ts.
//
// The habit ideas here come from research rather than from streaks:
//   - repetition in a steady context is what makes something automatic, and one
//     missed day makes no real difference to it (Lally et al., 2010)
//   - tying a habit to a cue, a time or another habit, is what makes it stick
//     (Gollwitzer's implementation intentions)
// So counts here only ever grow, and a gap is shown by the return that ended it.

/** The average number of days in the Lally study. People ranged from 18 to 254. */
export const ROOTED_AT = 66;

// ── What is in scope ──────────────────────────────────────────────

export interface Scope {
  habits: Habit[]; // active tend habits, within the focus if there is one
  logs: Log[]; // one per habit per day, oldest first
}

/** The tend habits in view and their logs, one per habit per day. */
export function scopeOf(input: { habits: Habit[]; logs: Log[] }, focusAreaId: string | null = null): Scope {
  const habits = input.habits.filter(
    (h) => h.archivedAt == null && h.polarity !== 'ease' && (!focusAreaId || h.areaId === focusAreaId),
  );
  const ids = new Set(habits.map((h) => h.id));
  const seen = new Set<string>();
  const logs: Log[] = [];
  for (const l of [...input.logs].sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt - b.loggedAt)) {
    const key = `${l.habitId}:${l.date}`;
    if (!ids.has(l.habitId) || seen.has(key)) continue;
    seen.add(key);
    logs.push(l);
  }
  return { habits, logs };
}

// ── The history, as stacks you can zoom ───────────────────────────

export type Grain = 'day' | 'week' | 'month';

export interface Stack {
  key: string;
  start: string; // inclusive
  end: string; // inclusive, clamped to today
  offset: number; // days from the start of the history
  days: number;
  total: number;
  parts: { areaId: string; color: string; count: number }[];
}

/** The first day worth drawing: at least a month back, so a new history has some room. */
export function historyStart(logs: Log[], today: string): string {
  const monthAgo = addDaysISO(today, -29);
  return logs.length && logs[0].date < monthAgo ? logs[0].date : monthAgo;
}

export function stacks(scope: Scope, areas: Area[], grain: Grain, from: string, today: string): Stack[] {
  const byDate = new Map<string, Map<string, number>>();
  for (const l of scope.logs) {
    if (l.date < from || l.date > today) continue;
    const day = byDate.get(l.date) ?? new Map<string, number>();
    day.set(l.areaId, (day.get(l.areaId) ?? 0) + 1);
    byDate.set(l.date, day);
  }
  const order = [...areas].sort((a, b) => a.order - b.order);
  const keyOf = (d: string) => (grain === 'day' ? d : grain === 'week' ? startOfWeekISO(d) : d.slice(0, 7));

  const out: Stack[] = [];
  let counts = new Map<string, number>();
  const close = () => {
    const s = out[out.length - 1];
    if (!s) return;
    s.parts = order.flatMap((a) => {
      const count = counts.get(a.id);
      return count ? [{ areaId: a.id, color: a.color, count }] : [];
    });
    s.total = s.parts.reduce((n, p) => n + p.count, 0);
  };
  const span = daysBetween(from, today);
  for (let i = 0; i <= span; i++) {
    const date = addDaysISO(from, i);
    const key = keyOf(date);
    if (out[out.length - 1]?.key !== key) {
      close();
      counts = new Map();
      out.push({ key, start: date, end: date, offset: i, days: 0, total: 0, parts: [] });
    }
    const s = out[out.length - 1];
    s.end = date;
    s.days++;
    for (const [id, n] of byDate.get(date) ?? []) counts.set(id, (counts.get(id) ?? 0) + n);
  }
  close();
  return out;
}

// ── One day ───────────────────────────────────────────────────────

export interface DayEntry {
  habit: Habit;
  color: string;
  /** Null when it was filled in on a later day, since the time says nothing then. */
  time: number | null;
  note: string | null;
}

/** Whether a log was tapped on the day it counts for, so its time can be trusted. */
export function sameDay(l: Log): boolean {
  return todayISO(new Date(l.loggedAt)) === l.date;
}

export function dayEntries(scope: Scope, areas: Area[], date: string): DayEntry[] {
  const habit = new Map(scope.habits.map((h) => [h.id, h]));
  const areaColor = new Map(areas.map((a) => [a.id, a.color]));
  return scope.logs
    .filter((l) => l.date === date)
    .map((l) => {
      const h = habit.get(l.habitId)!;
      return {
        habit: h,
        color: h.color ?? areaColor.get(h.areaId) ?? '#5a636f',
        time: sameDay(l) ? l.loggedAt : null,
        note: l.note?.trim() || null,
      };
    })
    .sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
}

// ── The hours of the day ──────────────────────────────────────────

const DAY_MIN = 24 * 60;

export interface ClockMark {
  minute: number; // 0..1439
  habitId: string;
  areaId: string;
}

export function clockMarks(logs: Log[], from: string): ClockMark[] {
  return logs
    .filter((l) => l.date >= from && sameDay(l))
    .map((l) => {
      const d = new Date(l.loggedAt);
      return { minute: d.getHours() * 60 + d.getMinutes(), habitId: l.habitId, areaId: l.areaId };
    });
}

/** Distance between two times of day, the short way round midnight. */
export function minutesApart(a: number, b: number): number {
  const d = Math.abs(a - b) % DAY_MIN;
  return Math.min(d, DAY_MIN - d);
}

/** How busy each half hour is, smoothed round the clock and scaled to 0..1. */
export function clockShape(marks: ClockMark[], steps = 48): number[] {
  if (marks.length === 0) return new Array<number>(steps).fill(0);
  const width = 45;
  const raw = Array.from({ length: steps }, (_, i) => {
    const at = (i / steps) * DAY_MIN;
    return marks.reduce((sum, m) => sum + Math.exp(-0.5 * (minutesApart(m.minute, at) / width) ** 2), 0);
  });
  const max = Math.max(...raw);
  return raw.map((v) => v / max);
}

const MIN_FOR_CUE = 6;
const CUE_WITHIN = 60;
const CUE_STEADY = 0.6;

export interface Cue {
  minute: number; // the time it gathers round
  share: number; // of marks within an hour of it
  steady: boolean;
}

/** The time of day something gathers round, if there is enough to say. */
export function cueOf(marks: { minute: number }[]): Cue | null {
  if (marks.length < MIN_FOR_CUE) return null;
  let best = { minute: 0, near: -1, spread: Infinity };
  for (const m of marks) {
    let near = 0;
    let spread = 0;
    for (const o of marks) {
      const d = minutesApart(m.minute, o.minute);
      if (d <= CUE_WITHIN) near++;
      spread += Math.min(d, 180);
    }
    if (near > best.near || (near === best.near && spread < best.spread)) best = { minute: m.minute, near, spread };
  }
  const share = best.near / marks.length;
  return { minute: best.minute, share, steady: share >= CUE_STEADY };
}

export function timeInWords(minute: number): string {
  const m = ((Math.round(minute) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (mm === 0 && h === 0) return 'midnight';
  if (mm === 0 && h === 12) return 'noon';
  return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

/** "HH:mm", on the nearest five minutes, for a reminder. */
export function reminderAt(minute: number): string {
  const m = (Math.round(minute / 5) * 5) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * A reminder worth offering: the habit already happens at a steady time, and
 * nothing is set within an hour or so of it.
 */
export function reminderToOffer(habit: Habit, cue: Cue | null): string | null {
  if (!cue?.steady) return null;
  if (habit.reminderTime) {
    const [h, m] = habit.reminderTime.split(':').map(Number);
    if (minutesApart(h * 60 + m, cue.minute) <= 75) return null;
  }
  return reminderAt(cue.minute);
}

// ── Coming back ───────────────────────────────────────────────────

export interface Return {
  from: string; // the last day before it went quiet
  to: string; // the day of the return
  quiet: number; // days in between
}

export interface Returns {
  returns: Return[]; // oldest first
  /** Days since the last tend, when that is long enough to count as quiet. */
  quietNow: number | null;
}

/**
 * Every quiet spell that ended, seen as the return. How long counts as quiet
 * depends on the rhythm: a weekly habit is not quiet after three days.
 */
export function returnsIn(dates: string[], today: string, minQuiet = 2): Returns {
  const days = [...new Set(dates)].sort();
  const returns: Return[] = [];
  for (let i = 1; i < days.length; i++) {
    const quiet = daysBetween(days[i - 1], days[i]) - 1;
    if (quiet >= minQuiet) returns.push({ from: days[i - 1], to: days[i], quiet });
  }
  const last = days[days.length - 1];
  const since = last ? daysBetween(last, today) : 0;
  return { returns, quietNow: last && since > minQuiet ? since : null };
}

/** Quiet days that are out of the ordinary for this habit's own rhythm. */
export function quietFor(habit: Habit): number {
  const c = habit.cadence;
  switch (c?.kind) {
    case 'weekdays':
      return 3;
    case 'weekends':
      return 7;
    case 'specific-days':
      return c.days.length >= 4 ? 4 : 8;
    case 'times-per-week':
      return Math.max(2, Math.ceil(7 / Math.max(1, c.times)) + 2);
    case 'every-n-days':
      return c.n + 1;
    case 'every-n-weeks':
      return c.n * 7 + 3;
    case 'every-n-months':
      return c.n * 31 + 7;
    default:
      return 2;
  }
}

// ── Taking root ───────────────────────────────────────────────────

export type RootStage = 'new' | 'starting' | 'holding' | 'settling' | 'rooted';

/** Where a habit has got to, by times done. It can only ever move forward. */
export function rootStage(times: number): RootStage {
  if (times === 0) return 'new';
  if (times < 7) return 'starting';
  if (times < 21) return 'holding';
  if (times < ROOTED_AT) return 'settling';
  return 'rooted';
}

export const ROOT_WORDS: Record<RootStage, string> = {
  new: 'Ready when you are',
  starting: 'Just planted',
  holding: 'Taking hold',
  settling: 'Settling in',
  rooted: 'Well rooted',
};

// ── What goes together ────────────────────────────────────────────

export interface Pair {
  first: Habit; // the one that usually comes first
  then: Habit;
  together: number; // days with both
  of: number; // days with `first`, once both existed
  lift: number; // how much likelier `then` is on those days than on others
  ordered: boolean; // whether the order is clear enough to say "after"
}

const PAIR_WINDOW = 120;
const MIN_TOGETHER = 6;
const MIN_SHARE = 0.6;
const MIN_GAP = 0.25; // at least this much likelier than on the other days

/** Habits that turn up on the same days more than chance would have it. */
export function pairsThatGoTogether(scope: Scope, today: string, limit = 2): Pair[] {
  const since = addDaysISO(today, -(PAIR_WINDOW - 1));
  const days = new Map<string, Map<string, Log>>();
  for (const l of scope.logs) {
    if (l.date < since || l.date > today) continue;
    const m = days.get(l.habitId) ?? new Map<string, Log>();
    m.set(l.date, l);
    days.set(l.habitId, m);
  }
  const found: Pair[] = [];
  const list = scope.habits.filter((h) => (days.get(h.id)?.size ?? 0) >= MIN_TOGETHER);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = days.get(list[i].id)!;
      const b = days.get(list[j].id)!;
      // Only days on which either could have happened, from when both were in use.
      const firstA = [...a.keys()].sort()[0];
      const firstB = [...b.keys()].sort()[0];
      const start = firstA > firstB ? firstA : firstB;
      const window = daysBetween(start, today) + 1;
      const aDays = [...a.keys()].filter((d) => d >= start);
      const bDays = [...b.keys()].filter((d) => d >= start);
      const both = aDays.filter((d) => b.has(d));
      if (both.length < MIN_TOGETHER) continue;

      let aFirst = 0;
      let timed = 0;
      for (const d of both) {
        const la = a.get(d)!;
        const lb = b.get(d)!;
        if (!sameDay(la) || !sameDay(lb)) continue;
        timed++;
        if (la.loggedAt <= lb.loggedAt) aFirst++;
      }
      const leads = timed === 0 || aFirst / timed >= 0.5;
      const [first, then, fDays, tDays] = leads
        ? [list[i], list[j], aDays, bDays]
        : [list[j], list[i], bDays, aDays];
      const share = both.length / fDays.length;
      const others = window - fDays.length;
      // With no days to compare against there is nothing to learn from the pair.
      if (others < 5) continue;
      const elsewhere = (tDays.length - both.length) / others;
      const lift = share - elsewhere;
      if (share < MIN_SHARE || lift < MIN_GAP) continue;
      const lead = timed === 0 ? 0.5 : Math.max(aFirst, timed - aFirst) / timed;
      found.push({ first, then, together: both.length, of: fDays.length, lift, ordered: timed >= MIN_TOGETHER && lead >= 0.7 });
    }
  }
  return found.sort((x, y) => y.lift * Math.sqrt(y.together) - x.lift * Math.sqrt(x.together)).slice(0, limit);
}

/** Tends by weekday, Sunday first. */
export function byWeekday(logs: Log[], from: string): number[] {
  const out = new Array<number>(7).fill(0);
  for (const l of logs) if (l.date >= from) out[weekdayOf(l.date)]++;
  return out;
}

export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
