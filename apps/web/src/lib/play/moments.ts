import { create } from 'zustand';
import type { Building, District } from './city';
import type { Rank } from './rules';
import type { Trophy } from './trophies';

// The big moments a tap can set off, queued so they play one at a time in a
// sensible order instead of stacking on top of each other. The small stuff (the
// stat rising off the card, the coin sound) happens instantly in fx.ts; only
// what deserves the whole screen comes through here.

export type Moment =
  | { kind: 'statup'; statName: string; level: number; color: string }
  | { kind: 'loot'; value: number }
  | { kind: 'turf'; areaName: string; color: string; line: string }
  | { kind: 'sweep'; jobs: number; xp: number; line: string; city: District[] }
  /** The last floor of a building went on. */
  | { kind: 'roof'; building: Building; district: District }
  | {
      kind: 'mission';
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
  | { kind: 'heistdone'; name: string; xp: number; line: string; city: District[] }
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
  /** Done with the moment on stage; bring on the next. */
  advance: () => void;
  toast: (trophies: Trophy[]) => void;
  dropToast: (id: number) => void;
  clear: () => void;
}

let seq = 0;
/** More than this waiting and the oldest small moments are dropped, so a burst
 *  of taps never leaves someone sitting through a minute of banners. */
const MAX_STAGE = 6;

export const useMoments = create<MomentStore>((set, get) => ({
  stage: [],
  toasts: [],
  push: (moments) => {
    if (moments.length === 0) return;
    const next = [...get().stage, ...moments.map((m) => ({ ...m, id: ++seq }))];
    while (next.length > MAX_STAGE) {
      // Never drop a level up or a finished heist; drop the oldest of anything
      // else first.
      const i = next.findIndex((m, idx) => idx > 0 && m.kind !== 'levelup' && m.kind !== 'heistdone');
      next.splice(i === -1 ? 1 : i, 1);
    }
    set({ stage: next });
  },
  advance: () => set({ stage: get().stage.slice(1) }),
  toast: (trophies) => {
    if (trophies.length === 0) return;
    set({ toasts: [...get().toasts, ...trophies.map((trophy) => ({ id: ++seq, trophy }))] });
  },
  dropToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  clear: () => set({ stage: [], toasts: [] }),
}));
