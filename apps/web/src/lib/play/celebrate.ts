// Turning a reward into the moment someone feels: the instant float off the
// card, the sound, the particles, and the big moments queued behind them. The
// numbers all come from reward.ts; this file only decides how they land.

import { announce, burst, floatLines, haptic, ring, siren, whisper, type FloatLine } from './fx';
import { cityOf, toppedOutBetween } from './city';
import { heatLine, heistLine, levelUpLine, missionSub, sweepLine, turfLine } from './copy';
import { HEIST_STAGE_NAMES } from './heist';
import { useMoments, type Moment } from './moments';
import { GOLD_SPRAY, PW_XP } from './palette';
import type { TickReward, TugReward } from './reward';
import { HEAT_MAX, HEIST_STAGES } from './rules';
import { sfx } from './sound';

const XP_COLOR = `var(--play-xp, ${PW_XP})`;
const GOLD_COLOR = 'var(--play-gold, #f59a3a)';

interface Options {
  sound: boolean;
}

/** Where a float should start: just above the check the person tapped. */
function anchor(rect: DOMRect | null): { x: number; y: number } {
  if (!rect) return { x: window.innerWidth / 2 - 60, y: window.innerHeight * 0.45 };
  return { x: rect.left + rect.width / 2, y: rect.top };
}

export function celebrateTick(r: TickReward, rect: DOMRect | null, opts: Options): void {
  const at = anchor(rect);

  // The instant reward: the stat first, big, in the area's own colour, then
  // the XP, then whatever bonuses stacked on top.
  const lines: FloatLine[] = [
    { text: `+${r.stat.gain} ${r.stat.name}`, color: r.color, size: 'big' },
    { text: `+${r.xp} XP`, color: XP_COLOR, size: 'mid' },
  ];
  if (r.bounty) lines.push({ text: 'Bounty ×2', color: GOLD_COLOR, size: 'small' });
  if (r.chain >= 2) lines.push({ text: `Combo ×${r.chain}`, color: 'var(--play-pink, #ff2e7e)', size: 'small' });
  if (r.rested) lines.push({ text: 'Rested ×2', color: 'var(--play-violet, #c13bd6)', size: 'small' });
  if (r.event) lines.push({ text: `${r.event.title} +${r.event.xp}`, color: 'var(--play-sun, #ff8a3d)', size: 'small' });
  if (r.heist && !r.heist.finale) lines.push({ text: `Heist +${r.heist.xp}`, color: GOLD_COLOR, size: 'small' });
  floatLines(at, lines);

  if (opts.sound) sfx.job(r.chain);
  haptic(r.chain >= 3 ? [12, 30, 12] : 12);
  burst(at.x, at.y + 10, [r.color, ...GOLD_SPRAY], { count: 14 + Math.min(r.chain, 5) * 6, power: 6, sparks: 6 });
  ring(at.x, at.y + 10, r.color, 70 + Math.min(r.chain, 5) * 18, 6, 600);

  // The big moments, in the order they read best: the small stat banner, the
  // loot, the area filling, the bounty claimed, the whole board, and the level
  // up last.
  const queue: Moment[] = [];
  if (r.stat.levelUp) queue.push({ kind: 'statup', statName: r.stat.name, level: r.stat.level, color: r.color });
  if (r.loot) queue.push({ kind: 'loot', value: r.loot });
  if (r.turf && r.area) queue.push({ kind: 'turf', areaName: r.area.name, color: r.color, line: turfLine() });
  const city = cityOf(r.after);
  const points = (s: TickReward['before']) => s.stats.find((x) => x.areaId === r.habit.areaId)?.points ?? 0;
  const building = toppedOutBetween(r.habit.areaId, points(r.before), points(r.after));
  const district = city.find((d) => d.areaId === r.habit.areaId);
  if (building && district) queue.push({ kind: 'roof', building, district });
  if (r.heist && !r.heist.finale) {
    queue.push({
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
    queue.push({
      kind: 'mission',
      habitName: r.habit.name,
      xp: r.xp,
      statName: r.stat.name,
      statGain: r.stat.gain,
      color: r.color,
      line: missionSub(r.bountyLeftDays),
    });
  }
  if (r.sweep) {
    const sweepXp = r.lines.find((l) => l.kind === 'sweep')?.xp ?? 0;
    queue.push({ kind: 'sweep', jobs: r.sweep.jobs, xp: sweepXp, line: sweepLine(), city });
  }
  if (r.heist?.finale) queue.push({ kind: 'heistdone', name: r.heist.name, xp: r.heist.xp, line: heistLine(), city });
  if (r.levelUp) {
    queue.push({
      kind: 'levelup',
      level: r.levelUp.to,
      rank: r.levelUp.newRank,
      why: r.area?.whySentence?.trim() || null,
      line: levelUpLine(),
      paint: r.levelUp.paint ? { name: r.levelUp.paint.name, ground: r.levelUp.paint.ground } : null,
    });
  }
  const moments = useMoments.getState();
  moments.push(queue);
  moments.toast(r.trophies);
  announce(spokenTick(r) + (building ? ` The ${building.name} is finished, ${building.floors} floors.` : ''));
}

/** The tick's news as one sentence for a screen reader. */
function spokenTick(r: TickReward): string {
  const parts = [`${r.stat.name} up ${r.stat.gain}, ${r.xp} XP.`];
  if (r.bounty) parts.push('Mission passed. Bounty claimed.');
  if (r.chain >= 2) parts.push(`Combo of ${r.chain}.`);
  if (r.loot) parts.push(`Loot, ${r.loot} XP.`);
  if (r.event) parts.push(`${r.event.title}, ${r.event.xp} XP.`);
  if (r.heist) parts.push(r.heist.finale ? `Mission passed. Heist complete, ${r.heist.name}.` : `Heist stage ${r.heist.stage} of ${HEIST_STAGES}.`);
  if (r.sweep) parts.push(r.bounty || r.heist?.finale ? 'Day cleared.' : 'Mission passed. Day cleared.');
  if (r.stat.levelUp) parts.push(`${r.stat.name} is level ${r.stat.level}.`);
  if (r.levelUp) parts.push(`Level ${r.levelUp.to}${r.levelUp.newRank ? `, new rank ${r.levelUp.newRank.name}` : ''}.`);
  if (r.levelUp?.paint) parts.push(`Unlocked the ${r.levelUp.paint.name} paint job.`);
  for (const t of r.trophies) parts.push(`Trophy: ${t.name}.`);
  return parts.join(' ');
}

export function celebrateTug(r: TugReward, rect: DOMRect | null, opts: Options): void {
  const at = anchor(rect);
  const stars = Math.max(1, Math.min(HEAT_MAX, r.heatAfter));
  floatLines(at, [
    { text: `Heat ${'★'.repeat(stars)}`, color: '#ff2e7e', size: 'big' },
    { text: heatLine(), color: 'var(--ink-muted)', size: 'small' },
  ]);
  siren();
  if (opts.sound) sfx.heat();
  haptic([30, 40, 30]);
  announce(`Heat ${stars} of ${HEAT_MAX}. It cools off by itself.`);
}

export function celebrateUndo(xpLost: number, rect: DOMRect | null, opts: Options): void {
  if (xpLost > 0) {
    floatLines(anchor(rect), [{ text: `−${xpLost} XP`, color: 'var(--ink-faint)', size: 'mid', quiet: true }]);
    announce(`Undone, ${xpLost} XP back off.`);
  }
  if (opts.sound) sfx.undo();
}

/** The calm themes' Little wins: one soft line, no sound, no particles. */
export function littleWin(areaName: string, color: string, rect: DOMRect | null): void {
  whisper(anchor(rect), `+1 ${areaName}`, color);
  announce(`Plus one ${areaName}.`);
}
