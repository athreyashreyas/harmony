import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { Area, Habit } from '@harmony/shared';
import { cityOf, floorsLeft, plural } from '../../lib/play/city';
import { along, arrived, dashClock, lengthFor, LENGTHS, stale, useDrive } from '../../lib/play/drive';
import type { PlayState } from '../../lib/play/engine';
import { haptic } from '../../lib/play/fx';
import { STATIONS, stationById, useRadio } from '../../lib/play/radio';
import { Road } from '../../lib/play/scene/road';
import { useSceneHour } from '../../lib/play/scene/useSceneHour';
import { sfx } from '../../lib/play/sound';
import type { PaintJob } from '../../lib/play/unlocks';
import { usePlay } from '../../lib/play/usePlay';
import { useFocusTrap } from '../../lib/useFocusTrap';

// The Drive: pick a job, pick how long, and the coast road keeps you company
// while you go and do it. The trip itself lives in lib/play/drive.ts and runs
// on the wall clock, so closing this, locking the phone or losing the app
// changes nothing about it.

/** With nobody touching it for this long, the dash dims to just the clock. */
const REST_MS = 9000;

interface Props {
  open: boolean;
  onClose: () => void;
  state: PlayState;
  areas: Area[];
  /** Open jobs, the bounty first. */
  jobs: Habit[];
  habits: Habit[];
  bountyId: string | null;
  paint: PaintJob;
  /** Tick a job off, exactly as tapping its circle would. */
  onDone: (habit: Habit) => void;
}

export default function Drive(props: Props) {
  return createPortal(<AnimatePresence>{props.open && <Cockpit {...props} />}</AnimatePresence>, document.body);
}

/** The clock, only as often as the dash needs it. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const read = () => setNow(Date.now());
    read();
    const t = window.setInterval(read, 500);
    document.addEventListener('visibilitychange', read);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', read);
    };
  }, [on]);
  return now;
}

/** Keep the screen on while the road is showing, where the phone allows it. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const ask = () => {
      if (document.hidden) return;
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (live) lock = l;
          else void l.release();
        })
        .catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}

function lengthLabel(m: number | null): string {
  return m == null ? 'Open road' : `${m} min`;
}

function Cockpit({ onClose, state, areas, jobs, habits, bountyId, paint, onDone }: Props) {
  const panel = useFocusTrap<HTMLDivElement>(true);
  const reduced = useReducedMotion() ?? false;
  const sound = usePlay((s) => s.sound);
  const trip = useDrive((s) => s.trip);
  const drive = useDrive.getState();
  const radio = useRadio();
  const hour = useSceneHour();
  const now = useNow(trip != null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const road = useRef<Road | null>(null);

  const [pick, setPick] = useState<string | null>(jobs[0]?.id ?? null);
  const job = jobs.find((h) => h.id === pick) ?? jobs[0] ?? null;
  const [minutes, setMinutes] = useState<number | null>(() => (job ? lengthFor(job.id) : null));
  const driving = trip ? (habits.find((h) => h.id === trip.habitId) ?? null) : null;
  const there = trip != null && arrived(trip, now);

  // A trip whose habit has gone, or that was forgotten long ago, just ends.
  useEffect(() => {
    if (trip && ((trip.habitId && !driving) || stale(trip, now))) drive.end();
  }, [trip, driving, now, drive]);

  const [awake, setAwake] = useState(true);
  const restAt = useRef(0);
  const wake = () => {
    window.clearTimeout(restAt.current);
    setAwake(true);
    restAt.current = window.setTimeout(() => setAwake(false), REST_MS);
  };
  useEffect(() => {
    wake();
    return () => window.clearTimeout(restAt.current);
  }, [trip?.startedAt]);
  const resting = trip != null && !there && !awake;
  useAwake(trip != null);

  const who = driving ?? job;
  const area = who ? (areas.find((a) => a.id === who.areaId) ?? null) : null;
  const city = useMemo(() => cityOf(state), [state]);
  const here = city.find((d) => d.areaId === area?.id) ?? null;
  const why = area?.whySentence?.trim() || null;
  const dash = useRef<HTMLDivElement>(null);
  const signs = useMemo(() => {
    const out: string[] = [];
    if (why) out.push(why.length > 90 ? `${why.slice(0, 88).trimEnd()}…` : why);
    if (here && here.rising.style !== 'house') out.push(`The ${here.rising.name}. ${plural(floorsLeft(here.rising), 'floor')} to go`);
    out.push(trip ? 'Phone down. We will drive' : 'Two minutes counts');
    for (const a of areas) {
      const w = a.whySentence?.trim();
      if (w && a.id !== area?.id && w.length < 60) out.push(w);
    }
    return out.slice(0, 5);
  }, [why, here, areas, area?.id, trip]);

  // ── The road ───────────────────────────────────────────────────────────
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const r = new Road(el, reduced);
    road.current = r;
    const size = new ResizeObserver(() => r.resize(el.clientWidth, el.clientHeight));
    size.observe(el);
    const run = () => (document.hidden ? r.stop() : r.start());
    run();
    document.addEventListener('visibilitychange', run);
    let live = true;
    void document.fonts?.ready.then(() => live && r.resize(el.clientWidth, el.clientHeight));
    return () => {
      live = false;
      size.disconnect();
      document.removeEventListener('visibilitychange', run);
      r.destroy();
      road.current = null;
    };
  }, [reduced]);
  useEffect(() => {
    if (!road.current) return;
    road.current.fps = resting ? 30 : 60;
    road.current.set({
      districts: city,
      hour,
      accent: paint.trim,
      along: trip ? along(trip, now) : 0,
      speed: trip ? (there ? 0.35 : 1) : 0.28,
      signs,
      plate: `LV ${state.level}`,
      covered: resting ? 0 : (dash.current?.offsetHeight ?? 0) / window.innerHeight,
      party: there || (trip != null && !trip.habitId),
    });
  });

  // ── Arriving ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!there || !trip || trip.rang) return;
    drive.rang();
    if (sound) sfx.arrived();
    haptic([30, 120, 30, 120, 60]);
  }, [there, trip, sound, drive]);

  function setOff() {
    // The victory lap is two minutes, not a place to stay.
    drive.set(job?.id ?? '', job ? minutes : 2);
    if (sound) sfx.ignition();
    haptic(18);
    if (sound && !radio.on) radio.play();
  }
  /** Leaving the road running is fine; the radio only plays while you are
   *  here, so it cannot be left on by accident. */
  function leave() {
    radio.stop();
    onClose();
  }
  function pullOver() {
    drive.end();
    leave();
  }
  function done() {
    const h = driving;
    drive.end();
    leave();
    // Let the road slide away, so the reward lands on Home where it lives.
    if (h) window.setTimeout(() => onDone(h), 320);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      else wake();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // The radio belongs to the car.
  useEffect(() => () => useRadio.getState().stop(), []);

  const press = useRef<{ x: number; moved: boolean } | null>(null);

  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label="The Drive"
      tabIndex={-1}
      className="fixed inset-0 z-[70] overflow-hidden bg-[#0b0418] text-white outline-none"
      initial={{ opacity: 0, scale: reduced ? 1 : 1.08 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: reduced ? 1 : 1.06 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      onPointerDownCapture={wake}
    >
      <canvas
        ref={canvas}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={(e) => {
          press.current = { x: e.clientX, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p) return;
          if (Math.abs(e.clientX - p.x) > 8) p.moved = true;
          if (p.moved) road.current?.steer(((e.clientX / window.innerWidth) * 2 - 1) * 1.3);
        }}
        onPointerUp={() => {
          const p = press.current;
          press.current = null;
          // A tap wakes the dash; once it is awake, a tap is the horn.
          if (p && !p.moved && awake && trip && sound) sfx.horn();
        }}
        onPointerCancel={() => {
          press.current = null;
        }}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-safe">
        <div className="flex items-start justify-between gap-3 pt-3">
          <div className="min-w-0">
            {trip ? (
              <>
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-white/90">
                  {area && driving && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: area.color }} aria-hidden="true" />}
                  <span className="truncate">{driving ? driving.name : 'Victory lap'}</span>
                </p>
                <p className="pw-display mt-1 text-[64px] leading-[0.9] tabular-nums" role="timer" aria-live="off">
                  {dashClock(trip, now)}
                </p>
                <p className="mt-1.5 text-[13px] font-semibold text-white/80">
                  {there ? 'You are here.' : trip.minutes == null ? 'Drive as long as you like.' : 'Phone down. We will drive.'}
                </p>
              </>
            ) : (
              <>
                <p className="pw-display text-[34px] leading-none">The Drive</p>
                <p className="mt-1 text-[13px] font-semibold text-white/85">
                  {job ? 'You do the job. The road keeps you company.' : 'The board is clear. This one is just for you.'}
                </p>
              </>
            )}
          </div>
          <motion.button
            type="button"
            onClick={leave}
            aria-label={trip ? 'Close. The trip keeps going' : 'Close the Drive'}
            animate={{ opacity: resting ? 0.35 : 1 }}
            className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 ring-1 ring-inset ring-white/20 backdrop-blur-sm transition-transform active:scale-90"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {trip ? <path d="m6 9 6 6 6-6" /> : <path d="M6 6l12 12M18 6 6 18" />}
            </svg>
          </motion.button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {!trip ? (
          <Dash key="garage" at={dash}>
            {jobs.length > 0 && (
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Which job">
                {jobs.map((h) => {
                  const a = areas.find((x) => x.id === h.areaId);
                  const on = h.id === job?.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setPick(h.id);
                        setMinutes(lengthFor(h.id));
                      }}
                      className={`flex h-11 max-w-[78%] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors ${
                        on ? 'bg-white text-[#140a10]' : 'bg-white/10 text-white/90'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: h.color ?? a?.color }} aria-hidden="true" />
                      <span className="truncate">{h.name}</span>
                      {h.id === bountyId && <span aria-label="Bounty">🎯</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {job && (
              <div className="mt-3 grid grid-cols-4 gap-1 rounded-full bg-white/10 p-1" role="radiogroup" aria-label="How long">
                {LENGTHS.map((m) => (
                  <button
                    key={String(m)}
                    type="button"
                    role="radio"
                    aria-checked={m === minutes}
                    onClick={() => setMinutes(m)}
                    className={`h-9 rounded-full text-[13px] font-semibold transition-colors ${m === minutes ? 'bg-white text-[#140a10]' : 'text-white/85'}`}
                  >
                    {lengthLabel(m)}
                  </button>
                ))}
              </div>
            )}
            {job && (
              <p className="mt-2.5 text-center text-[13px] text-white/75">
                {minutes === 2
                  ? 'Two minutes is a real start. Keep going if you feel like it.'
                  : minutes == null
                    ? 'No finish line. Stop when the job is done.'
                    : 'A bell when time is up. Finish early whenever you like.'}
              </p>
            )}
            <RadioRow />
            <button
              type="button"
              onClick={setOff}
              className="pw-display mt-3 h-14 w-full rounded-full bg-[#ffc46b] text-[22px] leading-none text-[#3a2400] shadow-lift transition-transform active:scale-[0.97]"
            >
              {job ? 'Start driving' : 'Take a victory lap'}
            </button>
          </Dash>
        ) : there ? (
          <Dash key="there" at={dash}>
            {!driving ? (
              <>
                <p className="pw-display text-center text-[30px] leading-none">That&rsquo;s the lap.</p>
                <p className="mt-2 text-center text-[14px] text-white/80">Nothing here needs you now. See you next time.</p>
                <Gold onClick={pullOver}>Park up</Gold>
              </>
            ) : trip.minutes === 2 ? (
              // Two minutes is a start, so the easy tap carries on rather than
              // ticking something barely begun.
              <>
                <p className="pw-display text-center text-[30px] leading-none">You started. That was the hard part.</p>
                <p className="mt-2 text-center text-[14px] text-white/80">Carry on if it feels good. Tick it when it is really done.</p>
                <Gold onClick={() => drive.extend()}>Keep driving</Gold>
                <div className="mt-2 flex gap-2">
                  <Quiet onClick={done}>Job done</Quiet>
                  <Quiet onClick={pullOver}>Stop here</Quiet>
                </div>
              </>
            ) : (
              <>
                <p className="pw-display text-center text-[30px] leading-none">You made it.</p>
                <p className="mt-2 text-center text-[14px] text-white/80">Is {quoted(driving.name)} done?</p>
                <Gold onClick={done}>Job done</Gold>
                <div className="mt-2 flex gap-2">
                  <Quiet onClick={() => drive.extend()}>Keep driving</Quiet>
                  <Quiet onClick={pullOver}>Stop here</Quiet>
                </div>
              </>
            )}
          </Dash>
        ) : (
          !resting && (
            <Dash key="rolling" at={dash}>
              <RadioRow />
              <div className="mt-3 flex gap-2">
                <Quiet onClick={pullOver}>Pull over</Quiet>
                {driving && (
                  <button type="button" onClick={done} className="pw-display h-12 flex-[1.4] rounded-full bg-[#ffc46b] text-[18px] leading-none text-[#3a2400] transition-transform active:scale-[0.97]">
                    Job done
                  </button>
                )}
              </div>
            </Dash>
          )
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">
        {there ? 'Time is up. You made it.' : ''}
      </p>
    </motion.div>
  );
}

const quoted = (name: string): string => `“${name}”`;

function Dash({ children, at }: { children: ReactNode; at: Ref<HTMLDivElement> }) {
  return (
    <motion.div
      ref={at}
      className="absolute inset-x-3 bottom-0 mx-auto max-w-md pb-safe"
      initial={{ y: 70, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 70, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
    >
      <div className="mb-3 overflow-hidden rounded-[26px] bg-[#0d0618]/80 p-4 shadow-lift ring-1 ring-inset ring-white/12 backdrop-blur-xl">{children}</div>
    </motion.div>
  );
}

function Gold({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="pw-display mt-4 h-14 w-full rounded-full bg-[#ffc46b] text-[22px] leading-none text-[#3a2400] transition-transform active:scale-[0.97]">
      {children}
    </button>
  );
}

function Quiet({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-12 flex-1 rounded-full bg-white/10 text-[15px] font-semibold text-white transition-transform active:scale-[0.97]">
      {children}
    </button>
  );
}

/** The set in the dash: on or off, and a dial to turn. */
function RadioRow() {
  const { on, station, play, stop } = useRadio();
  const st = stationById(station);
  const turn = (by: number) => {
    const i = STATIONS.findIndex((s) => s.id === station);
    play(STATIONS[(i + by + STATIONS.length) % STATIONS.length].id);
  };
  return (
    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/[0.07] p-2 first:mt-0" role="group" aria-label="Radio">
      <button
        type="button"
        onClick={() => (on ? stop() : play())}
        aria-pressed={on}
        aria-label={on ? 'Radio off' : 'Radio on'}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors"
        style={{ background: on ? st.color : 'rgb(255 255 255 / 0.12)', color: on ? '#140a10' : '#fff' }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          {on ? <path d="M3 2.5h3.4v11H3zM9.6 2.5H13v11H9.6z" /> : <path d="M4 2v12l9.5-6z" />}
        </svg>
      </button>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="pw-display truncate text-[17px] leading-none">
          {st.name} <span className="text-white/55">{st.freq}</span>
        </p>
        <p className="mt-1 truncate text-[12px] text-white/70">{st.blurb}</p>
      </div>
      {([-1, 1] as const).map((by) => (
        <button
          key={by}
          type="button"
          onClick={() => turn(by)}
          aria-label={by < 0 ? 'Previous station' : 'Next station'}
          className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-white/85 transition-transform active:scale-90"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={by < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
          </svg>
        </button>
      ))}
    </div>
  );
}
