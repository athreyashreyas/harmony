// The nearest good thing, said in one line on the player card. People speed up
// as a finish line comes into view, and a finish line nobody can see helps no
// one. It only ever names something a job or three away, and only something
// today's open jobs can actually reach.

import type { Habit } from '@harmony/shared';
import { cityOf, floorsLeft, plural } from './city';
import type { PlayState } from './engine';
import { heistNext } from './heist';
import { paintUnlockedBetween } from './unlocks';

export interface NextUp {
  /** Jobs away, at most. */
  jobs: number;
  text: string;
}

/** Further off than this and it is not worth saying. */
const WITHIN = 3;

export function nextUp(state: PlayState, open: Pick<Habit, 'id' | 'areaId'>[], core: Set<string>): NextUp | null {
  if (state.today.swept) return { jobs: 0, text: "That's today done. Nothing here needs you until tomorrow." };
  if (open.length === 0) return null;
  const out: NextUp[] = [];
  const job = (n: number, area?: string) => (area ? `${n} ${area} job${n === 1 ? '' : 's'}` : plural(n, 'job'));

  for (const d of cityOf(state)) {
    const here = open.filter((h) => h.areaId === d.areaId);
    if (here.length === 0 || d.rising.style === 'house') continue;
    // The day's bounty is worth a floor more, wherever it sits.
    const bounty = here.some((h) => h.id === state.today.bountyId) ? 1 : 0;
    const jobs = Math.max(1, Math.ceil((floorsLeft(d.rising) - bounty) / (core.has(d.areaId) ? 2 : 1)));
    if (jobs <= Math.min(WITHIN, here.length)) out.push({ jobs, text: `${job(jobs, d.areaName)} and the roof goes on The ${d.rising.name}` });
  }
  const h = state.heist && heistNext(state.heist.done, state.heist.thresholds);
  if (h && state.heist) {
    const jobs = h.at - state.heist.done;
    if (jobs <= Math.min(WITHIN, open.length)) out.push({ jobs, text: `${job(jobs)} to the next heist stage: ${h.name}` });
  }
  const left = state.today.jobIds.length - state.today.doneIds.length;
  if (left > 0 && left <= 2 && state.today.doneIds.length > 0) out.push({ jobs: left, text: `${job(left)} to clear the day` });
  const paint = paintUnlockedBetween(state.level, state.level + 1);
  const xp = state.need - state.into;
  if (paint && xp <= 100) out.push({ jobs: Math.ceil(xp / 15), text: `${xp} XP to level ${state.level + 1} and the ${paint.name} paint` });
  // Nearest first; a roof before a stage before a sweep when they tie.
  return out.sort((a, b) => a.jobs - b.jobs)[0] ?? null;
}
