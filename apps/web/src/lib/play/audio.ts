// The one audio context Open World plays through, and the desk everything goes
// into: a bus for the game's own cues, a bus for the radio, a shared room and
// echo so both sound like they are in the same place, and a limiter at the end
// so a level up over a chorus can never be harsh.
//
// The context is only made inside a tap, which is when browsers allow audio to
// start. The desk takes any context, so the tests and the level checks can
// render exactly what a phone would play.

export interface Desk {
  ac: BaseAudioContext;
  /** The game's cues. */
  cues: GainNode;
  /** The radio. */
  music: GainNode;
  /** A send into a small, bright room. */
  room: GainNode;
  /** A send into a dotted-eighth echo. */
  echo: GainNode;
  noise: AudioBuffer;
}

const CUES = 0.2;
const MUSIC = 0.42;

/** A room, made rather than recorded: noise that fades the way a room does. */
function impulse(ac: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      // Each reflection a little duller than the last.
      low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * p);
      d[i] = low * Math.pow(1 - p, 2.6);
    }
  }
  return buf;
}

export function buildDesk(ac: BaseAudioContext): Desk {
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 10;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.18;
  limiter.connect(ac.destination);

  const cues = ac.createGain();
  cues.gain.value = CUES;
  cues.connect(limiter);
  const music = ac.createGain();
  music.gain.value = MUSIC;
  music.connect(limiter);

  const wall = ac.createConvolver();
  wall.buffer = impulse(ac, 1.7);
  const room = ac.createGain();
  const roomOut = ac.createGain();
  roomOut.gain.value = 0.16;
  room.connect(wall);
  wall.connect(roomOut);
  roomOut.connect(limiter);

  const echo = ac.createGain();
  const tape = ac.createDelay(1);
  tape.delayTime.value = 0.33;
  const again = ac.createGain();
  again.gain.value = 0.36;
  const dull = ac.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 2600;
  const echoOut = ac.createGain();
  echoOut.gain.value = 0.1;
  echo.connect(tape);
  tape.connect(dull);
  dull.connect(again);
  again.connect(tape);
  dull.connect(echoOut);
  echoOut.connect(limiter);

  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  return { ac, cues, music, room, echo, noise };
}

let desk: (Desk & { ac: AudioContext }) | null = null;

type Session = { type: string };
/** 'ambient' obeys the ringer switch and mixes under someone's own music.
 *  'playback' is for the radio, which was asked for, so it sounds either way. */
export function setSession(type: 'ambient' | 'playback'): void {
  try {
    const session = (navigator as unknown as { audioSession?: Session }).audioSession;
    if (session && session.type !== type) session.type = type;
  } catch {
    // ignore: older browsers have no audio session
  }
}

/** The desk, made on first use. Call it inside a tap. */
export function liveDesk(): (Desk & { ac: AudioContext }) | null {
  if (typeof window === 'undefined') return null;
  if (!desk) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    setSession('ambient');
    try {
      desk = buildDesk(new Ctor()) as Desk & { ac: AudioContext };
    } catch {
      return null;
    }
  }
  // iOS parks a context as "interrupted" after a call or a trip to the home
  // screen, so anything but running gets woken.
  if (desk.ac.state !== 'running') void desk.ac.resume().catch(() => {});
  return desk;
}

export type Wave = OscillatorType | 'noise';

export interface Note {
  /** Frequency in Hz. For noise, the centre of the band it is heard through. */
  f: number;
  /** Start, seconds from now. */
  t: number;
  /** Length in seconds. */
  d: number;
  wave?: Wave;
  gain?: number;
  /** Glide to this frequency over the note. */
  to?: number;
  /** Seconds to reach full level. */
  soft?: number;
  /** Two voices a hair apart instead of one: wide and warm. */
  fat?: number;
  /** Lowpass, Hz: how bright. */
  cut?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** How much goes to the room and the echo. */
  room?: number;
  echo?: number;
}

/** Put one note on a bus. Everything Open World plays is made of these. */
export function voice(k: Desk, bus: GainNode, n: Note, at: number, bend = 1): void {
  const { ac } = k;
  const start = at + n.t;
  const end = start + n.d;
  const g = ac.createGain();
  const peak = n.gain ?? 0.5;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + (n.soft ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, end);

  let into: AudioNode = g;
  if (n.wave === 'noise') {
    const src = ac.createBufferSource();
    src.buffer = k.noise;
    src.loop = true;
    const band = ac.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(n.f, start);
    if (n.to) band.frequency.exponentialRampToValueAtTime(n.to, end);
    src.connect(band);
    band.connect(g);
    src.start(start, (n.f * 7.13) % 0.9);
    src.stop(end + 0.02);
  } else {
    if (n.cut) {
      const low = ac.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = n.cut;
      low.connect(g);
      into = low;
    }
    const spread = n.fat ? [-n.fat, n.fat] : [0];
    for (const cents of spread) {
      const osc = ac.createOscillator();
      osc.type = n.wave ?? 'square';
      osc.detune.value = cents;
      osc.frequency.setValueAtTime(n.f * bend, start);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to * bend, end);
      osc.connect(into);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  }

  let out: AudioNode = g;
  if (n.pan && typeof ac.createStereoPanner === 'function') {
    const p = ac.createStereoPanner();
    p.pan.value = n.pan;
    g.connect(p);
    out = p;
  }
  out.connect(bus);
  const send = (to: GainNode, amount?: number) => {
    if (!amount) return;
    const s = ac.createGain();
    s.gain.value = amount * (bus === k.cues ? CUES : MUSIC);
    out.connect(s);
    s.connect(to);
  };
  send(k.room, n.room);
  send(k.echo, n.echo);
}
