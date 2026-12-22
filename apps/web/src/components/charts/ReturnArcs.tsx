import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { days as daysWord, type Return } from '../../lib/insights/depth';
import { daysBetween } from '../../lib/time/dates';

// The quiet spells, drawn as what ended them: a path of the days you kept
// going, with a leap over each gap. It is a path and not a time axis. Three
// quiet days beside a good four months would be too thin to see, so every
// stretch takes the square root of its length.

const W = 340;
const GROUND = 84;
const PAD = 14;
const MOST = 5;

const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

export default function ReturnArcs({ dates, returns, today, color }: { dates: string[]; returns: Return[]; today: string; color: string }) {
  const reduce = useReducedMotion();
  const [picked, setPicked] = useState<string | null>(null);
  const [page, setPage] = useState(0); // how many screens back

  const end = Math.max(1, returns.length - page * MOST);
  const shown = returns.slice(Math.max(0, end - MOST), end);
  const sel = shown.find((r) => r.to === picked) ?? shown[shown.length - 1];

  // Stretches between the leaps: before the first, between each pair, and on to now.
  const before = returns[returns.indexOf(shown[0]) - 1]?.to ?? dates[0];
  const until = returns[returns.indexOf(shown[shown.length - 1]) + 1]?.from ?? today;
  const edges = [before, ...shown.flatMap((r) => [r.from, r.to]), until];
  const size = edges.slice(1).map((d, i) => {
    const n = daysBetween(edges[i], d);
    return i % 2 === 1 ? 3 + Math.sqrt(n) * 2.2 : 1.6 + Math.sqrt(n) * 0.8;
  });
  const scale = (W - PAD * 2) / size.reduce((a, b) => a + b, 0);
  const xs = size.reduce<number[]>((acc, w) => [...acc, acc[acc.length - 1] + w * scale], [PAD]);

  return (
    <div>
      <motion.svg key={page} initial={reduce ? false : 'off'} whileInView="on" viewport={{ once: true }} viewBox={`0 0 ${W} ${GROUND + 14}`} className="block w-full" role="group" aria-label="Times you came back">
        {xs.slice(0, -1).map((x, i) => {
          if (i % 2 === 1) return null;
          const w = xs[i + 1] - x;
          const n = Math.max(2, Math.round(w / 8) + 1);
          return Array.from({ length: n }, (_, k) => (
            <circle key={`${i}:${k}`} cx={x + (w * k) / (n - 1)} cy={GROUND} r={2.4} fill={color} opacity={0.38} />
          ));
        })}
        {shown.map((r, i) => {
          const a = xs[i * 2 + 1];
          const b = xs[i * 2 + 2];
          const lift = 34 + Math.min(1, r.quiet / 14) * 36;
          const on = r === sel;
          return (
            <g
              key={r.to}
              role="button"
              tabIndex={0}
              aria-label={`Back on ${fmt(r.to)}, after ${daysWord(r.quiet)} away`}
              onClick={() => setPicked(r.to)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                setPicked(r.to);
              }}
              className="cursor-pointer outline-none"
            >
              <rect x={a - 8} y={0} width={b - a + 16} height={GROUND + 14} fill="transparent" />
              <motion.path
                d={`M${a},${GROUND} C${a + (b - a) * 0.12},${GROUND - lift * 1.3} ${b - (b - a) * 0.12},${GROUND - lift * 1.3} ${b},${GROUND}`}
                fill="none"
                stroke={color}
                strokeWidth={on ? 3 : 2}
                strokeLinecap="round"
                opacity={on ? 1 : 0.42}
                variants={{ off: { pathLength: 0 }, on: { pathLength: 1 } }}
                transition={{ duration: 0.6, delay: i * 0.16, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.circle
                cx={b}
                cy={GROUND}
                fill={color}
                stroke="var(--parchment-surface)"
                strokeWidth={2}
                r={on ? 7.5 : 5.5}
                variants={{ off: { scale: 0 }, on: { scale: 1 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 13, delay: 0.42 + i * 0.16 }}
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            </g>
          );
        })}
      </motion.svg>
      <p className="mt-2 text-center text-sm text-ink-body" aria-live="polite">
        Back on {fmt(sel.to)}, after {daysWord(sel.quiet)} away.
      </p>
      {returns.length > MOST && (
        <div className="mt-1 flex justify-center gap-6">
          <button type="button" disabled={end - MOST <= 0} onClick={() => setPage((p) => p + 1)} className="px-3 py-2 text-xs font-medium text-ink-muted disabled:opacity-30">Earlier</button>
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-3 py-2 text-xs font-medium text-ink-muted disabled:opacity-30">Later</button>
        </div>
      )}
    </div>
  );
}
