// Every line Open World says, in one place. The game is real life: the copy
// keeps saying so. A job is a habit you actually did, XP is for showing up in
// the world, and nothing here is ever a scolding. House rules hold: the
// person's own words come back exactly as written, and there are no em dashes.

import type { PlayState } from './engine';

/** Picks from a deck without repeating the last pick, so a line said a moment
 *  ago is not said again straight away. */
function deck(lines: readonly string[]): () => string {
  let last = -1;
  return () => {
    if (lines.length < 2) return lines[0] ?? '';
    let i = Math.floor(Math.random() * lines.length);
    if (i === last) i = (i + 1) % lines.length;
    last = i;
    return lines[i];
  };
}

/** For lines said about once a day or less: steps through them by how many
 *  times the thing has happened, so none comes round again until all have. */
const turn = (lines: readonly string[]) => (count: number) => lines[Math.max(0, count - 1) % lines.length];

export const levelUpLine = deck([
  'Real life, levelled up.',
  'You did that out there, for real.',
  'Not a game. That was you.',
  'Every point of this was earned off screen.',
  'The person you said you wanted to be just got closer.',
]);

export const sweepLine = turn([
  'Every job on the board, done for real.',
  "Board's clear. Go enjoy the rest of it.",
  "That's the whole day handled.",
  'Clean sweep. Nothing left on the list.',
  'All of it, done. Put the phone down.',
  'Nothing owed to anyone today.',
  "Good day's work. Off you go.",
]);

export const heatLine = deck([
  'Logged honestly. No XP lost.',
  'It happened. Heat cools by itself.',
  'Noted. Lay low and it fades.',
]);

export const heistLine = turn([
  'Clean getaway. Every job of it real.',
  "The week's score, pulled off for real.",
  'Planned on Sunday, done by you.',
  'Crew of one. Job done.',
]);

/** Coming back after some days away. Never says how many. */
export const backLine = deck([
  'We left the lights on.',
  'The city kept your spot.',
  'Good to see you.',
  'Right where you left it.',
]);

const missionLine = turn([
  'Bounty claimed, for real.',
  'Target handled. Paid double.',
  "That one's off the board.",
  'Hardest one on the board, done.',
  'Done out there, paid in here.',
]);

const waitedLine = turn([
  'The one that kept waiting. Done.',
  "Not tomorrow's problem any more.",
  'The one you kept moving. Moved.',
  'Been a while, and you did it anyway.',
  'The hard one to get back to. You got back to it.',
]);

/** The line under a claimed bounty. Never says how long it had been left. */
export function missionSub(leftDays: number, count: number): string {
  return leftDays >= 3 ? waitedLine(count) : missionLine(count);
}

export const turfLine = deck([
  'Every petal of it, full.',
  'Locked in. Tended all the way.',
  'This part of your life is in full bloom.',
]);

/** How many of today's open jobs the rested bonus will double: never more than
 *  there are, since it is only for the day someone comes back. */
export function doubledLeft(state: PlayState): number {
  const { jobIds, doneIds, restedLeft } = state.today;
  return Math.min(restedLeft, jobIds.length - doneIds.length);
}

export function doubleLine(n: number): string {
  return n === 1 ? 'Your next job today pays double.' : `Your next ${n} jobs today pay double.`;
}

/** The line under the radar, replacing the Bloom's caption. */
export function radarCaption(state: PlayState, habitName: (id: string) => string | undefined, hour = new Date().getHours()): string {
  const { jobIds, doneIds, bountyId, bountyDone, swept, ticks, away } = state.today;
  if (swept) return "Board cleared. The day's yours.";
  if (jobIds.length === 0) {
    return ticks > 0 ? 'Nothing was due, and you did it anyway.' : 'No jobs on the board today. Free roam.';
  }
  const doubled = doubledLeft(state);
  if (doubled > 0) return `${away > 0 ? 'Welcome back' : 'Well rested'}. ${doubleLine(doubled)}`;
  const left = jobIds.length - doneIds.length;
  // A long way from the end, what is done is the news, not what is not.
  if (hour >= 20 && doneIds.length > left) return `${doneIds.length} of ${jobIds.length} done. That's a good day. The rest can wait.`;
  if (doneIds.length > 0 && left > 2) return `${doneIds.length} done for real. Every one of them counts.`;
  if (bountyId && !bountyDone) {
    const name = habitName(bountyId);
    if (name) return `Bounty's on ${name}. It pays double.`;
  }
  if (doneIds.length === 0) return `${jobIds.length} job${jobIds.length === 1 ? '' : 's'} on the board. Pick one.`;
  return `${doneIds.length} of ${jobIds.length} done. ${left} to the clean sweep.`;
}

/** The welcome line on the player card, by how the day is going. */
export function playerGreeting(state: PlayState): string {
  if (state.today.swept) return 'Board cleared';
  if (doubledLeft(state) > 0) return 'Rested bonus active';
  if (state.today.ticks > 0) return 'On the move';
  return 'Ready when you are';
}
