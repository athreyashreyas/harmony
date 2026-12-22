// Open World's sounds, synthesised with Web Audio rather than shipped as files:
// nothing to download, nothing to cache, and every cue is a few notes long.
//
// Manners:
//   - quiet by default (a low master gain), and off with one switch;
//   - the audio session is marked "ambient" where the browser allows it, so the
//     ringer switch silences it and it never interrupts someone's music;
//   - the context is only created inside a tap, which is when browsers allow
//     audio to start at all.

type Wave = OscillatorType;

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start, seconds from now. */
  t: number;
  /** Length in seconds. */
  d: number;
  wave?: Wave;
  gain?: number;
  /** Glide to this frequency over the note. */
  to?: number;
}

const MASTER = 0.16;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    // Safari 16.4+: respect the ringer switch and mix under other audio.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // ignore: older browsers have no audio session
  }
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

function play(notes: Note[]): void {
  const ac = audio();
  if (!ac || !master) return;
  if (ac.state === 'suspended') void ac.resume().catch(() => {});
  const now = ac.currentTime + 0.01;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = n.wave ?? 'square';
    osc.frequency.setValueAtTime(n.f, now + n.t);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, now + n.t + n.d);
    const peak = n.gain ?? 0.5;
    g.gain.setValueAtTime(0.0001, now + n.t);
    g.gain.exponentialRampToValueAtTime(peak, now + n.t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
    osc.connect(g);
    g.connect(master);
    osc.start(now + n.t);
    osc.stop(now + n.t + n.d + 0.02);
  }
}

// Notes, in Hz, so the cues read as music rather than magic numbers.
const C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77;
const C6 = 1046.5, E6 = 1318.5, G6 = 1568, B6 = 1975.5;

export const sfx = {
  /** A job done: a two-note coin. Rises a step with each link of a combo. */
  job(chain = 1): void {
    const lift = Math.pow(2, Math.min(chain - 1, 6) / 12);
    play([
      { f: B5 * lift, t: 0, d: 0.07, gain: 0.35 },
      { f: E6 * lift, t: 0.06, d: 0.16, gain: 0.35 },
    ]);
  },
  /** A building tapped in the city: a low marimba note, deeper when taller. */
  knock(floors: number): void {
    const f = 392 * Math.pow(2, -Math.min(24, floors) / 24);
    play([
      { f, t: 0, d: 0.35, wave: 'sine', gain: 0.6 },
      { f: f * 4, t: 0, d: 0.06, wave: 'triangle', gain: 0.2 },
    ]);
  },
  /** One step of the time-lapse, climbing a pentatonic scale and back. */
  pluck(i: number): void {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
    const k = i % 18;
    const f = 261.63 * Math.pow(2, scale[k < 10 ? k : 18 - k] / 12);
    play([{ f, t: 0, d: 0.22, wave: 'triangle', gain: 0.32 }, { f: f * 2, t: 0, d: 0.1, wave: 'sine', gain: 0.14 }]);
  },
  /** A roof landing: a heavy thud, then a bright chord that opens out. */
  roof(): void {
    play([
      { f: 110, t: 0, d: 0.3, wave: 'sine', gain: 1, to: 42 },
      { f: 220, t: 0, d: 0.08, wave: 'square', gain: 0.18, to: 90 },
      ...[E5, G5, B5, E6].map((f, i) => ({ f, t: 0.2 + i * 0.045, d: 0.7 - i * 0.06, wave: 'triangle' as Wave, gain: 0.26 })),
    ]);
  },
  /** A loot drop opening. */
  loot(): void {
    play([C6, E6, G6, B6].map((f, i) => ({ f, t: i * 0.05, d: 0.12, wave: 'triangle' as Wave, gain: 0.4 })));
  },
  /** Every job on the board done. */
  sweep(): void {
    play([
      { f: G5, t: 0, d: 0.12, wave: 'sawtooth', gain: 0.25 },
      { f: C6, t: 0.11, d: 0.12, wave: 'sawtooth', gain: 0.25 },
      { f: E6, t: 0.22, d: 0.12, wave: 'sawtooth', gain: 0.25 },
      { f: G6, t: 0.33, d: 0.4, wave: 'sawtooth', gain: 0.25 },
      { f: G5 / 2, t: 0.33, d: 0.4, wave: 'triangle', gain: 0.5 },
    ]);
  },
  /** A level up: a rising arpeggio over a low thump. */
  levelUp(): void {
    play([
      { f: 70, t: 0, d: 0.35, wave: 'sine', gain: 0.9, to: 40 },
      ...[C5, E5, G5, C6, E6, G6].map((f, i) => ({ f, t: 0.05 + i * 0.07, d: 0.16, wave: 'square' as Wave, gain: 0.28 })),
      { f: C6, t: 0.5, d: 0.6, wave: 'triangle', gain: 0.4 },
      { f: G6, t: 0.5, d: 0.6, wave: 'triangle', gain: 0.25 },
    ]);
  },
  /** A stat ticking over to its next level. */
  statUp(): void {
    play([
      { f: A5, t: 0, d: 0.09, wave: 'triangle', gain: 0.4 },
      { f: E6, t: 0.08, d: 0.2, wave: 'triangle', gain: 0.4 },
    ]);
  },
  /** A trophy unlocked. */
  trophy(): void {
    play([
      { f: E6, t: 0, d: 0.1, wave: 'triangle', gain: 0.4 },
      { f: G6, t: 0.09, d: 0.1, wave: 'triangle', gain: 0.4 },
      { f: B6, t: 0.18, d: 0.35, wave: 'triangle', gain: 0.35 },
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
      ...[G5, B5, E6, G6, B6].map((f, i) => ({ f, t: 0.12 + i * 0.06, d: 0.18, wave: 'triangle' as Wave, gain: 0.32 })),
      { f: E6, t: 0.5, d: 0.7, wave: 'sawtooth', gain: 0.14 },
      { f: B6, t: 0.5, d: 0.7, wave: 'triangle', gain: 0.24 },
    ]);
  },
  /** The bounty claimed: a slow, warm brass-like swell that resolves, over a
   *  low hit, for the cinematic card. */
  mission(): void {
    play([
      { f: 55, t: 0, d: 0.6, wave: 'sine', gain: 0.9, to: 38 },
      { f: E5, t: 0.05, d: 0.5, wave: 'sawtooth', gain: 0.12 },
      { f: G5, t: 0.05, d: 0.5, wave: 'sawtooth', gain: 0.1 },
      { f: B5, t: 0.05, d: 0.5, wave: 'triangle', gain: 0.22 },
      { f: A5, t: 0.5, d: 0.9, wave: 'sawtooth', gain: 0.12 },
      { f: C6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.24 },
      { f: E6, t: 0.5, d: 0.9, wave: 'triangle', gain: 0.2 },
      { f: A5 / 4, t: 0.5, d: 0.9, wave: 'sine', gain: 0.5 },
    ]);
  },
  /** A job untapped: a soft step down. */
  undo(): void {
    play([{ f: 420, t: 0, d: 0.14, wave: 'sine', gain: 0.35, to: 260 }]);
  },
};
