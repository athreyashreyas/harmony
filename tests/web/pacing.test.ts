import { describe, expect, it } from 'vitest';
import type { Log } from '@harmony/shared';
import { computePlay } from '../../apps/web/src/lib/play/engine';
import { heistRedrawn, heistThresholds } from '../../apps/web/src/lib/play/heist';
import { nextUp } from '../../apps/web/src/lib/play/next';
import { addDaysISO } from '../../apps/web/src/lib/time/dates';
import { makeArea, makeHabit, makeLog } from '../fixtures';
import { live, pacing, PERSONAS } from '../sim/players';

// How Open World is paced, held to a promise: something good is always near,
// the screen gives people back to their day within seconds, and nobody who
// comes back finds a week already lost. The players are the ones in tests/sim.

const area = makeArea({ id: 'a', name: 'Body', importance: 'matters' });
const at = (date: string, time = '12:00') => new Date(`${date}T${time}:00`).getTime();

describe('pacing', () => {
  it.each(PERSONAS.map((p) => [p.id, p] as const))('is kind to: %s', (_, p) => {
    const m = pacing(live(p, 90));
    expect(m.lively).toBeGreaterThan(0.45);
    expect(m.dryest).toBeLessThanOrEqual(10);
    expect(m.near).toBeGreaterThan(0.6);
    // Three jobs a week can carry a bigger show each than five a day can.
    expect(m.wait50).toBeLessThan(5);
    expect(m.showDay).toBeLessThan(9);
    expect(m.waitMax).toBeLessThan(12);
    expect(m.backBig === 1 || m.back === 0).toBe(true);
  });
});

describe('time passing', () => {
  it('never takes XP back, whatever the days did', () => {
    const habits = ['x', 'y'].map((id) => makeHabit({ id, areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01' }));
    const logs: Log[] = [];
    const add = (id: string, date: string) => logs.push(makeLog({ id: `${id}${date}`, habitId: id, areaId: 'a', date, loggedAt: at(date) }));
    let xp = 0;
    for (let i = 0; i < 70; i++) {
      const date = addDaysISO('2026-01-04', i);
      // Two good weeks, then on and off in every shape a week can take.
      if (i < 14 || (i * 7) % 11 < 3) add('x', date);
      if (i < 14 || (i * 5) % 13 < 3) add('y', date);
      const now = computePlay({ areas: [area], habits, logs, today: date }).xp;
      expect(now, date).toBeGreaterThanOrEqual(xp);
      xp = now;
    }
  });
});

describe('a heist redrawn for a return', () => {
  it('keeps what was reached and closes up what is ahead', () => {
    const plan = heistThresholds(13);
    expect(heistRedrawn(plan, 5, 8)).toEqual([4, 6, 7, 8]);
    expect(heistRedrawn(plan, 0, 4)).toEqual([1, 2, 3, 4]);
    expect(heistRedrawn(plan, 13, 5)).toEqual(plan);
    for (let done = 0; done <= 13; done++) {
      for (let goal = 1; goal <= 15; goal++) {
        const next = heistRedrawn(plan, done, goal);
        next.forEach((t, i) => {
          expect(t).toBeLessThanOrEqual(plan[i]);
          if (plan[i] <= done) expect(t).toBe(plan[i]);
          else expect(t).toBeGreaterThan(done);
        });
      }
    }
  });

  it('asks less of someone who has been doing less, and never moves mid-week', () => {
    const habits = ['x', 'y', 'z'].map((id) => makeHabit({ id, areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01' }));
    // About five jobs a week for four weeks, out of twenty one planned.
    const logs = Array.from({ length: 28 }, (_, i) => addDaysISO('2026-01-04', i))
      .filter((_, i) => i % 7 < 5)
      .map((date) => makeLog({ id: date, habitId: 'x', areaId: 'a', date, loggedAt: at(date) }));
    const goal = (today: string, more: Log[] = []) => computePlay({ areas: [area], habits, logs: [...logs, ...more], today }).heist?.goal;
    expect(goal('2026-02-01')).toBe(5);
    // Filling in an older week today does not move it.
    expect(goal('2026-02-01', [makeLog({ id: 'late', habitId: 'y', areaId: 'a', date: '2026-01-27', loggedAt: at('2026-02-01') })])).toBe(5);
  });
});

describe('days off that were never on', () => {
  it('does not call a Monday after an empty weekend a comeback', () => {
    const habit = makeHabit({ id: 'x', areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01', cadence: { kind: 'specific-days', days: [1, 5] } as never });
    const logs = [makeLog({ habitId: 'x', areaId: 'a', date: '2026-01-02', loggedAt: at('2026-01-02') })];
    expect(computePlay({ areas: [area], habits: [habit], logs, today: '2026-01-05' }).today.away).toBe(0);
    expect(computePlay({ areas: [area], habits: [{ ...habit, cadence: { kind: 'daily' } }], logs, today: '2026-01-05' }).today.away).toBe(3);
  });
});

describe('what the past can and cannot change', () => {
  const daily = ['x', 'y', 'z'].map((id) => makeHabit({ id, areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01' }));
  const log = (id: string, date: string, time = '12:00', on = date) =>
    makeLog({ id: `${id}${date}`, habitId: id, areaId: 'a', date, loggedAt: at(on, time) });
  const span = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDaysISO(from, i));
  const xp = (logs: Log[], today: string) => computePlay({ areas: [area], habits: daily, logs, today }).xp;

  it('pays an old day filled in for itself, and does not rewrite the heists', () => {
    const logs = span('2026-02-01', 9).flatMap((d) => [log('x', d), log('y', d)]);
    const more = [...logs, log('x', '2026-01-20', '12:00', '2026-02-10')];
    expect(xp(more, '2026-02-10') - xp(logs, '2026-02-10')).toBeLessThan(80);
  });

  it('keeps the week’s plan after a return, whichever tick is taken back', () => {
    const week = span('2026-02-01', 7).flatMap((d) => ['x', 'y', 'z'].map((id) => log(id, d)));
    const back = [
      log('x', '2026-02-08'), log('y', '2026-02-08'),
      log('x', '2026-02-13', '08:00'), log('x', '2026-02-11', '09:00', '2026-02-13'),
      log('y', '2026-02-13'), log('z', '2026-02-13'),
      log('x', '2026-02-14'), log('y', '2026-02-14'),
    ];
    const all = [...week, ...back];
    const without = all.filter((l) => l.id !== 'x2026-02-13');
    const a = computePlay({ areas: [area], habits: daily, logs: all, today: '2026-02-14' });
    const b = computePlay({ areas: [area], habits: daily, logs: without, today: '2026-02-14' });
    expect(b.heist!.goal).toBe(a.heist!.goal);
    expect(b.totals.heists).toBe(a.totals.heists);
    const heistXp = (st: typeof a) => [...st.awards.values()].flatMap((w) => w.lines).filter((l) => l.kind === 'heist').reduce((n, l) => n + l.xp, 0);
    expect(heistXp(b)).toBe(heistXp(a));
  });

  it('does not call it time away when the week had all it asked for', () => {
    const twice = makeHabit({ id: 'x', areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01', cadence: { kind: 'times-per-week', times: 2 } });
    const away = (logs: Log[], today: string) => computePlay({ areas: [area], habits: [twice], logs, today }).today.away;
    const met = [log('x', '2026-02-02'), log('x', '2026-02-03')];
    expect(away(met, '2026-02-11')).toBe(0);
    // A whole week went by with none.
    expect(away(met, '2026-02-16')).toBe(13);
  });

  it('says before the first tick what the first tick pays', () => {
    const logs = span('2026-02-01', 5).map((d) => log('x', d));
    const before = computePlay({ areas: [area], habits: daily, logs, today: '2026-02-10' });
    const after = computePlay({ areas: [area], habits: daily, logs: [...logs, log('y', '2026-02-10')], today: '2026-02-10' });
    expect(before.today.restedLeft).toBe(3);
    expect(after.today.restedLeft).toBe(2);
    expect(after.today.away).toBe(before.today.away);
    // Yesterday filled in first: they were never away.
    const filled = computePlay({ areas: [area], habits: daily, logs: [...logs, log('x', '2026-02-09', '08:00', '2026-02-10')], today: '2026-02-10' });
    expect(filled.today.restedLeft).toBe(0);
  });
});

describe('no prize for saving ticks up', () => {
  it('pays five jobs held for the evening barely more than five done through the day', () => {
    const habits = Array.from({ length: 5 }, (_, i) => makeHabit({ id: `h${i}`, areaId: 'a', createdAt: at('2027-01-01'), startDate: '2027-01-01' }));
    for (let d = 0; d < 7; d++) {
      const date = addDaysISO('2027-01-10', d);
      const day = (times: string[]) => {
        const s = computePlay({ areas: [area], habits, logs: habits.map((h, i) => makeLog({ id: h.id, habitId: h.id, areaId: 'a', date, loggedAt: at(date, times[i]) })), today: date });
        return [...s.awards.values()].flatMap((a) => a.lines).filter((l) => l.kind === 'combo' || l.kind === 'event').reduce((n, l) => n + l.xp, 0);
      };
      expect(day(['20:00', '20:01', '20:02', '20:03', '20:04'])).toBeLessThanOrEqual(day(['08:00', '11:00', '14:00', '17:00', '20:00']) + 30);
    }
  });
});

describe('what is next', () => {
  const habits = ['x', 'y'].map((id) => makeHabit({ id, areaId: 'a', createdAt: at('2026-01-01'), startDate: '2026-01-01' }));
  it('names something close that today can reach, and rests when the board is clear', () => {
    const state = computePlay({ areas: [area], habits, logs: [], today: '2026-01-05' });
    const next = nextUp(state, habits, new Set());
    expect(next).not.toBeNull();
    expect(next!.jobs).toBeLessThanOrEqual(2);
    expect(nextUp(state, [], new Set())).toBeNull();
  });
});
