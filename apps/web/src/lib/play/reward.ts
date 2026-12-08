// What one tap earns. The reward is the engine's own difference between the
// world without the tap and the world with it, so the popup can never claim a
// number the HUD then disagrees with: it is the HUD's number, before and after.

import type { Area, Habit, Log } from '@harmony/shared';
import { todayISO } from '@harmony/shared';
import { computeAreaActivity } from '../../components/Bloom/activity';
import { isMaxed } from '../celebrate/celebration';
import { computePlay, type AwardKind, type AwardLine, type PlayInput, type PlayState } from './engine';
import { eventLabel, type CityEventKind } from './events';
import { HEIST_STAGE_NAMES } from './heist';
import { XP, type Rank } from './rules';
import { trophyById, type Trophy } from './trophies';
import { paintUnlockedBetween, type PaintJob } from './unlocks';

export type RewardLineKind = AwardKind | 'sweep' | 'ritual';

export interface RewardLine {
  kind: RewardLineKind;
  xp: number;
  label: string;
}

export interface TickReward {
  kind: 'tend';
  habit: Habit;
  area: Area | null;
  color: string;
  xp: number;
  lines: RewardLine[];
  stat: { name: string; gain: number; level: number; levelUp: boolean };
  chain: number;
  loot: number | null;
  bounty: boolean;
  /** Days the bounty job had slipped before this tick, 0 when it was on time. */
  bountyLeftDays: number;
  rested: boolean;
  sweep: { jobs: number } | null;
  ritualBonus: number;
  /** The city event this job caught, and what it paid. */
  event: { kind: CityEventKind; title: string; xp: number } | null;
  /** The heist stage this job reached; `finale` when it was the score. */
  heist: { stage: number; finale: boolean; name: string; xp: number; done: number; goal: number } | null;
  levelUp: { from: number; to: number; newRank: Rank | null; paint: PaintJob | null } | null;
  trophies: Trophy[];
  /** This tap filled the area's petal all the way. */
  turf: boolean;
  before: PlayState;
  after: PlayState;
}

export interface TugReward {
  kind: 'tug';
  habit: Habit;
  heatBefore: number;
  heatAfter: number;
}

const TICK_ID = '__open-world-tick__';

function lineLabel(kind: RewardLineKind, line?: AwardLine): string {
  switch (kind) {
    case 'base':
      return 'Job done';
    case 'bounty':
      return 'Bounty';
    case 'combo':
      return `Combo ×${line?.chain ?? 2}`;
    case 'rested':
      return 'Rested';
    case 'loot':
      return 'Loot';
    case 'event':
      return line?.event ? eventLabel(line.event) : 'City event';
    case 'heist':
      return `Heist · ${HEIST_STAGE_NAMES[Math.max(0, (line?.stage ?? 1) - 1)] ?? 'Stage'}`;
    case 'sweep':
      return 'Clean sweep';
    case 'ritual':
      return 'Ritual chain';
  }
}

function syntheticLog(habit: Habit, now: number): Log {
  return {
    id: TICK_ID,
    userId: habit.userId,
    habitId: habit.id,
    areaId: habit.areaId,
    date: todayISO(new Date(now)),
    loggedAt: now,
    note: null,
  };
}

/** The reward for tending `habit` right now. `input.logs` must not already
 *  hold today's log for it (the caller only asks before the tick lands). Pass
 *  the current state when it is to hand: it is the "before", and saves a pass
 *  of the engine inside the tap. */
export function rewardForTick(
  input: PlayInput,
  habit: Habit,
  now: number = Date.now(),
  current?: PlayState,
): TickReward {
  const today = todayISO(new Date(now));
  const tick = syntheticLog(habit, now);
  const before = current && current.today.date === today ? current : computePlay({ ...input, today });
  const after = computePlay({ ...input, logs: [...input.logs, tick], today });
  const award = after.awards.get(TICK_ID);
  const area = input.areas.find((a) => a.id === habit.areaId) ?? null;

  const lines: RewardLine[] = (award?.lines ?? []).map((l) => ({
    kind: l.kind,
    xp: l.xp,
    label: lineLabel(l.kind, l),
  }));
  const swept = after.totals.sweeps > before.totals.sweeps;
  if (swept) lines.push({ kind: 'sweep', xp: XP.sweep, label: lineLabel('sweep') });
  const ritualBonus = Math.max(0, after.totals.rituals - before.totals.rituals) * XP.ritual;
  if (ritualBonus > 0) lines.push({ kind: 'ritual', xp: ritualBonus, label: lineLabel('ritual') });

  const statBefore = before.stats.find((s) => s.areaId === habit.areaId);
  const statAfter = after.stats.find((s) => s.areaId === habit.areaId);

  const newTrophies = after.trophies
    .filter((id) => !before.trophies.includes(id))
    .map(trophyById)
    .filter((t): t is Trophy => t != null);

  const eventLine = award?.lines.find((l) => l.kind === 'event');
  const heistLine = award?.lines.find((l) => l.kind === 'heist');

  const turf =
    area != null &&
    !isMaxed(computeAreaActivity(area, input.habits, input.logs, 14, today)) &&
    isMaxed(computeAreaActivity(area, input.habits, [...input.logs, tick], 14, today));

  return {
    kind: 'tend',
    habit,
    area,
    color: habit.color ?? area?.color ?? '#ff4d8d',
    xp: after.xp - before.xp,
    lines,
    stat: {
      name: statAfter?.name ?? area?.name ?? 'Stat',
      gain: award?.statGain ?? 1,
      level: statAfter?.level ?? 1,
      levelUp: (statAfter?.level ?? 1) > (statBefore?.level ?? 1),
    },
    chain: award?.lines.find((l) => l.kind === 'combo')?.chain ?? 1,
    loot: award?.lines.find((l) => l.kind === 'loot')?.xp ?? null,
    bounty: award?.lines.some((l) => l.kind === 'bounty') ?? false,
    bountyLeftDays: (before.today.bountyLeft?.missed ?? 0) > 0 ? (before.today.bountyLeft?.days ?? 0) : 0,
    rested: award?.lines.some((l) => l.kind === 'rested') ?? false,
    sweep: swept ? { jobs: after.today.jobIds.length } : null,
    ritualBonus,
    event: eventLine?.event ? { kind: eventLine.event, title: eventLabel(eventLine.event), xp: eventLine.xp } : null,
    heist:
      heistLine && after.heist
        ? {
            stage: heistLine.stage ?? 1,
            finale: (heistLine.stage ?? 0) >= after.heist.thresholds.length,
            name: after.heist.name,
            xp: heistLine.xp,
            done: after.heist.done,
            goal: after.heist.goal,
          }
        : null,
    levelUp:
      after.level > before.level
        ? {
            from: before.level,
            to: after.level,
            newRank: after.rank.name !== before.rank.name ? after.rank : null,
            paint: paintUnlockedBetween(before.level, after.level),
          }
        : null,
    trophies: newTrophies,
    turf,
    before,
    after,
  };
}

/** What untapping `habit` today takes back, for the quiet "undo" float: the
 *  whole difference, so a clean sweep or ritual bonus the tick completed goes
 *  with it, and the number matches what the HUD then shows. Pass the current
 *  state when it is already to hand to save one pass of the engine. */
export function xpLostByUntick(
  input: PlayInput,
  habitId: string,
  today: string = todayISO(),
  current?: PlayState,
): number {
  // Remove the one row the toggle will remove (the first match, as useLogs
  // finds it). If two devices both logged it offline, the habit stays done
  // after the untick, and this says so by coming back as 0.
  const i = input.logs.findIndex((l) => l.habitId === habitId && l.date === today);
  if (i === -1) return 0;
  const withIt = current && current.today.date === today ? current : computePlay({ ...input, today });
  const without = computePlay({ ...input, logs: [...input.logs.slice(0, i), ...input.logs.slice(i + 1)], today });
  return Math.max(0, withIt.xp - without.xp);
}

export function rewardForTug(input: PlayInput, habit: Habit, now: number = Date.now()): TugReward {
  const today = todayISO(new Date(now));
  const before = computePlay({ ...input, today });
  const after = computePlay({ ...input, logs: [...input.logs, syntheticLog(habit, now)], today });
  return { kind: 'tug', habit, heatBefore: before.heat, heatAfter: after.heat };
}
