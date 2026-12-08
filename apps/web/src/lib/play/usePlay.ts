import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { Habit, Log, Ritual } from '@harmony/shared';
import { isoDaysAgo } from '@harmony/shared';
import { allLogsForUser, habitsForUser } from '../db/queries';
import { todayISO } from '../time/dates';
import { isPlayChoice } from '../theme/themes';
import { useTheme } from '../theme/theme';
import { useUserData } from '../useUserData';
import { useSettings } from '../../store/useSettings';
import { computePlay, type PlayInput, type PlayState } from './engine';
import { mergeLogs } from './history';
import { cleanStatName } from './statNames';

// Open World's own state: a few per-device preferences, and the slice of
// history older than the app's live 60-day log window, which levels and
// lifetime stats need.
//
// The preferences live on this device rather than the synced settings row on
// purpose. Sound is a property of the device in your hand (the phone on silent
// in a meeting, the tablet at home), and keeping these off the row means the
// game needed no schema change at all. The theme, which is what turns the game
// on, does sync, so Open World itself follows you across devices. The style
// picks (paint job, title, stat names) are looks, not progress: what they
// unlock is worked out from the synced logs, so nothing earned is lost when a
// new device starts on the defaults. Looks are kept per account, so two people
// sharing a device each keep their own card.

const PREFS_KEY = 'harmony.play.prefs';
const TOUR_KEY = 'harmony.play.tour.';
/** Must match the window recentLogsForUser loads (lib/db/queries.ts). */
const LIVE_WINDOW_DAYS = 60;
/** How far the archive reaches into the live window. The live logs reload on
 *  every sync while the archive is read less often, so their edges drift
 *  apart day by day; the overlap keeps a day from falling between them. */
const ARCHIVE_OVERLAP_DAYS = 7;

/** The first day the live window holds, as of today (as recentLogsForUser
 *  reckons it). */
function liveWindowStart(): string {
  return isoDaysAgo(LIVE_WINDOW_DAYS);
}

interface PlayPrefs {
  /** Game sounds in Open World. On by default: it is a game. */
  sound: boolean;
  /** The gentle "+1 Area" note on the calm themes. Off unless asked for. */
  littleWins: boolean;
  /** Each account's player card looks, by user id. */
  looks: Record<string, Looks>;
  /** Stat names the person chose, by area id (area ids are already per account). */
  statNames: Record<string, string>;
}

export interface Looks {
  /** The paint job on the player card (unlocks.ts). Worn only once unlocked. */
  paint: string;
  /** The trophy whose title is worn on the player card, or null for none. */
  title: string | null;
}

const DEFAULT_LOOKS: Looks = { paint: 'stock', title: null };
const DEFAULT_PREFS: PlayPrefs = { sound: true, littleWins: false, looks: {}, statNames: {} };

function readLooks(raw: unknown): Record<string, Looks> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Looks> = {};
  for (const [user, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object') continue;
    const { paint, title } = v as Partial<Looks>;
    out[user] = {
      paint: typeof paint === 'string' ? paint : DEFAULT_LOOKS.paint,
      title: typeof title === 'string' ? title : null,
    };
  }
  return out;
}

function readNames(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' && v.trim()) out[k] = v;
  return out;
}

function readPrefs(): PlayPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PlayPrefs>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_PREFS.sound,
      littleWins: typeof parsed.littleWins === 'boolean' ? parsed.littleWins : DEFAULT_PREFS.littleWins,
      looks: readLooks(parsed.looks),
      statNames: readNames(parsed.statNames),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(p: PlayPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore: private mode or full storage; the choice still holds this session
  }
}

interface History {
  userId: string;
  /** Every habit, archived included. */
  habits: Habit[];
  /** Logs older than the live window. */
  archive: Log[];
}

interface PlayStore extends PlayPrefs {
  setSound: (on: boolean) => void;
  setLittleWins: (on: boolean) => void;
  setPaint: (userId: string, id: string) => void;
  setTitle: (userId: string, trophyId: string | null) => void;
  /** Name a stat; an empty name goes back to the suggested one. */
  setStatName: (areaId: string, name: string) => void;
  history: History | null;
  loadHistory: (userId: string) => Promise<void>;
}

let historyRequest = 0;

function prefsOf(s: PlayPrefs): PlayPrefs {
  return { sound: s.sound, littleWins: s.littleWins, looks: s.looks, statNames: s.statNames };
}

/** One account's card looks, the defaults until it picks any. */
export function useLooks(userId: string | null | undefined): Looks {
  const mine = usePlay((s) => (userId ? s.looks[userId] : undefined));
  return mine ?? DEFAULT_LOOKS;
}

export const usePlay = create<PlayStore>((set, get) => ({
  ...readPrefs(),
  setSound: (sound) => {
    set({ sound });
    writePrefs(prefsOf(get()));
  },
  setLittleWins: (littleWins) => {
    set({ littleWins });
    writePrefs(prefsOf(get()));
  },
  setPaint: (userId, paint) => {
    const looks = get().looks;
    set({ looks: { ...looks, [userId]: { ...(looks[userId] ?? DEFAULT_LOOKS), paint } } });
    writePrefs(prefsOf(get()));
  },
  setTitle: (userId, title) => {
    const looks = get().looks;
    set({ looks: { ...looks, [userId]: { ...(looks[userId] ?? DEFAULT_LOOKS), title } } });
    writePrefs(prefsOf(get()));
  },
  setStatName: (areaId, name) => {
    const next = { ...get().statNames };
    const clean = cleanStatName(name);
    if (clean) next[areaId] = clean;
    else delete next[areaId];
    set({ statNames: next });
    writePrefs(prefsOf(get()));
  },
  history: null,
  loadHistory: async (userId) => {
    // A later request supersedes an earlier one still in flight, so a quick
    // sign-out and sign-in can never land the previous account's history.
    const req = ++historyRequest;
    try {
      const [habits, logs] = await Promise.all([habitsForUser(userId), allLogsForUser(userId)]);
      if (req !== historyRequest) return;
      const cutoff = isoDaysAgo(LIVE_WINDOW_DAYS - ARCHIVE_OVERLAP_DAYS);
      set({ history: { userId, habits, archive: logs.filter((l) => l.date < cutoff) } });
    } catch {
      // The local database could not be read. Play on the live window alone
      // rather than holding the whole game back; the next reload tries again.
      if (req === historyRequest && get().history?.userId !== userId) {
        set({ history: { userId, habits: [], archive: [] } });
      }
    }
  },
}));

/** Whether Open World is on: judged on the chosen couple, so following the sun
 *  between its two halves stays in the game. */
export function usePlayMode(): boolean {
  return useTheme((s) => isPlayChoice(s.themeId));
}

// ── The one-time tour, per account per device ───────────────────────────────

export function tourSeen(userId: string): boolean {
  try {
    return localStorage.getItem(TOUR_KEY + userId) === '1';
  } catch {
    return true; // without storage we cannot remember, so do not nag every visit
  }
}

export function markTourSeen(userId: string, seen = true): void {
  try {
    if (seen) localStorage.setItem(TOUR_KEY + userId, '1');
    else localStorage.removeItem(TOUR_KEY + userId);
  } catch {
    // ignore
  }
}

// ── The live game state for the signed-in player ────────────────────────────

const EMPTY_RITUALS: Ritual[] = [];

/** Everything the engine needs, or null until the user's data (and the
 *  history older than the live window) has loaded. Waiting for the history
 *  keeps a tick from being scored against a partial past, which could
 *  announce a level that was already reached. */
export function usePlayInput(enabled: boolean): PlayInput | null {
  const { profile, areas, habits, logs, loaded } = useUserData();
  const rituals = useSettings((s) => s.notifications?.rituals) ?? EMPTY_RITUALS;
  const history = usePlay((s) => s.history);
  const loadHistory = usePlay((s) => s.loadHistory);
  const statNames = usePlay((s) => s.statNames);
  const userId = profile?.id;

  // Reread the archive when the game turns on, and when the set of habits
  // changes (an archive or a new habit changes how the past reads). Keyed on
  // ids and archive stamps rather than the array itself, so a reorder or a
  // weight change, which rebuild the list, do not cost a full read of history.
  const habitKey = useMemo(() => habits.map((h) => `${h.id}:${h.archivedAt ?? ''}`).join('|'), [habits]);
  // Read each render so the board rolls over at midnight on the next one, and
  // the archive is reread once a day so its edge keeps up with the live window.
  const today = todayISO();
  useEffect(() => {
    if (enabled && userId) void loadHistory(userId);
  }, [enabled, userId, habitKey, today, loadHistory]);

  return useMemo(() => {
    if (!enabled || !loaded || !userId) return null;
    const mine = history?.userId === userId ? history : null;
    if (!mine) return null;
    return {
      areas,
      habits,
      history: mine.habits.length > 0 ? mine.habits : undefined,
      logs: mergeLogs(mine.archive, logs, liveWindowStart()),
      rituals,
      today,
      seed: userId,
      statNames,
    };
  }, [enabled, loaded, userId, history, areas, habits, logs, rituals, today, statNames]);
}

export function usePlayState(input: PlayInput | null): PlayState | null {
  return useMemo(() => (input ? computePlay(input) : null), [input]);
}
