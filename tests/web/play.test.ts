import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OVERDUE_BOUNTY_FROM,
  PLAY_THEME_IDS,
  bountyForDay,
  bountyOverdue,
  pickBountyId,
  isPlayTheme,
  playDriftText,
  playReminderText,
  playSummaryText,
  isHabitDueOn,
  stableHash,
  todayISO,
} from '@harmony/shared';
import { computePlay, dueInWeek, liveCombo } from '../../apps/web/src/lib/play/engine';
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
import { cityEventOn } from '../../apps/web/src/lib/play/events';
import {
  HEIST_TOTAL_XP,
  heistGoal,
  heistNext,
  heistPayAt,
  heistThresholds,
  nextHeistDay,
} from '../../apps/web/src/lib/play/heist';
import { mergeLogs } from '../../apps/web/src/lib/play/history';
import { phoneTexts } from '../../apps/web/src/lib/play/phone';
import { PAINT_JOBS, paintUnlockedBetween, wornPaint, wornTitle } from '../../apps/web/src/lib/play/unlocks';
import { cleanStatName, statNamesFor, statOptions, suggestStatName } from '../../apps/web/src/lib/play/statNames';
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

  it('gives each kind of area its own stat, and the area name when nothing fits', () => {
    const names = statNamesFor([
      makeArea({ id: 'x', name: 'Gym', order: 0 }),
      makeArea({ id: 'y', name: 'Running', order: 1 }),
      makeArea({ id: 'w', name: 'Yoga', order: 2 }),
      makeArea({ id: 'v', name: 'Tennis', order: 3 }),
      makeArea({ id: 'z', name: 'Zorbing', order: 4 }),
    ]);
    expect([...names.values()]).toEqual(['Buffness', 'Stamina', 'Bendiness', 'Agility', 'Zorbing']);
  });

  it('gives a second area of the same kind the next name rather than a repeat', () => {
    const names = statNamesFor([
      makeArea({ id: 'x', name: 'Gym', order: 0 }),
      makeArea({ id: 'y', name: 'Fitness', order: 1 }),
      makeArea({ id: 'z', name: 'Workout', order: 2 }),
      makeArea({ id: 'q', name: 'Exercise', order: 3 }),
    ]);
    expect([...names.values()]).toEqual(['Buffness', 'Physique', 'Brawn', 'Exercise']);
  });

  it('always uses a name the person chose, and keeps suggestions clear of it', () => {
    const areas = [makeArea({ id: 'x', name: 'Gym', order: 0 }), makeArea({ id: 'y', name: 'Fitness', order: 1 })];
    const names = statNamesFor(areas, { y: '  Buffness ', x: '' });
    expect(names.get('y')).toBe('Buffness');
    expect(names.get('x')).toBe('Physique');
    expect(cleanStatName('  Main   Character   Energy Forever  ')).toBe('Main Character Ene');
    expect(statOptions('Reading')).toEqual(['Big Brain', 'Smarts', 'Wisdom']);
    expect(statOptions('Zorbing')).toEqual(['Skill', 'Mastery', 'Power']);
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
    const award = [...s.awards.values()][0];
    // One habit is also the bounty and the whole board, so base, bounty and the
    // sweep, plus whatever the day's luck and the week's heist added.
    expect(award.lines.map((l) => l.kind).slice(0, 2)).toEqual(['base', 'bounty']);
    expect(s.xp).toBe(award.xp + XP.sweep);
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
    // with no combo, loot or city event (those need the tick on the day), plus
    // the heist's first stage. The next day's live tick earns at least the
    // same, carrying the total past level 2's 100.
    const solo = makeHabit({ id: 'solo', areaId: 'a-body' });
    const logs = [makeLog({ habitId: 'solo', areaId: 'a-body', date: '2026-03-01', loggedAt: at('2026-03-02', '07:00') })];
    const r = rewardForTick({ areas: [area], habits: [solo], logs }, solo, at('2026-03-02', '20:00'));
    expect(r.before.xp).toBe(70 + XP.heistStage);
    expect(r.before.level).toBe(1);
    expect(r.after.xp).toBeGreaterThanOrEqual(2 * (70 + XP.heistStage));
    expect(r.levelUp).toEqual({ from: 1, to: 2, newRank: null, paint: null });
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
    jobs: 0, sweeps: 0, bestCombo: 0, bounties: 0, coldCases: 0, events: 0, loot: 0, early: 0, late: 0,
    comebacks: 0, rituals: 0, fullMapDays: 0, heists: 0, level: 1, statLevels: [1, 1], longestLowStretch: null,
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

  it('asks in the evening only for what was really done, with no prize dangled', () => {
    for (const names of [['Walk'], ['Walk', 'Read'], ['a', 'b', 'c', 'd']]) {
      const line = playSummaryText(names);
      expect(line).not.toMatch(/sweep|XP|bank/);
      expect(line).toMatch(/you did/);
    }
    expect(playSummaryText(['Walk', 'Read'])).toContain('Walk, Read');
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

describe('adding a habit never takes anything back', () => {
  const day = '2026-03-04';
  const madeOn = (h: { createdAt: number }) => todayISO(new Date(h.createdAt));
  /** An id whose bounty draw beats `claimed`, so a draw that let it in would
   *  move the bounty to it. */
  const idBeating = (claimed: string) => {
    for (let i = 0; ; i++) {
      const id = `late-${i}`;
      if (stableHash(`bounty:${day}:${id}`) < stableHash(`bounty:${day}:${claimed}`)) return id;
    }
  };

  it('keeps a clean sweep when a habit is added after the board was cleared', () => {
    const h1 = makeHabit({ id: 'sw1', areaId: 'a-body' });
    const logs = [makeLog({ habitId: 'sw1', areaId: 'a-body', date: day, loggedAt: at(day, '09:00') })];
    const before = computePlay({ areas: [area], habits: [h1], logs, today: day });
    expect(before.today.swept).toBe(true);
    const later = makeHabit({ id: 'sw2', areaId: 'a-body', createdAt: at(day, '10:00'), startDate: day });
    const after = computePlay({ areas: [area], habits: [h1, later], logs, today: day });
    expect(after.today.swept).toBe(true);
    expect(after.xp).toBe(before.xp);
    // Ticking the new one too keeps it, and a habit that was already there
    // but left undone still means the board was not cleared.
    const both = [...logs, makeLog({ habitId: 'sw2', areaId: 'a-body', date: day, loggedAt: at(day, '11:00') })];
    expect(computePlay({ areas: [area], habits: [h1, later], logs: both, today: day }).today.swept).toBe(true);
    const early = makeHabit({ id: 'sw3', areaId: 'a-body', createdAt: at(day, '08:00'), startDate: day });
    expect(computePlay({ areas: [area], habits: [h1, early], logs, today: day }).today.swept).toBe(false);
  });

  it('never hands a claimed bounty to a habit added later that day', () => {
    const olds = ['bo1', 'bo2', 'bo3'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    const claimed = computePlay({ areas: [area], habits: olds, logs: [], today: day }).today.bountyId!;
    const logs = [makeLog({ habitId: claimed, areaId: 'a-body', date: day, loggedAt: at(day, '09:00') })];
    const before = computePlay({ areas: [area], habits: olds, logs, today: day });
    expect(before.today.bountyDone).toBe(true);
    const fresh = makeHabit({ id: idBeating(claimed), areaId: 'a-body', createdAt: at(day, '10:00'), startDate: day });
    const after = computePlay({ areas: [area], habits: [...olds, fresh], logs, today: day });
    expect(after.today.bountyId).toBe(claimed);
    expect(after.xp).toBe(before.xp);
    // A habit made earlier today, before any tick, waits until tomorrow too,
    // so the app agrees with the worker, which cannot see the day's ticks.
    const morning = makeHabit({ id: fresh.id, areaId: 'a-body', createdAt: at(day, '07:00'), startDate: day });
    expect(computePlay({ areas: [area], habits: [...olds, morning], logs: [], today: day }).today.bountyId).toBe(claimed);
    // The worker draws the same way, given each habit's creation day.
    expect(bountyForDay([...olds, fresh], day, madeOn)).toBe(claimed);
    expect(bountyForDay([...olds, fresh], day)).toBe(fresh.id);
  });

  it('still has a bounty on a first day, fixed from the first tick', () => {
    const first = ['fd1', 'fd2'].map((id) => makeHabit({ id, areaId: 'a-body', createdAt: at(day, '08:00'), startDate: day }));
    const bountyId = computePlay({ areas: [area], habits: first, logs: [], today: day }).today.bountyId!;
    expect(bountyId).not.toBeNull();
    expect(bountyForDay(first, day, madeOn)).toBe(bountyId);
    const logs = [makeLog({ habitId: bountyId, areaId: 'a-body', date: day, loggedAt: at(day, '09:00') })];
    const before = computePlay({ areas: [area], habits: first, logs, today: day });
    expect(before.today.bountyDone).toBe(true);
    const late = makeHabit({ id: idBeating(bountyId), areaId: 'a-body', createdAt: at(day, '10:00'), startDate: day });
    const after = computePlay({ areas: [area], habits: [...first, late], logs, today: day });
    expect(after.today.bountyId).toBe(bountyId);
    expect(after.xp).toBe(before.xp);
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

describe('city events', () => {
  const week = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07'];
  const dayWith = (kind: string, seed = '') => week.find((d) => cityEventOn(d, seed).kind === kind)!;

  it('deals every week the same hand in its own order', () => {
    for (const seed of ['', 'someone', 'someone-else']) {
      const kinds = week.map((d) => cityEventOn(d, seed).kind).sort();
      expect(kinds).toEqual(['clear', 'lucky', 'night', 'night', 'payday', 'rush', 'rush']);
    }
    expect(week.map((d) => cityEventOn(d, 'a').kind)).toEqual(week.map((d) => cityEventOn(d, 'a').kind));
    for (const d of week) expect(cityEventOn(d).detail).not.toContain('—');
  });

  it('pays a timed event only for a job ticked live inside its hours', () => {
    const date = dayWith('rush');
    const solo = makeHabit({ id: 'ev', areaId: 'a-body' });
    const run = (loggedAt: number) =>
      computePlay({ areas: [area], habits: [solo], logs: [makeLog({ habitId: 'ev', areaId: 'a-body', date, loggedAt })], today: date });
    const lines = (s: ReturnType<typeof run>) => [...s.awards.values()][0].lines.filter((l) => l.kind === 'event');
    expect(lines(run(at(date, '07:30')))).toEqual([{ kind: 'event', xp: XP.event, event: 'rush' }]);
    expect(lines(run(at(date, '10:00')))).toEqual([]);
    // Filled in the next morning, before nine: not live, so no event.
    const next = new Date(at(date, '07:30') + 86_400_000).getTime();
    expect(lines(run(next))).toEqual([]);
  });

  it('pays Payday on the first live job of the day only', () => {
    const date = dayWith('payday');
    const habits = ['p1', 'p2'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    const logs = habits.map((h, i) => makeLog({ habitId: h.id, areaId: 'a-body', date, loggedAt: at(date, `1${i}:00`) }));
    const s = computePlay({ areas: [area], habits, logs, today: date });
    const paid = [...s.awards.values()].map((a) => a.lines.find((l) => l.kind === 'event')?.xp ?? 0);
    expect(paid).toEqual([XP.payday, 0]);
    expect(s.today.event.kind).toBe('payday');
  });
});

describe('the weekly heist', () => {
  // 2026-03-01 is a Sunday. Three daily habits plan 21 jobs, so the heist asks
  // for 60% of them: 13, reached in stages at 4, 7, 10 and 13.
  const crew = ['k1', 'k2', 'k3'].map((id) => makeHabit({ id, areaId: 'a-body' }));
  const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05'];
  const backfilled = (n: number) =>
    days
      .flatMap((date) => crew.map((h) => ({ date, h })))
      .slice(0, n)
      .map(({ date, h }) => makeLog({ habitId: h.id, areaId: 'a-body', date, loggedAt: at('2026-03-06', '12:00') }));

  it('plans from the week and pays at each stage, big at the end', () => {
    expect(heistGoal(21)).toBe(13);
    expect(heistThresholds(13)).toEqual([4, 7, 10, 13]);
    const s = computePlay({ areas: [area], habits: crew, logs: backfilled(13), today: '2026-03-06' });
    expect(s.heist).toMatchObject({ week: '2026-03-01', endsOn: '2026-03-07', goal: 13, done: 13, stage: 4 });
    const heistXp = [...s.awards.values()].flatMap((a) => a.lines).filter((l) => l.kind === 'heist');
    expect(heistXp.map((l) => l.xp)).toEqual([XP.heistStage, XP.heistStage, XP.heistStage, XP.heistFinale]);
    expect(heistXp.reduce((n, l) => n + l.xp, 0)).toBe(HEIST_TOTAL_XP);
    expect(s.totals.heists).toBe(1);
    expect(s.trophies).toContain('heist-1');
  });

  it('never moves the goal when a habit is added mid-week', () => {
    const before = computePlay({ areas: [area], habits: crew, logs: backfilled(5), today: '2026-03-04' });
    const added = makeHabit({ id: 'new', areaId: 'a-body', createdAt: at('2026-03-03', '09:00'), startDate: '2026-03-03' });
    const after = computePlay({ areas: [area], habits: [...crew, added], logs: backfilled(5), today: '2026-03-04' });
    expect(after.heist?.goal).toBe(before.heist?.goal);
    expect(after.xp).toBeGreaterThanOrEqual(before.xp);
  });

  it('keeps heist XP already paid when a habit is archived or ended mid-week', () => {
    // One daily habit plans 7 jobs: a goal of 4, staged at 1, 2, 3 and 4.
    const solo = makeHabit({ id: 'solo', areaId: 'a-body' });
    const logs = ['2026-03-01', '2026-03-02'].map((date) =>
      makeLog({ habitId: 'solo', areaId: 'a-body', date, loggedAt: at(date, '12:00') }),
    );
    const before = computePlay({ areas: [area], habits: [solo], logs, today: '2026-03-03' });
    expect(before.heist).toMatchObject({ goal: 4, stage: 2 });
    const archived = { ...solo, archivedAt: at('2026-03-03', '08:00') };
    const gone = computePlay({ areas: [area], habits: [], history: [archived], logs, today: '2026-03-03' });
    expect(gone.xp).toBe(before.xp);
    expect(gone.heist?.goal).toBe(4);
    const ended = computePlay({ areas: [area], habits: [{ ...solo, endDate: '2026-03-02' }], logs, today: '2026-03-03' });
    expect(ended.xp).toBe(before.xp);
    // One archived before the week began is not planned around at all.
    const longGone = { ...solo, archivedAt: at('2026-02-27', '08:00') };
    expect(computePlay({ areas: [area], habits: [], history: [longGone], logs: [], today: '2026-03-03' }).heist).toBeNull();
  });

  it('counts a week\'s due days exactly as the scheduler does', () => {
    const cadences = [
      { kind: 'daily' },
      { kind: 'weekdays' },
      { kind: 'weekends' },
      { kind: 'specific-days', days: [0, 3, 6] },
      { kind: 'times-per-week', times: 2 },
      { kind: 'every-n-days', n: 3 },
      { kind: 'every-n-weeks', n: 2 },
      { kind: 'every-n-months', n: 1 },
    ] as const;
    const week = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07'];
    for (const cadence of cadences) {
      for (const startDate of ['2026-01-31', '2026-02-26', '2026-03-03', '2026-03-09']) {
        const h = makeHabit({ cadence: { ...cadence } as never, startDate });
        expect(dueInWeek(h, week)).toBe(week.filter((d) => isHabitDueOn(h, d)).length);
      }
    }
  });

  it('names the next payout, both stages when two land on one job', () => {
    expect(heistNext(0, [4, 7, 10, 13])).toEqual({ at: 4, xp: XP.heistStage, name: 'Scout it' });
    expect(heistNext(2, [1, 2, 3, 3])).toEqual({ at: 3, xp: XP.heistStage + XP.heistFinale, name: 'The score' });
    expect(heistNext(13, [4, 7, 10, 13])).toBeNull();
    expect(nextHeistDay('2026-03-01')).toBe('next Sunday');
    expect(nextHeistDay('2026-03-04')).toBe('on Sunday');
  });

  it('plans no heist for a week too light to build one around', () => {
    const weekly = makeHabit({ id: 'once', areaId: 'a-body', cadence: { kind: 'times-per-week', times: 2 } });
    expect(computePlay({ areas: [area], habits: [weekly], logs: [], today: '2026-03-04' }).heist).toBeNull();
    expect(heistGoal(2)).toBe(0);
    expect(heistThresholds(3)).toEqual([1, 2, 3, 3]);
    expect(heistPayAt(3, [1, 2, 3, 3])).toEqual({ xp: XP.heistStage + XP.heistFinale, stage: 4 });
  });

  it('shows up in the tick that reaches a stage', () => {
    const logs = backfilled(3);
    const r = rewardForTick({ areas: [area], habits: crew, logs }, crew[0], at('2026-03-06', '12:00'));
    expect(r.heist).toMatchObject({ stage: 1, finale: false, done: 4, goal: 13, xp: XP.heistStage });
    expect(r.lines.some((l) => l.kind === 'heist' && l.label === 'Heist · Scout it')).toBe(true);
  });
});

describe('unlocks', () => {
  it('brings a paint job with every rank', () => {
    expect(PAINT_JOBS.map((p) => p.minLevel)).toEqual(RANKS.map((r) => r.min));
    expect(new Set(PAINT_JOBS.map((p) => p.id)).size).toBe(PAINT_JOBS.length);
  });

  it('wears a paint job only once its level is reached', () => {
    expect(wornPaint('gold', 7).id).toBe('stock');
    expect(wornPaint('gold', 8).id).toBe('gold');
    expect(wornPaint('nonsense', 50).id).toBe('stock');
    expect(paintUnlockedBetween(2, 3)?.id).toBe('chrome');
    expect(paintUnlockedBetween(3, 4)).toBeNull();
    expect(paintUnlockedBetween(1, 9)?.id).toBe('gold');
  });

  it('wears a title only while its trophy is held', () => {
    expect(wornTitle('night-owl', { trophies: ['night-owl'] })).toBe('Night Owl');
    expect(wornTitle('night-owl', { trophies: [] })).toBeNull();
    expect(wornTitle(null, { trophies: ['night-owl'] })).toBeNull();
    for (const t of TROPHIES) expect(t.title.trim()).not.toBe('');
  });
});

describe('the phone', () => {
  const reading = makeArea({ id: 'a-read', name: 'Reading', order: 0, whySentence: 'I want to think more clearly' });
  const fitness = makeArea({ id: 'a-fit', name: 'Fitness', order: 1, whySentence: 'To keep up with my kids.' });
  const read = makeHabit({ id: 'ph-read', areaId: 'a-read', name: 'Read' });
  const lift = makeHabit({ id: 'ph-lift', areaId: 'a-fit', name: 'Lift' });
  const day = '2026-03-04';

  it('writes every text from the real day, in the person’s own words', () => {
    const logs = [
      makeLog({ habitId: 'ph-read', areaId: 'a-read', date: '2026-03-02', loggedAt: at('2026-03-02', '12:00') }),
      makeLog({ habitId: 'ph-read', areaId: 'a-read', date: '2026-03-03', loggedAt: at('2026-03-03', '12:00') }),
      makeLog({ habitId: 'ph-lift', areaId: 'a-fit', date: '2026-03-03', loggedAt: at('2026-03-03', '13:00') }),
    ];
    const state = computePlay({ areas: [reading, fitness], habits: [read, lift], logs, today: day });
    const texts = phoneTexts({ state, areas: [reading, fitness], bountyName: 'Read' });
    const by = (id: string) => texts.find((t) => t.contact.id === id)!;
    expect(by('dispatch').id).toBe(`dispatch:${day}`);
    expect(by('dispatch').text).toContain(state.today.event.title === 'Clear skies' ? 'Clear skies' : state.today.event.detail);
    // The areas shown up for take turns, a day each.
    const futures = ['2026-03-04', '2026-03-05'].map((d) => {
      const s = computePlay({ areas: [reading, fitness], habits: [read, lift], logs, today: d });
      return phoneTexts({ state: s, areas: [reading, fitness], bountyName: null }).find((t) => t.contact.id === 'future')!.text;
    });
    const reads = futures.find((t) => t.includes('Reading'))!;
    expect(reads).toContain('You said Reading matters because “I want to think more clearly”.');
    expect(reads).toContain('2 times in the last 7 days');
    expect(futures.some((t) => t.includes('Fitness'))).toBe(true);
    expect(by('fixer').id).toBe(`fixer:2026-03-01:${state.heist!.stage}`);
    expect(by('coach').id).toBe(`coach:${day}:nudge`);
    for (const t of texts) expect(t.text).not.toContain('—');
  });

  it('keeps a person’s own full stop rather than adding another', () => {
    const state = computePlay({ areas: [fitness], habits: [lift], logs: [], today: day });
    const future = phoneTexts({ state, areas: [fitness], bountyName: null }).find((t) => t.contact.id === 'future')!;
    expect(future.text).toContain('because “To keep up with my kids.” One small job');
  });

  it('sends a new text when the day moves, and updates the same one otherwise', () => {
    const before = computePlay({ areas: [reading], habits: [read], logs: [], today: day });
    const done = [makeLog({ habitId: 'ph-read', areaId: 'a-read', date: day, loggedAt: at(day, '09:00') })];
    const after = computePlay({ areas: [reading], habits: [read], logs: done, today: day });
    const coach = (s: typeof before) => phoneTexts({ state: s, areas: [reading], bountyName: null }).find((t) => t.contact.id === 'coach')!;
    expect(coach(before).id).not.toBe(coach(after).id);
    expect(coach(after).id).toBe(`coach:${day}:swept`);
  });
});

describe('the bounty goes to the job left longest', () => {
  // A Wednesday, after the rule starts.
  const day = '2027-01-13';
  const madeOn = (h: { createdAt: number }) => todayISO(new Date(h.createdAt));
  const back = (n: number) => {
    const d = new Date(`${day}T00:00:00`);
    d.setDate(d.getDate() - n);
    return todayISO(d);
  };
  // Made the day before the fortnight of history below begins.
  const habits = ['ov1', 'ov2', 'ov3', 'ov4'].map((id) =>
    makeHabit({ id, areaId: 'a-body', createdAt: at(back(15), '08:00'), startDate: back(15) }),
  );
  const tick = (habitId: string, date: string, hhmm = '09:00', on = date) =>
    makeLog({ habitId, areaId: 'a-body', date, loggedAt: at(on, hhmm) });
  // Everything done every day for the last fortnight, except `left`, last
  // done `ago` days back.
  const history = (left: string, ago: number) => {
    const logs = [];
    for (let n = 1; n <= 14; n++) {
      for (const h of habits) if (h.id !== left || n >= ago) logs.push(tick(h.id, back(n)));
    }
    return logs;
  };
  const marks = (logs: ReturnType<typeof tick>[]) => logs.map((l) => ({ habitId: l.habitId, date: l.date, loggedAt: l.loggedAt }));

  it('starts tomorrow, so no bounty already paid moves', () => {
    expect(OVERDUE_BOUNTY_FROM > '2026-12-08').toBe(true);
    const before = '2026-12-08';
    const olds = ['cu1', 'cu2', 'cu3', 'cu4'].map((id) => makeHabit({ id, areaId: 'a-body' }));
    for (const left of olds) {
      const logs = olds.filter((h) => h !== left).map((h) => tick(h.id, '2026-12-07'));
      expect(computePlay({ areas: [area], habits: olds, logs, today: before }).today.bountyId).toBe(pickBountyId(olds, before));
    }
  });

  it('picks the job with the most missed days, whatever the hash says', () => {
    for (const h of habits) {
      const s = computePlay({ areas: [area], habits, logs: history(h.id, 5), today: day });
      expect(s.today.bountyId).toBe(h.id);
    }
  });

  it('moves around as before when everything is on time', () => {
    const s = computePlay({ areas: [area], habits, logs: history('none', 0), today: day });
    expect(s.today.bountyId).toBe(pickBountyId(habits, day));
  });

  it('measures by how often a job is due, not the calendar', () => {
    const weekdays = makeHabit({ id: 'wd', cadence: { kind: 'weekdays' } });
    const monday = '2027-01-11';
    expect(bountyOverdue(weekdays, monday, '2027-01-08', '2026-01-01').missed).toBe(0);
    expect(bountyOverdue(makeHabit({ id: 'dl' }), monday, '2027-01-08', '2026-01-01').missed).toBe(2);
    // A fresh habit was not missed on the day it was made.
    expect(bountyOverdue(makeHabit({ id: 'nw' }), day, null, back(1)).missed).toBe(0);
  });

  it('agrees with a full history when it only sees the lookback window', () => {
    const h = makeHabit({ id: 'old' });
    const long = bountyOverdue(h, day, back(120), '2026-01-01');
    expect(bountyOverdue(h, day, null, '2026-01-01')).toEqual(long);
    expect(long.missed).toBe(90);
  });

  it('holds a bounty steady when an earlier day is filled in after the first tick', () => {
    const logs = [...history('ov3', 6), tick('ov1', day, '09:00')];
    expect(computePlay({ areas: [area], habits, logs, today: day }).today.bountyId).toBe('ov3');
    // ov3 filled in for yesterday, written after today's first tick.
    const filled = [...logs, tick('ov3', back(1), '10:00', day)];
    const s = computePlay({ areas: [area], habits, logs: filled, today: day });
    expect(s.today.bountyId).toBe('ov3');
    // The worker, given the same ticks, lands on the same job.
    expect(bountyForDay(habits, day, madeOn, marks(filled))).toBe('ov3');
    // With no tick yet today, the filled-in day counts straight away.
    const early = [...history('ov3', 6), tick('ov3', back(1), '08:00', day)];
    expect(computePlay({ areas: [area], habits, logs: early, today: day }).today.bountyId).not.toBe('ov3');
    expect(bountyForDay(habits, day, madeOn, marks(early))).toBe(
      computePlay({ areas: [area], habits, logs: early, today: day }).today.bountyId,
    );
  });

  it('tells the bounty moment how long the job had been left', () => {
    const logs = history('ov2', 9);
    const r = rewardForTick({ areas: [area], habits, logs, today: day }, habits[1], at(day, '09:00'));
    expect(r.bounty).toBe(true);
    expect(r.bountyLeftDays).toBe(9);
    const onTime = rewardForTick({ areas: [area], habits, logs: history('none', 0), today: day }, habits[0], at(day, '09:00'));
    expect(onTime.bountyLeftDays).toBe(0);
  });

  it('counts a bounty on a job left a week or more as a cold case', () => {
    const left = [...history('ov2', 9), tick('ov2', day, '09:00')];
    const s = computePlay({ areas: [area], habits, logs: left, today: day });
    expect(s.totals.coldCases).toBe(1);
    expect(s.trophies).toContain('cold-case');
    const recent = [...history('ov2', 3), tick('ov2', day, '09:00')];
    expect(computePlay({ areas: [area], habits, logs: recent, today: day }).totals.coldCases).toBe(0);
  });
});
