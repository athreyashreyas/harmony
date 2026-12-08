import { motion } from 'framer-motion';
import { daysBetween } from '@harmony/shared';
import { HEIST_TOTAL_XP, heistNext, nextHeistDay, type Heist } from '../../lib/play/heist';
import { HEIST_MIN } from '../../lib/play/rules';
import { PW_GOLD } from '../../lib/play/palette';

// This week's heist, on Home under the player card: its name, how many of the
// week's jobs it needs, and the four stages along the way. Like everything in
// Open World it is only ever moved by real habits ticked; the card just keeps
// the score.

function timeLeft(today: string, endsOn: string): string {
  const n = daysBetween(today, endsOn);
  if (n <= 0) return 'Ends tonight';
  if (n === 1) return 'Ends tomorrow';
  return `${n} days left`;
}

const GROUND = 'linear-gradient(118deg, #160c28 0%, #34174d 58%, #1d1035 100%)';

export default function HeistCard({ heist, today }: { heist: Heist | null; today: string }) {
  if (!heist) {
    return (
      <div data-tour="heist" className="flex items-center gap-3 rounded-[18px] px-4 py-3 text-white shadow-card" style={{ background: GROUND }}>
        <span className="text-2xl" aria-hidden="true">
          🕶️
        </span>
        <span className="min-w-0 flex-1">
          <span className="pw-display block text-xs tracking-[0.2em] text-[#ffd23f]">Weekly heist</span>
          <span className="block text-sm text-white/85">
            The next one drops {nextHeistDay(today)}, once that week has at least {HEIST_MIN} jobs due from the habits
            you have by then.
          </span>
        </span>
      </div>
    );
  }

  const done = Math.min(heist.done, heist.goal);
  const pulled = heist.stage >= heist.thresholds.length;
  const pct = Math.round((done / heist.goal) * 100);
  const next = heistNext(heist.done, heist.thresholds);

  return (
    <div
      data-tour="heist"
      className="relative overflow-hidden rounded-[18px] px-4 pb-3.5 pt-3 text-white shadow-card"
      style={{ background: GROUND }}
      aria-label={
        pulled
          ? `Weekly heist ${heist.name}: pulled off.`
          : `Weekly heist ${heist.name}: ${done} of ${heist.goal} jobs, stage ${heist.stage} of ${heist.thresholds.length}. ${timeLeft(today, heist.endsOn)}.`
      }
      role="group"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="pw-display text-xs tracking-[0.2em] text-[#ffd23f]">🕶️ Weekly heist</span>
        <span className="shrink-0 text-[11px] font-semibold text-white/70">
          {pulled ? 'Pulled off' : timeLeft(today, heist.endsOn)}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-3">
        <span className="pw-display min-w-0 text-[22px] leading-[1.05]">{heist.name}</span>
        <span className="pw-display shrink-0 text-lg tabular-nums leading-tight">
          {done}
          <span className="text-white/55">/{heist.goal}</span>
        </span>
      </div>

      {/* The track: the fill is jobs done, the pips are the four stages. */}
      {/* Inset so the end pips sit inside the card rather than over its edge. */}
      <div className="relative mx-2.5 mt-2.5 h-5" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/15" />
        <motion.div
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full"
          style={{ background: `linear-gradient(90deg, #ff8a3d, ${PW_GOLD})` }}
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 140, damping: 22 }}
        />
        {heist.thresholds.map((t, i) => {
          // Stages that land on the same job share one pip (the later one).
          if (heist.thresholds[i + 1] === t) return null;
          const reached = heist.done >= t;
          const last = i === heist.thresholds.length - 1;
          return (
            <motion.span
              key={i}
              className={`absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${
                last ? 'h-5 w-5 text-[11px]' : 'h-3.5 w-3.5'
              }`}
              style={{
                left: `${Math.round((t / heist.goal) * 100)}%`,
                background: reached ? PW_GOLD : '#2a1840',
                boxShadow: reached ? '0 0 10px rgb(255 210 63 / 0.7)' : 'inset 0 0 0 2px rgb(255 255 255 / 0.3)',
              }}
              initial={false}
              animate={{ scale: reached ? [1.4, 1] : 1 }}
              transition={{ duration: 0.4 }}
            >
              {last && <span>{reached ? '💰' : '🔒'}</span>}
            </motion.span>
          );
        })}
      </div>

      <p className="mt-1.5 text-[11px] text-white/75">
        {pulled
          ? `Every stage done. ${HEIST_TOTAL_XP} XP banked. The next heist drops ${nextHeistDay(today)}.`
          : next
            ? `Next: ${next.name} at ${next.at} jobs, +${next.xp} XP. The whole job pays ${HEIST_TOTAL_XP}.`
            : ''}
      </p>
    </div>
  );
}
