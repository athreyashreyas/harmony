import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Area, Habit } from '@harmony/shared';
import type { CardPlay } from '../../components/HabitCard/HabitCard';
import { celebrateTick, celebrateTug, celebrateUndo, littleWin } from '../../lib/play/celebrate';
import { rewardForTick, rewardForTug, xpLostByUntick } from '../../lib/play/reward';
import { XP } from '../../lib/play/rules';
import { markTourSeen, tourSeen, usePlay, usePlayInput, usePlayState } from '../../lib/play/usePlay';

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
  const [playerOpen, setPlayerOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const habitName = useCallback((id: string) => habits.find((h) => h.id === id)?.name, [habits]);

  const bountyId = state?.today.bountyId ?? null;
  const restedNow = (state?.today.restedLeft ?? 0) > 0;

  /** The instant reward for a tap, worked out from the state before the log is
   *  written so it says exactly what this tap earned. Call it right before
   *  toggling. */
  function celebrate(habit: Habit, rect: DOMRect | null): void {
    const wasDone = doneIds.has(habit.id);
    if (play && input && state) {
      const opts = { sound };
      if (wasDone) {
        celebrateUndo(habit.polarity === 'ease' ? 0 : xpLostByUntick(input, habit.id, today, state), rect, opts);
      } else if (habit.polarity === 'ease') {
        celebrateTug(rewardForTug(input, habit), rect, opts);
      } else {
        celebrateTick(rewardForTick(input, habit, Date.now(), state), rect, opts);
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

  // The cards the tour points at: the first open job that is not the bounty,
  // and the bounty itself while it is still up for grabs.
  const tourJobId = play ? (ordered.find((h) => h.id !== bountyId && !doneIds.has(h.id))?.id ?? null) : null;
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
    bountyName: bountyId ? (habitName(bountyId) ?? null) : null,
    habitName,
    celebrate,
    cardPlay,
    tourTarget,
    player: { open: playerOpen, show: () => setPlayerOpen(true), hide: () => setPlayerOpen(false) },
    tour: { open: tourOpen, finish: finishTour, replay: replayTour },
  };
}
