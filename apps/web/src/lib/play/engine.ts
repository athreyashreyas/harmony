// The Open World engine. One pure function reads the whole log history and
// says where the player stands: XP, level, rank, a stat per area, heat, today's
// board, lifetime totals and trophies.
//
// Deriving everything from logs, rather than storing a score, is what makes the
// game honest and cheap:
//   - every device computes the same numbers from the same synced logs;
//   - untapping a habit simply removes what it earned, with no ledger to fix;
//   - nothing new is stored or synced, so there is no schema to migrate;
//   - a past day fixed in the Log counts, exactly like the Bloom garden.
//
// Bonuses that reward being present (combos, rested, loot, city events, early
// and late) only apply to "live" logs, ones made on the day they are for.
// Filling in last Tuesday from the Log still earns base XP, stats and heist
// progress, but not a combo for having tapped five old days quickly.

import type { Area, Habit, Log, Ritual } from '@harmony/shared';
import {
  BOUNTY_LOOKBACK_DAYS,
  bountyOverdue,
  canCarryBounty,
  daysBetween,
  isHabitDueOn,
  pickBountyId,
  safeCadence,
  stableHash,
  todayISO,
  type Overdue,
} from '@harmony/shared';
import { addDaysISO, startOfWeekISO } from '../time/dates';
import { catchesTimedEvent, cityEventOn, lootChanceOn, type CityEvent, type CityEventKind } from './events';
import { heistFor as heistPlanFor, heistName, heistPayAt, heistStage, type Heist } from './heist';
import {
  COLD_CASE_DAYS,
  COMBO_WINDOW_MS,
  HEAT_MAX,
  HEAT_WINDOW_DAYS,
  LOOT_CHANCE,
  LOOT_TABLE,
  RESTED_GAP_DAYS,
  RESTED_JOBS,
  XP,
  levelFromXp,
  rankFor,
  statLevel,
  type Rank,
} from './rules';
import { statNamesFor } from './statNames';
import { earnedTrophies, type TrophyContext, type TrophyId } from './trophies';

export type AwardKind = 'base' | 'bounty' | 'combo' | 'rested' | 'loot' | 'event' | 'heist';

export interface AwardLine {
  kind: AwardKind;
  xp: number;
  /** For a combo: how many jobs long the chain is at this log. */
  chain?: number;
  /** For a city event: which one this job caught. */
  event?: CityEventKind;
  /** For the weekly heist: the highest stage this job reached. */
  stage?: number;
}

/** What one log earned, kept so a tick can show its own breakdown. */
export interface LogAward {
  logId: string;
  habitId: string;
  areaId: string;
  date: string;
  live: boolean;
  lines: AwardLine[];
  xp: number;
  statGain: number;
}

export interface StatLine {
  areaId: string;
  areaName: string;
  color: string;
  /** The playful stat name, or the area's own name. */
  name: string;
  points: number;
  level: number;
  into: number;
  need: number;
}

export interface PlayTotals {
  jobs: number;
  bounties: number;
  /** Bounties claimed on a job left a week or more. */
  coldCases: number;
  loot: number;
  lootXp: number;
  sweeps: number;
  bestCombo: number;
  rituals: number;
  daysActive: number;
  early: number;
  late: number;
  comebacks: number;
  fullMapDays: number;
  /** Weekly heists pulled off, every stage reached. */
  heists: number;
  /** Jobs that caught a city event. */
  events: number;
  /** Longest run of days without a tug; null when there are no tugs at all. */
  longestLowStretch: number | null;
}

export interface TodayBoard {
  date: string;
  /** Today's required jobs, by habit id. */
  jobIds: string[];
  doneIds: string[];
  bountyId: string | null;
  bountyDone: boolean;
  /** How long today's bounty had been left when the day began, or null. */
  bountyLeft: Overdue | null;
  /** Rested jobs still to come today (0 when not rested). */
  restedLeft: number;
  swept: boolean;
  /** The chain the last live log of today closed on, and when. */
  combo: { chain: number; lastAt: number } | null;
  /** Today's twist in the city. */
  event: CityEvent;
}

export interface PlayState {
  xp: number;
  level: number;
  /** XP into the current level, and what the level needs in all. */
  into: number;
  need: number;
  rank: Rank;
  nextRank: Rank | null;
  stats: StatLine[];
  /** Heat stars, 0 to HEAT_MAX. */
  heat: number;
  today: TodayBoard;
  /** This week's heist, or null when the week planned too little for one. */
  heist: Heist | null;
  totals: PlayTotals;
  trophies: TrophyId[];
  /** What the trophies were judged on, so a locked card can show progress. */
  trophyContext: TrophyContext;
  awards: Map<string, LogAward>;
}

export interface PlayInput {
  /** Active areas, in their order. */
  areas: Area[];
  /** Active habits. Today's board is built from these. */
  habits: Habit[];
  /** Every habit ever, archived included, for reading the past. Defaults to
   *  `habits`, which is fine for everything except long-archived history. */
  history?: Habit[];
  logs: Log[];
  rituals?: Ritual[];
  /** Today's date; defaults to the device's. */
  today?: string;
  /** Seeds the per-player rolls (the city's events, the heist's name), so two
   *  people in one house get different days. The user id, in the app. */
  seed?: string;
  /** Stat names the person chose, by area id; anything else is suggested. */
  statNames?: Record<string, string>;
}

/** The later of two ISO dates, either of which may be missing. */
function laterOf(a: string | null, b: string): string {
  return a == null || b > a ? b : a;
}

/** The local calendar day a timestamp falls on, matching how logs are dated. */
function localDay(ms: number): string {
  return todayISO(new Date(ms));
}

export function computePlay(input: PlayInput): PlayState {
  const today = input.today ?? todayISO();
  const seed = input.seed ?? '';
  const history = mergeHabits(input.history ?? input.habits, input.habits);
  const habitById = new Map(history.map((h) => [h.id, h]));
  const areaById = new Map(input.areas.map((a) => [a.id, a]));

  // One log per habit per day, earliest kept, in date then time order. Logs for
  // a habit that no longer exists at all still count as plain tend logs.
  const sorted = [...input.logs].sort((a, b) =>
    a.date === b.date ? a.loggedAt - b.loggedAt : a.date < b.date ? -1 : 1,
  );
  const seen = new Set<string>();
  const tendByDate = new Map<string, Log[]>();
  const tugLogs: Log[] = [];
  // Each habit's tend logs in date order, for how long a job has been left.
  const ticksByHabit = new Map<string, Log[]>();
  // For flexible habits: which days of each week already had a log.
  const flexWeeks = new Map<string, string[]>();
  for (const log of sorted) {
    const key = `${log.habitId}|${log.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const habit = habitById.get(log.habitId);
    if (habit?.polarity === 'ease') {
      tugLogs.push(log);
      continue;
    }
    const day = tendByDate.get(log.date);
    if (day) day.push(log);
    else tendByDate.set(log.date, [log]);
    const ticks = ticksByHabit.get(log.habitId);
    if (ticks) ticks.push(log);
    else ticksByHabit.set(log.habitId, [log]);
    const wk = `${log.habitId}|${startOfWeekISO(log.date)}`;
    const list = flexWeeks.get(wk);
    if (list) list.push(log.date);
    else flexWeeks.set(wk, [log.date]);
  }

  // Each habit's archive day, worked out once. With years of history the
  // scheduler is asked about every habit on every active day, so the cheap
  // string checks below turn most of those away before it is called at all.
  const archiveDay = new Map<string, string>();
  for (const h of history) if (h.archivedAt != null) archiveDay.set(h.id, localDay(h.archivedAt));
  // And the day each habit was made, for the same reason.
  const madeDay = new Map<string, string>();
  for (const h of history) madeDay.set(h.id, localDay(h.createdAt));

  /** The habit as it stood on `date`, or null when it could not have been due:
   *  not started, ended, archived by then, or a tug. */
  function liveOn(raw: Habit, date: string): Habit | null {
    if (raw.polarity === 'ease' || date < raw.startDate) return null;
    if (raw.endDate != null && date > raw.endDate) return null;
    if (raw.archivedAt == null) return raw;
    return (archiveDay.get(raw.id) ?? '') > date ? { ...raw, archivedAt: null } : null;
  }

  /** The jobs a day asked for. A "times a week" habit stops being a job once
   *  that week's quota was met on earlier days. */
  function jobsOn(date: string, pool: Habit[]): string[] {
    const ids: string[] = [];
    for (const raw of pool) {
      const h = liveOn(raw, date);
      if (!h || !isHabitDueOn(h, date)) continue;
      const cadence = safeCadence(h.cadence);
      if (cadence.kind === 'times-per-week') {
        const earlier = (flexWeeks.get(`${h.id}|${startOfWeekISO(date)}`) ?? []).filter((d) => d < date).length;
        if (earlier >= Math.max(1, cadence.times ?? 1)) continue;
      }
      ids.push(h.id);
    }
    return ids;
  }

  /** The last day a habit was done before `date`, as known when the day's
   *  first tick was written (`firstAt`, null before any), so filling in an
   *  earlier day afterwards never moves a bounty already claimed. Ticks older
   *  than the lookback count as never, which bountyOverdue treats the same. */
  function lastDoneOn(habitId: string, date: string, firstAt: number | null): string | null {
    const ticks = ticksByHabit.get(habitId);
    if (!ticks) return null;
    let lo = 0;
    let hi = ticks.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ticks[mid].date < date) lo = mid + 1;
      else hi = mid;
    }
    const floor = addDaysISO(date, -BOUNTY_LOOKBACK_DAYS - 1);
    for (let i = lo - 1; i >= 0 && ticks[i].date >= floor; i--) {
      if (firstAt == null || ticks[i].loggedAt < firstAt) return ticks[i].date;
    }
    return null;
  }

  /** The day's bounty, and how long it had been left. Habits made before the
   *  day are drawn from, so a habit added later in the day can never take a
   *  bounty that was already paid. Only on a day when every habit is new
   *  (someone's first day) are the new ones drawn from, and then only those
   *  made by the day's first tick, which fixes the draw before anything can be
   *  claimed. `firstAt` is null while the day has no tick yet. */
  function bountyOn(date: string, pool: Habit[], firstAt: number | null): { id: string | null; overdue: Overdue | null } {
    const settled: Habit[] = [];
    const fresh: Habit[] = [];
    for (const raw of pool) {
      const h = liveOn(raw, date);
      if (!h || !canCarryBounty(h, date)) continue;
      if ((madeDay.get(h.id) ?? '') < date) settled.push(h);
      else if (firstAt == null || h.createdAt <= firstAt) fresh.push(h);
    }
    const weighed = new Map<string, Overdue>();
    const overdue = (h: Habit) => {
      const o = bountyOverdue(h, date, lastDoneOn(h.id, date, firstAt), madeDay.get(h.id) ?? h.startDate);
      weighed.set(h.id, o);
      return o;
    };
    const id = pickBountyId(settled.length > 0 ? settled : fresh, date, overdue);
    return { id, overdue: id ? (weighed.get(id) ?? null) : null };
  }

  // Each week's heist plan, worked out once per week that has a log. The plan
  // counts habits made before the week began, as they stood when it began: a
  // habit archived or ended partway through still counts for the whole week,
  // so archiving one never moves the goal and takes back a stage already paid
  // (see heist.ts).
  const heistPlans = new Map<string, { goal: number; thresholds: number[] }>();
  function heistWeek(week: string): { goal: number; thresholds: number[] } {
    const known = heistPlans.get(week);
    if (known) return known;
    const days = Array.from({ length: 7 }, (_, i) => addDaysISO(week, i));
    const lastDay = days[6];
    let planned = 0;
    for (const raw of history) {
      if (raw.polarity === 'ease' || raw.startDate > lastDay) continue;
      if ((madeDay.get(raw.id) ?? '') >= week) continue;
      if (raw.endDate != null && raw.endDate < week) continue;
      if (raw.archivedAt != null && (archiveDay.get(raw.id) ?? '') < week) continue;
      const asItStood = raw.archivedAt == null && raw.endDate == null ? raw : { ...raw, archivedAt: null, endDate: null };
      const due = dueInWeek(asItStood, days);
      if (due === 0) continue;
      const cadence = safeCadence(raw.cadence);
      planned += cadence.kind === 'times-per-week' ? Math.min(due, Math.max(1, cadence.times ?? 1)) : due;
    }
    const plan = heistPlanFor(planned);
    heistPlans.set(week, plan);
    return plan;
  }
  const heistDone = new Map<string, number>();

  // The areas a Full Map day has to touch: active ones with a tend habit.
  const mapAreaIds = input.areas
    .filter((a) => input.habits.some((h) => h.areaId === a.id && h.polarity !== 'ease'))
    .map((a) => a.id);

  // A ritual's tend steps. Which of them count is decided per day below, so a
  // step archived later still counted back then, and an archived step no
  // longer holds the ritual hostage (Home's ritual card skips it too).
  const rituals = (input.rituals ?? [])
    .map((r) => r.habitIds.map((id) => habitById.get(id)).filter((h): h is Habit => h != null && h.polarity !== 'ease'))
    .filter((steps) => steps.length >= 2);

  // Every tend log in the order it was written, for judging what was known at
  // the moment a day began (see the rested bonus below).
  const written = [...tendByDate.values()].flat().sort((a, b) => a.loggedAt - b.loggedAt);
  let writtenAt = 0;
  let knownLast: string | null = null;
  const knownLater: string[] = [];

  const totals: PlayTotals = {
    jobs: 0,
    bounties: 0,
    coldCases: 0,
    loot: 0,
    lootXp: 0,
    sweeps: 0,
    bestCombo: 0,
    rituals: 0,
    daysActive: 0,
    early: 0,
    late: 0,
    comebacks: 0,
    fullMapDays: 0,
    heists: 0,
    events: 0,
    longestLowStretch: null,
  };
  const awards = new Map<string, LogAward>();
  const statPoints = new Map<string, number>();
  let xp = 0;
  let lastActiveBeforeToday: string | null = null;
  let restedToday: boolean | null = null;
  let todayCombo: TodayBoard['combo'] = null;
  let todayLive = 0;
  let todaySwept = false;

  for (const [date, dayLogs] of tendByDate) {
    // Rested is judged on what was on record when the day's first live tick
    // landed, not on what was filled in afterwards. Otherwise backfilling one
    // of the quiet days from the Log would take back a comeback (and its XP)
    // already paid, and a day filled in later could claim one it never had.
    const firstLive = dayLogs.find((l) => localDay(l.loggedAt) === date)?.loggedAt ?? null;
    let rested = false;
    if (firstLive != null) {
      while (writtenAt < written.length && written[writtenAt].loggedAt < firstLive) {
        const d = written[writtenAt++].date;
        if (d < date) knownLast = laterOf(knownLast, d);
        else knownLater.push(d);
      }
      // Anything written early for a later day counts once that day is past.
      for (let i = knownLater.length - 1; i >= 0; i--) {
        if (knownLater[i] < date) {
          knownLast = laterOf(knownLast, knownLater[i]);
          knownLater.splice(i, 1);
        }
      }
      rested = knownLast != null && daysBetween(knownLast, date) >= RESTED_GAP_DAYS;
      if (rested) totals.comebacks++;
    }
    if (date === today) restedToday = rested;
    const bounty = bountyOn(date, history, dayLogs[0]?.loggedAt ?? null);
    const bountyId = bounty.id;
    const event = cityEventOn(date, seed);
    const lootChance = lootChanceOn(event.kind, LOOT_CHANCE);
    const week = startOfWeekISO(date);
    const plan = heistWeek(week);
    let chain = 0;
    let lastLiveAt: number | null = null;
    let restedUsed = 0;
    let liveSoFar = 0;
    const doneHabits = new Set<string>();
    const doneAreas = new Set<string>();

    for (const log of dayLogs) {
      const habit = habitById.get(log.habitId);
      const areaId = habit?.areaId ?? log.areaId;
      const live = localDay(log.loggedAt) === date;
      const lines: AwardLine[] = [{ kind: 'base', xp: XP.base }];
      // What matters most counts double towards its stat.
      let statGain = areaById.get(areaId)?.importance === 'core' ? 2 : 1;

      if (log.habitId === bountyId) {
        lines.push({ kind: 'bounty', xp: XP.bounty });
        statGain += 1;
        totals.bounties++;
        const left = bounty.overdue;
        if (left && left.missed > 0 && left.days >= COLD_CASE_DAYS) totals.coldCases++;
      }

      if (live) {
        chain = lastLiveAt != null && log.loggedAt - lastLiveAt <= COMBO_WINDOW_MS ? chain + 1 : 1;
        lastLiveAt = log.loggedAt;
        if (chain >= 2) lines.push({ kind: 'combo', xp: Math.min(XP.comboCap, XP.comboStep * (chain - 1)), chain });
        totals.bestCombo = Math.max(totals.bestCombo, chain);

        if (rested && restedUsed < RESTED_JOBS) {
          lines.push({ kind: 'rested', xp: XP.rested });
          restedUsed++;
        }

        if (stableHash(`loot:${log.habitId}:${date}`) % 100 < lootChance) {
          const value = LOOT_TABLE[stableHash(`loot-value:${log.habitId}:${date}`) % LOOT_TABLE.length];
          lines.push({ kind: 'loot', xp: value });
          totals.loot++;
          totals.lootXp += value;
        }

        const hour = new Date(log.loggedAt).getHours();
        if (event.kind === 'payday' && liveSoFar === 0) {
          lines.push({ kind: 'event', xp: XP.payday, event: 'payday' });
          totals.events++;
        } else if (catchesTimedEvent(event.kind, hour)) {
          lines.push({ kind: 'event', xp: XP.event, event: event.kind });
          totals.events++;
        }
        liveSoFar++;

        if (hour < 8) totals.early++;
        else if (hour >= 22) totals.late++;
        if (date === today) todayLive++;
      }

      // Every job counts towards the week's heist, filled in later or not.
      if (plan.goal > 0) {
        const n = (heistDone.get(week) ?? 0) + 1;
        heistDone.set(week, n);
        const pay = heistPayAt(n, plan.thresholds);
        if (pay.xp > 0) {
          lines.push({ kind: 'heist', xp: pay.xp, stage: pay.stage });
          if (pay.stage === plan.thresholds.length) totals.heists++;
        }
      }

      const earned = lines.reduce((sum, l) => sum + l.xp, 0);
      xp += earned;
      totals.jobs++;
      statPoints.set(areaId, (statPoints.get(areaId) ?? 0) + statGain);
      awards.set(log.id, { logId: log.id, habitId: log.habitId, areaId, date, live, lines, xp: earned, statGain });
      doneHabits.add(log.habitId);
      doneAreas.add(areaId);
    }

    // The board as it stood at the day's last tick: a habit made after that
    // was not on it yet, so adding one later never takes back a clean sweep.
    const lastAt = dayLogs[dayLogs.length - 1]?.loggedAt ?? 0;
    const jobs = jobsOn(date, history).filter((id) => (habitById.get(id)?.createdAt ?? 0) <= lastAt);
    if (jobs.length > 0 && jobs.every((id) => doneHabits.has(id))) {
      totals.sweeps++;
      xp += XP.sweep;
      if (date === today) todaySwept = true;
    }
    for (const steps of rituals) {
      const live = steps.filter((h) => h.archivedAt == null || (archiveDay.get(h.id) ?? '') > date);
      if (live.length >= 2 && live.every((h) => doneHabits.has(h.id))) {
        totals.rituals++;
        xp += XP.ritual;
      }
    }
    if (mapAreaIds.length >= 3 && mapAreaIds.every((id) => doneAreas.has(id))) totals.fullMapDays++;

    totals.daysActive++;
    if (date === today && lastLiveAt != null) todayCombo = { chain, lastAt: lastLiveAt };
    if (date < today) lastActiveBeforeToday = date;
  }

  // Today's board, from the habits that are active now.
  const jobIds = jobsOn(today, input.habits);
  const todayLogs = tendByDate.get(today) ?? [];
  const todayDone = new Set(todayLogs.map((l) => l.habitId));
  const todayBounty = bountyOn(today, input.habits, todayLogs[0]?.loggedAt ?? null);
  const bountyId = todayBounty.id;
  // Before today's first live tick, everything on record is what is known.
  const restedNow =
    restedToday ??
    (lastActiveBeforeToday != null && daysBetween(lastActiveBeforeToday, today) >= RESTED_GAP_DAYS);

  // Heat: each tug in the window, weighted, fading linearly over the window.
  let heatRaw = 0;
  for (const log of tugLogs) {
    const age = daysBetween(log.date, today);
    if (age < 0 || age >= HEAT_WINDOW_DAYS) continue;
    heatRaw += (habitById.get(log.habitId)?.tugWeight ?? 1) * (1 - age / HEAT_WINDOW_DAYS);
  }
  const heat = Math.min(HEAT_MAX, Math.max(0, Math.ceil(heatRaw - 1e-9)));

  totals.longestLowStretch = longestTugFreeRun(history, tugLogs, today);

  const names = statNamesFor(input.areas, input.statNames);
  const stats: StatLine[] = [...input.areas]
    .sort((a, b) => a.order - b.order)
    .map((a) => {
      const points = statPoints.get(a.id) ?? 0;
      const lvl = statLevel(points);
      return {
        areaId: a.id,
        areaName: a.name,
        color: a.color,
        name: names.get(a.id) ?? a.name,
        points,
        level: lvl.level,
        into: lvl.into,
        need: lvl.need,
      };
    });

  const { level, into, need } = levelFromXp(xp);
  const { rank, next } = rankFor(level);

  const trophyContext: TrophyContext = {
    jobs: totals.jobs,
    sweeps: totals.sweeps,
    bestCombo: totals.bestCombo,
    bounties: totals.bounties,
    coldCases: totals.coldCases,
    events: totals.events,
    loot: totals.loot,
    early: totals.early,
    late: totals.late,
    comebacks: totals.comebacks,
    rituals: totals.rituals,
    fullMapDays: totals.fullMapDays,
    heists: totals.heists,
    level,
    // Only areas with a habit to tend can grow; one holding only tugs would
    // otherwise sit at level 1 and keep Well Rounded out of reach for good.
    statLevels: stats.filter((s) => mapAreaIds.includes(s.areaId)).map((s) => s.level),
    longestLowStretch: totals.longestLowStretch,
  };
  const trophies = earnedTrophies(trophyContext);

  const thisWeek = startOfWeekISO(today);
  const thisPlan = heistWeek(thisWeek);
  const heistNow = heistDone.get(thisWeek) ?? 0;
  const heist: Heist | null =
    thisPlan.goal > 0
      ? {
          week: thisWeek,
          endsOn: addDaysISO(thisWeek, 6),
          name: heistName(thisWeek, seed),
          goal: thisPlan.goal,
          done: heistNow,
          stage: heistStage(heistNow, thisPlan.thresholds),
          thresholds: thisPlan.thresholds,
        }
      : null;

  return {
    xp,
    level,
    into,
    need,
    rank,
    nextRank: next,
    stats,
    heat,
    today: {
      date: today,
      jobIds,
      doneIds: jobIds.filter((id) => todayDone.has(id)),
      bountyId,
      bountyDone: bountyId != null && todayDone.has(bountyId),
      bountyLeft: todayBounty.overdue,
      restedLeft: restedNow ? Math.max(0, RESTED_JOBS - todayLive) : 0,
      swept: todaySwept,
      combo: todayCombo,
      event: cityEventOn(today, seed),
    },
    heist,
    totals,
    trophies,
    trophyContext,
    awards,
  };
}

/** How many of a week's seven days (Sunday first, so `days[i]` falls on
 *  weekday i) a habit is due on. The weekday-shaped cadences are counted from
 *  the index alone: with years of history this runs for every habit in every
 *  week, and the scheduler parses two dates per call. Interval cadences, which
 *  depend on the start date, still ask the scheduler. Agrees with isHabitDueOn
 *  for a habit that is neither archived nor ended. */
export function dueInWeek(habit: Habit, days: string[]): number {
  const cadence = safeCadence(habit.cadence);
  let due = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i] < habit.startDate) continue;
    switch (cadence.kind) {
      case 'daily':
      case 'times-per-week':
        due++;
        break;
      case 'weekdays':
        if (i >= 1 && i <= 5) due++;
        break;
      case 'weekends':
        if (i === 0 || i === 6) due++;
        break;
      case 'specific-days':
        if ((cadence.days ?? []).includes(i)) due++;
        break;
      default:
        if (isHabitDueOn(habit, days[i])) due++;
    }
  }
  return due;
}

/** The active list wins over the history copy of the same habit, since it is
 *  the fresher read; anything only in history (archived) is kept. */
function mergeHabits(history: Habit[], active: Habit[]): Habit[] {
  if (history === active) return active;
  const byId = new Map(history.map((h) => [h.id, h]));
  for (const h of active) byId.set(h.id, h);
  return [...byId.values()];
}

/** The longest stretch of days with no tug logged, from the day the first tug
 *  habit was made up to today. Null when someone has no tugs. */
function longestTugFreeRun(history: Habit[], tugLogs: Log[], today: string): number | null {
  const tugHabits = history.filter((h) => h.polarity === 'ease');
  if (tugHabits.length === 0) return null;
  const start = tugHabits.map((h) => localDay(h.createdAt)).reduce((a, b) => (a < b ? a : b));
  const dates = [...new Set(tugLogs.map((l) => l.date))].filter((d) => d >= start && d <= today).sort();
  if (dates.length === 0) return Math.max(0, daysBetween(start, today) + 1);
  let best = Math.max(0, daysBetween(start, dates[0]));
  for (let i = 1; i < dates.length; i++) best = Math.max(best, daysBetween(dates[i - 1], dates[i]) - 1);
  return Math.max(best, daysBetween(dates[dates.length - 1], today));
}

/** The combo still alive at `now`, if the last job landed inside the window. */
export function liveCombo(state: PlayState, now: number): { chain: number; endsAt: number } | null {
  const c = state.today.combo;
  if (!c || c.chain < 1) return null;
  const endsAt = c.lastAt + COMBO_WINDOW_MS;
  return now < endsAt ? { chain: c.chain, endsAt } : null;
}
