import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useSpring, useTransform } from 'framer-motion';
import type { Area, Habit } from '@harmony/shared';
import { hexToRgba } from '../../lib/color';
import { softSpring } from '../../lib/motion';
import type { PlayState } from '../../lib/play/engine';
import { PW_GOLD, PW_GOLD_INK } from '../../lib/play/palette';
import { describeDonutSegment, petalCenter } from '../Bloom/geometry';

// The Bloom, redrawn as a radar for Open World. It is the same reading of the
// same two weeks: every district is an area of life and fills exactly as its
// petal would. What the radar adds is today: each of today's jobs sits on the
// rim of its district as a blip, pulsing until it is done, and the bounty is a
// gold diamond. Tap a district to filter the list; hold it to see the stat.

const SIZE = 220;
const C = SIZE / 2;
const MIN_R = 24;
const MAX_R = 82;
const RIM_R = 92;
const GAP = 4;
const HOLD_MS = 240;

function District({
  area,
  activity,
  start,
  end,
  dimmed,
  onTap,
  onHold,
  onRelease,
}: {
  area: Area;
  activity: number;
  start: number;
  end: number;
  dimmed: boolean;
  onTap: () => void;
  onHold: () => void;
  onRelease: () => void;
}) {
  const r = useSpring(MIN_R, softSpring);
  useEffect(() => {
    r.set(MIN_R + (MAX_R - MIN_R) * activity);
  }, [activity, r]);
  const fill = useTransform(r, (v) => describeDonutSegment(C, C, MIN_R, v, start, end));
  const track = describeDonutSegment(C, C, MIN_R, MAX_R, start, end);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  return (
    <motion.g
      role="button"
      tabIndex={0}
      aria-label={`${area.name} district`}
      className="[&:focus:not(:focus-visible)]:outline-none"
      style={{ cursor: 'pointer' }}
      animate={{ opacity: dimmed ? 0.25 : 1 }}
      transition={{ duration: 0.25 }}
      onPointerDown={() => {
        held.current = false;
        timer.current = setTimeout(() => {
          held.current = true;
          onHold();
        }, HOLD_MS);
      }}
      onPointerUp={() => {
        if (timer.current) clearTimeout(timer.current);
        if (held.current) onRelease();
        else onTap();
      }}
      onPointerLeave={() => {
        if (timer.current) clearTimeout(timer.current);
        if (held.current) onRelease();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault(); // Space would otherwise scroll the page
          onTap();
        }
      }}
    >
      <path d={track} fill={hexToRgba(area.color, 0.14)} stroke={hexToRgba(area.color, 0.35)} strokeWidth="0.6" />
      <motion.path d={fill} fill={hexToRgba(area.color, 0.88)} />
    </motion.g>
  );
}

export default function Radar({
  areas,
  habits,
  activities,
  state,
  selectedAreaId,
  onSelectArea,
}: {
  areas: Area[];
  habits: Habit[];
  activities: number[];
  state: PlayState;
  selectedAreaId: string | null;
  onSelectArea: (areaId: string) => void;
}) {
  const [held, setHeld] = useState<Area | null>(null);
  const slice = areas.length > 0 ? 360 / areas.length : 0;
  const statByArea = useMemo(() => new Map(state.stats.map((s) => [s.areaId, s])), [state.stats]);

  // Today's jobs as blips on the rim of their district, spread evenly along it.
  const blips = useMemo(() => {
    const done = new Set(state.today.doneIds);
    const jobs = new Set(state.today.jobIds);
    const out: Array<{ id: string; x: number; y: number; color: string; done: boolean; bounty: boolean }> = [];
    areas.forEach((area, i) => {
      const mine = habits.filter((h) => jobs.has(h.id) && h.areaId === area.id);
      const start = i * slice + GAP;
      const end = (i + 1) * slice - GAP;
      mine.forEach((h, k) => {
        const t = (k + 1) / (mine.length + 1);
        const angle = start + (end - start) * t;
        const p = petalCenter(C, C, RIM_R, angle, angle);
        out.push({
          id: h.id,
          x: p.x,
          y: p.y,
          color: h.color ?? area.color,
          done: done.has(h.id),
          bounty: h.id === state.today.bountyId,
        });
      });
    });
    return out;
  }, [areas, habits, slice, state.today]);

  const focusId = held?.id ?? selectedAreaId;
  const heldStat = held ? statByArea.get(held.id) : undefined;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[320px]" data-tour="radar">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full overflow-visible" role="group" aria-label="Your map">
        <defs>
          <linearGradient id="pw-sweep-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--accent-base)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--accent-base)" stopOpacity="0.32" />
          </linearGradient>
          <radialGradient id="pw-radar-ground" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="var(--parchment-surface)" stopOpacity="1" />
            <stop offset="1" stopColor="var(--parchment-raised)" stopOpacity="1" />
          </radialGradient>
        </defs>

        {/* Ground, rings, crosshair. */}
        <circle cx={C} cy={C} r={RIM_R + 6} fill="url(#pw-radar-ground)" stroke="var(--accent-base)" strokeOpacity="0.55" strokeWidth="1.5" />
        {[0.33, 0.66, 1].map((f) => (
          <circle key={f} cx={C} cy={C} r={MIN_R + (MAX_R - MIN_R) * f} fill="none" stroke="var(--parchment-edge)" strokeDasharray="2 4" />
        ))}
        <path d={`M ${C} ${C - RIM_R - 6} V ${C + RIM_R + 6} M ${C - RIM_R - 6} ${C} H ${C + RIM_R + 6}`} stroke="var(--parchment-edge)" strokeWidth="0.6" />

        {areas.map((area, i) => (
          <District
            key={area.id}
            area={area}
            activity={activities[i] ?? 0}
            start={i * slice + GAP / 2}
            end={(i + 1) * slice - GAP / 2}
            dimmed={focusId != null && focusId !== area.id}
            onTap={() => onSelectArea(area.id)}
            onHold={() => setHeld(area)}
            onRelease={() => setHeld(null)}
          />
        ))}

        {/* The sweep: one slow turn, purely decorative. */}
        <g className="pw-sweep" pointerEvents="none" aria-hidden="true">
          <path d={`M ${C} ${C} L ${C} ${C - RIM_R - 6} A ${RIM_R + 6} ${RIM_R + 6} 0 0 1 ${C + (RIM_R + 6) * Math.sin(Math.PI / 4)} ${C - (RIM_R + 6) * Math.cos(Math.PI / 4)} Z`} fill="url(#pw-sweep-grad)" />
          <line x1={C} y1={C} x2={C + (RIM_R + 6) * Math.sin(Math.PI / 4)} y2={C - (RIM_R + 6) * Math.cos(Math.PI / 4)} stroke="var(--accent-base)" strokeOpacity="0.7" strokeWidth="1.2" />
        </g>

        {/* Today's jobs on the rim. */}
        <g pointerEvents="none">
          {blips.map((b) =>
            b.bounty && !b.done ? (
              <rect
                key={b.id}
                x={b.x - 4.5}
                y={b.y - 4.5}
                width="9"
                height="9"
                rx="1.5"
                transform={`rotate(45 ${b.x} ${b.y})`}
                fill={PW_GOLD}
                stroke={PW_GOLD_INK}
                strokeWidth="1"
                className="pw-blip"
              />
            ) : (
              <circle
                key={b.id}
                cx={b.x}
                cy={b.y}
                r={b.done ? 2.6 : 3.8}
                fill={b.done ? 'var(--parchment-surface)' : b.color}
                stroke={b.color}
                strokeWidth={b.done ? 1.4 : 1}
                className={b.done ? undefined : 'pw-blip'}
              />
            ),
          )}
        </g>

        {/* You are here. */}
        <circle cx={C} cy={C} r={MIN_R - 3} fill="var(--accent-base)" />
        <text x={C} y={C - 8} textAnchor="middle" fontSize="6.5" fill="var(--on-accent)" opacity="0.85" style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.12em' }}>
          LV
        </text>
        <text x={C} y={C + 11} textAnchor="middle" fontSize={state.level >= 100 ? 12 : 16} fill="var(--on-accent)" style={{ fontFamily: 'var(--font-display)' }}>
          {state.level}
        </text>
      </svg>

      <AnimatePresence>
        {held && (
          <motion.div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <motion.div
              className="flex h-[88%] w-[88%] flex-col items-center justify-center rounded-full p-6 text-center text-white shadow-sheet"
              style={{ backgroundColor: held.color }}
              initial={{ scale: 0.45 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.45 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            >
              {heldStat && (
                <p className="pw-display text-3xl leading-none">
                  {heldStat.name} · Lv {heldStat.level}
                </p>
              )}
              <p className="mt-1 font-serif text-lg">{held.name}</p>
              {held.whySentence && (
                <p className="mt-2 line-clamp-3 px-2 text-sm italic leading-snug text-white/90">&ldquo;{held.whySentence}&rdquo;</p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
