import type { Area } from '@harmony/shared';
import BottomSheet from '../../components/BottomSheet/BottomSheet';
import { dayEntries, type Scope } from '../../lib/insights/depth';
import { addDaysISO, formatDateMedium, weekdayOf } from '../../lib/time/dates';
import { WEEKDAY_NAMES } from '../../lib/insights/analytics';

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

// One day, as it was: what was tended, when, and anything written about it.
// Habits that rested are not listed. This is a record, not a report card.
export default function DaySheet({
  date,
  today,
  from,
  scope,
  areas,
  onChange,
  onOpenHabit,
}: {
  date: string | null;
  today: string;
  from: string;
  scope: Scope;
  areas: Area[];
  onChange: (date: string | null) => void;
  onOpenHabit: (id: string) => void;
}) {
  const entries = date ? dayEntries(scope, areas, date) : [];
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  return (
    <BottomSheet open={date != null} onClose={() => onChange(null)} title={date ? (date === today ? 'Today' : formatDateMedium(date)) : undefined}>
      {date && (
        <div className="pb-5">
          {entries.length === 0 ? (
            <p className="rounded-card bg-parchment-raised/60 px-4 py-6 text-center text-sm leading-relaxed text-ink-muted">
              {date === today ? 'Nothing yet, and the day is still open.' : `A resting ${WEEKDAY_NAMES[weekdayOf(date)]}. They belong here too.`}
            </p>
          ) : (
            <ol className="relative space-y-1">
              {entries.map((e) => (
                <li key={e.habit.id}>
                  <button type="button" onClick={() => onOpenHabit(e.habit.id)} className="flex w-full items-start gap-3 rounded-card px-2 py-2.5 text-left transition-colors active:bg-parchment-raised">
                    <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink-strong">{e.habit.name}</span>
                      <span className="block text-xs text-ink-faint">{areaName.get(e.habit.areaId)}</span>
                      {e.note && <span className="mt-1.5 block font-serif text-[15px] leading-relaxed text-ink-body">“{e.note}”</span>}
                    </span>
                    <span className="mt-0.5 shrink-0 text-xs text-ink-muted">{e.time == null ? 'added later' : clock(e.time)}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-4 flex gap-2">
            <Move disabled={date <= from} onClick={() => onChange(addDaysISO(date, -1))}>Day before</Move>
            <Move disabled={date >= today} onClick={() => onChange(addDaysISO(date, 1))}>Day after</Move>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

function Move({ children, disabled, onClick }: { children: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex-1 rounded-full bg-parchment-raised py-2.5 text-sm font-medium text-ink-body transition-transform active:scale-[0.98] disabled:opacity-35">
      {children}
    </button>
  );
}
