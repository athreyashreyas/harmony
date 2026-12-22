// What levelling up unlocks, beyond the number. Every new rank brings a paint
// job for the player card, and every trophy a title to wear on it. Both are
// read from the level and trophies the engine already works out, so they are
// never stored as "owned": reach the level and it is yours, on every device.
// Which one someone wears is a per-device choice (see usePlay.ts).

import type { PlayState } from './engine';
import { RANKS } from './rules';
import { TROPHIES, type TrophyId } from './trophies';

export interface PaintJob {
  id: string;
  name: string;
  /** The level it unlocks at, always a rank's first level. */
  minLevel: number;
  /** The card's background. Dark enough everywhere for white type. */
  ground: string;
  /** The bright colour of the set: the stripe on your speedboat and the paint
   *  on your car. */
  trim: string;
  /** A slow shimmer across the paint, for the top tiers. */
  animated?: boolean;
}

// One per rank, in rank order. Stock is the theme's own gradient, so the card
// still changes with Golden Hour and Neon Nights until someone picks another.
const PAINTS: Array<Omit<PaintJob, 'minLevel'>> = [
  { id: 'stock', name: 'Stock', trim: '#ff3d7f', ground: 'var(--play-hud-ground)' },
  { id: 'chrome', name: 'Chrome', trim: '#c9d2e6', ground: 'linear-gradient(118deg, #20242d 0%, #5d6679 36%, #2a2f39 60%, #79839a 100%)' },
  { id: 'ocean', name: 'Ocean Drive', trim: '#19b5e8', ground: 'linear-gradient(118deg, #043349 0%, #08739a 52%, #1b2a6b 100%)' },
  { id: 'gold', name: 'Gold Rush', trim: '#ffb938', ground: 'linear-gradient(118deg, #4a2c00 0%, #9a6a08 42%, #5e3b00 68%, #a8780f 100%)' },
  { id: 'lava', name: 'Lava', trim: '#ff4a26', ground: 'linear-gradient(118deg, #340000 0%, #9a1d0d 50%, #561028 100%)' },
  { id: 'midnight', name: 'Midnight Neon', trim: '#b44cff', ground: 'linear-gradient(118deg, #0d0221 0%, #3b0a57 52%, #0b4452 100%)' },
  { id: 'emerald', name: 'Emerald City', trim: '#1fd18c', ground: 'linear-gradient(118deg, #022b1e 0%, #0b6b48 50%, #08313f 100%)' },
  { id: 'holo', name: 'Holo', trim: '#ff6be0', ground: 'linear-gradient(118deg, #4b1d8f, #12607f, #8f1d6b, #3a1d8f, #4b1d8f)', animated: true },
  { id: 'diamond', name: 'Diamond', trim: '#8ab8ff', ground: 'linear-gradient(118deg, #0c1735 0%, #24529c 40%, #5a26a0 70%, #0c1735 100%)', animated: true },
  { id: 'spotlight', name: 'Spotlight', trim: '#ffd84d', ground: 'linear-gradient(118deg, #0a0a0a 0%, #2b2414 45%, #6b5212 60%, #0a0a0a 100%)', animated: true },
];

export const PAINT_JOBS: PaintJob[] = PAINTS.map((p, i) => ({ ...p, minLevel: RANKS[i]?.min ?? Infinity }));

export const STOCK_PAINT = PAINT_JOBS[0];

export function paintById(id: string | null | undefined): PaintJob {
  return PAINT_JOBS.find((p) => p.id === id) ?? STOCK_PAINT;
}

/** The paint someone sees: their pick, if their level has reached it. */
export function wornPaint(id: string | null | undefined, level: number): PaintJob {
  const p = paintById(id);
  return level >= p.minLevel ? p : STOCK_PAINT;
}

/** The best paint job a climb from `from` to `to` unlocked, if any. */
export function paintUnlockedBetween(from: number, to: number): PaintJob | null {
  const got = PAINT_JOBS.filter((p) => p.minLevel > from && p.minLevel <= to);
  return got[got.length - 1] ?? null;
}

/** The title someone wears: their pick, if they hold its trophy. */
export function wornTitle(trophyId: string | null | undefined, state: Pick<PlayState, 'trophies'>): string | null {
  if (!trophyId || !state.trophies.includes(trophyId as TrophyId)) return null;
  return TROPHIES.find((t) => t.id === trophyId)?.title ?? null;
}
