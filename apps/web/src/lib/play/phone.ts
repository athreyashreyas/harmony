// The phone: a few characters who text about your actual day. Every text is
// written fresh from the game state, never stored, so it always tells the
// truth about what you did: Radio Rani reads out the day, Bunty runs the weekly
// heist, Coach Dhillon keeps score of the week, and Future You says why it matters
// in your own words. Only which texts have been read is kept, on this device.
//
// A text's id says what it is about (the day, the heist stage, the coach's
// mood), so a new development arrives as a new text, while a running count
// inside the same news just updates the text already there.

import type { Area } from '@harmony/shared';
import { addDaysISO, startOfWeekISO } from '../time/dates';
import type { PlayState } from './engine';
import { eventOver } from './events';
import { HEIST_STAGE_NAMES, HEIST_TOTAL_XP, nextHeistDay } from './heist';
import { HEIST_MIN } from './rules';

export type ContactId = 'dispatch' | 'fixer' | 'coach' | 'future';

export interface Contact {
  id: ContactId;
  name: string;
  role: string;
  avatar: string;
  tint: string;
}

export const CONTACTS: Record<ContactId, Contact> = {
  dispatch: { id: 'dispatch', name: 'Radio Rani', role: 'City radio', avatar: '📻', tint: '#ff8db8' },
  fixer: { id: 'fixer', name: 'Bunty', role: 'Your heist planner', avatar: '🕶️', tint: '#ffc46b' },
  coach: { id: 'coach', name: 'Coach Dhillon', role: 'Your coach', avatar: '📣', tint: '#ff8f4d' },
  future: { id: 'future', name: 'Future You', role: 'You, years from now', avatar: '🔮', tint: '#e59bff' },
};

export interface PhoneText {
  /** Nice to read, but no news, so it never lights the badge. */
  quiet?: boolean;
  id: string;
  contact: Contact;
  text: string;
}

/** Quotes someone's own words exactly, closing the sentence after them only
 *  when they did not end it themselves. */
function quoted(words: string): string {
  const w = words.trim();
  return /[.!?]$/.test(w) ? `“${w}”` : `“${w}”.`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function phoneTexts({
  state,
  areas,
  bountyName,
  hour = new Date().getHours(),
}: {
  state: PlayState;
  areas: Area[];
  bountyName: string | null;
  hour?: number;
}): PhoneText[] {
  const today = state.today.date;
  /** Which of a set of lines is today's, so they take turns. */
  const turn = <T,>(xs: readonly T[]): T => xs[Math.round(new Date(`${today}T12:00:00Z`).getTime() / 86_400_000) % xs.length];
  const texts: PhoneText[] = [];

  // Radio Rani: the day's event and bounty.
  const { event } = state.today;
  const bounty = bountyName && !state.today.bountyDone ? ` Bounty's on ${bountyName}, it pays double.` : '';
  texts.push({
    id: `dispatch:${today}`,
    contact: CONTACTS.dispatch,
    text:
      event.kind === 'clear'
        ? `Clear skies today.${bounty || ' Nothing special on the wire. Every job pays as normal.'}`
        : eventOver(event.kind, hour)
          ? `${event.title} has been and gone. Every job pays as normal from here.${bounty}`
          : `${event.icon} ${event.title}. ${event.detail}${bounty}`,
  });

  // Bunty: the week's heist, one text per stage.
  const week = startOfWeekISO(today);
  const h = state.heist;
  if (!h) {
    texts.push({
      id: `fixer:${week}:none`,
      contact: CONTACTS.fixer,
      text: `Quiet week. The next job drops ${nextHeistDay(today)}. Give me a week with at least ${HEIST_MIN} jobs due and I'll build it around them.`,
    });
  } else if (h.stage >= h.thresholds.length) {
    texts.push({
      id: `fixer:${week}:done`,
      contact: CONTACTS.fixer,
      text: `${h.name}: done. Clean getaway, ${HEIST_TOTAL_XP} XP. I'll have the next one ready ${nextHeistDay(today)}.`,
    });
  } else if (h.stage === 0) {
    const first = h.thresholds[0];
    texts.push({
      id: `fixer:${week}:0`,
      contact: CONTACTS.fixer,
      text:
        h.done === 0
          ? `New job: ${h.name}. ${h.goal} jobs by Saturday night and the take is ${HEIST_TOTAL_XP} XP. You in, boss?`
          : `${h.name}: ${h.done} down, ${first - h.done} to go until the first stage. Chup chaap, nice and quiet.`,
    });
  } else {
    texts.push({
      id: `fixer:${week}:${h.stage}`,
      contact: CONTACTS.fixer,
      text: `${HEIST_STAGE_NAMES[h.stage - 1]}: done. ${h.done} of ${h.goal} so far. Another ${plural(h.goal - h.done, 'job')} and we're in the vault.`,
    });
  }

  // Coach Dhillon: how the week and the day are going.
  const since = addDaysISO(today, -6);
  const activeDays = new Set<string>();
  const perArea = new Map<string, number>();
  for (const a of state.awards.values()) {
    if (a.date < since || a.date > today) continue;
    activeDays.add(a.date);
    perArea.set(a.areaId, (perArea.get(a.areaId) ?? 0) + 1);
  }
  const doneToday = state.today.ticks;
  const coach = state.today.swept
    ? { mood: 'swept', text: 'Shabaash. Whole board, done. Rest is part of training too.' }
    : state.today.restedLeft > 0 && state.today.away > 0
      ? { mood: 'rested', text: 'Welcome back. No speeches. Start with the easiest one. Today it pays double.' }
      : activeDays.size >= 5
        ? {
            mood: 'streak',
            text: turn([
              `${activeDays.size} of the last 7 days on the map. That's not luck. That's who you are now.`,
              'Pick the one you would rather skip. Do that first, then coast.',
              `${activeDays.size} of the last 7 days. Nothing to fix. Same again today.`,
              "You know the way by now. Go on, I'll be here after.",
              'An easy version still counts. Keep one in your pocket.',
            ]),
          }
        : doneToday > 0
          ? { mood: 'started', text: "That's one done, champ. It counts in full, whatever the rest of the day does." }
          : state.today.jobIds.length > 0
            ? { mood: 'nudge', text: 'Pick the easiest job on the board and start there. Momentum does the rest.' }
            : null;
  if (coach) texts.push({ quiet: true, id: `coach:${today}:${coach.mood}`, contact: CONTACTS.coach, text: coach.text });

  // Future You: the reason someone gave, in their own words, for the area
  // they have shown up for this week, taking turns.
  const withWhy = [...areas].filter((a) => a.whySentence?.trim()).sort((x, y) => x.order - y.order);
  if (withWhy.length > 0) {
    const been = withWhy.filter((a) => perArea.has(a.id));
    const area = turn(been.length > 0 ? been : withWhy);
    const n = perArea.get(area.id) ?? 0;
    texts.push({
      quiet: true,
      id: `future:${today}`,
      contact: CONTACTS.future,
      text:
        n > 0
          ? `It's me, a little further down the road. You said ${area.name} matters because ${quoted(area.whySentence)} You showed up for it ${plural(n, 'time')} in the last 7 days. It's working.`
          : `It's me, a little further down the road. You said ${area.name} matters because ${quoted(area.whySentence)} One small job for it today and I'll feel it.`,
    });
  }

  return texts;
}

// ── What has been read, per account per device ──────────────────────────────

const READ_KEY = 'harmony.play.read.';
/** Old ids are dropped past this many, so the list never grows for good. */
const READ_KEEP = 80;

export function readIds(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(READ_KEY + userId);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markRead(userId: string, ids: string[]): Set<string> {
  const known = readIds(userId);
  for (const id of ids) {
    known.delete(id);
    known.add(id);
  }
  const kept = [...known].slice(-READ_KEEP);
  try {
    localStorage.setItem(READ_KEY + userId, JSON.stringify(kept));
  } catch {
    // ignore: the badge simply comes back next visit
  }
  return new Set(kept);
}
