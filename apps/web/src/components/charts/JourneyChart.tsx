import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';
import type { Area } from '@harmony/shared';
import { historyStart, stacks, type Grain, type Scope, type Stack } from '../../lib/insights/depth';
import type { InsightsRange } from '../../lib/insights/analytics';
import { daysBetween } from '../../lib/time/dates';

// The whole history, as something you can move through. Every thing tended is a
// pebble in its area's colour, stacked by day. Pinch to zoom out and the days
// gather into weeks, then months; drag to go back; tap a stack to read it.
//
// The zoom is one number, the width of a day. The Week / Month / Year / All
// control above simply asks for a particular width.

const H = 176;
const TOP = 14;
const FOOT = 24;
const PLOT = H - TOP - FOOT;
const PAD = 14;
const MAX_DAY = 52;
const DAY_FROM = 8; // a day at least this wide gets its own stack
const WEEK_FROM = 1.7; // and at least this wide, a week does
const PEBBLE = 20;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => parse(iso).toLocaleDateString(undefined, o);

function title(s: Stack, grain: Grain): string {
  if (grain === 'day') return fmt(s.start, { weekday: 'long', day: 'numeric', month: 'long' });
  if (grain === 'month') return fmt(s.start, { month: 'long', year: 'numeric' });
  if (s.start === s.end) return fmt(s.start, { day: 'numeric', month: 'short' });
  return `${fmt(s.start, { day: 'numeric', month: 'short' })} to ${fmt(s.end, { day: 'numeric', month: 'short' })}`;
}

export default function JourneyChart({
  scope,
  areas,
  range,
  today,
  onOpenDay,
  onOpenWeek,
}: {
  scope: Scope;
  areas: Area[];
  range: InsightsRange;
  today: string;
  onOpenDay: (date: string) => void;
  onOpenWeek: (start: string) => void;
}) {
  const reduce = useReducedMotion();
  const from = useMemo(() => historyStart(scope.logs, today), [scope, today]);
  const total = daysBetween(from, today) + 1;

  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [dayRaw, setDay] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [picked, setPicked] = useState<string | null>(null); // a date inside the chosen stack
  const hold = useRef<{ at: number; x: number } | null>(null);
  const running = useRef<{ stop: () => void } | null>(null);
  const lastTap = useRef(0);

  const room = Math.max(1, width - PAD * 2);
  const fit = Math.min(MAX_DAY, room / total);
  const preset = clamp(range === 'week' ? room / 7 : range === 'month' ? room / 30 : range === 'year' ? room / 365 : fit, fit, MAX_DAY);
  const day = clamp(dayRaw ?? preset, fit, MAX_DAY);
  const grain: Grain = day >= DAY_FROM ? 'day' : day >= WEEK_FROM ? 'week' : 'month';

  const all = useMemo(
    () => ({
      day: stacks(scope, areas, 'day', from, today),
      week: stacks(scope, areas, 'week', from, today),
      month: stacks(scope, areas, 'month', from, today),
    }),
    [scope, areas, from, today],
  );
  const list = all[grain];
  const most = Math.max(1, ...list.map((s) => s.total));
  // One thing is one pebble while there is room for that, so a day reads as a
  // handful of things rather than as a score.
  const unit = Math.min(grain === 'day' ? PEBBLE : PLOT, PLOT / most);
  const plotW = Math.max(width, PAD * 2 + total * day);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep whatever is being zoomed about in place while the scale changes.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || width === 0) return;
    el.scrollLeft = hold.current ? PAD + hold.current.at * day - hold.current.x : el.scrollWidth;
    setLeft(el.scrollLeft);
  }, [day, width]);

  const now = useRef({ day, fit, width });
  useEffect(() => {
    now.current = { day, fit, width };
  });

  const glide = useCallback((to: number, at: number, x: number) => {
    running.current?.stop();
    hold.current = { at, x };
    const { day: d, fit: f } = now.current;
    const target = clamp(to, f, MAX_DAY);
    if (reduce) setDay(target);
    else running.current = animate(d, target, { type: 'spring', stiffness: 240, damping: 32, onUpdate: setDay });
  }, [reduce]);

  // The range control asks for a width, always ending on today.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (width === 0) return;
    const key = `${range}:${from}`;
    if (asked.current === key) return;
    const first = asked.current === null;
    asked.current = key;
    setPicked(null);
    if (first) setDay(preset);
    else glide(preset, total, width - PAD);
  }, [range, from, width, preset, total, glide]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let pinch: { dist: number; day: number } | null = null;
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const grab = (clientX: number) => {
      running.current?.stop();
      const x = clientX - el.getBoundingClientRect().left;
      hold.current = { at: (el.scrollLeft + x - PAD) / now.current.day, x };
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      pinch = { dist: spread(e.touches), day: now.current.day };
      grab((e.touches[0].clientX + e.touches[1].clientX) / 2);
    };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      if (hold.current) hold.current.x = (e.touches[0].clientX + e.touches[1].clientX) / 2 - el.getBoundingClientRect().left;
      setDay(clamp((pinch.day * spread(e.touches)) / Math.max(1, pinch.dist), now.current.fit, MAX_DAY));
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    // A trackpad pinch arrives as a wheel event with ctrl held.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      grab(e.clientX);
      setDay(clamp(now.current.day * Math.exp(-e.deltaY * 0.01), now.current.fit, MAX_DAY));
    };
    const gesture = (e: Event) => e.preventDefault();
    let frame = 0;
    const scroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setLeft(el.scrollLeft));
    };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', gesture);
    el.addEventListener('scroll', scroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      running.current?.stop();
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', gesture);
      el.removeEventListener('scroll', scroll);
    };
  }, []);

  const chosenDate = picked ?? today;
  const chosen = Math.max(0, list.findIndex((s) => s.start <= chosenDate && s.end >= chosenDate));
  const sel = list[chosen];
  const areaName = new Map(areas.map((a) => [a.id, a.name]));

  function step(by: number) {
    const next = list[chosen + by];
    const el = scroller.current;
    if (!next || !el) return;
    setPicked(next.start);
    const mid = PAD + (next.offset + next.days / 2) * day;
    if (mid < el.scrollLeft + 24 || mid > el.scrollLeft + width - 24) el.scrollTo({ left: mid - width / 2, behavior: reduce ? 'auto' : 'smooth' });
  }

  // The buttons zoom about the chosen stack while it is on screen, and about the
  // middle of the view when it is not.
  function zoomBy(factor: number) {
    const at = sel ? sel.offset + sel.days / 2 : 0;
    const x = PAD + at * day - left;
    if (sel && x > 0 && x < width) glide(day * factor, at, x);
    else glide(day * factor, (left + width / 2 - PAD) / day, width / 2);
  }

  function tap(e: React.MouseEvent) {
    const el = scroller.current;
    if (!el) return;
    const x = e.clientX - el.getBoundingClientRect().left;
    const at = clamp((el.scrollLeft + x - PAD) / day, 0, total - 1);
    if (e.timeStamp - lastTap.current < 300) {
      lastTap.current = 0;
      glide(day < DAY_FROM ? room / 30 : fit, at, x);
      return;
    }
    lastTap.current = e.timeStamp;
    const hit = list.find((s) => at >= s.offset && at < s.offset + s.days);
    if (hit) setPicked(hit.start);
  }

  function open() {
    if (!sel) return;
    if (grain === 'day') onOpenDay(sel.start);
    else if (grain === 'week') onOpenWeek(sel.start);
    else glide(room / 32, sel.offset + sel.days / 2, width / 2);
  }

  // Only what is near the screen is drawn, so years of history stay light.
  const seen = list.filter((s) => {
    const x = PAD + s.offset * day;
    return x + s.days * day > left - 80 && x < left + width + 80;
  });
  const labelGap = grain === 'day' ? Math.max(1, Math.ceil(38 / day)) : grain === 'week' ? Math.ceil(46 / (day * 7)) : Math.ceil(34 / (day * 30));
  const label = (s: Stack, i: number): string | null => {
    // Counted back from the end, so the newest stack is always named.
    if ((list.length - 1 - i) % labelGap !== 0) return null;
    if (grain === 'day') return day > 30 ? fmt(s.start, { weekday: 'short' }) : fmt(s.start, { day: 'numeric', month: 'short' });
    if (grain === 'week') return fmt(s.start, { day: 'numeric', month: 'short' });
    return fmt(s.start, { month: 'short' });
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-faint">{grain === 'day' ? 'Day by day' : grain === 'week' ? 'Week by week' : 'Month by month'}</p>
        <div className="flex gap-1.5">
          <Zoom label="Zoom out" disabled={day <= fit * 1.01} onClick={() => zoomBy(1 / 2.2)} />
          <Zoom label="Zoom in" plus disabled={day >= MAX_DAY * 0.99} onClick={() => zoomBy(2.2)} />
        </div>
      </div>

      <div
        ref={scroller}
        className="-mx-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden mt-1 cursor-pointer overflow-x-auto overscroll-x-contain"
        style={{ touchAction: 'pan-x pan-y' }}
        onClick={tap}
        role="img"
        aria-label={`What you tended, ${grain} by ${grain}. Use the arrows below to move through it.`}
      >
        <svg width={plotW} height={H} className="block" aria-hidden="true">
          <line x1={0} x2={plotW} y1={H - FOOT + 1.5} y2={H - FOOT + 1.5} stroke="var(--parchment-edge)" />
          {seen.map((s) => {
            const i = list.indexOf(s);
            const w = s.days * day;
            const x = PAD + s.offset * day;
            const gap = Math.min(3, w * 0.22);
            const bw = Math.min(w - gap, grain === 'day' ? 26 : 34);
            const bx = x + (w - bw) / 2;
            const on = s === sel;
            const text = label(s, i);
            let up = 0;
            return (
              <g key={`${grain}:${s.key}`}>
                {on && <rect x={x + gap / 4} y={2} width={Math.max(2, w - gap / 2)} height={H - FOOT - 2} rx={Math.min(8, w / 3)} fill="var(--accent-base)" opacity={0.1} />}
                {s.total === 0 && w > 6 && <circle cx={x + w / 2} cy={H - FOOT - 4} r={1.5} fill="var(--parchment-edge)" />}
                <motion.g
                  initial={reduce ? false : { scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: on ? 1 : 0.86 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 24, delay: Math.min(0.28, Math.max(0, (x - left) / Math.max(1, width)) * 0.28) }}
                  style={{ transformBox: 'view-box', transformOrigin: `${bx}px ${H - FOOT}px` }}
                >
                  {s.parts.flatMap((p) => {
                    // A pebble each by day; further out, one block per area.
                    const blocks = grain === 'day' ? Array.from({ length: p.count }, () => 1) : [p.count];
                    return blocks.map((n, k) => {
                      const h = n * unit;
                      const y = H - FOOT - up - h;
                      up += h;
                      const inset = Math.min(1, h * 0.12);
                      return (
                        <rect key={`${p.areaId}:${k}`} x={bx} y={y + inset} width={Math.max(1, bw)} height={Math.max(1, h - inset * 2)} rx={Math.min(5, bw / 2.4, h / 2.4)} fill={p.color} />
                      );
                    });
                  })}
                </motion.g>
                {text && (
                  <text x={x + w / 2} y={H - 7} textAnchor="middle" fontSize="10" fill={on ? 'var(--ink-strong)' : 'var(--ink-faint)'} fontWeight={on ? 600 : 400}>
                    {text}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {sel && (
        <div className="mt-3 rounded-2xl bg-parchment-raised/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <Arrow label="Earlier" back disabled={chosen === 0} onClick={() => step(-1)} />
            <div className="min-w-0 text-center" aria-live="polite">
              <p className="truncate text-sm font-medium text-ink-strong">{sel.start === today && grain === 'day' ? 'Today' : title(sel, grain)}</p>
              <p className="text-xs text-ink-muted">{sel.total === 0 ? (sel.start === today ? 'Still open' : 'A quiet stretch') : `${sel.total} tended`}</p>
            </div>
            <Arrow label="Later" disabled={chosen === list.length - 1} onClick={() => step(1)} />
          </div>
          {sel.parts.length > 0 && (
            <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1">
              {sel.parts.map((p) => (
                <span key={p.areaId} className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                  {areaName.get(p.areaId)} {p.count}
                </span>
              ))}
            </div>
          )}
          <button type="button" onClick={open} className="mt-2.5 w-full rounded-full bg-accent-wash py-2.5 text-sm font-medium text-accent-emphasis transition-transform active:scale-[0.98]">
            {grain === 'day' ? 'Open this day' : grain === 'week' ? 'Open this week' : 'Look closer'}
          </button>
        </div>
      )}
    </div>
  );
}

function Zoom({ label, plus, disabled, onClick }: { label: string; plus?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-full bg-parchment-raised text-ink-body transition-transform active:scale-90 disabled:opacity-35">
      <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d={plus ? 'M3 8h10M8 3v10' : 'M3 8h10'} />
      </svg>
    </button>
  );
}

function Arrow({ label, back, disabled, onClick }: { label: string; back?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-body transition-transform active:scale-90 disabled:opacity-25">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  );
}
