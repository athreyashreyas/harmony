import { useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { clockShape, minutesApart, timeInWords, type ClockMark } from '../../lib/insights/depth';

// A day drawn as the sky sees it: noon at the top, midnight at the bottom,
// morning on the left and evening on the right. Every time something was tended
// is a small light at its hour, and the soft shape inside swells where they
// gather. Run a finger round it to read any hour.

const SIZE = 300;
const C = SIZE / 2;
const INNER = 52;
const OUTER = 104;
const MARKS_FROM = 110;
const MARKS_TO = 132;
const NEAR = 45; // minutes either side of the finger
const MOST = 260;

const angle = (minute: number) => (minute / 1440) * Math.PI * 2 + Math.PI / 2; // midnight points down
const at = (minute: number, r: number): [number, number] => [C + Math.cos(angle(minute)) * r, C + Math.sin(angle(minute)) * r];

function blob(shape: number[]): string {
  const pts = shape.map((v, i) => at((i / shape.length) * 1440, INNER + v * (OUTER - INNER)));
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

export default function DayClock({
  marks,
  colorOf,
  nameOf,
  rest,
  size = 300,
}: {
  marks: ClockMark[];
  colorOf: (m: ClockMark) => string;
  nameOf: (habitId: string) => string;
  /** What the middle says when nobody is touching it. */
  rest: { figure: string; caption: string };
  size?: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduce = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const [finger, setFinger] = useState<number | null>(null);
  const shape = useMemo(() => blob(clockShape(marks)), [marks]);

  // The newest few hundred are plenty to see by. Each is set back a little by
  // its own steady offset, so a busy hour reads as a cluster and not a smear.
  const lights = useMemo(
    () =>
      marks.slice(-MOST).map((m, i) => {
        const [x, y] = at(m.minute, MARKS_FROM + ((i * 7919) % 100) / 100 * (MARKS_TO - MARKS_FROM));
        return { m, x, y };
      }),
    [marks],
  );

  const near = finger == null ? [] : marks.filter((m) => minutesApart(m.minute, finger) <= NEAR);
  const names = useMemo(() => {
    const count = new Map<string, number>();
    for (const m of near) count.set(m.habitId, (count.get(m.habitId) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([h]) => nameOf(h));
  }, [near, nameOf]);

  function read(e: React.PointerEvent) {
    const b = svg.current?.getBoundingClientRect();
    if (!b) return;
    const a = Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2);
    const minute = (((a - Math.PI / 2) / (Math.PI * 2)) * 1440 + 2880) % 1440;
    setFinger((Math.round(minute / 30) * 30) % 1440);
  }

  function key(e: React.KeyboardEvent) {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 30 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -30 : 0;
    if (!by) return;
    e.preventDefault();
    setFinger((f) => ((f ?? 720) + by + 1440) % 1440);
  }

  const middle = finger == null ? rest : { figure: timeInWords(finger), caption: near.length ? `${near.length} tended` : 'quiet' };

  return (
    <div className="mx-auto w-full" style={{ maxWidth: size }}>
      <div className="relative">
        <svg
          ref={svg}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="block w-full cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent-base"
          style={{ touchAction: 'pan-y' }}
          role="slider"
          tabIndex={0}
          aria-label="When in the day you tend"
          aria-valuemin={0}
          aria-valuemax={1439}
          aria-valuenow={finger ?? 720}
          aria-valuetext={`${middle.figure}, ${middle.caption}${names.length ? `, mostly ${names.join(' and ')}` : ''}`}
          onPointerDown={read}
          onPointerMove={(e) => (e.pointerType === 'mouse' ? e.buttons === 1 : true) && read(e)}
          onKeyDown={key}
        >
          <defs>
            {/* Day above, night below. */}
            <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E3A92E" stopOpacity="0.2" />
              <stop offset="48%" stopColor="#E3A92E" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#5E63B6" stopOpacity="0.24" />
            </linearGradient>
            <radialGradient id={`${id}in`} gradientUnits="userSpaceOnUse" cx={C} cy={C} r={OUTER}>
              <stop offset="45%" stopColor="var(--accent-base)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--accent-base)" stopOpacity="0.6" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r={MARKS_TO + 6} fill={`url(#${id}sky)`} />
          <circle cx={C} cy={C} r={OUTER + 1} fill="var(--parchment-surface)" opacity={0.72} />
          {Array.from({ length: 24 }, (_, h) => {
            const [x1, y1] = at(h * 60, OUTER - (h % 6 === 0 ? 5 : 2));
            const [x2, y2] = at(h * 60, OUTER + 1);
            return <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-faint)" strokeOpacity={h % 6 === 0 ? 0.8 : 0.35} />;
          })}

          {marks.length > 0 && (
            <motion.path
              d={shape}
              fill={`url(#${id}in)`}
              stroke="var(--accent-base)"
              strokeWidth={1.5}
              initial={reduce ? false : { scale: 0.62, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ type: 'spring', stiffness: 90, damping: 14 }}
              style={{ transformBox: 'view-box', transformOrigin: 'center' }}
            />
          )}

          {lights.map(({ m, x, y }, i) => {
            const lit = finger == null || minutesApart(m.minute, finger) <= NEAR;
            return (
              <circle key={i} cx={x} cy={y} r={lit && finger != null ? 4 : 3} fill={colorOf(m)} opacity={lit ? 0.82 : 0.14} style={reduce ? undefined : { transition: 'opacity 0.2s, r 0.2s' }} />
            );
          })}

          {finger != null && (() => {
            const [x1, y1] = at(finger, INNER);
            const [x2, y2] = at(finger, MARKS_TO + 6);
            return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--accent-emphasis)" strokeWidth={2} strokeLinecap="round" />;
          })()}
          <circle cx={C} cy={C} r={INNER - 1} fill="var(--parchment-surface)" />
          {([['noon', 720], ['6pm', 1080], ['midnight', 0], ['6am', 360]] as const).map(([t, m]) => {
            const [x, y] = at(m, OUTER - 15);
            return (
              <text key={t} x={x} y={y} fontSize="9.5" textAnchor="middle" dominantBaseline="central" fill="var(--ink-muted)" stroke="var(--parchment-surface)" strokeWidth={3} strokeOpacity={0.8} paintOrder="stroke">
                {t}
              </text>
            );
          })}
        </svg>
        <button
          type="button"
          onClick={() => setFinger(null)}
          aria-label="Back to the whole day"
          className="absolute left-1/2 top-1/2 flex h-[31%] w-[31%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full"
        >
          <span className="font-serif text-xl leading-none text-ink-strong">{middle.figure}</span>
          <span className="mt-1 px-1 text-[10px] leading-tight text-ink-muted">{middle.caption}</span>
        </button>
      </div>
      <p className="mt-2 min-h-[2.5em] text-center text-xs leading-relaxed text-ink-muted">
        {finger == null
          ? 'Each light is something you tended. Run a finger round to read an hour.'
          : names.length
            ? `Mostly ${names.join(' and ')}.`
            : 'Nothing gathers here.'}
      </p>
    </div>
  );
}
