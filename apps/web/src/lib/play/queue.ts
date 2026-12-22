// Which big moment a tick sets off, and how long it holds the stage.
//
// One tick gets one headline. Everything else it earned rides along under it
// as a line, so nothing is lost and nobody sits through a queue of banners to
// get back to their day. And the full show is rationed: the first of its kind,
// then every fifth. Seeing the same fireworks every evening is how fireworks
// stop working.
//
// Kept apart from the drawing so the pacing can be measured: the simulated
// players in tests/sim read exactly this.

import { cityOf, toppedOutBetween, type Building } from './city';
import { backLine, doubledLeft, heistLine, levelUpLine, missionSub, sweepLine, turfLine } from './copy';
import { HEIST_STAGE_NAMES } from './heist';
import type { Moment } from './moments';
import type { TickReward } from './reward';
import { HEIST_STAGES, RESTED_JOBS } from './rules';

/** Biggest first. The headline is the first of these a tick earned. */
const ORDER: Moment['kind'][] = ['levelup', 'heistdone', 'comeback', 'sweep', 'roof', 'mission', 'turf', 'heist', 'loot', 'statup'];
/** Rare enough to be played one after the other when they do coincide. */
const RARE = new Set<Moment['kind']>(['levelup', 'heistdone', 'comeback']);
/** Lines that fit under a headline. */
const ALSO_MAX = 3;

const FULL_MS: Record<Moment['kind'], number> = {
  statup: 1500,
  loot: 1800,
  turf: 2000,
  heist: 2200,
  mission: 3200,
  roof: 3000,
  sweep: 4000,
  comeback: 4200,
  heistdone: 4800,
  levelup: 5400,
};
const BRIEF_MS: Partial<Record<Moment['kind'], number>> = { mission: 1900, sweep: 2800, heistdone: 2800 };

/** How long a moment holds the stage: a little more for each line it carries. */
export function holdMs(m: Moment): number {
  const base = ('grand' in m && !m.grand ? BRIEF_MS[m.kind] : undefined) ?? FULL_MS[m.kind];
  return base + 250 * (m.also?.length ?? 0);
}

/** Whether a moment takes the screen until it is tapped or done. */
export function takesScreen(m: Moment): boolean {
  return RARE.has(m.kind) ? !('grand' in m) || m.grand : m.kind === 'sweep' && m.grand;
}

/** The first time, and every fifth after that. */
export const fullShow = (count: number): boolean => count === 1 || count % 5 === 0;

/** A moment as one line under a bigger one. */
function asLine(m: Moment): string {
  switch (m.kind) {
    case 'statup':
      return `${m.statName} level ${m.level}`;
    case 'loot':
      return `Loot +${m.value} XP`;
    case 'turf':
      return `${m.areaName} in full bloom`;
    case 'roof':
      return `The ${m.building.name} topped out`;
    case 'mission':
      return 'Bounty claimed';
    case 'heist':
      return `Heist: ${m.stageName}`;
    case 'sweep':
      return `Day cleared +${m.xp} XP`;
    case 'comeback':
      return 'Welcome back';
    case 'heistdone':
      return `${m.name} pulled off`;
    case 'levelup':
      return `Level ${m.level}`;
  }
}

/** The building this tick finished, if it did. */
export function finished(r: TickReward): Building | null {
  const points = (s: TickReward['before']) => s.stats.find((x) => x.areaId === r.habit.areaId)?.points ?? 0;
  return toppedOutBetween(r.habit.areaId, points(r.before), points(r.after));
}

/** Whether this was the first job after some days away. */
export function cameBack(r: TickReward): boolean {
  return r.rested && r.before.today.away > 0 && r.before.today.restedLeft === RESTED_JOBS;
}

/** Everything a tick set off, before it is boiled down to a headline. */
function earned(r: TickReward): Moment[] {
  const out: Moment[] = [];
  const city = cityOf(r.after);
  if (r.stat.levelUp) out.push({ kind: 'statup', statName: r.stat.name, level: r.stat.level, color: r.color });
  if (r.loot) out.push({ kind: 'loot', value: r.loot });
  if (r.turf && r.area) out.push({ kind: 'turf', areaName: r.area.name, color: r.color, line: turfLine() });
  const building = finished(r);
  const district = city.find((d) => d.areaId === r.habit.areaId);
  if (building && district) out.push({ kind: 'roof', building, district });
  if (r.heist && !r.heist.finale) {
    out.push({
      kind: 'heist',
      name: r.heist.name,
      stage: r.heist.stage,
      stages: HEIST_STAGES,
      stageName: HEIST_STAGE_NAMES[r.heist.stage - 1] ?? 'Stage',
      done: r.heist.done,
      goal: r.heist.goal,
      xp: r.heist.xp,
    });
  }
  if (r.bounty) {
    out.push({
      kind: 'mission',
      // Something left for the best part of a week and then done is worth the letterbox.
      grand: fullShow(r.after.totals.bounties) || r.bountyLeftDays >= 5,
      habitName: r.habit.name,
      xp: r.xp,
      statName: r.stat.name,
      statGain: r.stat.gain,
      color: r.color,
      line: missionSub(r.bountyLeftDays, r.after.totals.bounties),
    });
  }
  if (r.sweep) {
    const xp = r.lines.find((l) => l.kind === 'sweep')?.xp ?? 0;
    out.push({ kind: 'sweep', grand: fullShow(r.after.totals.sweeps), jobs: r.sweep.jobs, xp, line: sweepLine(r.after.totals.sweeps), city });
  }
  // A big week is always worth the vault. A small one, won most weeks, gets it
  // now and then.
  if (r.heist?.finale) out.push({ kind: 'heistdone', grand: r.heist.goal >= 8 || fullShow(r.after.totals.heists), name: r.heist.name, xp: r.heist.xp, line: heistLine(r.after.totals.heists), city });
  // The first job after time away: coming back is the hard part, so it is
  // always a headline, whatever else the job did.
  if (cameBack(r)) {
    out.push({
      kind: 'comeback',
      habitName: r.habit.name,
      floors: city.reduce((n, d) => n + d.floors, 0),
      left: doubledLeft(r.after),
      line: backLine(),
      city,
    });
  }
  if (r.levelUp) {
    out.push({
      kind: 'levelup',
      level: r.levelUp.to,
      rank: r.levelUp.newRank,
      why: r.area?.whySentence?.trim() || null,
      line: levelUpLine(),
      paint: r.levelUp.paint ? { name: r.levelUp.paint.name, ground: r.levelUp.paint.ground } : null,
    });
  }
  return out;
}

/** Clearing a board of one happens every time that one is done, so between the
 *  full shows it is a line under whatever else there is. */
const place = (m: Moment): number => ORDER.indexOf(m.kind) + (m.kind === 'sweep' && m.jobs === 1 && !m.grand ? 2.5 : 0);

/** The moments a tick plays: one headline with the rest under it, or two when
 *  two rare things land on the same job. */
export function momentsFor(r: TickReward): Moment[] {
  const all = earned(r).sort((a, b) => place(a) - place(b));
  if (all.length === 0) return [];
  const rare = all.filter((m) => RARE.has(m.kind) && !('grand' in m && !m.grand)).slice(0, 2);
  const heads = rare.length > 0 ? rare : [all[0]];
  const also = all.filter((m) => !heads.includes(m)).slice(0, ALSO_MAX).map(asLine);
  // The first job done is the first thing said; a level up closes the show.
  heads.reverse();
  return heads.map((m, i) => (i === 0 && also.length > 0 ? { ...m, also } : m));
}
