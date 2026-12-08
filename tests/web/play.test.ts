import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PLAY_THEME_IDS,
  bountyForDay,
  isPlayTheme,
  playDriftText,
  playReminderText,
  playSummaryText,
  stableHash,
} from '@harmony/shared';
import { computePlay, liveCombo } from '../../apps/web/src/lib/play/engine';
import {
  COMBO_WINDOW_MS,
  LOOT_CHANCE,
  RANKS,
  XP,
  levelFromXp,
  rankFor,
  statLevel,
  xpAtLevel,
  xpToNext,
} from '../../apps/web/src/lib/play/rules';
import { rewardForTick, rewardForTug, xpLostByUntick } from '../../apps/web/src/lib/play/reward';
import { mergeLogs } from '../../apps/web/src/lib/play/history';
import { statNamesFor, suggestStatName } from '../../apps/web/src/lib/play/statNames';
import { TROPHIES, earnedTrophies, trophyInPlay } from '../../apps/web/src/lib/play/trophies';
import { PLAY_PAIRS, THEMES, isPlayChoice } from '../../apps/web/src/lib/theme/themes';
import { makeArea, makeHabit, makeLog } from '../fixtures';

// Local-time timestamps, so "live" (logged on the day it is for) and the
// early/late hours read the same wherever the tests run.
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`).getTime();

const area = makeArea({ id: 'a-body', name: 'Fitness', importance: 'matters' });
const mind = makeArea({ id: 'a-mind', name: 'Reading', order: 1 });

describe('the level curve', () => {
  it('starts at level 1 and needs 100 XP for level 2', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: 100 });
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
  });

  it('agrees with summing xpToNext at every boundary', () => {
    let total = 0;
    for (let level = 1; level < 60; level++) {
      expect(xpAtLevel(level)).toBe(total);
      expect(levelFromXp(total).level).toBe(level);
      expect(levelFromXp(total + xpToNext(level) - 1).level).toBe(level);
      total += xpToNext(level);
    }
  });

  it('never reports negative progress into a level', () => {
    for (const xp of [0, 1, 50, 99, 100, 101, 2699, 2700, 10_000]) {
      const { into, need } = levelFromXp(xp);
      expect(into).toBeGreaterThanOrEqual(0);
      expect(into).toBeLessThan(need);
    }
  });
});

describe('ranks and stat levels', () => {
  it('climbs through the ranks in order', () => {
    expect(rankFor(1).rank.name).toBe(RANKS[0].name);
    expect(rankFor(5).rank.name).toBe('Hustler');
    expect(rankFor(4).next?.name).toBe('Hustler');
    expect(rankFor(99).next).toBeNull();
  });

  it('levels a stat at 3, 12 and 27 points', () => {
    expect(statLevel(0).level).toBe(1);
    expect(statLevel(2).level).toBe(1);
    expect(statLevel(3).level).toBe(2);
    expect(statLevel(12).level).toBe(3);
    expect(statLevel(27).level).toBe(4);
  });
});

describe('stat names', () => {
  it('reads a playful stat from the area name', () => {
    expect(suggestStatName('Fitness')).toBe('Buffness');
    expect(suggestStatName('Strength training')).toBe('Heft');
    expect(suggestStatName('Reading')).toBe('Big Brain');
    expect(suggestStatName('Money')).toBe('Bag');
    expect(suggestStatName('Zorbing')).toBeNull();
  });

  it('matches whole words, not letters buried inside other words', () => {
    expect(suggestStatName('Creativity')).toBe('Flair');
    expect(suggestStatName('Breathwork')).toBe('Zen');
    expect(suggestStatName('Community')).toBe('Squad');
    expect(suggestStatName('Housework')).toBe('Home Base');
    expect(suggestStatName('Self-care')).toBe('Glow Up');
    expect(suggestStatName('Self love')).toBe('Glow Up');
    expect(suggestStatName('Meditation')).toBe('Zen');
    expect(suggestStatName('Side hustle')).toBe('Hustle');
    expect(suggestStatName('Us')).toBe('Rizz');
    for (const name of ['Profit', 'Interests', 'Status', 'Housing', 'Recycling', 'Somebody']) {
      expect(suggestStatName(name)).toBeNull();
    }
  });

  it('falls back to the area name, exactly as written, when nothing fits or a name is taken', () => {
    const names = statNamesFor([
      makeArea({ id: 'x', name: 'Gym', order: 0 }),
      makeArea({ id: 'y', name: 'Running', order: 1 }),
      makeArea({ id: 'z', name: 'Zorbing', order: 2 }),
    ]);
    expect(names.get('x')).toBe('Buffness');
    expect(names.get('y')).toBe('Running');
    expect(names.get('z')).toBe('Zorbing');
  });
});

describe('computePlay', () => {
  const walk = makeHabit({ id: 'h-walk', areaId: 'a-body', name: 'Walk' });

  it('starts everyone at level 1 with nothing logged', () => {
    const s = computePlay({ areas: [area], habits: [walk], logs: [], today: '2026-03-02' });
    expect(s.xp).toBe(0);
    expect(s.level).toBe(1);
    expect(s.stats[0]).toMatchObject({ name: 'Buffness', points: 0, level: 1 });
    expect(s.trophies).toEqual([]);
  });

  it('pays base XP and a stat point for a job, and a sweep when it was the only job', () => {
    const s = computePlay({
      areas: [area],
      habits: [walk],
      logs: [makeLog({ habitId: 'h-walk', areaId: 'a-body', date: '2026-03-02', loggedAt: at('2026-03-02', '12:00') })],
      today: '2026-03-02',
    });
    const loot = [...s.awards.values()][0].lines.find((l) => l.kind === 'loot')?.xp ?? 0;
    // One habit is also the bounty and the whole board, so: base + bounty + sweep (+ any loot).
    expect(s.xp).toBe(XP.base + XP.bounty + XP.sweep + loot);
    expect(s.today.swept).toBe(true);
    expect(s.today.bountyDone).toBe(true);
    expect(s.trophies).toContain('first-job');
    expect(s.trophies).toContain('clean-sweep');
  });

  it('counts a core area double towards its stat', () => {
    const core = makeArea({ id: 'a-core', name: 'Fitness', importance: 'core' });
    const h1 = makeHabit({ id: 'h1', areaId: 'a-core' });
    const h2 = makeHabit({ id: 'h2', areaId: 'a-core' });
    const s = computePlay({
      areas: [core],
      habits: [h1, h2],
      logs: [makeLog({ habitId: 'h1', areaId: 'a-core', date: '2026-03-02', loggedAt: at('2026-03-02', '12:00') })],
      today: '2026-03-02',
    });
    const award = [...s.awards.values()][0];
    const bounty = award.lines.some((l) => l.kind === 'bounty') ? 1 : 0;
    expect(award.statGain).toBe(2 + bounty);
  });

  it('never takes XP away for a missed day', () => {
    const logs = [
      makeLog({ habitId: 'h-walk', areaId: 'a-body', date: '2026-03-01', loggedAt: at('2026-03-01', '12:00') }),
    ];
    const yesterday = computePlay({ areas: [area], habits: [walk], logs, today: '2026-03-01' });
    const muchLater = computePlay({ areas: [area], habits: [walk], logs, today: '2026-04-15' });
    expect(muchLater.xp).toBe(yesterday.xp);
    expect(muchLater.level).toBe(yesterday.level);
  });

  it('chains a combo only for jobs logged live and close together', () => {
    const habits = ['c1', 'c2', 'c3'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    const t0 = at('2026-03-02', '12:00');
    const logs = habits.map((h, i) =>
      makeLog({ habitId: h.id, areaId: 'a-body', date: '2026-03-02', loggedAt: t0 + i * 60_000 }),
    );
    const s = computePlay({ areas: [area], habits, logs, today: '2026-03-02' });
    expect(s.totals.bestCombo).toBe(3);
    expect(s.trophies).toContain('chain-3');
    expect(liveCombo(s, t0 + 2 * 60_000 + 1000)?.chain).toBe(3);
    expect(liveCombo(s, t0 + 2 * 60_000 + COMBO_WINDOW_MS + 1)).toBeNull();

    // The same three filled in later from the Log are not live: no combo.
    const backfilled = habits.map((h, i) =>
      makeLog({ habitId: h.id, areaId: 'a-body', date: '2026-03-02', loggedAt: at('2026-03-05', '12:00') + i * 1000 }),
    );
    const late = computePlay({ areas: [area], habits, logs: backfilled, today: '2026-03-05' });
    expect(late.totals.bestCombo).toBe(0);
    for (const award of late.awards.values()) expect(award.lines.some((l) => l.kind === 'combo')).toBe(false);
  });

  it('rewards coming back after days away instead of punishing the gap', () => {
    const habits = ['r1', 'r2', 'r3', 'r4'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    const logs = [makeLog({ habitId: 'r1', areaId: 'a-body', date: '2026-03-01', loggedAt: at('2026-03-01', '12:00') })];
    const before = computePlay({ areas: [area], habits, logs, today: '2026-03-05' });
    expect(before.today.restedLeft).toBe(3);

    const back = [
      ...logs,
      ...habits.map((h, i) =>
        makeLog({ habitId: h.id, areaId: 'a-body', date: '2026-03-05', loggedAt: at('2026-03-05', '18:00') + i * 600_000 }),
      ),
    ];
    const after = computePlay({ areas: [area], habits, logs: back, today: '2026-03-05' });
    const rested = [...after.awards.values()].filter((a) => a.lines.some((l) => l.kind === 'rested'));
    expect(rested).toHaveLength(3);
    expect(after.today.restedLeft).toBe(0);
    expect(after.trophies).toContain('comeback');
  });

  it('stops asking for a times-a-week habit once the week is met', () => {
    const flex = makeHabit({ id: 'flex', areaId: 'a-body', cadence: { kind: 'times-per-week', times: 2 } });
    // 2026-03-01 is a Sunday, the first day of the week.
    const logs = ['2026-03-01', '2026-03-02'].map((date) =>
      makeLog({ habitId: 'flex', areaId: 'a-body', date, loggedAt: at(date, '12:00') }),
    );
    const s = computePlay({ areas: [area], habits: [flex], logs, today: '2026-03-03' });
    expect(s.today.jobIds).not.toContain('flex');
    const next = computePlay({ areas: [area], habits: [flex], logs, today: '2026-03-08' });
    expect(next.today.jobIds).toContain('flex');
  });

  it('reads heat from tugs and lets it cool over a week', () => {
    const tug = makeHabit({ id: 'tug', areaId: 'a-body', polarity: 'ease', tugWeight: 1 });
    const logs = [makeLog({ habitId: 'tug', areaId: 'a-body', date: '2026-03-02', loggedAt: at('2026-03-02', '23:00') })];
    expect(computePlay({ areas: [area], habits: [walk, tug], logs, today: '2026-03-02' }).heat).toBe(1);
    expect(computePlay({ areas: [area], habits: [walk, tug], logs, today: '2026-03-08' }).heat).toBe(1);
    expect(computePlay({ areas: [area], habits: [walk, tug], logs, today: '2026-03-09' }).heat).toBe(0);
    // Tugs never cost XP.
    expect(computePlay({ areas: [area], habits: [walk, tug], logs, today: '2026-03-02' }).xp).toBe(0);
  });

  it('dedupes two logs for the same habit and day', () => {
    const logs = [
      makeLog({ id: 'one', habitId: 'h-walk', areaId: 'a-body', date: '2026-03-02', loggedAt: at('2026-03-02', '09:00') }),
      makeLog({ id: 'two', habitId: 'h-walk', areaId: 'a-body', date: '2026-03-02', loggedAt: at('2026-03-02', '10:00') }),
    ];
    const s = computePlay({ areas: [area], habits: [walk], logs, today: '2026-03-02' });
    expect(s.totals.jobs).toBe(1);
    expect(s.awards.has('one')).toBe(true);
    expect(s.awards.has('two')).toBe(false);
  });

  it('still counts the past of a habit that has since been archived', () => {
    const old = makeHabit({ id: 'old', areaId: 'a-body', archivedAt: at('2026-02-20', '12:00') });
    const logs = [makeLog({ habitId: 'old', areaId: 'a-body', date: '2026-02-10', loggedAt: at('2026-02-10', '12:00') })];
    const s = computePlay({ areas: [area], habits: [walk], history: [walk, old], logs, today: '2026-03-02' });
    expect(s.totals.jobs).toBe(1);
    expect(s.totals.sweeps).toBe(0); // walk was due that day too and was not done
  });

  it('pays a ritual once an archived step stops holding it hostage', () => {
    const r1 = makeHabit({ id: 'r1', areaId: 'a-body' });
    const r2 = makeHabit({ id: 'r2', areaId: 'a-body' });
    const r3 = makeHabit({ id: 'r3', areaId: 'a-body', archivedAt: at('2026-03-01', '12:00') });
    const rituals = [{ id: 'rit', name: 'Morning', habitIds: ['r1', 'r2', 'r3'] }];
    const logsOn = (date: string) =>
      ['r1', 'r2'].map((id, i) => makeLog({ habitId: id, areaId: 'a-body', date, loggedAt: at(date, `08:0${i}`) }));
    const run = (date: string) =>
      computePlay({ areas: [area], habits: [r1, r2], history: [r1, r2, r3], logs: logsOn(date), rituals, today: date });
    // Before the archive, r3 was still a step and was not done: no bonus.
    expect(run('2026-02-25').totals.rituals).toBe(0);
    // After it, the two remaining steps make the whole ritual.
    expect(run('2026-03-02').totals.rituals).toBe(1);
  });

  it('judges Well Rounded on the stats that can grow, not tug-only areas', () => {
    const vices = makeArea({ id: 'a-vice', name: 'Vices', order: 2 });
    const tug = makeHabit({ id: 'tug', areaId: 'a-vice', polarity: 'ease', tugWeight: 1 });
    const s = computePlay({ areas: [area, vices], habits: [walk, tug], logs: [], today: '2026-03-02' });
    expect(s.trophyContext.statLevels).toHaveLength(1);
    const wellRounded = TROPHIES.find((t) => t.id === 'well-rounded')!;
    expect(trophyInPlay(wellRounded, s.trophyContext)).toBe(false);
  });

  it('keeps a comeback and its rested XP when the gap is filled in afterwards', () => {
    const habits = ['r1', 'r2', 'r3'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    const back = [
      makeLog({ habitId: 'r1', areaId: 'a-body', date: '2026-03-01', loggedAt: at('2026-03-01', '12:00') }),
      ...habits.map((h, i) =>
        makeLog({ habitId: h.id, areaId: 'a-body', date: '2026-03-05', loggedAt: at('2026-03-05', '18:00') + i * 600_000 }),
      ),
    ];
    const restedCount = (logs: typeof back) => {
      const s = computePlay({ areas: [area], habits, logs, today: '2026-03-05' });
      return { s, rested: [...s.awards.values()].filter((a) => a.lines.some((l) => l.kind === 'rested')).length };
    };
    expect(restedCount(back).rested).toBe(3);

    // Filling in 2026-03-03 from the Log that evening does not undo the comeback.
    const filledLater = [
      ...back,
      makeLog({ habitId: 'r1', areaId: 'a-body', date: '2026-03-03', loggedAt: at('2026-03-05', '21:00') }),
    ];
    const later = restedCount(filledLater);
    expect(later.rested).toBe(3);
    expect(later.s.totals.comebacks).toBe(1);

    // Filling it in before coming back means there was no real gap.
    const filledFirst = [
      ...back,
      makeLog({ habitId: 'r1', areaId: 'a-body', date: '2026-03-04', loggedAt: at('2026-03-05', '09:00') }),
    ];
    const first = restedCount(filledFirst);
    expect(first.rested).toBe(0);
    expect(first.s.totals.comebacks).toBe(0);
  });
});

describe('mergeLogs', () => {
  const log = (id: string, date: string) => makeLog({ id, habitId: 'h', areaId: 'a', date });

  it('lets the archive fill only the days before the live window, once each', () => {
    const archive = [log('old', '2026-01-02'), log('edge', '2026-01-10'), log('dupe', '2026-01-05')];
    const live = [log('dupe', '2026-01-05'), log('new', '2026-01-12')];
    const merged = mergeLogs(archive, live, '2026-01-10');
    expect(merged.map((l) => l.id).sort()).toEqual(['dupe', 'new', 'old']);
  });

  it('keeps a log deleted inside the live window deleted', () => {
    expect(mergeLogs([log('gone', '2026-01-11')], [], '2026-01-10')).toEqual([]);
  });
});

describe('rewardForTick', () => {
  const h1 = makeHabit({ id: 't1', areaId: 'a-body', name: 'Gym' });
  const h2 = makeHabit({ id: 't2', areaId: 'a-mind', name: 'Read' });
  const now = at('2026-03-02', '19:00');

  it('is exactly the difference the HUD will show', () => {
    const input = { areas: [area, mind], habits: [h1, h2], logs: [] };
    const r = rewardForTick(input, h1, now);
    expect(r.xp).toBe(r.after.xp - r.before.xp);
    expect(r.xp).toBe(r.lines.reduce((sum, l) => sum + l.xp, 0));
    expect(r.stat.name).toBe('Buffness');
    expect(r.trophies.map((t) => t.id)).toContain('first-job');
  });

  it('announces the clean sweep on the job that finishes the board', () => {
    const logs = [makeLog({ habitId: 't1', areaId: 'a-body', date: '2026-03-02', loggedAt: now - 3600_000 })];
    const r = rewardForTick({ areas: [area, mind], habits: [h1, h2], logs }, h2, now);
    expect(r.sweep).toEqual({ jobs: 2 });
    expect(r.lines.some((l) => l.kind === 'sweep' && l.xp === XP.sweep)).toBe(true);
  });

  it('reports a level up when the tick crosses one', () => {
    // One daily habit, so every day it is the whole board and the bounty. A
    // day backfilled the morning after earns 10 + 10 bounty + 50 sweep = 70,
    // with no combo or loot (those need the tick on the day). The next day's
    // live tick earns at least the same 70, carrying 70 XP past level 2's 100.
    const solo = makeHabit({ id: 'solo', areaId: 'a-body' });
    const logs = [makeLog({ habitId: 'solo', areaId: 'a-body', date: '2026-03-01', loggedAt: at('2026-03-02', '07:00') })];
    const r = rewardForTick({ areas: [area], habits: [solo], logs }, solo, at('2026-03-02', '20:00'));
    expect(r.before.xp).toBe(70);
    expect(r.before.level).toBe(1);
    expect(r.after.xp).toBeGreaterThanOrEqual(140);
    expect(r.levelUp).toEqual({ from: 1, to: 2, newRank: null });
  });

  it('says nothing about a level when the tick stays inside one', () => {
    const input = { areas: [area, mind], habits: [h1, h2], logs: [] };
    expect(rewardForTick(input, h1, now).levelUp).toBeNull();
  });

  it('takes back exactly what the tick earned on untick, its own XP alone', () => {
    const input = { areas: [area, mind], habits: [h1, h2], logs: [] };
    const r = rewardForTick(input, h1, now);
    const log = makeLog({ id: 'real', habitId: 't1', areaId: 'a-body', date: '2026-03-02', loggedAt: now });
    expect(xpLostByUntick({ ...input, logs: [log] }, 't1', '2026-03-02')).toBe(r.xp);
  });

  it('takes the clean sweep back with the job that completed it', () => {
    const logs = [
      makeLog({ id: 'l1', habitId: 't1', areaId: 'a-body', date: '2026-03-02', loggedAt: now - 3600_000 }),
      makeLog({ id: 'l2', habitId: 't2', areaId: 'a-mind', date: '2026-03-02', loggedAt: now }),
    ];
    const input = { areas: [area, mind], habits: [h1, h2], logs };
    const state = computePlay({ ...input, today: '2026-03-02' });
    const lost = xpLostByUntick(input, 't2', '2026-03-02', state);
    expect(lost).toBeGreaterThanOrEqual(XP.base + XP.sweep);
    expect(state.xp - lost).toBe(computePlay({ ...input, logs: [logs[0]], today: '2026-03-02' }).xp);
    expect(xpLostByUntick(input, 'nope', '2026-03-02')).toBe(0);
  });

  it('raises heat for a tug and nothing else', () => {
    const tug = makeHabit({ id: 'tg', areaId: 'a-body', polarity: 'ease' });
    const r = rewardForTug({ areas: [area], habits: [h1, tug], logs: [] }, tug, now);
    expect(r).toMatchObject({ heatBefore: 0, heatAfter: 1 });
  });
});

describe('loot', () => {
  it('drops at roughly the stated rate, and the same way every time', () => {
    let drops = 0;
    for (let i = 0; i < 4000; i++) if (stableHash(`loot:h${i}:2026-03-02`) % 100 < LOOT_CHANCE) drops++;
    expect(drops / 4000).toBeGreaterThan((LOOT_CHANCE - 3) / 100);
    expect(drops / 4000).toBeLessThan((LOOT_CHANCE + 3) / 100);
    expect(stableHash('same')).toBe(stableHash('same'));
  });
});

describe('trophies', () => {
  const empty = {
    jobs: 0, sweeps: 0, bestCombo: 0, bounties: 0, loot: 0, early: 0, late: 0, comebacks: 0,
    rituals: 0, fullMapDays: 0, level: 1, statLevels: [1, 1], longestLowStretch: null,
  };

  it('has unique ids', () => {
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
  });

  it('hands out nothing for a fresh start', () => {
    expect(earnedTrophies(empty)).toEqual([]);
  });

  it('only offers Laying Low to someone with tugs', () => {
    expect(earnedTrophies({ ...empty, longestLowStretch: null })).not.toContain('laying-low');
    expect(earnedTrophies({ ...empty, longestLowStretch: 7 })).toContain('laying-low');
  });

  it('needs two or more stats for Well Rounded', () => {
    expect(earnedTrophies({ ...empty, statLevels: [5] })).not.toContain('well-rounded');
    expect(earnedTrophies({ ...empty, statLevels: [3, 4] })).toContain('well-rounded');
  });
});

describe('the shared game voice', () => {
  it('knows which themes are Open World', () => {
    expect(isPlayTheme('golden-hour')).toBe(true);
    expect(isPlayTheme('neon-nights')).toBe(true);
    expect(isPlayTheme('terracotta')).toBe(false);
    expect(isPlayTheme(null)).toBe(false);
  });

  it('brings the habit name back exactly, with no em dashes', () => {
    for (let i = 0; i < 20; i++) {
      const lines = [
        playReminderText('Read 10 pages', `seed-${i}`),
        playReminderText('Read 10 pages', `seed-${i}`, true),
        playDriftText('Fitness', 4, `seed-${i}`),
      ];
      for (const line of lines) expect(line).not.toContain('—');
      expect(lines[0]).toContain('Read 10 pages');
      expect(lines[2]).toContain('Fitness');
    }
    expect(playSummaryText(['Walk'])).toContain('Walk');
    expect(playSummaryText(['a', 'b', 'c', 'd', 'e'])).toContain('5 jobs');
  });

  it('only promises the clean sweep when clearing the list would earn it', () => {
    expect(playSummaryText(['Walk'])).toContain('sweep');
    expect(playSummaryText(['Walk', 'Read'])).toContain('sweep');
    expect(playSummaryText(['Walk'], false)).not.toContain('sweep');
    expect(playSummaryText(['Walk', 'Read'], false)).not.toContain('sweep');
    expect(playSummaryText(['Walk', 'Read'], false)).toContain('Walk, Read');
  });

  it('picks the same bounty for the same day every time, and never a flexible habit', () => {
    const habits = ['b1', 'b2', 'b3'].map((id) => makeHabit({ id }));
    const flex = makeHabit({ id: 'bf', cadence: { kind: 'times-per-week', times: 3 } });
    const a = bountyForDay([...habits, flex], '2026-03-02');
    expect(a).toBe(bountyForDay([flex, ...habits].reverse(), '2026-03-02'));
    expect(a).not.toBe('bf');
    expect(bountyForDay([flex], '2026-03-02')).toBeNull();
  });
});

describe('the Open World themes', () => {
  it('are exactly the ids the worker treats as play, so app and reminders agree', () => {
    const playIds = THEMES.filter((t) => t.play).map((t) => t.id).sort();
    expect(playIds).toEqual([...PLAY_THEME_IDS].sort());
    for (const id of PLAY_THEME_IDS) {
      expect(isPlayTheme(id)).toBe(true);
      expect(isPlayChoice(id)).toBe(true);
    }
    expect(isPlayChoice('terracotta')).toBe(false);
    expect(isPlayTheme(null)).toBe(false);
  });

  it('form one couple, day and after dark, so following the sun stays in the game', () => {
    expect(PLAY_PAIRS).toHaveLength(1);
    const [{ light, dark }] = PLAY_PAIRS;
    expect(light.dark).toBeFalsy();
    expect(dark.dark).toBe(true);
    expect(light.pairedWith).toBe(dark.id);
  });

  it('each carry their own token block, including the game tokens', () => {
    const css = readFileSync(resolve(__dirname, '../../apps/web/src/styles/tokens.css'), 'utf8');
    for (const id of PLAY_THEME_IDS) {
      const start = css.indexOf(`:root[data-theme='${id}']`);
      expect(start).toBeGreaterThan(-1);
      const block = css.slice(start, css.indexOf('}', start));
      for (const token of ['--play-sun', '--play-xp', '--play-gold', '--play-hud-ground', '--accent-base-rgb']) {
        expect(block).toContain(token);
      }
    }
  });
});

describe('trophies in play', () => {
  it('hides Laying Low from someone with no tugs, and Well Rounded from a single area', () => {
    const base = {
      jobs: 0, sweeps: 0, bestCombo: 0, bounties: 0, loot: 0, early: 0, late: 0,
      comebacks: 0, rituals: 0, fullMapDays: 0, level: 1,
    };
    const low = TROPHIES.find((t) => t.id === 'laying-low')!;
    const round = TROPHIES.find((t) => t.id === 'well-rounded')!;
    expect(trophyInPlay(low, { ...base, statLevels: [1, 1], longestLowStretch: null })).toBe(false);
    expect(trophyInPlay(low, { ...base, statLevels: [1, 1], longestLowStretch: 0 })).toBe(true);
    expect(trophyInPlay(round, { ...base, statLevels: [5], longestLowStretch: null })).toBe(false);
  });
});
