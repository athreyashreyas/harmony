import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Area, Habit } from '@harmony/shared';
import type { CardPlay } from '../../components/HabitCard/HabitCard';
import type { TourExample } from '../../components/play/PlayTour';
import { celebrateTick, celebrateTug, celebrateUndo, littleWin } from '../../lib/play/celebrate';
import { nextUp } from '../../lib/play/next';
import { markRead, phoneTexts, readIds } from '../../lib/play/phone';
import { rewardForTick, rewardForTug, xpLostByUntick } from '../../lib/play/reward';
import { XP } from '../../lib/play/rules';
import { wornPaint, wornTitle } from '../../lib/play/unlocks';
import { markTourSeen, tourSeen, useLooks, usePlay, usePlayInput, usePlayState } from '../../lib/play/usePlay';

/** The stat the guide and tour steer around: it is the most obvious game name,
 *  so the walkthrough shows off a different one whenever it can. */
const TOUR_AVOIDS = 'Buffness';


// Everything Home needs from Open World, in one place, so the screen itself
// only asks "is the game on, and what does this card show". On a calm theme
// this hands back nulls and no-ops, apart from Little wins.

interface Args {
  /** Whether Open World is chosen (usePlayMode), read once by Home. */
  play: boolean;
  userId: string | undefined;
  loaded: boolean;
  areas: Area[];
  habits: Habit[];
  doneIds: Set<string>;
  today: string;
  /** The list as Home shows it, so the tour points at the first card down. */
  ordered: Habit[];
  /** Called before a replayed tour starts, to put Home back on Today. */
  onBeforeTour: () => void;
}

export function useHomePlay({ play, userId, loaded, areas, habits, doneIds, today, ordered, onBeforeTour }: Args) {
  const input = usePlayInput(play);
  const state = usePlayState(input);
  const sound = usePlay((s) => s.sound);
  const littleWins = usePlay((s) => s.littleWins);
  const { paint: paintId, title: titleId } = useLooks(userId);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  // What was unread when the phone opened, so those texts can show as new
  // while it is open even though opening it marks them read.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [read, setRead] = useState<Set<string>>(() => (userId ? readIds(userId) : new Set()));
  useEffect(() => {
    setRead(userId ? readIds(userId) : new Set());
  }, [userId]);

  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const habitName = useCallback((id: string) => habits.find((h) => h.id === id)?.name, [habits]);

  const bountyId = state?.today.bountyId ?? null;
  const restedNow = (state?.today.restedLeft ?? 0) > 0;
  const bountyName = bountyId ? (habitName(bountyId) ?? null) : null;

  const texts = useMemo(
    () => (state ? phoneTexts({ state, areas, bountyName }) : []),
    [state, areas, bountyName],
  );
  const unread = texts.filter((t) => !t.quiet && !read.has(t.id)).length;
  function openPhone() {
    setFresh(new Set(texts.filter((t) => !t.quiet && !read.has(t.id)).map((t) => t.id)));
    if (userId) setRead(markRead(userId, texts.map((t) => t.id)));
    setPhoneOpen(true);
  }

  /** The instant reward for a tap, worked out from the state before the log is
   *  written so it says exactly what this tap earned. Call it right before
   *  toggling, with the same `at` the log is saved under. */
  function celebrate(habit: Habit, rect: DOMRect | null, at: number): void {
    const wasDone = doneIds.has(habit.id);
    if (play && input && state) {
      const opts = { sound };
      if (wasDone) {
        celebrateUndo(habit.polarity === 'ease' ? 0 : xpLostByUntick(input, habit.id, today, state), rect, opts);
      } else if (habit.polarity === 'ease') {
        celebrateTug(rewardForTug(input, habit), rect, opts);
      } else {
        celebrateTick(rewardForTick(input, habit, at, state), rect, opts);
      }
    } else if (!play && littleWins && !wasDone && habit.polarity !== 'ease') {
      const area = areaById.get(habit.areaId);
      if (area) littleWin(area.name, area.color, rect);
    }
  }

  /** What a card shows in Open World: its pay, and the bounty mark. */
  function cardPlay(habit: Habit): CardPlay | undefined {
    if (!play || !state) return undefined;
    const bounty = habit.id === bountyId;
    return { xp: XP.base + (bounty ? XP.bounty : 0) + (restedNow ? XP.rested : 0), bounty };
  }

  // The cards the tour points at: the first open job that is not the bounty
  // (one whose stat is not the most obvious name, when there is a choice), and
  // the bounty itself while it is still up for grabs.
  const statByArea = useMemo(() => new Map((state?.stats ?? []).map((s) => [s.areaId, s.name])), [state]);
  const allOpen = play ? ordered.filter((h) => !doneIds.has(h.id) && h.polarity !== 'ease') : [];
  // For the Drive: what is due today first, and the bounty before anything.
  const due = new Set(state?.today.jobIds ?? []);
  const rank = (h: Habit) => (h.id === bountyId ? 0 : due.has(h.id) ? 1 : 2);
  const driveJobs = [...allOpen].sort((a, b) => rank(a) - rank(b));
  const next = state
    ? (nextUp(state, driveJobs.filter((h) => due.has(h.id)), new Set(areas.filter((a) => a.importance === 'core').map((a) => a.id)))?.text ?? null)
    : null;
  const openJobs = play ? ordered.filter((h) => h.id !== bountyId && !doneIds.has(h.id) && h.polarity !== 'ease') : [];
  const tourJob = openJobs.find((h) => statByArea.get(h.areaId) !== TOUR_AVOIDS) ?? openJobs[0] ?? null;
  const tourJobId = tourJob?.id ?? null;
  const tourStat = tourJob ? statByArea.get(tourJob.areaId) : undefined;
  const tourExample: TourExample | null =
    tourJob && tourStat && tourStat !== TOUR_AVOIDS
      ? {
          stat: tourStat,
          gain: areaById.get(tourJob.areaId)?.importance === 'core' ? 2 : 1,
          xp: XP.base + (restedNow ? XP.rested : 0),
        }
      : null;
  function tourTarget(habit: Habit): string | undefined {
    if (habit.id === tourJobId) return 'job';
    if (habit.id === bountyId && !doneIds.has(habit.id)) return 'bounty';
    return undefined;
  }

  // The first time Open World opens on this device, once there is a board to
  // show, walk through it. Delayed a beat so the list has laid out.
  useEffect(() => {
    if (!play || !loaded || !userId || !state || habits.length === 0 || tourOpen) return;
    if (tourSeen(userId)) return;
    const t = window.setTimeout(() => setTourOpen(true), 700);
    return () => window.clearTimeout(t);
  }, [play, loaded, userId, state, habits.length, tourOpen]);

  function finishTour() {
    if (userId) markTourSeen(userId);
    setTourOpen(false);
  }
  function replayTour() {
    setPlayerOpen(false);
    setPhoneOpen(false);
    onBeforeTour();
    // Let the sheet slide away before the spotlight looks for its targets.
    window.setTimeout(() => setTourOpen(true), 380);
  }

  return {
    /** The game state, or null on a calm theme and while history loads. */
    state,
    /** Whether Home can draw its top half: always on a calm theme, and once
     *  the state is ready in Open World. */
    ready: !play || state != null,
    bountyName,
    next,
    habitName,
    celebrate,
    cardPlay,
    tourTarget,
    /** The paint job and title worn on the card, as far as they are unlocked. */
    paint: wornPaint(paintId, state?.level ?? 1),
    title: state ? wornTitle(titleId, state) : null,
    player: { open: playerOpen, show: () => setPlayerOpen(true), hide: () => setPlayerOpen(false) },
    phone: { open: phoneOpen, show: openPhone, hide: () => setPhoneOpen(false), texts, unread, fresh },
    city: { open: cityOpen, show: () => setCityOpen(true), hide: () => setCityOpen(false) },
    drive: { open: driveOpen, show: () => setDriveOpen(true), hide: () => setDriveOpen(false), jobs: driveJobs, bountyId },
    tour: { open: tourOpen, finish: finishTour, replay: replayTour, example: tourExample },
  };
}
