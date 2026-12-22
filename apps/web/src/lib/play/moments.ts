import { create } from 'zustand';
import type { Building, District } from './city';
import type { Rank } from './rules';
import type { Trophy } from './trophies';

// The big moments a tap can set off, queued so they play one at a time in a
// sensible order instead of stacking on top of each other. The small stuff (the
// stat rising off the card, the coin sound) happens instantly in fx.ts; only
// what deserves the whole screen comes through here.

/** Whatever else the same tick earned, a line each (see queue.ts). */
interface Shared {
  also?: string[];
}

export type Moment = Shared & Event;

type Event =
  | { kind: 'statup'; statName: string; level: number; color: string }
  | { kind: 'loot'; value: number }
  | { kind: 'turf'; areaName: string; color: string; line: string }
  /** `grand` for the full-screen show, otherwise a postcard. */
  | { kind: 'sweep'; grand: boolean; jobs: number; xp: number; line: string; city: District[] }
  /** The last floor of a building went on. */
  | { kind: 'roof'; building: Building; district: District }
  | {
      kind: 'mission';
      grand: boolean;
      /** The habit that carried the bounty, in the person's own words. */
      habitName: string;
      xp: number;
      /** The stat it raised, and by how much. */
      statName: string;
      statGain: number;
      color: string;
      line: string;
    }
  | { kind: 'heist'; name: string; stage: number; stages: number; stageName: string; done: number; goal: number; xp: number }
  /** The first job after some days away. */
  | { kind: 'comeback'; habitName: string; floors: number; left: number; line: string; city: District[] }
  | { kind: 'heistdone'; grand: boolean; name: string; xp: number; line: string; city: District[] }
  | {
      kind: 'levelup';
      level: number;
      rank: Rank | null;
      why: string | null;
      line: string;
      /** A paint job the climb unlocked, shown as a swatch. */
      paint: { name: string; ground: string } | null;
    };

export type QueuedMoment = Moment & { id: number };

export interface TrophyToast {
  id: number;
  trophy: Trophy;
}

interface MomentStore {
  stage: QueuedMoment[];
  toasts: TrophyToast[];
  push: (moments: Moment[]) => void;
  /** Done with this moment; bring on the next. Asking twice does nothing, so a
   *  double tap cannot skip one nobody has seen. */
  advance: (id: number) => void;
  toast: (trophies: Trophy[]) => void;
  dropToast: (id: number) => void;
  clear: () => void;
}

let seq = 0;
/** More than this and the oldest small moments give way, so ticking five things
 *  in a row never leaves someone watching banners for the first of them. */
const MAX_STAGE = 2;
const KEPT = new Set<Moment['kind']>(['levelup', 'heistdone', 'comeback', 'sweep']);

export const useMoments = create<MomentStore>((set, get) => ({
  stage: [],
  toasts: [],
  push: (moments) => {
    if (moments.length === 0) return;
    const next = [...get().stage, ...moments.map((m) => ({ ...m, id: ++seq }))];
    while (next.length > MAX_STAGE) {
      // What is on stage makes way first if it is small; the rare ones stay.
      const i = next.findIndex((m) => !KEPT.has(m.kind));
      if (i === -1) break;
      next.splice(i, 1);
    }
    set({ stage: next });
  },
  advance: (id) => {
    if (get().stage[0]?.id === id) set({ stage: get().stage.slice(1) });
  },
  toast: (trophies) => {
    if (trophies.length === 0) return;
    set({ toasts: [...get().toasts, ...trophies.map((trophy) => ({ id: ++seq, trophy }))] });
  },
  dropToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  clear: () => set({ stage: [], toasts: [] }),
}));
