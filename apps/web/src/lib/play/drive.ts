// The Drive: a stretch of coast road to have alongside you while you actually
// do the thing. It is a timer in a nice car, and a deliberate piece of
// temptation bundling: the road and the radio are the treat, and the only way
// to have them is to be doing a job.
//
// Three rules keep it on the right side:
//   - two minutes is always on offer, because starting is the hard part;
//   - pulling over costs nothing and is never remarked on;
//   - it never ticks a job by itself. Only you know whether you did it.
//
// It runs on the wall clock, kept on this device, so it is still right after
// the phone has been locked, asleep or killed.

import { create } from 'zustand';

export interface Trip {
  /** The job being done, or empty for a victory lap on a clear board. */
  habitId: string;
  /** Epoch ms. */
  startedAt: number;
  /** Null for the open road: drive until you are done. */
  minutes: number | null;
  /** The arrival bell has rung. */
  rang?: boolean;
}

/** The lengths on offer. Two minutes is the way in. */
export const LENGTHS: Array<number | null> = [2, 10, 25, null];
/** A trip forgotten for this long past its end is let go, without a word. */
const STALE_MS = 3 * 60 * 60 * 1000;

const TRIP_KEY = 'harmony.play.trip';
const LENGTH_KEY = 'harmony.play.lengths';

export function elapsedMs(t: Trip, now: number): number {
  return Math.max(0, now - t.startedAt);
}

/** 0 to 1 along the trip. The open road eases towards the city and never
 *  quite arrives, half way there after ten minutes. */
export function along(t: Trip, now: number): number {
  const ms = elapsedMs(t, now);
  if (t.minutes == null) return 1 - Math.pow(0.5, ms / 600_000);
  return Math.min(1, ms / (t.minutes * 60_000));
}

export function arrived(t: Trip, now: number): boolean {
  return t.minutes != null && elapsedMs(t, now) >= t.minutes * 60_000;
}

export function stale(t: Trip, now: number): boolean {
  return elapsedMs(t, now) > (t.minutes ?? 0) * 60_000 + STALE_MS;
}

/** What the dash shows: time left, or time driven on the open road and after
 *  arriving. */
export function dashClock(t: Trip, now: number): string {
  const ms = elapsedMs(t, now);
  const left = t.minutes == null ? -1 : t.minutes * 60_000 - ms;
  const s = left > 0 ? Math.ceil(left / 1000) : Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
    : `${m}:${String(s % 60).padStart(2, '0')}`;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore: the trip still holds while the app is open
  }
}

export function readTrip(now = Date.now()): Trip | null {
  const t = read<Trip>(TRIP_KEY);
  if (!t || typeof t.habitId !== 'string' || typeof t.startedAt !== 'number') return null;
  if (t.minutes !== null && typeof t.minutes !== 'number') return null;
  return stale(t, now) || t.startedAt > now + 60_000 ? null : t;
}

/** The length last chosen for a job; two minutes for one never driven. */
export function lengthFor(habitId: string): number | null {
  const all = read<Record<string, number | null>>(LENGTH_KEY);
  const m = all?.[habitId];
  return m !== undefined && LENGTHS.includes(m) ? m : LENGTHS[0];
}

interface DriveStore {
  trip: Trip | null;
  set: (habitId: string, minutes: number | null) => void;
  /** Keep going past the end, or past two minutes: the trip turns into the
   *  open road from where it is. */
  extend: () => void;
  rang: () => void;
  end: () => void;
}

export const useDrive = create<DriveStore>((put, get) => {
  const keep = (trip: Trip | null) => {
    put({ trip });
    write(TRIP_KEY, trip);
  };
  return {
    trip: readTrip(),
    set: (habitId, minutes) => {
      write(LENGTH_KEY, { ...(read<Record<string, number | null>>(LENGTH_KEY) ?? {}), [habitId]: minutes });
      keep({ habitId, startedAt: Date.now(), minutes });
    },
    extend: () => {
      const t = get().trip;
      if (t) keep({ ...t, minutes: null });
    },
    rang: () => {
      const t = get().trip;
      if (t) keep({ ...t, rang: true });
    },
    end: () => keep(null),
  };
});
