import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import BayCanvas, { type BayHandle } from './BayCanvas';
import { motion } from 'framer-motion';
import { liveCombo, type PlayState } from '../../lib/play/engine';
import { doubledLeft, playerGreeting } from '../../lib/play/copy';
import { eventOver } from '../../lib/play/events';
import { HEAT_MAX, COMBO_WINDOW_MS } from '../../lib/play/rules';
import type { PaintJob } from '../../lib/play/unlocks';
import { cityOf, type District } from '../../lib/play/city';
import { useSceneHour } from '../../lib/play/scene/useSceneHour';
import { arrived, dashClock, useDrive } from '../../lib/play/drive';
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

/** Tell the bay when a job lands. The tick usually happens down the list with
 *  the card scrolled away, so a landing waits until the card is back in view:
 *  the floor going up is there to be seen, not missed. */
function useLanded(state: PlayState, city: District[], bay: React.RefObject<BayHandle | null>) {
  const seen = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    const now = new Map(city.map((d) => [d.areaId, d.floors]));
    const before = seen.current;
    seen.current = now;
    if (!before) return;
    const up = city.filter((d) => d.floors > (before.get(d.areaId) ?? d.floors));
    if (up.length === 0) return;
    const d = up[0];
    const land = () => bay.current?.bay()?.pulse(d.areaId, d.color);
    const card = bay.current?.bay()?.element;
    if (!card) return;
    const eye = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        eye.disconnect();
        land();
      },
      { threshold: 0.35 },
    );
    eye.observe(card);
    return () => eye.disconnect();
  }, [state, city, bay]);
}

export default function PlayHud({
  name,
  state,
  bountyName,
  next,
  hasTugs,
  paint,
  title,
  unread,
  covered,
  onOpen,
  onPhone,
  onCity,
  onDrive,
}: {
  name: string;
  state: PlayState;
  bountyName: string | null;
  /** The nearest good thing, a job or three away (next.ts). */
  next: string | null;
  hasTugs: boolean;
  /** The paint job worn on the card (unlocks.ts). */
  paint: PaintJob;
  /** The title worn under the name, if any. */
  title: string | null;
  /** Texts on the phone not yet read. */
  unread: number;
  /** Something else has the screen, so the bay can rest. */
  covered: boolean;
  onOpen: () => void;
  onPhone: () => void;
  onCity: () => void;
  onDrive: () => void;
}) {
  const sound = usePlay((s) => s.sound);
  const setSound = usePlay((s) => s.setSound);
  const now = useComboNow(state);
  const hour = useSceneHour();
  const city = useMemo(() => cityOf(state), [state]);
  const bay = useRef<BayHandle>(null);
  useLanded(state, city, bay);
  const combo = liveCombo(state, now);
  const pct = Math.min(100, Math.round((state.into / Math.max(1, state.need)) * 100));
  const { jobIds, doneIds, bountyDone, event } = state.today;
  const doubled = doubledLeft(state);
  const eventOn = event.kind !== 'clear' && !eventOver(event.kind, hour);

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
          next ? `${next.replace(/\.$/, "")}.` : '',
          eventOn ? `Today in the city: ${event.title}. ${event.detail}` : '',
          'Open your player card.',
        ]
          .filter(Boolean)
          .join(' ')}
        className={`relative block w-full overflow-hidden rounded-[18px] px-4 pb-[156px] pt-3.5 text-left shadow-lift ${
          paint.animated ? 'pw-paint-shimmer' : ''
        }`}
        style={{ background: paint.ground, color: 'var(--play-hud-ink)' }}
      >
        <BayCanvas
          ref={bay}
          drift
          paused={covered}
          districts={city}
          hour={hour}
          painted={paint.id !== 'stock'}
          accent={paint.trim}
          heat={hasTugs ? state.heat : 0}
        />
        {/* Shade behind the words, so they read over any sky. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[190px]"
          style={{ background: 'linear-gradient(180deg, rgb(8 4 20 / 0.5) 0%, rgb(8 4 20 / 0.34) 62%, transparent 100%)' }}
        />

        <span className="relative flex items-center gap-3">
          <motion.span
            key={state.level}
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/95 text-[#140a10] shadow-card"
          >
            <span className="pw-display text-[10px] leading-none tracking-[0.15em] opacity-70">Lv</span>
            <span className="pw-display text-[28px] leading-none">{state.level}</span>
          </motion.span>
          <span className="min-w-0 flex-1">
            {/* Only the name shares its line with the phone and sound buttons. */}
            <span className="pw-display block truncate pr-[72px] text-[26px] leading-[1.05]">{name}</span>
            <span className="block truncate text-xs font-semibold opacity-90">
              {state.rank.name} · {title && !state.today.swept ? <span className="rounded-md bg-black/25 px-1.5 py-px">“{title}”</span> : playerGreeting(state)}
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
              style={{ background: 'linear-gradient(90deg, #ffe6d1, #ffc46b 55%, #ffffff)' }}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
            >
              <span className="pw-xpbar-shine absolute inset-0 rounded-full" />
            </motion.span>
          </span>
        </span>

        {next && (
          <motion.span
            key={next}
            className="relative mt-2 flex items-baseline gap-1.5 text-[12.5px] font-semibold leading-snug"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4 }}
          >
            <span className="text-[#ffc46b]" aria-hidden="true">
              ▸
            </span>
            <span>{next}</span>
          </motion.span>
        )}

        <span className="relative mt-2.5 flex flex-wrap items-center gap-1.5">
          <Chip>{jobIds.length > 0 ? `Jobs ${doneIds.length}/${jobIds.length}` : 'Free roam'}</Chip>
          {bountyName && !bountyDone && <Chip tone="gold">🎯 Bounty · {bountyName}</Chip>}
          {doubled > 0 && <Chip tone="violet">Rested ×2 · {doubled} left</Chip>}
          {combo && combo.chain >= 2 && (
            <Chip tone="pink" pulse>
              Combo ×{combo.chain}
            </Chip>
          )}
          {eventOn && (
            <Chip tone="ink">
              {event.icon} {event.title}
            </Chip>
          )}
          {hasTugs && <Heat stars={state.heat} />}
        </span>
      </button>

      {/* The way into the city, sitting on the road in front of it. */}
      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onCity}
          data-tour="city"
          className="pw-display flex h-9 items-center gap-1.5 rounded-full bg-black/50 px-3.5 text-[13px] leading-none tracking-[0.06em] text-white ring-1 ring-inset ring-white/20 backdrop-blur-sm transition-transform active:scale-95"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 21V9h5v12H3Zm6.5 0V3h6v18h-6ZM17 21v-9h4v9h-4Z" />
          </svg>
          Your city
        </button>
        <DrivePill onClick={onDrive} />
      </div>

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
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#ff2e7e] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white/80"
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

/** The keys to the car, or the clock of a trip already under way. */
function DrivePill({ onClick }: { onClick: () => void }) {
  const trip = useDrive((s) => s.trip);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!trip) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [trip]);
  const there = trip != null && arrived(trip, now);
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour="drive"
      aria-label={trip ? 'Back to the Drive' : 'Drive while you do a job'}
      className="pw-display flex h-9 items-center gap-1.5 rounded-full bg-[#ffc46b] px-3.5 text-[13px] leading-none tracking-[0.06em] text-[#3a2400] shadow-card transition-transform active:scale-95"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M5 16.5v2a1 1 0 0 1-2 0V12l2.3-5.6A2.2 2.2 0 0 1 7.300 5h9.400a2.200 2.200 0 0 1 2 1.400L21 12v6.500a1 1 0 0 1-2 0v-2H5Zm.6-5.500h12.800l-1.500-3.700H7.100L5.600 11ZM6.700 14.600a1.200 1.200 0 1 0 0-2.400 1.200 1.200 0 0 0 0 2.400Zm10.600 0a1.200 1.200 0 1 0 0-2.400 1.200 1.200 0 0 0 0 2.400Z" />
      </svg>
      <span className="tabular-nums">{!trip ? 'Drive' : there ? 'You made it' : dashClock(trip, now)}</span>
    </button>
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
    plain: 'bg-black/40 text-white backdrop-blur-sm',
    gold: 'bg-[#ffc46b] text-[#3a2400]',
    pink: 'bg-white text-[#c4114f]',
    violet: 'bg-[#4a1236]/70 text-white',
    ink: 'bg-black/40 text-white backdrop-blur-sm',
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
      className="ml-auto flex items-center gap-0.5 rounded-full bg-black/40 px-2 py-1 backdrop-blur-sm"
      aria-label={`Heat: ${stars} of ${HEAT_MAX} stars`}
    >
      {Array.from({ length: HEAT_MAX }, (_, i) => (
        <svg key={i} width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2.5l2.9 6.1 6.6.7-4.9 4.5 1.4 6.6L12 17l-6 3.4 1.4-6.6L2.5 9.3l6.6-.7L12 2.5z"
            fill={i < stars ? '#ff2e7e' : 'none'}
            stroke={i < stars ? '#ff2e7e' : 'rgb(255 255 255 / 0.55)'}
            strokeWidth="1.6"
          />
        </svg>
      ))}
    </span>
  );
}
