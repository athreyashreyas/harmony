// Turning a reward into the moment someone feels: the instant float off the
// card, the sound, the particles, and the big moments queued behind them. The
// numbers all come from reward.ts; this file only decides how they land.

import { burst, floatLines, haptic, ring, siren, whisper, type FloatLine } from './fx';
import { heatLine, levelUpLine, sweepLine, turfLine } from './copy';
import { useMoments, type Moment } from './moments';
import type { TickReward, TugReward } from './reward';
import { HEAT_MAX } from './rules';
import { sfx } from './sound';

const GOLD = ['#ffd23f', '#ffb703', '#fff4c2'];
const XP_COLOR = 'var(--play-xp, #00a9b7)';
const GOLD_COLOR = 'var(--play-gold, #f5a300)';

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

  // The instant reward: the stat first, big, in the area's own colour (this is
  // the "+2 Buffness"), then the XP, then whatever bonuses stacked on top.
  const lines: FloatLine[] = [
    { text: `+${r.stat.gain} ${r.stat.name}`, color: r.color, size: 'big' },
    { text: `+${r.xp} XP`, color: XP_COLOR, size: 'mid' },
  ];
  if (r.bounty) lines.push({ text: 'Bounty ×2', color: GOLD_COLOR, size: 'small' });
  if (r.chain >= 2) lines.push({ text: `Combo ×${r.chain}`, color: 'var(--play-pink, #f23d6d)', size: 'small' });
  if (r.rested) lines.push({ text: 'Rested ×2', color: 'var(--play-violet, #7b2ff7)', size: 'small' });
  floatLines(at, lines);

  if (opts.sound) sfx.job(r.chain);
  haptic(r.chain >= 3 ? [12, 30, 12] : 12);
  burst(at.x, at.y + 10, [r.color, ...GOLD], { count: 14 + Math.min(r.chain, 5) * 6, power: 6, sparks: 6 });
  ring(at.x, at.y + 10, r.color, 70 + Math.min(r.chain, 5) * 18, 6, 600);

  // The big moments, in the order they read best: the small stat banner, the
  // loot, the area filling, the whole board, and the level up last.
  const queue: Moment[] = [];
  if (r.stat.levelUp) queue.push({ kind: 'statup', statName: r.stat.name, level: r.stat.level, color: r.color });
  if (r.loot) queue.push({ kind: 'loot', value: r.loot });
  if (r.turf && r.area) queue.push({ kind: 'turf', areaName: r.area.name, color: r.color, line: turfLine() });
  if (r.sweep) {
    const sweepXp = r.lines.find((l) => l.kind === 'sweep')?.xp ?? 0;
    queue.push({ kind: 'sweep', jobs: r.sweep.jobs, xp: sweepXp, line: sweepLine() });
  }
  if (r.levelUp) {
    queue.push({
      kind: 'levelup',
      level: r.levelUp.to,
      rank: r.levelUp.newRank,
      why: r.area?.whySentence?.trim() || null,
      line: levelUpLine(),
    });
  }
  const moments = useMoments.getState();
  moments.push(queue);
  moments.toast(r.trophies);
}

export function celebrateTug(r: TugReward, rect: DOMRect | null, opts: Options): void {
  const at = anchor(rect);
  const stars = Math.max(1, Math.min(HEAT_MAX, r.heatAfter));
  floatLines(at, [
    { text: `Heat ${'★'.repeat(stars)}`, color: '#ff3b5c', size: 'big' },
    { text: heatLine(), color: 'var(--ink-muted)', size: 'small' },
  ]);
  siren();
  if (opts.sound) sfx.heat();
  haptic([30, 40, 30]);
}

export function celebrateUndo(xpLost: number, rect: DOMRect | null, opts: Options): void {
  if (xpLost > 0) floatLines(anchor(rect), [{ text: `−${xpLost} XP`, color: 'var(--ink-faint)', size: 'mid', quiet: true }]);
  if (opts.sound) sfx.undo();
}

/** The calm themes' Little wins: one soft line, no sound, no particles. */
export function littleWin(areaName: string, color: string, rect: DOMRect | null): void {
  whisper(anchor(rect), `+1 ${areaName}`, color);
}
