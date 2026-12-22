// Open World's cues, synthesised with Web Audio rather than shipped as files:
// nothing to download, nothing to cache, and every one is a few notes long.
//
// Manners:
//   - quiet by default, through a limiter (audio.ts), and off with one switch;
//   - "ambient", so the ringer switch silences them and they never interrupt
//     someone's own music;
//   - each is played a hair sharp or flat of the last, so the hundredth tick
//     does not sound like a machine repeating itself.

import { liveDesk, voice, type Desk, type Note, type Wave } from './audio';

/** Where cues go; the level check swaps in an offline desk. */
let studio: Desk | null = null;
export function recordTo(desk: Desk | null): void {
  studio = desk;
}

function play(notes: Note[]): void {
  const k = studio ?? liveDesk();
  if (!k) return;
  const bend = Math.pow(2, ((Math.random() - 0.5) * 24) / 1200);
  const at = k.ac.currentTime + 0.01;
  for (const n of notes) voice(k, k.cues, n, at, bend);
}

/** The pentatonic scale, in semitones: any two of its notes agree. */
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const up = (f: number, semis: number): number => f * Math.pow(2, semis / 12);

// Notes, in Hz, so the cues read as music rather than magic numbers.
const C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77;
const C6 = 1046.5, E6 = 1318.5, G6 = 1568, B6 = 1975.5;

export const sfx = {
  /** A job done: a soft knock under a two-note coin that rings on in the room.
   *  Each link of a combo climbs a step of the scale, so a run plays a tune. */
  job(chain = 1): void {
    const step = PENTA[Math.min(chain - 1, PENTA.length - 1)];
    const a = up(C5, step);
    play([
      { f: 190, t: 0, d: 0.09, wave: 'sine', gain: 0.7, to: 90 },
      { f: 5200, t: 0, d: 0.03, wave: 'noise', gain: 0.16 },
      { f: a, t: 0.01, d: 0.12, wave: 'triangle', gain: 0.42, room: 0.5 },
      { f: up(a, 7), t: 0.075, d: 0.34, wave: 'triangle', gain: 0.42, room: 0.9, echo: 0.6 },
      { f: up(a, 19), t: 0.075, d: 0.2, wave: 'sine', gain: 0.12, room: 0.9 },
      // From three in a row, a harmony joins in.
      ...(chain >= 3 ? [{ f: up(a, 4), t: 0.075, d: 0.32, wave: 'triangle' as Wave, gain: 0.2, room: 0.9 }] : []),
    ]);
  },
  /** A building tapped in the city: a low marimba note, deeper when taller. */
  knock(floors: number): void {
    const f = 392 * Math.pow(2, -Math.min(24, floors) / 24);
    play([
      { f, t: 0, d: 0.35, wave: 'sine', gain: 0.6 },
      { f: f * 4, t: 0, d: 0.06, wave: 'triangle', gain: 0.2, room: 0.5 },
    ]);
  },
  /** One step of the time-lapse, climbing a pentatonic scale and back. */
  pluck(i: number): void {
    const k = i % 18;
    const f = up(261.63, PENTA[k < 10 ? k : 18 - k]);
    play([{ f, t: 0, d: 0.22, wave: 'triangle', gain: 0.32, echo: 0.7 }, { f: f * 2, t: 0, d: 0.1, wave: 'sine', gain: 0.14, room: 0.6 }]);
  },
  /** A roof landing: a heavy thud, then a bright chord that opens out. */
  roof(): void {
    play([
      { f: 110, t: 0, d: 0.3, wave: 'sine', gain: 1, to: 42 },
      { f: 900, t: 0, d: 0.22, wave: 'noise', gain: 0.5, to: 160 },
      ...[E5, G5, B5, E6].map((f, i) => ({ f, t: 0.2 + i * 0.045, d: 0.7 - i * 0.06, wave: 'triangle' as Wave, gain: 0.26, fat: 6, room: 0.9, pan: (i - 1.5) * 0.3 })),
    ]);
  },
  /** A loot drop opening. */
  loot(): void {
    play([C6, E6, G6, B6].map((f, i) => ({ f, t: i * 0.05, d: 0.14, wave: 'triangle' as Wave, gain: 0.36, room: 0.8, echo: 0.8, pan: i % 2 ? 0.35 : -0.35 })));
  },
  /** Every job on the board done: a drum roll into a wide, warm chord. */
  sweep(): void {
    play([
      ...[0, 0.07, 0.14, 0.2, 0.26].map((t, i) => ({ f: 1700, t, d: 0.09, wave: 'noise' as Wave, gain: 0.16 + i * 0.05 })),
      { f: 98, t: 0.33, d: 0.6, wave: 'sine', gain: 1, to: 46 },
      { f: 4200, t: 0.33, d: 1.3, wave: 'noise', gain: 0.2, room: 0.7 },
      ...[C5 / 2, G5 / 2, C5, E5, G5, B5].map((f, i) => ({
        f, t: 0.33 + i * 0.018, d: 1.5, wave: 'sawtooth' as Wave, gain: 0.13, soft: 0.03, fat: 9, cut: 2600, room: 0.9, pan: (i % 2 ? 1 : -1) * 0.4,
      })),
      ...[E6, G6, B6].map((f, i) => ({ f, t: 0.62 + i * 0.09, d: 0.5, wave: 'triangle' as Wave, gain: 0.24, room: 1, echo: 1 })),
    ]);
  },
  /** A level up: a rising arpeggio over a low thump. */
  levelUp(): void {
    play([
      { f: 70, t: 0, d: 0.35, wave: 'sine', gain: 0.9, to: 40 },
      ...[C5, E5, G5, C6, E6, G6].map((f, i) => ({ f, t: 0.05 + i * 0.07, d: 0.18, wave: 'square' as Wave, gain: 0.2, cut: 3800, room: 0.7, echo: 0.5 })),
      { f: 3600, t: 0.48, d: 1, wave: 'noise', gain: 0.16, room: 0.8 },
      { f: C5, t: 0.5, d: 1, wave: 'sawtooth', gain: 0.14, fat: 10, cut: 3000, room: 1 },
      { f: C6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.4, room: 1 },
      { f: G6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.25, room: 1 },
    ]);
  },
  /** A stat ticking over to its next level. */
  statUp(): void {
    play([
      { f: A5, t: 0, d: 0.09, wave: 'triangle', gain: 0.4 },
      { f: E6, t: 0.08, d: 0.28, wave: 'triangle', gain: 0.4, room: 0.9, echo: 0.6 },
    ]);
  },
  /** A trophy unlocked. */
  trophy(): void {
    play([
      { f: E6, t: 0, d: 0.1, wave: 'triangle', gain: 0.4 },
      { f: G6, t: 0.09, d: 0.1, wave: 'triangle', gain: 0.4 },
      { f: B6, t: 0.18, d: 0.55, wave: 'triangle', gain: 0.35, room: 1, echo: 1 },
    ]);
  },
  /** Heat rising: a short two-tone siren. */
  heat(): void {
    play([
      { f: 740, t: 0, d: 0.22, wave: 'sawtooth', gain: 0.18, to: 990 },
      { f: 990, t: 0.22, d: 0.22, wave: 'sawtooth', gain: 0.18, to: 740 },
    ]);
  },
  /** A heist stage reached: a quick two-step, higher each stage. */
  heistStage(stage = 1): void {
    const lift = Math.pow(2, Math.min(stage - 1, 4) / 12);
    play([
      { f: E5 * lift, t: 0, d: 0.08, wave: 'square', gain: 0.22 },
      { f: A5 * lift, t: 0.08, d: 0.08, wave: 'square', gain: 0.22 },
      { f: E6 * lift, t: 0.16, d: 0.22, wave: 'triangle', gain: 0.35 },
    ]);
  },
  /** The heist pulled off: the vault swings open over a low boom. */
  score(): void {
    play([
      { f: 60, t: 0, d: 0.5, wave: 'sine', gain: 0.9, to: 35 },
      ...[G5, B5, E6, G6, B6].map((f, i) => ({ f, t: 0.12 + i * 0.06, d: 0.2, wave: 'triangle' as Wave, gain: 0.32, room: 0.7 })),
      { f: 2400, t: 0, d: 0.7, wave: 'noise', gain: 0.3, to: 300 },
      { f: E5, t: 0.5, d: 1.1, wave: 'sawtooth', gain: 0.14, fat: 10, cut: 2800, room: 1 },
      { f: B6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.24, room: 1, echo: 0.8 },
    ]);
  },
  /** The bounty claimed: a slow, warm brass-like swell that resolves, over a
   *  low hit, for the cinematic card. */
  mission(): void {
    play([
      { f: 55, t: 0, d: 0.6, wave: 'sine', gain: 0.9, to: 38 },
      { f: E5, t: 0.05, d: 0.5, wave: 'sawtooth', gain: 0.12, soft: 0.05, fat: 9, cut: 2200, room: 0.9 },
      { f: G5, t: 0.05, d: 0.5, wave: 'sawtooth', gain: 0.1, soft: 0.05, fat: 9, cut: 2200, room: 0.9 },
      { f: B5, t: 0.05, d: 0.5, wave: 'triangle', gain: 0.22 },
      { f: A5, t: 0.5, d: 0.9, wave: 'sawtooth', gain: 0.12, soft: 0.05, fat: 9, cut: 2200, room: 0.9 },
      { f: C6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.24 },
      { f: E6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.2 },
      { f: A5 / 4, t: 0.5, d: 0.9, wave: 'sine', gain: 0.5 },
    ]);
  },
  /** Setting off: the engine turning over, then settling. */
  ignition(): void {
    play([
      { f: 420, t: 0, d: 0.34, wave: 'noise', gain: 0.5, to: 180 },
      { f: 46, t: 0.26, d: 0.9, wave: 'sawtooth', gain: 0.5, to: 92, cut: 420, fat: 14 },
      { f: 88, t: 0.9, d: 1.3, wave: 'sawtooth', gain: 0.34, to: 54, cut: 360, fat: 14 },
      { f: E5, t: 0.5, d: 0.5, wave: 'triangle', gain: 0.2, room: 1 },
      { f: B5, t: 0.62, d: 0.7, wave: 'triangle', gain: 0.2, room: 1, echo: 1 },
    ]);
  },
  /** The horn: two friendly notes. */
  horn(): void {
    play([
      { f: 392, t: 0, d: 0.2, wave: 'square', gain: 0.2, cut: 1800, fat: 8, room: 0.5 },
      { f: 494, t: 0, d: 0.2, wave: 'square', gain: 0.2, cut: 1800, fat: 8, room: 0.5 },
    ]);
  },
  /** Back after some days away: a warm chord opening like curtains. */
  back(): void {
    play([
      { f: 82.4, t: 0, d: 2.2, wave: 'sine', gain: 0.6, soft: 0.2 },
      ...[C5 / 2, E5 / 2, G5 / 2, B5 / 2, E5].map((f, i) => ({
        f, t: i * 0.09, d: 2.2, wave: 'sawtooth' as Wave, gain: 0.1, soft: 0.25, fat: 9, cut: 1800, room: 1, pan: (i - 2) * 0.25,
      })),
      ...[G5, B5, E6].map((f, i) => ({ f, t: 0.7 + i * 0.14, d: 0.9, wave: 'triangle' as Wave, gain: 0.22, room: 1, echo: 1 })),
    ]);
  },
  /** The time you chose is up: three slow bells, easy to hear across a room and
   *  easy to ignore if you are in the middle of it. */
  arrived(): void {
    play(
      [G5, B5, E6].flatMap((f, i) => [
        { f, t: i * 0.42, d: 2.2, wave: 'sine' as Wave, gain: 0.55, room: 1, echo: 0.7 },
        { f: f * 2.76, t: i * 0.42, d: 0.7, wave: 'sine' as Wave, gain: 0.12, room: 1 },
      ]),
    );
  },
  /** A job untapped: a soft step down. */
  undo(): void {
    play([{ f: 420, t: 0, d: 0.14, wave: 'sine', gain: 0.35, to: 260 }]);
  },
};
