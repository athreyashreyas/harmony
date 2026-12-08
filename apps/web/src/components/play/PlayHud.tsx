import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { liveCombo, type PlayState } from '../../lib/play/engine';
import { playerGreeting } from '../../lib/play/copy';
import { HEAT_MAX, COMBO_WINDOW_MS } from '../../lib/play/rules';
import type { PaintJob } from '../../lib/play/unlocks';
import { usePlay } from '../../lib/play/usePlay';

// The player card at the top of Home in Open World: who you are in the game,
// how far into the level you are, and today's board at a glance. Tapping it
// opens the full player sheet. The numbers are all the engine's; this only
// draws them.

/** Re-render once when a live combo runs out, so its chip disappears on time
 *  without ticking a timer every frame. */
function useComboNow(state: PlayState): number {
  const [now, setNow] = useState(() => Date.now());
  const lastAt = state.today.combo?.lastAt ?? 0;
  useEffect(() => {
    setNow(Date.now());
    const remaining = lastAt + COMBO_WINDOW_MS - Date.now();
    if (remaining <= 0) return;
    const t = window.setTimeout(() => setNow(Date.now()), remaining + 50);
    return () => window.clearTimeout(t);
  }, [lastAt]);
  return now;
}

export default function PlayHud({
  name,
  state,
  bountyName,
  hasTugs,
  paint,
  title,
  unread,
  onOpen,
  onPhone,
}: {
  name: string;
  state: PlayState;
  bountyName: string | null;
  hasTugs: boolean;
  /** The paint job worn on the card (unlocks.ts). */
  paint: PaintJob;
  /** The title worn under the name, if any. */
  title: string | null;
  /** Texts on the phone not yet read. */
  unread: number;
  onOpen: () => void;
  onPhone: () => void;
}) {
  const sound = usePlay((s) => s.sound);
  const setSound = usePlay((s) => s.setSound);
  const now = useComboNow(state);
  const combo = liveCombo(state, now);
  const pct = Math.min(100, Math.round((state.into / Math.max(1, state.need)) * 100));
  const { jobIds, doneIds, bountyDone, restedLeft, event } = state.today;

  return (
    <div className="relative" data-tour="hud">
      <button
        type="button"
        onClick={onOpen}
        // The label stands in for everything drawn inside, so it carries the
        // same news: level, XP to go, today's board, and the bounty.
        aria-label={[
          `Level ${state.level}, ${state.rank.name}.`,
          `${state.into} of ${state.need} XP to the next level.`,
          jobIds.length > 0 ? `${doneIds.length} of ${jobIds.length} jobs done today.` : 'No jobs today.',
          bountyName && !bountyDone ? `Bounty on ${bountyName}.` : '',
          event.kind !== 'clear' ? `Today in the city: ${event.title}. ${event.detail}` : '',
          'Open your player card.',
        ]
          .filter(Boolean)
          .join(' ')}
        className={`relative block w-full overflow-hidden rounded-[18px] px-4 pb-4 pt-3.5 text-left shadow-lift ${
          paint.animated ? 'pw-paint-shimmer' : ''
        }`}
        style={{ background: paint.ground, color: 'var(--play-hud-ink)' }}
      >
        {/* A faint horizon grid, the strip's ground line. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-[0.18]"
          style={{
            backgroundImage:
              'linear-gradient(rgb(255 255 255 / 0.8) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.8) 1px, transparent 1px)',
            backgroundSize: '22px 14px',
            maskImage: 'linear-gradient(to top, black, transparent)',
            WebkitMaskImage: 'linear-gradient(to top, black, transparent)',
          }}
        />

        <span className="relative flex items-center gap-3">
          <motion.span
            key={state.level}
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/95 text-[#2b0f2e] shadow-card"
          >
            <span className="pw-display text-[10px] leading-none tracking-[0.15em] opacity-70">Lv</span>
            <span className="pw-display text-[28px] leading-none">{state.level}</span>
          </motion.span>
          <span className="min-w-0 flex-1">
            {/* Only the name shares its line with the phone and sound buttons. */}
            <span className="pw-display block truncate pr-[72px] text-[26px] leading-[1.05]">{name}</span>
            <span className="block truncate text-xs font-semibold opacity-90">
              {state.rank.name} · {title ? <span className="rounded-md bg-black/25 px-1.5 py-px">“{title}”</span> : playerGreeting(state)}
            </span>
          </span>
        </span>

        {/* XP towards the next level. */}
        <span className="relative mt-3 block">
          <span className="flex items-baseline justify-between text-[11px] font-semibold opacity-90">
            <span className="pw-display tracking-[0.12em]">XP</span>
            <span className="tabular-nums">
              {state.into} / {state.need}
            </span>
          </span>
          <span className="mt-1 block h-3 overflow-hidden rounded-full bg-black/25 ring-1 ring-inset ring-white/25">
            <motion.span
              key={state.level}
              className="relative block h-full rounded-full"
              style={{ background: 'linear-gradient(90deg, #fff4c2, #ffd23f 55%, #ffffff)' }}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
            >
              <span className="pw-xpbar-shine absolute inset-0 rounded-full" />
            </motion.span>
          </span>
        </span>

        <span className="relative mt-3 flex flex-wrap items-center gap-1.5">
          <Chip>{jobIds.length > 0 ? `Jobs ${doneIds.length}/${jobIds.length}` : 'Free roam'}</Chip>
          {bountyName && !bountyDone && <Chip tone="gold">🎯 Bounty · {bountyName}</Chip>}
          {restedLeft > 0 && <Chip tone="violet">Rested ×2 · {restedLeft} left</Chip>}
          {combo && combo.chain >= 2 && (
            <Chip tone="pink" pulse>
              Combo ×{combo.chain}
            </Chip>
          )}
          {event.kind !== 'clear' && (
            <Chip tone="ink">
              {event.icon} {event.title}
            </Chip>
          )}
          {hasTugs && <Heat stars={state.heat} />}
        </span>
      </button>

      <button
        type="button"
        onClick={onPhone}
        data-tour="phone"
        aria-label={unread > 0 ? `Phone, ${unread} new text${unread === 1 ? '' : 's'}` : 'Phone'}
        className="absolute right-12 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/20 text-white"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
          <path d="M10.5 18.5h3" />
        </svg>
        {unread > 0 && (
          <motion.span
            key={unread}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 600, damping: 16 }}
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#ff3b5c] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white/80"
            aria-hidden="true"
          >
            {unread > 9 ? '9+' : unread}
          </motion.span>
        )}
      </button>

      <button
        type="button"
        onClick={() => setSound(!sound)}
        aria-pressed={sound}
        aria-label={sound ? 'Turn game sounds off' : 'Turn game sounds on'}
        className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/20 text-white"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5z" />
          {sound ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 6 6M22 9l-6 6" />}
        </svg>
      </button>
    </div>
  );
}

function Chip({
  children,
  tone = 'plain',
  pulse = false,
}: {
  children: ReactNode;
  tone?: 'plain' | 'gold' | 'pink' | 'violet' | 'ink';
  pulse?: boolean;
}) {
  const tones = {
    plain: 'bg-white/20 text-white',
    gold: 'bg-[#ffd23f] text-[#3a2400]',
    pink: 'bg-white text-[#c4114f]',
    violet: 'bg-[#2b0f4d]/70 text-white',
    ink: 'bg-black/30 text-white',
  } as const;
  return (
    <span
      className={`pw-display max-w-full truncate rounded-full px-2.5 py-1 text-[12px] leading-none tracking-[0.06em] ${tones[tone]} ${
        pulse ? 'pw-pulse' : ''
      }`}
    >
      {children}
    </span>
  );
}

function Heat({ stars }: { stars: number }) {
  return (
    <span
      className="ml-auto flex items-center gap-0.5 rounded-full bg-black/25 px-2 py-1"
      aria-label={`Heat: ${stars} of ${HEAT_MAX} stars`}
    >
      {Array.from({ length: HEAT_MAX }, (_, i) => (
        <svg key={i} width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2.5l2.9 6.1 6.6.7-4.9 4.5 1.4 6.6L12 17l-6 3.4 1.4-6.6L2.5 9.3l6.6-.7L12 2.5z"
            fill={i < stars ? '#ff3b5c' : 'none'}
            stroke={i < stars ? '#ff3b5c' : 'rgb(255 255 255 / 0.55)'}
            strokeWidth="1.6"
          />
        </svg>
      ))}
    </span>
  );
}
