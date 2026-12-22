// City events: one twist on each day, so no two days in the city play quite
// the same. Every event rewards being out there on the day itself, so only
// jobs ticked live can catch one (see engine.ts), and none of them ever takes
// anything away.
//
// Each week deals the same hand in a different order: two rush hours, two
// night shifts, a payday, lucky streets and one clear day. Dealing per week,
// rather than rolling per day, means a week never goes without a twist and the
// same event rarely lands two days running. The deal is seeded by the player,
// so two people in the same house get different days.

import { stableHash } from '@harmony/shared';
import { startOfWeekISO, weekdayOf } from '../time/dates';
import { LUCKY_LOOT_CHANCE, NIGHT_FROM_HOUR, RUSH_BEFORE_HOUR, XP } from './rules';

export type CityEventKind = 'clear' | 'rush' | 'night' | 'lucky' | 'payday';

export interface CityEvent {
  kind: CityEventKind;
  icon: string;
  title: string;
  /** What it does, in one line. */
  detail: string;
}

const HAND: readonly CityEventKind[] = ['rush', 'night', 'payday', 'lucky', 'clear', 'rush', 'night'];

/** Hours on a 12 hour clock, the way the copy says them. */
function clock(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}${hour < 12 ? 'am' : 'pm'}`;
}

const EVENTS: Record<CityEventKind, Omit<CityEvent, 'kind'>> = {
  clear: { icon: '☀️', title: 'Clear skies', detail: 'A quiet day in the city. Every job pays as normal.' },
  rush: { icon: '🌅', title: 'Rush hour', detail: `Your first job before ${clock(RUSH_BEFORE_HOUR)} pays +${XP.event} XP.` },
  night: { icon: '🌙', title: 'Night shift', detail: `Your first job from ${clock(NIGHT_FROM_HOUR)} pays +${XP.event} XP.` },
  payday: { icon: '💸', title: 'Payday', detail: `Your first job today pays +${XP.payday} XP.` },
  lucky: { icon: '🍀', title: 'Lucky streets', detail: 'Loot drops twice as often today.' },
};

/** Deals already worked out. The engine asks for every active day in years of
 *  history, seven days to a week, so each week is shuffled once. Capped so a
 *  long session cannot grow it without bound. */
const deals = new Map<string, readonly CityEventKind[]>();
const DEALS_KEPT = 1024;

/** The week's deal: HAND shuffled by a seeded Fisher-Yates. */
function dealFor(weekStart: string, seed: string): readonly CityEventKind[] {
  const key = `${seed}|${weekStart}`;
  const known = deals.get(key);
  if (known) return known;
  const hand = [...HAND];
  for (let i = hand.length - 1; i > 0; i--) {
    const j = stableHash(`city:${seed}:${weekStart}:${i}`) % (i + 1);
    [hand[i], hand[j]] = [hand[j], hand[i]];
  }
  if (deals.size >= DEALS_KEPT) deals.clear();
  deals.set(key, hand);
  return hand;
}

/** The event on a day. Weeks start on Sunday, as everywhere else. */
export function cityEventOn(dateISO: string, seed = ''): CityEvent {
  const kind = dealFor(startOfWeekISO(dateISO), seed)[weekdayOf(dateISO)];
  return { kind, ...EVENTS[kind] };
}

/** The loot chance a day rolls at. */
export function lootChanceOn(kind: CityEventKind, usual: number): number {
  return kind === 'lucky' ? LUCKY_LOOT_CHANCE : usual;
}

/** Whether a live job logged at `hour` (local) catches a timed event. */
export function catchesTimedEvent(kind: CityEventKind, hour: number): boolean {
  if (kind === 'rush') return hour < RUSH_BEFORE_HOUR;
  if (kind === 'night') return hour >= NIGHT_FROM_HOUR;
  return false;
}

/** Whether the day's event has been and gone, so nobody is told all day about
 *  something they can no longer catch. */
export function eventOver(kind: CityEventKind, hour: number): boolean {
  return kind === 'rush' && hour >= RUSH_BEFORE_HOUR;
}

export function eventLabel(kind: CityEventKind): string {
  return EVENTS[kind].title;
}
