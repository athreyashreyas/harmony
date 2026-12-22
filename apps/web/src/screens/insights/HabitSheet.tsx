import { useMemo } from 'react';
import type { Area, Habit } from '@harmony/shared';
import BottomSheet from '../../components/BottomSheet/BottomSheet';
import Bars from '../../components/charts/Bars';
import DayClock from '../../components/charts/DayClock';
import RootLine from '../../components/charts/RootLine';
import { WEEKDAY_LABELS } from '../../lib/insights/analytics';
import {
  byWeekday, clockMarks, cueOf, pairsThatGoTogether, quietFor, reminderToOffer, returnsIn, ROOT_WORDS,
  ROOTED_AT, rootStage, sameDay, times, timeInWords, type Scope,
} from '../../lib/insights/depth';
import { formatDateMedium } from '../../lib/time/dates';

const eyebrow = 'text-[10px] font-medium uppercase tracking-[0.1em] text-ink-faint';

// Everything worth knowing about one habit: how settled it is, when it happens,
// what it keeps company with, and how often you have found your way back to it.
export default function HabitSheet({
  habit,
  scope,
  areas,
  today,
  onClose,
  onOpen,
  onRemind,
}: {
  habit: Habit | null;
  scope: Scope; // the whole of life, so companions can come from any area
  areas: Area[];
  today: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onRemind: (habit: Habit, time: string) => void;
}) {
  const read = useMemo(() => {
    if (!habit) return null;
    const logs = scope.logs.filter((l) => l.habitId === habit.id);
    // The clock leans on recent months, since a routine can move house.
    const marks = clockMarks(logs.slice(-90), '0000-01-01');
    const cue = cueOf(marks);
    const pair = pairsThatGoTogether(scope, today, 50).find((p) => p.first.id === habit.id || p.then.id === habit.id) ?? null;
    return {
      logs,
      marks,
      cue,
      pair,
      offer: reminderToOffer(habit, cue),
      weekday: byWeekday(logs, '0000-01-01'),
      back: returnsIn(logs.map((l) => l.date), today, quietFor(habit)).returns.length,
      later: logs.filter((l) => !sameDay(l)).length,
      note: [...logs].reverse().find((l) => l.note?.trim()) ?? null,
    };
  }, [habit, scope, today]);
  const color = habit ? habit.color ?? areas.find((a) => a.id === habit.areaId)?.color ?? '#5a636f' : '#5a636f';
  const n = read?.logs.length ?? 0;
  const other = read?.pair && habit ? (read.pair.first.id === habit.id ? read.pair.then : read.pair.first) : null;

  return (
    <BottomSheet open={habit != null} onClose={onClose} label={habit?.name}>
      {habit && read && (
        <div className="pb-5">
          <h2 className="font-serif text-2xl leading-tight text-ink-strong">{habit.name}</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {n === 0 ? ROOT_WORDS.new : `${ROOT_WORDS[rootStage(n)]}. Tended ${times(n)} so far.`}
          </p>

          <div className="mt-4 rounded-card bg-parchment-raised/60 p-4">
            <RootLine times={n} color={color} />
            <p className="mt-3 text-xs leading-relaxed text-ink-muted">
              {n >= ROOTED_AT
                ? 'Past the point where, for most people, a thing starts to happen by itself.'
                : 'A dot for every time. In one well known study a new habit took 66 days on average to feel automatic, and anywhere from 18 to 254. A missed day made no real difference.'}
            </p>
          </div>

          {read.marks.length >= 3 && (
            <section className="mt-6">
              <p className={eyebrow}>When it happens</p>
              <div className="mt-3">
                <DayClock
                  marks={read.marks}
                  colorOf={() => color}
                  nameOf={() => habit.name}
                  rest={read.cue ? { figure: timeInWords(Math.round(read.cue.minute / 15) * 15), caption: read.cue.steady ? 'most often' : 'now and then' } : { figure: String(read.marks.length), caption: 'times' }}
                  size={260}
                />
              </div>
              {read.cue && (
                <p className="mt-1 text-sm leading-relaxed text-ink-body">
                  {read.cue.steady
                    ? 'It has a steady place in your day, and that is what helps a habit look after itself.'
                    : 'It moves around the day. If you ever want it to come more easily, giving it one regular moment is the thing most likely to help.'}
                </p>
              )}
              {read.offer && (
                <button type="button" onClick={() => onRemind(habit, read.offer!)} className="mt-3 w-full rounded-full bg-accent-wash py-3 text-sm font-medium text-accent-emphasis transition-transform active:scale-[0.98]">
                  Remind me at {timeInWords(Number(read.offer.slice(0, 2)) * 60 + Number(read.offer.slice(3)))}
                </button>
              )}
            </section>
          )}

          {n >= 5 && (
            <section className="mt-6">
              <p className={eyebrow}>On which days</p>
              <div className="mt-4">
                <Bars data={read.weekday.map((v, i) => ({ label: WEEKDAY_LABELS[i], value: v }))} color={color} height={64} />
              </div>
            </section>
          )}

          {(other || read.back > 0) && (
            <section className="mt-6 space-y-2 text-sm leading-relaxed text-ink-body">
              {other && <p>It keeps good company with {other.name}. They often land on the same day.</p>}
              {read.back > 0 && <p>You have gone quiet on it and come back {times(read.back)}.</p>}
            </section>
          )}

          {read.note && (
            <section className="mt-6">
              <p className={eyebrow}>Last thing you wrote</p>
              <p className="mt-2 font-serif text-lg leading-relaxed text-ink-strong">“{read.note.note!.trim()}”</p>
              <p className="mt-1 text-xs text-ink-faint">{formatDateMedium(read.note.date)}</p>
            </section>
          )}

          <button type="button" onClick={() => onOpen(habit.id)} className="mt-6 w-full rounded-full bg-accent-base py-3 text-sm font-medium text-on-accent transition-transform active:scale-[0.98]">
            Open this habit
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
