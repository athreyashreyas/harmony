import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { Area } from '@harmony/shared';
import { cityAt, cityFrames, cityOf, floorsLeft, plural, type Building, type District } from '../../lib/play/city';
import { eventOver } from '../../lib/play/events';
import type { PlayState } from '../../lib/play/engine';
import type { BayLayout } from '../../lib/play/scene/bay';
import { hourLabel } from '../../lib/play/scene/sky';
import { useSceneHour } from '../../lib/play/scene/useSceneHour';
import { sfx } from '../../lib/play/sound';
import type { PaintJob } from '../../lib/play/unlocks';
import { usePlay } from '../../lib/play/usePlay';
import { useFocusTrap } from '../../lib/useFocusTrap';
import BayCanvas, { type BayHandle } from './BayCanvas';

// Your city, full screen: every floor of it a job done for real. Drag along
// the shore, tap a building to see when it was finished, slide the sun
// across the day, or play the whole thing back from the first floor.

const layout = (w: number, h: number): BayLayout => {
  const scale = Math.max(2, Math.min(3.1, h / 300, w / 128));
  return { scale, shore: Math.round(h * 0.54), wall: Math.round(h * 0.665), front: 0.62 };
};

function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function CityView(props: { open: boolean; onClose: () => void; state: PlayState; areas: Area[]; paint: PaintJob }) {
  return createPortal(<AnimatePresence>{props.open && <City {...props} />}</AnimatePresence>, document.body);
}

function City({ onClose, state, areas, paint }: { onClose: () => void; state: PlayState; areas: Area[]; paint: PaintJob }) {
  const panel = useFocusTrap<HTMLDivElement>(true);
  const reduced = useReducedMotion() ?? false;
  const sound = usePlay((s) => s.sound);
  const real = useSceneHour();
  const [picked, setPicked] = useState<number | null>(null);
  const hour = picked ?? real;
  const city = useMemo(() => cityOf(state), [state]);
  const frames = useMemo(() => cityFrames(state), [state]);
  const bay = useRef<BayHandle>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [tapped, setTapped] = useState<{ building: Building; district: District } | null>(null);
  const [lapse, setLapse] = useState<{ i: number; part: number } | null>(null);
  const [party, setParty] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Open on the district that moved today, or the one nearest its next roof.
  useEffect(() => {
    const first =
      city.find((d) => d.lit) ?? [...city].sort((a, b) => floorsLeft(a.rising) / a.rising.floors - floorsLeft(b.rising) / b.rising.floors)[0];
    if (!first) return;
    setFocus(first.areaId);
    const t = window.setTimeout(() => bay.current?.bay()?.lookAt(first.areaId, true), 60);
    return () => window.clearTimeout(t);
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Dragging along the shore ──────────────────────────────────────────
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const settle = useRef(0);
  const track = useCallback(() => {
    window.clearTimeout(settle.current);
    // Follow the glide for a moment after the finger lifts.
    let n = 0;
    const read = () => {
      const at = bay.current?.bay()?.centred();
      if (at) setFocus(at);
      if (n++ < 8) settle.current = window.setTimeout(read, 160);
    };
    read();
  }, []);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (lapse) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    bay.current?.bay()?.grab();
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.hypot(dx, e.clientY - d.y) < 6) return;
    d.moved = true;
    d.x = e.clientX;
    bay.current?.bay()?.pan(dx);
    const at = bay.current?.bay()?.centred();
    if (at && at !== focus) {
      setFocus(at);
      setTapped(null);
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    bay.current?.bay()?.release();
    if (!d) return;
    if (d.moved) return track();
    const box = e.currentTarget.getBoundingClientRect();
    const found = bay.current?.bay()?.hit(e.clientX - box.left, e.clientY - box.top) ?? null;
    if (found) {
      setTapped(found);
      setFocus(found.district.areaId);
      bay.current?.bay()?.pulse(found.district.areaId, found.district.color);
      if (sound) sfx.knock(found.building.floors);
    } else {
      setTapped(null);
      bay.current?.bay()?.shell(paint.trim);
    }
  }

  function go(areaId: string) {
    setTapped(null);
    setFocus(areaId);
    bay.current?.bay()?.lookAt(areaId);
  }

  // ── The time-lapse ────────────────────────────────────────────────────
  const canLapse = frames.length >= 3 && !reduced;
  const lapsing = lapse != null;
  useEffect(() => {
    if (!lapsing) return;
    const total = Math.min(15_000, 6_000 + frames.length * 70);
    const from = performance.now();
    let raf = 0;
    let shown = -1;
    let quietUntil = 0;
    const step = (now: number) => {
      const part = Math.min(1, (now - from) / total);
      const i = Math.min(frames.length - 1, Math.floor(part * frames.length));
      setLapse({ i, part });
      bay.current?.bay()?.panTo(0.5 - 0.5 * Math.cos(Math.PI * part));
      if (i !== shown) {
        shown = i;
        if (sound && now > quietUntil) {
          sfx.pluck(i);
          quietUntil = now + 90;
        }
      }
      if (part < 1) raf = requestAnimationFrame(step);
      else {
        setLapse(null);
        setParty(true);
        const at = bay.current?.bay()?.centred();
        if (at) setFocus(at);
        if (sound) sfx.sweep();
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lapsing, frames, sound]);
  useEffect(() => {
    if (!party) return;
    const t = window.setTimeout(() => setParty(false), 5200);
    return () => window.clearTimeout(t);
  }, [party]);

  const past = useMemo(() => (lapse ? cityAt(state, frames[lapse.i]) : null), [state, frames, lapse?.i]); // eslint-disable-line react-hooks/exhaustive-deps
  // The sun goes round five times while the years go by, and ends on now.
  const playedHour = lapse ? (real + 24 * 5 * lapse.part) % 24 : party && hour > 6 && hour < 18.5 ? 20.8 : hour;

  const here = city.find((d) => d.areaId === focus) ?? city[0] ?? null;
  const why = here ? areas.find((a) => a.id === here.areaId)?.whySentence?.trim() : null;
  const floors = city.reduce((n, d) => n + d.floors, 0);
  const finished = city.reduce((n, d) => n + d.buildings.filter((b) => b.done && b.style !== 'house').length, 0);

  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label="Your city"
      tabIndex={-1}
      className="fixed inset-0 z-[70] overflow-hidden bg-[#0b0418] text-white outline-none"
      initial={{ opacity: 0, scale: reduced ? 1 : 1.08 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: reduced ? 1 : 1.06 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="absolute inset-0 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; bay.current?.bay()?.release(); }}>
        <BayCanvas
          ref={bay}
          layout={layout}
          fps={60}
          districts={past ?? city}
          hour={playedHour}
          accent={paint.trim}
          heat={state.heat}
          fireworks={party || state.today.swept}
          banner={lapse ? null : bannerFor(state)}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-4 pb-10 pt-safe">
        <div className="flex items-start justify-between gap-3 pt-3">
          <div className="min-w-0">
            <p className="pw-display text-[34px] leading-none">{lapse ? 'Time-lapse' : 'Your city'}</p>
            <p className="mt-1 text-[13px] font-semibold tabular-nums text-white/85" aria-live={lapse ? 'off' : 'polite'}>
              {lapse
                ? 'From your first job to today.'
                : `${plural(floors, 'floor')}, ${plural(finished, 'finished building')}. All of it built by jobs you did.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the city"
            className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 ring-1 ring-inset ring-white/20 backdrop-blur-sm transition-transform active:scale-90"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {!lapse && here && (
          <motion.div
            className="absolute inset-x-3 bottom-0 mx-auto max-w-md pb-safe"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          >
            <div className="mb-3 rounded-[26px] bg-[#0d0618]/80 p-4 shadow-lift ring-1 ring-inset ring-white/12 backdrop-blur-xl">
              <Plot here={here} tapped={tapped?.district.areaId === here.areaId ? tapped.building : null} why={why ?? null} />

              {city.length > 1 && (
                <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4" role="tablist" aria-label="Districts">
                  {city.map((d) => (
                    <button
                      key={d.areaId}
                      type="button"
                      role="tab"
                      aria-selected={d.areaId === here.areaId}
                      onClick={() => go(d.areaId)}
                      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors ${
                        d.areaId === here.areaId ? 'bg-white text-[#140a10]' : 'bg-white/10 text-white/85'
                      }`}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: d.color }} aria-hidden="true" />
                      {d.areaName}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center gap-3">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-white/80">
                  <span className="w-[58px] shrink-0 tabular-nums">{picked == null ? 'Now' : hourLabel(hour)}</span>
                  <input
                    type="range"
                    min={0}
                    max={23.75}
                    step={0.25}
                    value={hour}
                    onChange={(e) => setPicked(Number(e.target.value))}
                    onDoubleClick={() => setPicked(null)}
                    aria-label="Time of day"
                    aria-valuetext={hourLabel(hour)}
                    className="pw-sun min-w-0 flex-1"
                  />
                </label>
                {canLapse && (
                  <button
                    type="button"
                    onClick={() => {
                      setTapped(null);
                      setParty(false);
                      setLapse({ i: 0, part: 0 });
                    }}
                    className="pw-display flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#ffc46b] px-4 text-[14px] leading-none text-[#3a2400] transition-transform active:scale-95"
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                      <path d="M2 1v10l9-5z" />
                    </svg>
                    Time-lapse
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {lapse && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-1 pb-safe text-center">
          <p className="pw-display text-[44px] leading-none tabular-nums">
            {new Date(`${frames[lapse.i].date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
          </p>
          <p className="pw-display text-lg leading-none tabular-nums text-[#ffc46b]">
            {plural((past ?? []).reduce((n, d) => n + d.floors, 0), 'floor')}
          </p>
          <button type="button" onClick={() => setLapse(null)} className="mb-3 mt-5 h-11 px-6 text-sm font-semibold text-white/80">
            Skip
          </button>
        </div>
      )}
    </motion.div>
  );
}

/** What a passing plane says: the day's event, or how the board stands. */
function bannerFor(state: PlayState): string | null {
  if (state.today.swept) return 'THE CITY IS YOURS TODAY';
  if (state.today.restedLeft > 0 && state.today.away > 0) return 'WELCOME BACK, WE KEPT YOUR SPOT';
  if (state.today.event.kind !== 'clear' && !eventOver(state.today.event.kind, new Date().getHours())) return `${state.today.event.title.toUpperCase()} TODAY`;
  return null;
}

/** The plot under the middle of the view: what is rising, or what was tapped. */
function Plot({ here, tapped, why }: { here: District; tapped: Building | null; why: string | null }) {
  const b = tapped ?? here.rising;
  const left = floorsLeft(b);
  const house = b.style === 'house';
  const pct = Math.round((b.built / b.floors) * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="pw-display min-w-0 truncate text-[24px] leading-none">{house ? 'Beach house' : `The ${b.name}`}</p>
        <p className="shrink-0 text-[13px] font-semibold tabular-nums" style={{ color: '#ffc46b' }}>
          {b.done ? plural(b.floors, 'floor') : `${b.built} of ${b.floors} floors`}
        </p>
      </div>
      <p className="mt-1 text-[13px] leading-snug text-white/80">
        {house
          ? `Yours from day one. ${here.areaName} builds out from here.`
          : b.done
            ? `${here.areaName}. ${b.toppedOn ? `Topped out on ${longDate(b.toppedOn)}.` : 'Finished.'}`
            : left === 1
              ? `One more ${here.areaName} job and the roof goes on.`
              : `Every ${here.areaName} job adds to it. ${left} floors to the roof.`}
      </p>
      {!b.done && (
        <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={b.floors} aria-valuenow={b.built} aria-label={`The ${b.name}`}>
          <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${here.color}, #ffc46b)` }} initial={false} animate={{ width: `${Math.max(4, pct)}%` }} transition={{ type: 'spring', stiffness: 160, damping: 22 }} />
        </div>
      )}
      {why && !tapped && <p className="mt-2 line-clamp-2 text-[13px] italic text-white/65">“{why}”</p>}
    </div>
  );
}
