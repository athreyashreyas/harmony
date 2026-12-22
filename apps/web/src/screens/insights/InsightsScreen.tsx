import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Habit, Log, Ritual } from '@harmony/shared';
import ComposeHabitSheet, { type HabitDraft } from '../../components/ComposeHabitSheet/ComposeHabitSheet';
import TabScreen from '../../app/TabScreen';
import SegmentedControl from '../../components/SegmentedControl/SegmentedControl';
import Skeleton from '../../components/Skeleton/Skeleton';
import Bars from '../../components/charts/Bars';
import CalendarHeatmap from '../../components/charts/CalendarHeatmap';
import DivergingBars from '../../components/charts/DivergingBars';
import DayClock from '../../components/charts/DayClock';
import JourneyChart from '../../components/charts/JourneyChart';
import RadarChart from '../../components/charts/RadarChart';
import ReturnArcs from '../../components/charts/ReturnArcs';
import RootLine from '../../components/charts/RootLine';
import BottomSheet from '../../components/BottomSheet/BottomSheet';
import RitualSheet from '../../components/RitualSheet/RitualSheet';
import { useOpenHabit } from '../../app/openHabit';
import { hexToRgba } from '../../lib/color';
import { allLogsForUser, saveHabit } from '../../lib/db/queries';
import { createHabit } from '../../lib/domain';
import {
  computeInsights,
  RANGE_OPTIONS,
  WEEKDAY_LABELS,
  WEEKDAY_NAMES,
  type InsightsRange,
} from '../../lib/insights/analytics';
import {
  clockMarks, historyStart, pairsThatGoTogether, quietFor, returnsIn, ROOT_WORDS, rootStage, scopeOf, times,
  type ClockMark, type Pair,
} from '../../lib/insights/depth';
import { computeGarden } from '../../lib/insights/garden';
import { gentleObservations } from '../../lib/insights/observations';
import { composeReflection } from '../../lib/insights/reflection';
import { whatToDoNext, type Suggestion } from '../../lib/insights/suggestions';
import { startOfWeekISO, todayISO } from '../../lib/time/dates';
import { useSettings } from '../../store/useSettings';
import { useUserData } from '../../lib/useUserData';
import DaySheet from './DaySheet';
import Garden, { WeekDetail } from './Garden';
import HabitSheet from './HabitSheet';

type ViewKey = 'insights' | 'garden';
const VIEW_OPTIONS: { value: ViewKey; label: string }[] = [
  { value: 'insights', label: 'Insights' },
  { value: 'garden', label: 'Garden' },
];

const eyebrow = 'text-[10px] font-medium uppercase tracking-[0.1em] text-ink-faint';
const card = 'rounded-card bg-parchment-surface p-4 shadow-card';

const RANGE_WORD: Record<InsightsRange, string> = {
  week: 'this week',
  month: 'this month',
  year: 'this year',
  all: 'so far',
};
const MIN_FOR_CLOCK = 5;
const RANGE_NOUN: Record<InsightsRange, string> = { week: 'week', month: 'month', year: 'year', all: 'stretch' };

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <p className={eyebrow}>{title}</p>
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function InsightsScreen() {
  const goToHabit = useOpenHabit();
  const { profile, areas, habits, logs, loaded, reloadHabits } = useUserData();

  const [view, setView] = useState<ViewKey>('insights');
  const [range, setRange] = useState<InsightsRange>('week');
  const [focus, setFocus] = useState<string | null>(null);
  const [openHabit, setOpenHabit] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [ritual, setRitual] = useState<Ritual | null>(null);
  const settings = useSettings((s) => s.notifications);
  const loadSettings = useSettings((s) => s.load);
  const updateSettings = useSettings((s) => s.update);
  useEffect(() => {
    if (!settings) void loadSettings();
  }, [settings, loadSettings]);
  const [suggestSheetArea, setSuggestSheetArea] = useState<string | null>(null);

  // Insights and the garden read the full log history from Dexie (Year/All and
  // past-week blooms need all of it), not the 60-day UI window. It's a local
  // read, so no egress; reloaded whenever the recent-log store changes (a proxy
  // for "something was just logged"). Falls back to the window until it lands.
  const [allLogs, setAllLogs] = useState<Log[] | null>(null);
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void allLogsForUser(profile.id).then((l) => {
      if (active) setAllLogs(l);
    });
    return () => {
      active = false;
    };
  }, [profile, logs]);
  const fullLogs = allLogs ?? logs;

  const activeAreas = useMemo(() => areas.filter((a) => a.archivedAt == null), [areas]);
  // Self-heal if the focused area disappears.
  const focusId = focus && activeAreas.some((a) => a.id === focus) ? focus : null;
  const focusArea = activeAreas.find((a) => a.id === focusId) ?? null;

  const insights = useMemo(
    () => computeInsights({ areas, habits, logs: fullLogs }, range, { focusAreaId: focusId }),
    [areas, habits, fullLogs, range, focusId],
  );

  // The closer look: one day per habit per log, for all of life and in focus.
  const today = todayISO();
  const life = useMemo(() => scopeOf({ habits, logs: fullLogs }), [habits, fullLogs]);
  const scope = useMemo(() => (focusId ? scopeOf({ habits, logs: fullLogs }, focusId) : life), [life, focusId, habits, fullLogs]);
  const timesBy = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of life.logs) m.set(l.habitId, (m.get(l.habitId) ?? 0) + 1);
    return m;
  }, [life]);
  const marks = useMemo(() => clockMarks(scope.logs, insights.from), [scope, insights.from]);
  const looks = useMemo(() => {
    const area = new Map(areas.map((a) => [a.id, a.color]));
    const habit = new Map(habits.map((h) => [h.id, h]));
    return {
      name: (id: string) => habit.get(id)?.name ?? '',
      // In one area every light would be the same colour, so there each habit's own shows.
      color: (m: ClockMark) => (focusId && habit.get(m.habitId)?.color) || area.get(m.areaId) || '#5a636f',
    };
  }, [areas, habits, focusId]);
  // Read across all of life, three silent days is long enough to count as away.
  // In one area it depends on how often anything there is meant to happen.
  const quietDays = useMemo(() => (focusId ? Math.min(...scope.habits.map(quietFor), 31) : 3), [focusId, scope]);
  const dates = useMemo(() => scope.logs.map((l) => l.date), [scope]);
  const back = useMemo(() => returnsIn(dates, today, quietDays), [dates, today, quietDays]);
  const pairs = useMemo(() => pairsThatGoTogether(scope, today), [scope, today]);
  const week = useMemo(
    () => (openWeek ? computeGarden({ areas, habits, logs: fullLogs }).find((w) => w.start === openWeek) ?? null : null),
    [openWeek, areas, habits, fullLogs],
  );
  const rituals = settings?.rituals ?? [];
  const inRitual = (p: Pair) => rituals.some((r) => r.habitIds.includes(p.first.id) && r.habitIds.includes(p.then.id));

  const observations = useMemo(() => gentleObservations(areas, habits, fullLogs), [areas, habits, fullLogs]);
  const suggestions = useMemo(() => whatToDoNext(areas, habits, fullLogs), [areas, habits, fullLogs]);
  const reflection = useMemo(
    () => (profile ? composeReflection(insights, { firstName: profile.firstName, areaName: focusArea?.name ?? null }) : []),
    [insights, profile, focusArea],
  );

  const balanceAreas = insights.areas.filter((a) => a.expected > 0 || a.completed > 0 || a.tugCount > 0);
  const radarData = insights.areas
    .filter((a) => a.expected > 0)
    .map((a) => ({ label: a.area.name, value: a.ratio, color: a.area.color }));
  const heatColor = focusArea?.color ?? '#5b7a35';
  const anyTugs = insights.tugStats.some((t) => t.count > 0);

  const momentumCaption =
    range === 'all'
      ? null
      : insights.trendDelta > 0.08
        ? `A little more than the previous ${RANGE_NOUN[range]}.`
        : insights.trendDelta < -0.08
          ? `A gentler ${RANGE_NOUN[range]} than the last. Rest counts too.`
          : `Steady with the previous ${RANGE_NOUN[range]}.`;

  const rhythmCaption = insights.bestWeekday != null ? `Most often on ${WEEKDAY_NAMES[insights.bestWeekday]}s.` : null;

  function handleSuggestion(s: Suggestion) {
    if (s.kind === 'add-habit') setSuggestSheetArea(s.areaId);
    else goToHabit(s.habitId);
  }

  async function handleCreateHabit(draft: HabitDraft) {
    if (!profile) return;
    await saveHabit(createHabit(draft, { userId: profile.id, order: habits.length }));
    await reloadHabits(profile.id);
    setSuggestSheetArea(null);
  }

  function saveRitual(r: Ritual) {
    if (profile) void updateSettings(profile.id, { rituals: [...rituals, r] });
    setRitual(null);
  }

  async function remindAt(habit: Habit, time: string) {
    if (!profile) return;
    await saveHabit({ ...habit, reminderTime: time });
    await reloadHabits(profile.id);
  }

  function visit(habitId: string) {
    setOpenDay(null);
    setOpenHabit(null);
    goToHabit(habitId);
  }

  const summaryCards = [
    { value: insights.summary.tends, label: 'tended' },
    { value: insights.summary.daysShownUp, label: 'days shown up' },
    focusArea
      ? { value: insights.summary.activeHabits, label: 'habits active' }
      : { value: insights.summary.activeAreas, label: 'areas active' },
  ];

  return (
    <TabScreen className="pt-8 pb-28 md:pb-12">
      <h1 className="font-serif text-3xl text-ink-strong">Insights</h1>

      <div className="mt-4">
        <SegmentedControl value={view} options={VIEW_OPTIONS} onChange={setView} ariaLabel="Insights view" />
      </div>

      {view === 'garden' && <Garden areas={areas} habits={habits} logs={fullLogs} />}

      {view === 'insights' && (
        <>
          <div className="mt-4">
            <SegmentedControl value={range} options={RANGE_OPTIONS} onChange={setRange} ariaLabel="Time range" />
          </div>

      {/* Focus: the whole page, scoped to one part of life. */}
      {activeAreas.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          <FocusChip label="All of life" active={focusId == null} onClick={() => setFocus(null)} />
          {activeAreas.map((a) => (
            <FocusChip key={a.id} label={a.name} color={a.color} active={focusId === a.id} onClick={() => setFocus(a.id)} />
          ))}
        </div>
      )}

      {!loaded ? (
        <div className="mt-7 space-y-2.5">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-3 gap-2.5">
            {summaryCards.map((s) => (
              <div key={s.label} className={`${card} text-center`}>
                <p className="font-serif text-2xl text-ink-strong">{s.value}</p>
                <p className="mt-0.5 text-[11px] leading-tight text-ink-faint">{s.label}</p>
              </div>
            ))}
          </div>
          {insights.runs.current >= 2 && (
            <p className="mt-3 text-sm text-ink-muted">
              You're on a <span className="font-medium text-ink-body">{insights.runs.current}-day</span> run of showing up. Beautiful.
            </p>
          )}

          {life.logs.length > 0 && (
            <Section title="Your days" hint="A pebble for each thing you tended. Tap a stack, pinch to zoom, drag to go back.">
              <div className={card}>
                <JourneyChart scope={scope} areas={areas} range={range} today={today} onOpenDay={setOpenDay} onOpenWeek={(d) => setOpenWeek(startOfWeekISO(d))} />
                {momentumCaption && <p className="mt-3 text-center text-xs text-ink-faint">{momentumCaption}</p>}
              </div>
            </Section>
          )}

          {observations.length > 0 && !focusArea && (
            <Section title="Worth noticing">
              <div className="space-y-2">
                {observations.map((text, i) => (
                  <p key={i} className="text-sm leading-relaxed text-ink-body">{text}</p>
                ))}
              </div>
            </Section>
          )}

          {!insights.hasData ? (
            <p className="mt-6 text-sm text-ink-faint">
              Nothing to show for {RANGE_WORD[range]} yet. Log a habit or two and your patterns will bloom here.
            </p>
          ) : (
            <>
              <Section title="Every day" hint="Each day you showed up, warmer the more you did. Tap one to open it.">
                <div className={card}>
                  <CalendarHeatmap cells={insights.calendar} color={heatColor} onPick={setOpenDay} />
                  <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-ink-faint">
                    <span>less</span>
                    {[0.2, 0.45, 0.7, 1].map((a) => (
                      <span key={a} className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: hexToRgba(heatColor, a) }} />
                    ))}
                    <span>more</span>
                  </div>
                </div>
              </Section>

              <Section title="Your rhythm" hint={rhythmCaption ?? 'The days and times you show up most.'}>
                <div className={card}>
                  {marks.length >= MIN_FOR_CLOCK && (
                    <DayClock key={`${focusId}:${range}`} marks={marks} colorOf={looks.color} nameOf={looks.name} rest={{ figure: String(marks.length), caption: RANGE_WORD[range] }} />
                  )}
                  <div className={marks.length >= MIN_FOR_CLOCK ? 'mt-4 border-t border-parchment-raised pt-4' : ''}>
                    <Bars data={insights.weekday.map((v, i) => ({ label: WEEKDAY_LABELS[i], value: v }))} color="#3a7ca8" height={64} />
                  </div>
                </div>
              </Section>

              {!focusArea && radarData.length >= 3 && (
                <Section title="Balance across life" hint="The shape of where your attention has gone.">
                  <div className={card}>
                    <RadarChart data={radarData} />
                  </div>
                </Section>
              )}

              {!focusArea && balanceAreas.length > 0 && (
                <Section title="Your areas" hint="Tap one to see it on its own.">
                  <div className={`${card} space-y-3.5`}>
                    {balanceAreas.map(({ area, ratio, completed, tugCount }) => (
                      <button key={area.id} type="button" onClick={() => setFocus(area.id)} className="block w-full text-left">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: area.color }} />
                            <span className="truncate text-sm text-ink-body">{area.name}</span>
                          </span>
                          <span className="shrink-0 text-xs text-ink-faint">
                            {completed}
                            {tugCount > 0 && <span className="ml-1.5">· {tugCount} tug{tugCount === 1 ? '' : 's'}</span>}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-parchment-raised">
                          <div className="h-full rounded-full" style={{ width: `${ratio * 100}%`, backgroundColor: hexToRgba(area.color, 0.87) }} />
                        </div>
                      </button>
                    ))}
                  </div>
                </Section>
              )}

              {insights.habits.length > 0 && (
                <Section title={focusArea ? `Habits in ${focusArea.name}` : 'Taking root'} hint="Every time you do something it settles a little deeper, and a quiet week takes nothing away. Tap one to see more.">
                  <div className="space-y-2.5">
                    {insights.habits.map((h) => {
                      const n = timesBy.get(h.habit.id) ?? 0;
                      return (
                        <button key={h.habit.id} type="button" onClick={() => setOpenHabit(h.habit.id)} className={`${card} block w-full text-left transition-transform active:scale-[0.985]`}>
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 truncate text-sm text-ink-strong">{h.habit.name}</span>
                            <span className="shrink-0 text-xs text-ink-muted">{ROOT_WORDS[rootStage(n)]}</span>
                          </span>
                          <span className="mb-2.5 mt-0.5 block text-xs text-ink-faint">
                            {n === 0 ? 'Waiting quietly' : h.completed === 0 ? `${times(n)} so far, resting ${RANGE_WORD[range]}` : range === 'all' ? `${times(n)} so far` : `${times(h.completed)} ${RANGE_WORD[range]}, ${n} in all`}
                          </span>
                          <RootLine times={n} color={h.color} />
                        </button>
                      );
                    })}
                  </div>
                </Section>
              )}

              {back.returns.length > 0 && (
                <Section title="Coming back" hint={`You went quiet and returned ${times(back.returns.length)}. That is the part that keeps a habit alive.`}>
                  <div className={card}>
                    <ReturnArcs key={`${focusId}:${back.returns.length}`} dates={dates} returns={back.returns} today={today} color={focusArea?.color ?? 'var(--accent-base)'} />
                  </div>
                </Section>
              )}

              {pairs.length > 0 && (
                <Section title="Good company" hint="Habits that tend to land on the same day. Leaning one on another is among the surest ways to make both easier.">
                  <div className="space-y-2.5">
                    {pairs.map((p) => (
                      <div key={`${p.first.id}:${p.then.id}`} className={card}>
                        <div className="flex items-center gap-2" aria-hidden="true">
                          {[p.first, p.then].map((h, i) => (
                            <span key={h.id} className="contents">
                              {i > 0 && <span className="h-0.5 min-w-3 flex-1 rounded-full bg-parchment-edge" />}
                              <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-parchment-raised px-3 py-1.5 text-xs font-medium text-ink-body">
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: looks.color({ minute: 0, habitId: h.id, areaId: h.areaId }) }} />
                                <span className="truncate">{h.name}</span>
                              </span>
                            </span>
                          ))}
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-ink-body">
                          On {p.together} of the {p.of} days with {p.first.name}, {p.then.name} {p.ordered ? 'followed' : 'happened too'}.
                        </p>
                        {!inRitual(p) && (
                          <button
                            type="button"
                            onClick={() => setRitual({ id: crypto.randomUUID(), name: '', habitIds: [p.first.id, p.then.id] })}
                            className="mt-3 w-full rounded-full bg-accent-wash py-2.5 text-sm font-medium text-accent-emphasis transition-transform active:scale-[0.98]"
                          >
                            Make them a ritual
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {anyTugs && (
                <Section title="Lift and drag" hint="Your habits rise above the line; the tugs you're easing off pull below it.">
                  <div className={card}>
                    <DivergingBars data={insights.tugs} />
                    <div className="mt-3 space-y-1.5">
                      {insights.tugStats.filter((t) => t.count > 0).map((t) => (
                        <div key={t.habit.id} className="flex items-center justify-between text-xs">
                          <span className="text-ink-body">{t.habit.name}</span>
                          <span className="text-ink-faint">
                            {t.count}× {RANGE_WORD[range]}
                            {t.daysSince != null && ` · ${t.daysSince === 0 ? 'today' : `${t.daysSince}d ago`}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Section>
              )}
            </>
          )}

          {suggestions.length > 0 && !focusArea && (
            <Section title="A gentle next step">
              <div className="space-y-2.5">
                {suggestions.map((s, i) => (
                  <button key={i} type="button" onClick={() => handleSuggestion(s)} className="w-full rounded-card bg-accent-tint px-4 py-3 text-left text-sm text-accent-emphasis">
                    {s.text}
                  </button>
                ))}
              </div>
            </Section>
          )}

          {reflection.length > 0 && (
            <section className="mt-9 rounded-card bg-parchment-surface p-5 shadow-card">
              <p className={eyebrow}>In reflection</p>
              <div className="mt-3 space-y-3">
                {reflection.map((para, i) => (
                  <p key={i} className={i === 0 ? 'font-serif text-lg leading-relaxed text-ink-strong' : 'text-sm leading-relaxed text-ink-body'}>
                    {para}
                  </p>
                ))}
              </div>
            </section>
          )}
        </>
      )}
        </>
      )}

      <DaySheet date={openDay} today={today} from={historyStart(life.logs, today)} scope={life} areas={areas} onChange={setOpenDay} onOpenHabit={visit} />
      <BottomSheet open={week != null} onClose={() => setOpenWeek(null)} title={week?.label}>
        {week && <WeekDetail week={week} />}
      </BottomSheet>
      <HabitSheet habit={habits.find((h) => h.id === openHabit) ?? null} scope={life} areas={areas} today={today} onClose={() => setOpenHabit(null)} onOpen={visit} onRemind={(h, t) => void remindAt(h, t)} />
      <RitualSheet open={ritual != null} ritual={ritual} draft habits={habits.filter((h) => h.archivedAt == null && h.polarity !== 'ease')} areas={areas} onClose={() => setRitual(null)} onSave={saveRitual} />

      <ComposeHabitSheet
        open={suggestSheetArea != null}
        areas={areas}
        isEdit={false}
        initial={
          suggestSheetArea
            ? {
                areaId: suggestSheetArea,
                name: '',
                cadence: { kind: 'times-per-week', times: 3 },
                timeOfDay: 'anytime',
                reminderTime: null,
                startDate: todayISO(),
                endDate: null,
              }
            : null
        }
        onClose={() => setSuggestSheetArea(null)}
        onSave={handleCreateHabit}
      />
    </TabScreen>
  );
}

function FocusChip({ label, color, active, onClick }: { label: string; color?: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
      style={
        active
          ? color
            ? { backgroundColor: hexToRgba(color, 0.16), color }
            : { backgroundColor: 'var(--accent-tint)', color: 'var(--accent-base)' }
          : { backgroundColor: 'var(--parchment-raised)', color: 'var(--ink-muted)' }
      }
    >
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />}
      {label}
    </button>
  );
}
