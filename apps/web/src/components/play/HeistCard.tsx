import { motion } from 'framer-motion';
import { daysBetween } from '@harmony/shared';
import { HEIST_TOTAL_XP, heistNext, nextHeistDay, type Heist } from '../../lib/play/heist';
import { HEIST_MIN } from '../../lib/play/rules';
import { plural } from '../../lib/play/city';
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

// Dusk: the sky just after the sun has gone, black above and the last of the
// light along the bottom edge.
const GROUND = 'linear-gradient(180deg, #0b0709 0%, #1e0819 45%, #4a0f38 78%, #8a2346 100%)';

export default function HeistCard({ heist, today }: { heist: Heist | null; today: string }) {
  if (!heist) {
    return (
      <div data-tour="heist" className="flex items-center gap-3 rounded-[18px] px-4 py-3 text-white shadow-card" style={{ background: GROUND }}>
        <span className="text-2xl" aria-hidden="true">
          🕶️
        </span>
        <span className="min-w-0 flex-1">
          <span className="pw-display block text-xs tracking-[0.2em] text-[#ffc46b]">Weekly heist</span>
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
        <span className="pw-display text-xs tracking-[0.2em] text-[#ffc46b]">🕶️ Weekly heist</span>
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
        {/* Centred with margins rather than translate classes: Framer Motion
            writes its own inline transform on anything it animates, which
            would wipe a Tailwind translate and knock the piece off centre. */}
        <div className="absolute inset-x-0 inset-y-0 my-auto h-1.5 rounded-full bg-white/15" />
        <motion.div
          className="absolute inset-y-0 left-0 my-auto h-1.5 rounded-full"
          style={{ background: 'linear-gradient(90deg, #ff3d7f, #ffa56b)' }}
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
            // The outer span places the pip's centre on its stage; only the
            // inner one animates, so its transform cannot move the pip.
            <span
              key={i}
              className={`absolute inset-y-0 my-auto ${last ? '-ml-2.5 h-5 w-5' : '-ml-[7px] h-3.5 w-3.5'}`}
              style={{ left: `${Math.round((t / heist.goal) * 100)}%` }}
            >
              <motion.span
                className={`flex h-full w-full items-center justify-center rounded-full ${last ? 'text-[11px]' : ''}`}
                style={{
                  background: reached ? PW_GOLD : '#2a0d1f',
                  boxShadow: reached ? '0 0 10px rgb(255 196 107 / 0.7)' : 'inset 0 0 0 2px rgb(255 255 255 / 0.3)',
                }}
                initial={false}
                animate={{ scale: reached ? [1.4, 1] : 1 }}
                transition={{ duration: 0.4 }}
              >
                {last && <span>{reached ? '💰' : '🔒'}</span>}
              </motion.span>
            </span>
          );
        })}
      </div>

      <p className="mt-1.5 text-[11px] text-white/75">
        {pulled
          ? `Every stage done. ${HEIST_TOTAL_XP} XP banked. The next heist drops ${nextHeistDay(today)}.`
          : next
            ? `Next: ${next.name} at ${plural(next.at, 'job')}, +${next.xp} XP. The whole job pays ${HEIST_TOTAL_XP}.`
            : ''}
      </p>
    </div>
  );
}
