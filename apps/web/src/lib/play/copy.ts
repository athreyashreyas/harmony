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

export const levelUpLine = deck([
  'Real life, levelled up.',
  'You did that out there, for real.',
  'Not a game. That was you.',
  'Every point of this was earned off screen.',
  'The person you said you wanted to be just got closer.',
]);

export const sweepLine = deck([
  'Every job on the board, done for real.',
  "Board's clear. Go enjoy the rest of it.",
  "That's the whole day handled.",
  'Clean sweep. Nothing left on the list.',
]);

export const heatLine = deck([
  'Logged honestly. No XP lost.',
  'It happened. Heat cools by itself.',
  'Noted. Lay low and it fades.',
]);

export const heistLine = deck([
  'Clean getaway. Every job of it real.',
  'The whole week, pulled off for real.',
  'Planned on Sunday, done by you.',
  'Crew of one. Job done.',
]);

export const missionLine = deck([
  'Bounty claimed, for real.',
  'Target handled. Paid double.',
  "That one's off the board.",
  'Done out there, paid in here.',
]);

/** The line under a claimed bounty: how long it had been left, when it had. */
export function missionSub(leftDays: number): string {
  if (leftDays >= 2) return `${leftDays} days off the radar. Back on it now.`;
  return missionLine();
}

export const turfLine = deck([
  'Every petal of it, full.',
  'Locked in. Tended all the way.',
  'This part of your life is in full bloom.',
]);

/** The line under the radar, replacing the Bloom's caption. */
export function radarCaption(state: PlayState, habitName: (id: string) => string | undefined): string {
  const { jobIds, doneIds, bountyId, bountyDone, restedLeft, swept } = state.today;
  if (restedLeft > 0) {
    return restedLeft === 1
      ? 'Welcome back. Your next job pays double.'
      : `Welcome back. Your next ${restedLeft} jobs pay double.`;
  }
  if (jobIds.length === 0) return 'No jobs on the board today. Free roam.';
  if (swept) return "Board cleared. The day's yours.";
  if (bountyId && !bountyDone) {
    const name = habitName(bountyId);
    if (name) return `Bounty's on ${name}. It pays double.`;
  }
  const left = jobIds.length - doneIds.length;
  if (doneIds.length === 0) return `${jobIds.length} job${jobIds.length === 1 ? '' : 's'} on the board. Pick one.`;
  return `${doneIds.length} of ${jobIds.length} done. ${left} to the clean sweep.`;
}

/** The welcome line on the player card, by how the day is going. */
export function playerGreeting(state: PlayState): string {
  if (state.today.swept) return 'Board cleared';
  if (state.today.restedLeft > 0) return 'Rested bonus active';
  if (state.today.doneIds.length > 0) return 'On the move';
  return 'Ready when you are';
}
