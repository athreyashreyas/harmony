import { describe, expect, it } from 'vitest';
import {
  clockMarks,
  clockShape,
  cueOf,
  dayEntries,
  historyStart,
  minutesApart,
  pairsThatGoTogether,
  quietFor,
  reminderToOffer,
  returnsIn,
  ROOT_WORDS,
  rootStage,
  scopeOf,
  stacks,
  timeInWords,
} from '../../apps/web/src/lib/insights/depth';
import { addDaysISO } from '../../apps/web/src/lib/time/dates';
import { makeArea, makeHabit, makeLog } from '../fixtures';

const TODAY = '2026-06-15';
const at = (date: string, h: number, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const body = makeArea({ id: 'body', order: 0, color: '#aa0000' });
const mind = makeArea({ id: 'mind', order: 1, color: '#0000aa' });
const run = makeHabit({ id: 'run', areaId: 'body', name: 'Run' });
const read = makeHabit({ id: 'read', areaId: 'mind', name: 'Read' });
const scroll = makeHabit({ id: 'scroll', areaId: 'mind', polarity: 'ease' });
const log = (habitId: string, areaId: string, date: string, h = 8, m = 0) => makeLog({ habitId, areaId, date, loggedAt: at(date, h, m) });

describe('scopeOf', () => {
  it('leaves out tugs, archived habits and repeats, and honours the focus', () => {
    const logs = [log('run', 'body', TODAY), log('run', 'body', TODAY, 9), log('read', 'mind', TODAY), log('scroll', 'mind', TODAY)];
    expect(scopeOf({ habits: [run, read, scroll], logs }).logs).toHaveLength(2);
    expect(scopeOf({ habits: [run, read, scroll], logs }, 'mind').logs.map((l) => l.habitId)).toEqual(['read']);
    expect(scopeOf({ habits: [{ ...run, archivedAt: 1 }], logs }).logs).toHaveLength(0);
  });
});

describe('stacks', () => {
  const logs = [log('run', 'body', '2026-06-01'), log('read', 'mind', '2026-06-01'), log('run', 'body', TODAY), log('run', 'body', '2026-05-20')];
  const scope = scopeOf({ habits: [run, read], logs });

  it('gives every day a stack, in area order', () => {
    const d = stacks(scope, [mind, body], 'day', '2026-05-17', TODAY);
    expect(d).toHaveLength(30);
    expect(d.find((s) => s.start === '2026-06-01')!.parts.map((p) => p.areaId)).toEqual(['body', 'mind']);
    expect(d[29]).toMatchObject({ start: TODAY, total: 1, offset: 29 });
  });

  it('keeps the same total however far out you zoom, and covers every day once', () => {
    for (const grain of ['day', 'week', 'month'] as const) {
      const s = stacks(scope, [body, mind], grain, '2026-05-17', TODAY);
      expect(s.reduce((n, x) => n + x.total, 0)).toBe(4);
      expect(s.reduce((n, x) => n + x.days, 0)).toBe(30);
      s.forEach((x, i) => { if (i) expect(x.offset).toBe(s[i - 1].offset + s[i - 1].days); });
    }
  });

  it('starts at the first log, but never less than a month back', () => {
    expect(historyStart(scope.logs, TODAY)).toBe('2026-05-17');
    expect(historyStart([log('run', 'body', '2025-01-01')], TODAY)).toBe('2025-01-01');
    expect(historyStart([], TODAY)).toBe('2026-05-17');
  });
});

describe('dayEntries', () => {
  it('lists the day in order and only trusts a time tapped that day', () => {
    const late = makeLog({ habitId: 'run', areaId: 'body', date: '2026-06-10', loggedAt: at('2026-06-12', 9), note: '  ' });
    const e = dayEntries(scopeOf({ habits: [run, read], logs: [late, log('read', 'mind', '2026-06-10', 21)] }), [body, mind], '2026-06-10');
    expect(e.map((x) => [x.habit.id, x.time == null, x.note])).toEqual([['read', false, null], ['run', true, null]]);
  });
});

describe('the clock', () => {
  it('measures the short way round midnight', () => {
    expect(minutesApart(23 * 60 + 30, 30)).toBe(60);
    expect(minutesApart(600, 660)).toBe(60);
  });

  it('peaks where the marks are, even across midnight', () => {
    const marks = [23 * 60 + 40, 23 * 60 + 50, 10, 20].map((minute) => ({ minute, habitId: 'x', areaId: 'a' }));
    const shape = clockShape(marks);
    expect(shape.indexOf(1)).toBe(0);
    expect(shape[24]).toBeLessThan(0.01);
    expect(clockShape([])).toHaveLength(48);
  });

  it('ignores logs filled in later', () => {
    const l = makeLog({ date: '2026-06-01', loggedAt: at('2026-06-03', 9) });
    expect(clockMarks([l], '2026-01-01')).toEqual([]);
  });

  it('finds a steady cue, and says when there is none', () => {
    const steady = [415, 420, 425, 430, 440, 900].map((minute) => ({ minute }));
    expect(cueOf(steady)).toMatchObject({ steady: true });
    expect(minutesApart(cueOf(steady)!.minute, 425)).toBeLessThanOrEqual(10);
    expect(cueOf([0, 240, 480, 720, 960, 1200].map((minute) => ({ minute })))!.steady).toBe(false);
    expect(cueOf(steady.slice(0, 3))).toBeNull();
  });

  it('offers a reminder only when it would add something', () => {
    const cue = { minute: 423, share: 0.9, steady: true };
    expect(reminderToOffer(run, cue)).toBe('07:05');
    expect(reminderToOffer({ ...run, reminderTime: '07:30' }, cue)).toBeNull();
    expect(reminderToOffer({ ...run, reminderTime: '19:00' }, cue)).toBe('07:05');
    expect(reminderToOffer(run, { ...cue, steady: false })).toBeNull();
    expect(reminderToOffer(run, { ...cue, minute: 1439 })).toBe('00:00');
  });

  it('reads times aloud', () => {
    expect([0, 720, 425, 1290].map(timeInWords)).toEqual(['midnight', 'noon', '7:05am', '9:30pm']);
  });
});

describe('returnsIn', () => {
  it('sees a quiet spell by the return that ended it', () => {
    const r = returnsIn(['2026-06-01', '2026-06-02', '2026-06-06', '2026-06-08', '2026-06-15'], TODAY);
    expect(r.returns).toEqual([
      { from: '2026-06-02', to: '2026-06-06', quiet: 3 },
      { from: '2026-06-08', to: '2026-06-15', quiet: 6 },
    ]);
    expect(r.quietNow).toBeNull();
  });

  it('does not count a single missed day, or an unfinished gap', () => {
    expect(returnsIn(['2026-06-01', '2026-06-03'], '2026-06-10')).toEqual({ returns: [], quietNow: 7 });
    expect(returnsIn([], TODAY)).toEqual({ returns: [], quietNow: null });
  });

  it('allows for the rhythm a habit is meant to have', () => {
    expect(quietFor(makeHabit())).toBe(2);
    expect(quietFor(makeHabit({ cadence: { kind: 'every-n-weeks', n: 1 } }))).toBe(10);
    // Friday to Monday is no gap at all for a weekday habit.
    expect(quietFor(makeHabit({ cadence: { kind: 'weekdays' } }))).toBeGreaterThan(2);
  });
});

describe('rootStage', () => {
  it('only moves forward as the count grows', () => {
    const order = Object.keys(ROOT_WORDS);
    let last = 0;
    for (let n = 0; n < 120; n++) {
      const i = order.indexOf(rootStage(n));
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
    }
    expect(rootStage(66)).toBe('rooted');
  });
});

describe('pairsThatGoTogether', () => {
  const day = (i: number) => addDaysISO(TODAY, -i);

  it('finds a pair that keeps company, and which comes first', () => {
    const logs = Array.from({ length: 40 }, (_, i) => i).filter((i) => i % 2 === 0)
      .flatMap((i) => [log('run', 'body', day(i), 7), log('read', 'mind', day(i), 8)]);
    const [p] = pairsThatGoTogether(scopeOf({ habits: [read, run], logs }), TODAY);
    expect(p).toMatchObject({ together: 20, of: 20, ordered: true });
    expect([p.first.id, p.then.id]).toEqual(['run', 'read']);
  });

  it('says nothing about two habits that simply both happen every day', () => {
    const logs = Array.from({ length: 40 }, (_, i) => i).flatMap((i) => [log('run', 'body', day(i), 7), log('read', 'mind', day(i), 8)]);
    expect(pairsThatGoTogether(scopeOf({ habits: [run, read], logs }), TODAY)).toEqual([]);
  });

  it('says nothing about habits that avoid each other', () => {
    const logs = Array.from({ length: 40 }, (_, i) => (i % 2 ? log('run', 'body', day(i)) : log('read', 'mind', day(i))));
    expect(pairsThatGoTogether(scopeOf({ habits: [run, read], logs }), TODAY)).toEqual([]);
  });
});
