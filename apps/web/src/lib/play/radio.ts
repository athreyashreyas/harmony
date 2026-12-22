// The radio: four stations, written here rather than streamed. Each is a chord
// chart, a drum pattern and a few rules about what may be played over them, so
// a station never loops the same way twice, costs no data, works in a tunnel,
// and belongs to nobody else.
//
// Music is scheduled a little ahead of time in steps of a sixteenth note. When
// the app is in the background, timers slow to about one a second, so the
// lead stretches to cover it.

import { create } from 'zustand';
import { liveDesk, setSession, voice, type Desk, type Note } from './audio';

export type StationId = 'afterglow' | 'tide' | 'porch' | 'boardwalk';

interface Chord {
  /** The root, as a MIDI note in the bass. */
  root: number;
  /** The chord above it, as MIDI notes. */
  tones: number[];
}

export interface Station {
  id: StationId;
  name: string;
  freq: string;
  blurb: string;
  color: string;
  bpm: number;
  /** How late the off-beat sixteenths fall, as a share of a step. */
  swing: number;
  /** Bars each chord lasts. */
  hold: number;
  chart: Chord[];
  /** The notes the tune may use. */
  scale: number[];
  step: (s: Step) => void;
}

/** Everything a station needs to play one sixteenth. */
interface Step {
  /** Sixteenth within the bar, 0 to 15. */
  i: number;
  bar: number;
  chord: Chord;
  /** Length of a sixteenth, seconds. */
  len: number;
  rnd: () => number;
  /** A tune that repeats every four bars, then changes. */
  tune: (Note | null)[];
  play: (n: Omit<Note, 't'> & { t?: number }) => void;
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const c = (root: number, ...tones: number[]): Chord => ({ root, tones });

const kick = (s: Step, gain = 0.9) => {
  s.play({ f: 130, to: 44, d: 0.24, wave: 'sine', gain });
  s.play({ f: 2400, d: 0.012, wave: 'noise', gain: 0.18 });
};
const hat = (s: Step, gain = 0.12, d = 0.04) => s.play({ f: 9000, d, wave: 'noise', gain, pan: 0.22 });

export const STATIONS: Station[] = [
  {
    id: 'afterglow',
    name: 'Afterglow',
    freq: '88.6',
    blurb: 'Neon, tape and a long coast road',
    color: '#ff4fa0',
    bpm: 94,
    swing: 0,
    hold: 1,
    chart: [c(33, 57, 60, 64, 71), c(29, 57, 60, 65, 69), c(36, 55, 60, 64, 67), c(31, 55, 59, 62, 69)],
    scale: [69, 72, 74, 76, 79, 81, 84],
    step(s) {
      const { i, chord, len, bar } = s;
      const drums = bar >= 4;
      if (i === 0)
        for (const [n, m] of chord.tones.entries())
          s.play({ f: hz(m), d: len * 15.5, wave: 'sawtooth', gain: 0.055, soft: 0.35, fat: 11, cut: 950 + 500 * Math.sin(bar / 5), room: 0.8, pan: (n % 2 ? 1 : -1) * 0.45 });
      // The bass gallops in eighths, an octave up on the second.
      if (i % 2 === 0) s.play({ f: hz(chord.root + (i % 4 === 2 ? 12 : 0)), d: len * 1.7, wave: 'sawtooth', gain: 0.3, cut: 520 });
      if (bar >= 2) {
        const m = chord.tones[(i * 3) % chord.tones.length] + (i % 8 > 4 ? 12 : 0);
        s.play({ f: hz(m + 12), d: len * 1.3, wave: 'square', gain: 0.045, cut: 2400, echo: 0.9, pan: i % 4 < 2 ? -0.5 : 0.5 });
      }
      if (drums) {
        if (i === 0 || i === 8 || (i === 10 && bar % 2 === 1)) kick(s, 0.85);
        if (i === 4 || i === 12) {
          s.play({ f: 1900, d: 0.2, wave: 'noise', gain: 0.4, room: 1.1 });
          s.play({ f: 210, to: 150, d: 0.13, wave: 'triangle', gain: 0.4 });
        }
        if (i % 2 === 0) hat(s, i % 4 === 2 ? 0.15 : 0.08);
        if (bar % 8 === 7 && i >= 12) s.play({ f: 330 - (i - 12) * 50, to: 90, d: 0.18, wave: 'sine', gain: 0.5, room: 0.6, pan: (i - 13.5) * 0.4 });
      }
      const n = bar % 16 >= 8 ? s.tune[(bar % 4) * 16 + i] : null;
      if (n) s.play({ ...n, wave: 'sawtooth', gain: 0.1, fat: 8, cut: 2300, soft: 0.02, room: 0.7, echo: 0.8 });
    },
  },
  {
    id: 'tide',
    name: 'Slow Tide',
    freq: '91.2',
    blurb: 'Waves and warm air, no beat at all',
    color: '#4ce0e8',
    bpm: 60,
    swing: 0,
    hold: 2,
    chart: [c(38, 57, 62, 66, 69), c(35, 57, 59, 62, 66), c(31, 55, 59, 62, 69), c(33, 57, 61, 64, 71)],
    scale: [74, 76, 78, 81, 83, 86],
    step(s) {
      const { i, chord, len, bar } = s;
      if (i === 0 && bar % 2 === 0)
        for (const [n, m] of chord.tones.entries())
          s.play({ f: hz(m), d: len * 34, wave: 'triangle', gain: 0.15, soft: 2.6, fat: 7, cut: 1200, room: 1, pan: (n - 1.5) * 0.4 });
      if (i === 0 && bar % 2 === 0) s.play({ f: hz(chord.root), d: len * 32, wave: 'sine', gain: 0.4, soft: 1.4 });
      // A wave comes in, breaks, and draws back over the sand.
      if (i === 0 && bar % 2 === 0) s.play({ f: 340, to: 900, d: len * 17, wave: 'noise', gain: 0.34, soft: len * 9, pan: -0.3 });
      if (i === 8 && bar % 2 === 1) s.play({ f: 1500, to: 500, d: len * 12, wave: 'noise', gain: 0.1, soft: len * 3, pan: 0.4 });
      if (i % 4 === 2 && s.rnd() < 0.3)
        s.play({ f: hz(chord.tones[Math.floor(s.rnd() * 4)] + 12 * (1 + Math.floor(s.rnd() * 2))), d: 2.6, wave: 'sine', gain: 0.13, soft: 0.01, room: 1, echo: 1, pan: s.rnd() * 1.4 - 0.7 });
    },
  },
  {
    id: 'porch',
    name: 'Back Porch',
    freq: '96.4',
    blurb: 'Dusty keys and a lazy drummer',
    color: '#ffc46b',
    bpm: 76,
    swing: 0.34,
    hold: 1,
    chart: [c(38, 60, 65, 69, 76), c(31, 59, 65, 69, 76), c(36, 59, 64, 67, 74), c(33, 60, 64, 67, 71)],
    scale: [67, 69, 72, 74, 76, 79],
    step(s) {
      const { i, chord, len, bar } = s;
      // Electric piano: a round note with a bell on the front of it.
      const keys = (d: number, gain: number) => {
        for (const [n, m] of chord.tones.entries()) {
          const t = n * 0.014;
          s.play({ t, f: hz(m), d, wave: 'sine', gain, soft: 0.012, room: 0.5, pan: (n - 1.5) * 0.22 });
          s.play({ t, f: hz(m) * 2, d: d * 0.4, wave: 'triangle', gain: gain * 0.22, room: 0.4 });
        }
      };
      if (i === 0) keys(len * 11, 0.17);
      if (i === 10 && bar % 2 === 0) keys(len * 5, 0.11);
      if (i === 0 || i === 7) s.play({ f: hz(chord.root), d: len * (i ? 3 : 6), wave: 'triangle', gain: 0.5, cut: 420, soft: 0.02 });
      if (bar >= 2) {
        if (i === 0 || i === 10) kick(s, 0.7);
        if (i === 4 || i === 12) s.play({ t: 0.018, f: 1300, d: 0.13, wave: 'noise', gain: 0.36, room: 0.5 });
        if (i % 2 === 0) hat(s, i % 4 ? 0.09 : 0.05, 0.05);
      }
      // The needle on the record.
      if (s.rnd() < 0.22) s.play({ f: 3000 + s.rnd() * 4000, d: 0.006, wave: 'noise', gain: 0.1 + s.rnd() * 0.12, pan: s.rnd() * 2 - 1 });
      const n = bar % 8 >= 4 ? s.tune[(bar % 4) * 16 + i] : null;
      if (n) s.play({ ...n, wave: 'sine', gain: 0.2, soft: 0.01, room: 0.9, echo: 0.7 });
    },
  },
  {
    id: 'boardwalk',
    name: 'Boardwalk',
    freq: '101.9',
    blurb: 'Four on the floor, for getting moving',
    color: '#8be04e',
    bpm: 120,
    swing: 0.12,
    hold: 2,
    chart: [c(29, 60, 64, 67, 69), c(31, 59, 62, 65, 71), c(28, 59, 62, 64, 67), c(33, 60, 64, 67, 72)],
    scale: [72, 74, 76, 79, 81, 84],
    step(s) {
      const { i, chord, bar, len } = s;
      if (i % 4 === 0) kick(s, 0.95);
      if (i % 4 === 2) hat(s, 0.2, 0.07);
      if (i % 2 === 1) hat(s, 0.05, 0.03);
      if (bar >= 2 && (i === 4 || i === 12)) s.play({ f: 1700, d: 0.14, wave: 'noise', gain: 0.36, room: 0.8 });
      if ([2, 3, 6, 10, 11, 14].includes(i)) s.play({ f: hz(chord.root + (i % 4 === 3 ? 12 : 0)), d: len * 1.5, wave: 'triangle', gain: 0.6, cut: 700 });
      if (i === 0 || i === 3 || i === 6 || (i === 11 && bar % 2 === 1))
        for (const [n, m] of chord.tones.entries())
          s.play({ f: hz(m), d: len * 1.8, wave: 'sawtooth', gain: 0.085, fat: 6, cut: 1500 + 900 * Math.sin(bar / 3), room: 0.6, echo: 0.5, pan: (n - 1.5) * 0.3 });
      const n = bar % 16 >= 8 ? s.tune[(bar % 4) * 16 + i] : null;
      if (n) s.play({ ...n, d: len * 2.4, wave: 'triangle', gain: 0.16, room: 0.7, echo: 1 });
    },
  },
];

export const stationById = (id: string | null | undefined): Station => STATIONS.find((s) => s.id === id) ?? STATIONS[0];

/** Four bars of tune: a small walk up and down the scale, resting often. The
 *  second half answers the first by starting the same way. */
export function writeTune(scale: number[], rnd: () => number): (Note | null)[] {
  const out: (Note | null)[] = Array.from({ length: 64 }, () => null);
  let at = Math.floor(rnd() * scale.length);
  const half: Array<[number, number]> = [];
  for (let i = 0; i < 32; i += 2) {
    const strong = i % 8 === 0;
    if (rnd() > (strong ? 0.75 : 0.36)) continue;
    at = Math.max(0, Math.min(scale.length - 1, at + Math.floor(rnd() * 5) - 2));
    half.push([i, at]);
  }
  const put = (i: number, k: number) => (out[i] = { f: hz(scale[k]), t: 0, d: 0.5 + rnd() * 0.4 });
  for (const [i, k] of half) {
    put(i, k);
    put(i + 32, i < 16 ? k : Math.max(0, Math.min(scale.length - 1, k + (rnd() < 0.5 ? -1 : 1))));
  }
  return out;
}

/** Plays one station into a desk, a sixteenth at a time. */
export class Player {
  private n = 0;
  private next: number;
  private tune: (Note | null)[] = [];
  /** Its own three faders, so a station can be faded out, long chords and
   *  echoes and all, while the next one comes in. */
  private desk: Desk;

  constructor(
    private station: Station,
    desk: Desk,
    at: number,
    private rnd: () => number = Math.random,
  ) {
    const own = (into: AudioNode) => {
      const g = desk.ac.createGain();
      g.connect(into);
      return g;
    };
    this.desk = { ...desk, music: own(desk.music), room: own(desk.room), echo: own(desk.echo) };
    this.next = at;
  }

  fade(from: number, to: number, seconds: number): void {
    const now = this.desk.ac.currentTime;
    for (const g of [this.desk.music.gain, this.desk.room.gain, this.desk.echo.gain]) {
      g.cancelScheduledValues(now);
      g.setValueAtTime(from, now);
      g.linearRampToValueAtTime(to, now + seconds);
    }
  }

  end(): void {
    this.fade(1, 0, 0.4);
    window.setTimeout(() => [this.desk.music, this.desk.room, this.desk.echo].forEach((g) => g.disconnect()), 600);
  }

  /** Schedule everything that starts before `until`. */
  fill(until: number): void {
    const st = this.station;
    const len = 60 / st.bpm / 4;
    // Never try to catch up on a long sleep note by note.
    if (this.next < this.desk.ac.currentTime - 0.05) this.next = this.desk.ac.currentTime + 0.05;
    while (this.next < until) {
      const i = this.n % 16;
      const bar = Math.floor(this.n / 16);
      if (this.n % (64 * 4) === 0) this.tune = writeTune(st.scale, this.rnd);
      const at = this.next + (i % 2 ? st.swing * len : 0);
      st.step({
        i,
        bar,
        chord: st.chart[Math.floor(bar / st.hold) % st.chart.length],
        len,
        rnd: this.rnd,
        tune: this.tune,
        play: (n) => voice(this.desk, this.desk.music, { t: 0, ...n }, at),
      });
      this.n += 1;
      this.next += len;
    }
  }
}

// ── The set in the car ──────────────────────────────────────────────────────

const STATION_KEY = 'harmony.play.station';

interface RadioStore {
  on: boolean;
  station: StationId;
  play: (id?: StationId) => void;
  stop: () => void;
}

let player: Player | null = null;
let timer = 0;

function lead(): number {
  return typeof document !== 'undefined' && document.hidden ? 2.4 : 0.6;
}

function pump(): void {
  const k = liveDesk();
  if (k && player && k.ac.state === 'running') player.fill(k.ac.currentTime + lead());
}

const saved = (): StationId => {
  try {
    return stationById(localStorage.getItem(STATION_KEY)).id;
  } catch {
    return STATIONS[0].id;
  }
};

export const useRadio = create<RadioStore>((set, get) => ({
  on: false,
  station: saved(),
  play: (id) => {
    const station = id ?? get().station;
    setSession('playback');
    const k = liveDesk();
    if (!k) return;
    try {
      localStorage.setItem(STATION_KEY, station);
    } catch {
      // ignore: the choice still holds this session
    }
    set({ on: true, station });
    window.clearInterval(timer);
    // Between stations, a breath of static.
    voice(k, k.cues, { f: 2600, to: 900, t: 0, d: 0.32, wave: 'noise', gain: 0.28 }, k.ac.currentTime + 0.01);
    player?.end();
    player = new Player(stationById(station), k, k.ac.currentTime + 0.3);
    player.fade(0, 1, 1);
    pump();
    timer = window.setInterval(pump, 180);
  },
  stop: () => {
    if (!get().on) return;
    set({ on: false });
    window.clearInterval(timer);
    player?.end();
    player = null;
    window.setTimeout(() => !get().on && setSession('ambient'), 700);
  },
}));
