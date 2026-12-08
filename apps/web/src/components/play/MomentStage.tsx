import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { coinFountain, confettiStorm, flash, haptic, shake, starBurst, burst } from '../../lib/play/fx';
import { useMoments, type QueuedMoment, type TrophyToast } from '../../lib/play/moments';
import { GOLD_SPRAY, PW_GOLD, SUNSET_SPRAY } from '../../lib/play/palette';
import { sfx } from '../../lib/play/sound';
import { usePlay } from '../../lib/play/usePlay';

// The stage for Open World's big moments, one at a time. Each knows how long it
// holds. Small moments (a stat ticking up, a loot drop) never block the screen;
// the level up and the clean sweep take it for a beat, because those deserve
// it, and a tap on them moves straight on. The level up holds longest so the
// reason someone gave for that area has time to be read.


const HOLD_MS: Record<QueuedMoment['kind'], number> = {
  statup: 1700,
  loot: 1900,
  turf: 2300,
  sweep: 3400,
  levelup: 6500,
};

const BLOCKING: Record<QueuedMoment['kind'], boolean> = {
  statup: false,
  loot: false,
  turf: false,
  sweep: true,
  levelup: true,
};

export default function MomentStage() {
  const head = useMoments((s) => s.stage[0] ?? null);
  const advance = useMoments((s) => s.advance);
  const toasts = useMoments((s) => s.toasts);
  const sound = usePlay((s) => s.sound);

  // Play each moment's effects once, when it takes the stage, then hold it.
  const playedId = useRef<number | null>(null);
  useEffect(() => {
    if (!head) return;
    if (playedId.current !== head.id) {
      playedId.current = head.id;
      playEffects(head, sound);
    }
    const t = window.setTimeout(advance, HOLD_MS[head.kind]);
    return () => window.clearTimeout(t);
  }, [head, advance, sound]);

  // A blocking moment moves on from the keyboard too, not only a tap.
  const blocking = head != null && BLOCKING[head.kind];
  useEffect(() => {
    if (!blocking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blocking, advance]);

  // Leaving the screen mid-moment should not replay the queue on return.
  useEffect(() => () => useMoments.getState().clear(), []);

  return createPortal(
    <>
      <AnimatePresence mode="wait">
        {head && (
          <motion.div
            key={head.id}
            className={`fixed inset-0 z-[95] flex items-center justify-center px-6 ${
              BLOCKING[head.kind] ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            onClick={BLOCKING[head.kind] ? advance : undefined}
            role={BLOCKING[head.kind] ? 'button' : undefined}
            aria-label={BLOCKING[head.kind] ? 'Continue' : undefined}
          >
            <MomentBody moment={head} />
          </motion.div>
        )}
      </AnimatePresence>
      <TrophyLane toasts={toasts} sound={sound} />
    </>,
    document.body,
  );
}

function playEffects(m: QueuedMoment, sound: boolean): void {
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.42;
  switch (m.kind) {
    case 'statup':
      if (sound) sfx.statUp();
      haptic(15);
      break;
    case 'loot':
      window.setTimeout(() => {
        if (sound) sfx.loot();
        burst(cx, cy, GOLD_SPRAY, { count: 46, power: 10, shape: 'coin', sparks: 14 });
        haptic([20, 30, 40]);
      }, 520);
      break;
    case 'turf':
      if (sound) sfx.statUp();
      burst(cx, cy, [m.color, '#ffffff', ...GOLD_SPRAY], { count: 60, power: 11, sparks: 16 });
      haptic([20, 40, 20]);
      break;
    case 'sweep':
      if (sound) sfx.sweep();
      flash(PW_GOLD, 500);
      confettiStorm(SUNSET_SPRAY, 180);
      coinFountain(GOLD_SPRAY, 56);
      haptic([40, 40, 80]);
      break;
    case 'levelup':
      if (sound) sfx.levelUp();
      flash('#ffffff', 700);
      shake(1);
      starBurst(cx, cy, [...GOLD_SPRAY, '#ffffff'], 90);
      window.setTimeout(() => confettiStorm(SUNSET_SPRAY, 200, 1100), 250);
      haptic([60, 40, 60, 40, 160]);
      break;
  }
}

function MomentBody({ moment: m }: { moment: QueuedMoment }) {
  switch (m.kind) {
    case 'statup':
      return (
        <motion.div
          className="absolute top-[18%] flex items-center gap-2 rounded-full px-5 py-2.5 text-white shadow-lift"
          style={{ background: m.color }}
          initial={{ y: -30, scale: 0.8 }}
          animate={{ y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 22 }}
        >
          <span className="pw-display text-2xl leading-none">{m.statName}</span>
          <span className="pw-display text-2xl leading-none opacity-90">↑ Lv {m.level}</span>
        </motion.div>
      );
    case 'loot':
      return <LootDrop value={m.value} />;
    case 'turf':
      return (
        <Banner
          eyebrow="In full bloom"
          title="Turf secured"
          sub={`${m.areaName}. ${m.line}`}
          ground={`linear-gradient(110deg, ${m.color}, ${m.color}dd)`}
        />
      );
    case 'sweep':
      return (
        <>
          <div className="absolute inset-0 bg-black/45" />
          <Banner
            eyebrow={`All ${m.jobs} job${m.jobs === 1 ? '' : 's'} · +${m.xp} XP`}
            title="Day cleared"
            sub={m.line}
            ground="var(--play-hud-ground)"
            big
          />
        </>
      );
    case 'levelup':
      return <LevelUp level={m.level} rankName={m.rank?.name ?? null} why={m.why} line={m.line} />;
  }
}

/** A slanted band across the screen, the shape every big moment shares. */
function Banner({
  eyebrow,
  title,
  sub,
  ground,
  big = false,
}: {
  eyebrow: string;
  title: string;
  sub: string;
  ground: string;
  big?: boolean;
}) {
  return (
    <motion.div
      className="relative w-[120vw] -rotate-3 py-5 text-center text-white shadow-lift"
      style={{ background: ground }}
      initial={{ x: '-110%' }}
      animate={{ x: 0 }}
      exit={{ x: '110%' }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
    >
      <p className="pw-display text-sm tracking-[0.2em] opacity-90">{eyebrow}</p>
      <motion.p
        className={`pw-display leading-none ${big ? 'text-6xl' : 'text-5xl'}`}
        style={{ textShadow: '3px 3px 0 rgb(20 6 30 / 0.45)' }}
        initial={{ scale: 1.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.12, type: 'spring', stiffness: 420, damping: 18 }}
      >
        {title}
      </motion.p>
      <p className="mx-auto mt-2 max-w-xs px-4 text-sm font-medium opacity-95">{sub}</p>
    </motion.div>
  );
}

function LevelUp({ level, rankName, why, line }: { level: number; rankName: string | null; why: string | null; line: string }) {
  return (
    <>
      <div className="absolute inset-0 bg-[#12051f]/80" />
      <div className="absolute left-1/2 top-[42%] h-[140vmax] w-[140vmax] -translate-x-1/2 -translate-y-1/2 opacity-40">
        <div
          className="pw-rays h-full w-full rounded-full"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgb(255 210 63 / 0.55) 0deg 8deg, transparent 8deg 22deg)',
            maskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
            WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
          }}
        />
      </div>
      <div className="relative flex flex-col items-center text-center text-white">
        <motion.p
          className="pw-display text-2xl tracking-[0.25em] text-[#ffd23f]"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
        >
          Level up
        </motion.p>
        <motion.p
          className="pw-display text-[132px] leading-[0.95]"
          style={{
            background: 'linear-gradient(180deg, #fff6c9 0%, #ffd23f 40%, #ff8a3d 70%, #f23d6d 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            filter: 'drop-shadow(4px 5px 0 rgb(0 0 0 / 0.45))',
          }}
          initial={{ scale: 0.2, rotate: -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14 }}
        >
          {level}
        </motion.p>
        {rankName && (
          <motion.p
            className="pw-display mt-1 rounded-md bg-white px-3 py-1 text-lg text-[#2b0f2e]"
            initial={{ scale: 0, rotate: 8 }}
            animate={{ scale: 1, rotate: -2 }}
            transition={{ delay: 0.45, type: 'spring', stiffness: 500, damping: 16 }}
          >
            New rank · {rankName}
          </motion.p>
        )}
        <motion.p
          className="mt-4 max-w-xs text-sm text-white/85"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
        >
          {line}
        </motion.p>
        {why && (
          <motion.p
            className="mt-3 max-w-xs font-serif text-base italic leading-snug text-white"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.0 }}
          >
            &ldquo;{why}&rdquo;
          </motion.p>
        )}
        <p className="mt-6 text-[11px] uppercase tracking-[0.2em] text-white/50">Tap to carry on</p>
      </div>
    </>
  );
}

/** A crate drops in, shakes, and pops: the XP it held was already earned by the
 *  job itself, so there is nothing to do but watch it land. */
function LootDrop({ value }: { value: number }) {
  return (
    <div className="relative flex flex-col items-center">
      {/* A soft dark pool, so the white type holds on the light themes too. */}
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-[280px] w-[280px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(18 5 31 / 0.5) 0%, rgb(18 5 31 / 0.25) 45%, transparent 70%)' }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
      />
      <motion.div
        initial={{ y: -260, rotate: -10 }}
        animate={{ y: 0, rotate: [0, -12, 10, -6, 0], scale: [1, 1, 1, 1.15, 0] }}
        transition={{ y: { type: 'spring', stiffness: 300, damping: 16 }, rotate: { delay: 0.2, duration: 0.35 }, scale: { delay: 0.2, duration: 0.45, times: [0, 0.3, 0.6, 0.8, 1] } }}
        className="text-7xl"
        aria-hidden="true"
      >
        🎁
      </motion.div>
      <motion.div
        className="absolute flex flex-col items-center"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.55, type: 'spring', stiffness: 520, damping: 14 }}
      >
        <span className="pw-display whitespace-nowrap text-sm tracking-[0.2em] text-[#ffd23f]" style={{ textShadow: '2px 2px 0 rgb(0 0 0 / 0.5)' }}>
          Loot drop
        </span>
        <span className="pw-display whitespace-nowrap text-6xl text-white" style={{ textShadow: '3px 3px 0 #f23d6d, 6px 6px 0 rgb(0 0 0 / 0.35)' }}>
          +{value} XP
        </span>
      </motion.div>
    </div>
  );
}

function TrophyLane({ toasts, sound }: { toasts: TrophyToast[]; sound: boolean }) {
  const drop = useMoments((s) => s.dropToast);
  const head = toasts[0] ?? null;

  useEffect(() => {
    if (!head) return;
    if (sound) sfx.trophy();
    const t = window.setTimeout(() => drop(head.id), 2600);
    return () => window.clearTimeout(t);
  }, [head, drop, sound]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[96] flex justify-center px-4 pt-safe">
      {/* One at a time: the next trophy waits for the last to leave, rather
          than both sharing the row while one slides out. */}
      <AnimatePresence mode="wait">
        {head && (
          <motion.button
            key={head.id}
            type="button"
            onClick={() => drop(head.id)}
            className="pointer-events-auto mt-3 flex w-full max-w-sm items-center gap-3 rounded-card px-4 py-3 text-left text-white shadow-lift"
            style={{ background: 'var(--play-hud-ground)' }}
            initial={{ y: -80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            aria-label={`Trophy unlocked: ${head.trophy.name}`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl" aria-hidden="true">
              {head.trophy.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="pw-display block text-xs tracking-[0.18em] text-[#ffd23f]">Trophy unlocked</span>
              <span className="pw-display block truncate text-xl leading-tight">{head.trophy.name}</span>
              <span className="block truncate text-xs text-white/80">{head.trophy.how}</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
