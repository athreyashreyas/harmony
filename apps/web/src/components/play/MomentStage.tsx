import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { coinFountain, confettiStorm, flash, haptic, shake, starBurst, burst } from '../../lib/play/fx';
import { doubleLine } from '../../lib/play/copy';
import { holdMs, takesScreen } from '../../lib/play/queue';
import { useMoments, type QueuedMoment, type TrophyToast } from '../../lib/play/moments';
import { GOLD_SPRAY, PW_GOLD, SUNSET_SPRAY } from '../../lib/play/palette';
import { sfx } from '../../lib/play/sound';
import { usePlay } from '../../lib/play/usePlay';
import type { Building, District } from '../../lib/play/city';
import type { BayLayout } from '../../lib/play/scene/bay';
import BayCanvas, { type BayHandle } from './BayCanvas';

// The stage for Open World's big moments, one at a time. Each knows how long it
// holds. Small moments (a stat ticking up, a loot drop) never block the screen;
// the level up and the clean sweep take it for a beat, because those deserve
// it, and a tap on them moves straight on. The level up holds longest so the
// reason someone gave for that area has time to be read.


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
    const t = window.setTimeout(() => advance(head.id), holdMs(head));
    return () => window.clearTimeout(t);
  }, [head, advance, sound]);

  // A blocking moment moves on from the keyboard too, not only a tap.
  const blocking = head != null && takesScreen(head);
  const headId = head?.id ?? 0;
  useEffect(() => {
    if (!blocking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) advance(headId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blocking, headId, advance]);

  // Leaving the screen mid-moment should not replay the queue on return.
  useEffect(() => () => useMoments.getState().clear(), []);

  return createPortal(
    <>
      <AnimatePresence mode="wait">
        {head && (
          <motion.div
            key={head.id}
            className={`fixed inset-0 z-[95] flex items-center justify-center px-6 ${
              blocking ? 'pointer-events-auto' : 'pointer-events-none'
            } ${head.also ? 'pb-[calc(var(--nav-gap)+var(--nav-h)+6rem)]' : ''}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            onClick={blocking ? () => advance(head.id) : undefined}
            role={blocking ? 'button' : undefined}
            aria-label={blocking ? 'Continue' : undefined}
          >
            <MomentBody moment={head} />
            <Also lines={head.also} />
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
    case 'roof':
      window.setTimeout(() => {
        if (sound) sfx.roof();
        haptic([25, 40, 70]);
      }, 380);
      break;
    case 'mission':
      if (!m.grand) {
        if (sound) sfx.statUp();
        haptic([20, 40, 30]);
        break;
      }
      window.setTimeout(() => {
        if (sound) sfx.mission();
        haptic([30, 60, 90]);
      }, 250);
      break;
    case 'comeback':
      if (sound) sfx.back();
      haptic([20, 60, 30]);
      break;
    case 'sweep':
      if (sound) sfx.sweep();
      if (m.grand) {
        flash(PW_GOLD, 500);
        confettiStorm(SUNSET_SPRAY, 90);
      }
      haptic([40, 40, 80]);
      break;
    case 'heist':
      if (sound) sfx.heistStage(m.stage);
      burst(cx, window.innerHeight * 0.2, GOLD_SPRAY, { count: 28, power: 7, shape: 'coin', sparks: 8 });
      haptic([15, 25, 15]);
      break;
    case 'heistdone':
      if (!m.grand) {
        if (sound) sfx.score();
        coinFountain(GOLD_SPRAY, 40);
        haptic([40, 30, 80]);
        break;
      }
      window.setTimeout(() => {
        if (sound) sfx.score();
        flash(PW_GOLD, 600);
        shake(1);
        coinFountain(GOLD_SPRAY, 90);
        window.setTimeout(() => confettiStorm(SUNSET_SPRAY, 160, 900), 200);
        haptic([50, 30, 50, 30, 140]);
      }, 650);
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
    case 'comeback':
      return (
        <>
          <CityBackdrop city={m.city} hour={6.7} quiet />
          <BackInTown moment={m} />
        </>
      );
    case 'sweep':
      if (!m.grand) return <SweepCard moment={m} />;
      return (
        <>
          <CityBackdrop city={m.city} />
          <DayCleared jobs={m.jobs} xp={m.xp} line={m.line} />
        </>
      );
    case 'roof':
      return <RoofOn building={m.building} district={m.district} />;
    case 'mission':
      return m.grand ? <MissionPassed moment={m} /> : <BountyTicket moment={m} />;
    case 'heist':
      return <HeistTicket moment={m} />;
    case 'heistdone':
      if (!m.grand) {
        return (
          <Postcard eyebrow={`Heist complete · +${m.xp} XP`} title={m.name} sub={m.line}>
            <BayCanvas layout={cardLayout} fps={60} drift districts={m.city} hour={20.7} fireworks accent="#ffc46b" />
          </Postcard>
        );
      }
      return <HeistDone name={m.name} xp={m.xp} line={m.line} city={m.city} />;
    case 'levelup':
      return <LevelUp level={m.level} rankName={m.rank?.name ?? null} why={m.why} line={m.line} paint={m.paint} />;
  }
}

const backdropLayout = (w: number, h: number): BayLayout => {
  const scale = Math.max(1.8, Math.min(2.6, w / 170));
  return { scale, shore: Math.round(h * 0.8), wall: Math.round(h * 0.92), front: 0.62 };
};

/** Your own city at night with fireworks going up over it: what a day cleared
 *  or a heist pulled off is played in front of. */
function CityBackdrop({ city, hour = 20.7, quiet = false }: { city: District[]; hour?: number; quiet?: boolean }) {
  return (
    <motion.div className="absolute inset-0" initial={{ scale: 1.18 }} animate={{ scale: 1 }} transition={{ duration: 5, ease: [0.16, 1, 0.3, 1] }}>
      <BayCanvas layout={backdropLayout} fps={60} drift districts={city} hour={hour} fireworks={!quiet} accent="#ffc46b" />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 110% 46% at 50% 48%, rgb(11 4 20 / 0.62), rgb(11 4 20 / 0.12) 75%)' }} />
    </motion.div>
  );
}

/** Big words standing in the sky over the city, dropping in a letter at a time. */
function SkyWords({ words }: { words: string[] }) {
  return (
    <p className="pw-display mt-1 text-[21vw] uppercase leading-[0.92] sm:text-8xl" aria-label={words.join(' ')}>
      {words.map((word, w) => (
        <span key={word} className="block" aria-hidden="true">
          {[...word].map((ch, i) => (
            <motion.span
              key={i}
              className="inline-block"
              style={{
                background: 'linear-gradient(180deg, #ffffff 8%, #ffe6b8 34%, #ff8a5c 62%, #ff2e7e 88%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                filter: 'drop-shadow(0 4px 0 rgb(40 6 50 / 0.9))',
              }}
              initial={{ y: -90, opacity: 0, rotate: i % 2 ? 14 : -14 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              transition={{ delay: 0.25 + (w * 3 + i) * 0.05, type: 'spring', stiffness: 520, damping: 17 }}
            >
              {ch === ' ' ? '\u00a0' : ch}
            </motion.span>
          ))}
        </span>
      ))}
    </p>
  );
}

function DayCleared({ jobs, xp, line }: { jobs: number; xp: number; line: string }) {
  return (
    <div className="absolute inset-x-0 top-[17%] px-5 text-center text-white">
      <motion.p className="pw-display text-base tracking-[0.26em] text-[#ffc46b]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        Mission passed · +{xp} XP
      </motion.p>
      <SkyWords words={['Day', 'cleared']} />
      <SkyLine>
        All {jobs} job{jobs === 1 ? '' : 's'}. {line}
      </SkyLine>
    </div>
  );
}

/** The first job after some days away, with the sun coming up over a city
 *  that is all still there. */
function BackInTown({ moment: m }: { moment: Extract<QueuedMoment, { kind: 'comeback' }> }) {
  return (
    <div className="absolute inset-x-0 top-[17%] px-5 text-center text-white">
      <motion.p className="pw-display mx-auto max-w-[84vw] truncate text-base tracking-[0.2em] text-[#ffe6b8]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        {m.habitName} · done
      </motion.p>
      <SkyWords words={['Back in', 'town']} />
      <SkyLine>
        {m.line} {m.floors} floors, all still standing.
        {m.left > 0 && <span className="mt-1 block text-[#ffe6b8]">{doubleLine(m.left)}</span>}
      </SkyLine>
    </div>
  );
}

function SkyLine({ children }: { children: ReactNode }) {
  return (
    <motion.p className="mx-auto mt-3 max-w-xs text-[15px] font-semibold" style={{ textShadow: '0 1px 8px rgb(11 4 20 / 0.9)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.95 }}>
      {children}
    </motion.p>
  );
}

/** What else the same tick earned, in a row above the bottom bar. */
function Also({ lines }: { lines: string[] | undefined }) {
  if (!lines?.length) return null;
  return (
    <div className="absolute inset-x-0 bottom-[calc(var(--nav-gap)+var(--nav-h)+1.25rem)] flex flex-wrap justify-center gap-1.5 px-6">
      {lines.map((line, i) => (
        <motion.span
          key={line}
          className="pw-display rounded-full bg-[#160b20]/90 px-3.5 py-2 text-[15px] leading-none text-[#ffc46b] shadow-lift ring-1 ring-inset ring-white/20"
          initial={{ y: 26, opacity: 0, scale: 0.8 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ delay: 0.7 + i * 0.16, type: 'spring', stiffness: 480, damping: 20 }}
        >
          {line}
        </motion.span>
      ))}
    </div>
  );
}

const cardLayout = (_w: number, h: number): BayLayout => ({ scale: Math.min(1.75, h / 128), shore: Math.round(h * 0.84), wall: Math.round(h * 0.99), front: 0.4 });

/** A card that drops in from the top like a print, and leaves the list free. */
function Postcard({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub: string; children: ReactNode }) {
  return (
    <motion.div
      className="absolute top-[17%] w-[min(88vw,340px)] overflow-hidden rounded-[22px] bg-[#0d0618] text-white shadow-lift ring-[5px] ring-white"
      initial={{ y: -320, rotate: -14 }}
      animate={{ y: 0, rotate: -2.5 }}
      exit={{ y: -320, opacity: 0, rotate: 6 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
    >
      <div className="relative h-[210px]">{children}</div>
      <div className="px-4 pb-3.5 pt-3">
        <p className="pw-display text-xs tracking-[0.2em] text-[#ffc46b]">{eyebrow}</p>
        <p className="pw-display mt-0.5 text-[34px] leading-none">{title}</p>
        <p className="mt-1 text-[13px] text-white/80">{sub}</p>
      </div>
    </motion.div>
  );
}

/** A day cleared, on the days between the full shows. */
function SweepCard({ moment: m }: { moment: Extract<QueuedMoment, { kind: 'sweep' }> }) {
  return (
    <Postcard eyebrow={`All ${m.jobs} job${m.jobs === 1 ? '' : 's'} · +${m.xp} XP`} title="Day cleared" sub={m.line}>
      <BayCanvas layout={cardLayout} fps={60} drift districts={m.city} hour={20.7} fireworks accent="#ffc46b" />
    </Postcard>
  );
}

/** A building finished: a postcard of it, with its last floor landing and
 *  fireworks off the water. */
function RoofOn({ building, district }: { building: Building; district: District }) {
  const bay = useRef<BayHandle>(null);
  const only = useMemo(() => [district], [district]);
  useEffect(() => {
    const b = bay.current?.bay();
    if (!b) return;
    b.focus(building.id);
    const a = window.setTimeout(() => {
      b.dropRoof(building.id);
      b.shell(district.color);
    }, 420);
    const c = window.setTimeout(() => b.shell('#ffc46b'), 900);
    const d = window.setTimeout(() => b.shell(district.color), 1300);
    return () => [a, c, d].forEach(window.clearTimeout);
  }, [building.id, district.color]);
  return (
    <Postcard eyebrow="Topped out" title={`The ${building.name}`} sub={`${building.floors} floors of ${district.areaName}, every one of them done for real.`}>
      <BayCanvas ref={bay} layout={cardLayout} fps={60} districts={only} hour={20.1} accent={district.color} />
    </Postcard>
  );
}

/** A bounty claimed on an ordinary day: a gold ticket, in and out. */
function BountyTicket({ moment: m }: { moment: MissionMoment }) {
  return (
    <motion.div
      className="absolute top-[14%] w-[min(88vw,340px)] overflow-hidden rounded-2xl px-4 py-3 text-[#3a2400] shadow-lift"
      style={{ background: 'linear-gradient(118deg, #ffe6b8 0%, #ffc46b 55%, #ff9a4d 100%)' }}
      initial={{ y: -120, rotate: -8 }}
      animate={{ y: 0, rotate: -2 }}
      exit={{ y: -120, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="pw-display text-xs tracking-[0.2em]">Bounty claimed</span>
        <span className="pw-display shrink-0 text-sm">+{m.xp} XP</span>
      </div>
      <p className="pw-display mt-1 truncate text-[28px] leading-none">{m.habitName}</p>
      <p className="mt-1 text-xs font-semibold opacity-80">{m.line}</p>
    </motion.div>
  );
}

type MissionMoment = Extract<QueuedMoment, { kind: 'mission' }>;

const CINE_EASE = [0.16, 1, 0.3, 1] as const;

/** The day's bounty claimed, played like the end of a film's set piece: the
 *  picture letterboxes, Mission passed settles in slowly from wide, and what it paid
 *  is read out underneath. It never takes the screen from a tap, so the next
 *  job can be ticked straight through it. */
function MissionPassed({ moment: m }: { moment: MissionMoment }) {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 90% 60% at 50% 46%, rgb(11 7 9 / 0.45), rgb(11 7 9 / 0.86))' }}
      />
      <motion.div
        className="absolute inset-x-0 top-0 h-[12vh] bg-black"
        initial={{ y: '-100%' }}
        animate={{ y: 0 }}
        exit={{ y: '-100%' }}
        transition={{ duration: 0.5, ease: CINE_EASE }}
      />
      <motion.div
        className="absolute inset-x-0 bottom-0 h-[12vh] bg-black"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.5, ease: CINE_EASE }}
      />
      <div className="relative flex w-full flex-col items-center text-center text-white">
        <motion.p
          className="pw-display max-w-[80vw] truncate text-xs tracking-[0.35em] text-[#ffc46b]"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5, ease: CINE_EASE }}
        >
          Bounty · {m.habitName}
        </motion.p>
        <motion.p
          className="pw-display mt-1 whitespace-nowrap text-[64px] uppercase leading-[0.9]"
          style={{
            background: 'linear-gradient(180deg, #fff3dc 0%, #ffc46b 42%, #ff8a3d 72%, #ff3d7f 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            filter: 'drop-shadow(3px 4px 0 rgb(0 0 0 / 0.55))',
          }}
          initial={{ opacity: 0, scale: 1.3, letterSpacing: '0.24em' }}
          animate={{ opacity: 1, scale: 1, letterSpacing: '0.02em' }}
          transition={{ delay: 0.3, duration: 1.1, ease: CINE_EASE }}
        >
          Mission
          <br />
          passed
        </motion.p>
        <motion.span
          aria-hidden="true"
          className="mt-3 block h-px w-48"
          style={{ background: 'linear-gradient(90deg, transparent, #ffc46b, transparent)' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 0.85, duration: 0.6, ease: CINE_EASE }}
        />
        {/* The stat first, name then gain, the way the card is read out:
            the part of your life this moved, then by how much. */}
        <motion.p
          className="pw-display mt-3 flex max-w-[86vw] items-center gap-2 text-4xl uppercase leading-none"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.0, duration: 0.5, ease: CINE_EASE }}
        >
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: m.color }} aria-hidden="true" />
          <span className="truncate">{m.statName}</span>
          <span className="shrink-0">+{m.statGain}</span>
        </motion.p>
        <motion.p
          className="pw-display mt-1.5 text-2xl leading-none text-[#ffc46b]"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.15, duration: 0.5, ease: CINE_EASE }}
        >
          +{m.xp} XP
        </motion.p>
        <motion.p
          className="mt-3 max-w-xs text-sm text-white/80"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.35, duration: 0.6 }}
        >
          {m.line}
        </motion.p>
      </div>
    </>
  );
}

type HeistMoment = Extract<QueuedMoment, { kind: 'heist' }>;

/** A stage of the week's heist: a ticket drops in from the top with the
 *  stage pips filling, and leaves the screen to the list underneath. */
function HeistTicket({ moment: m }: { moment: HeistMoment }) {
  return (
    <motion.div
      className="absolute top-[14%] w-[min(88vw,340px)] -rotate-2 rounded-2xl px-4 py-3 text-white shadow-lift"
      style={{ background: 'linear-gradient(118deg, #170d14 0%, #4a1236 60%, #170d14 100%)' }}
      initial={{ y: -120, rotate: -8 }}
      animate={{ y: 0, rotate: -2 }}
      exit={{ y: -120, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="pw-display truncate text-xs tracking-[0.2em] text-[#ffc46b]">
          Heist · stage {m.stage} of {m.stages}
        </span>
        <span className="pw-display shrink-0 text-sm text-[#ffc46b]">+{m.xp} XP</span>
      </div>
      <p className="pw-display mt-1 text-3xl leading-none">{m.stageName}</p>
      <p className="mt-1 truncate text-xs text-white/75">
        {m.name} · {m.done} of {m.goal} jobs
      </p>
      <div className="mt-2.5 flex gap-1.5" aria-hidden="true">
        {Array.from({ length: m.stages }, (_, i) => (
          <motion.span
            key={i}
            className="h-1.5 flex-1 rounded-full"
            initial={{ backgroundColor: i < m.stage - 1 ? PW_GOLD : 'rgba(255,255,255,0.2)' }}
            animate={{ backgroundColor: i < m.stage ? PW_GOLD : 'rgba(255,255,255,0.2)' }}
            transition={{ delay: 0.35 }}
          />
        ))}
      </div>
    </motion.div>
  );
}

/** The week's heist pulled off: a vault door spins open on a gold glow, then
 *  the take is counted out. */
function HeistDone({ name, xp, line, city }: { name: string; xp: number; line: string; city: District[] }) {
  return (
    <>
      <CityBackdrop city={city} />
      <div className="relative flex flex-col items-center text-center text-white">
        <div className="relative h-40 w-40">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 rounded-full"
            style={{ background: 'radial-gradient(circle, rgb(255 196 107 / 0.85) 0%, rgb(255 138 61 / 0.35) 45%, transparent 70%)' }}
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{ scale: 1.25, opacity: 1 }}
            transition={{ delay: 0.55, duration: 0.5 }}
          />
          <motion.svg
            viewBox="0 0 100 100"
            className="absolute inset-0"
            aria-hidden="true"
            initial={{ rotate: 0, scale: 1 }}
            animate={{ rotate: 200, scale: [1, 1, 0.2], opacity: [1, 1, 0] }}
            transition={{ rotate: { duration: 0.6, ease: 'easeInOut' }, scale: { duration: 0.95, times: [0, 0.62, 1] }, opacity: { duration: 0.95, times: [0, 0.62, 1] } }}
          >
            <circle cx="50" cy="50" r="46" fill="#2c2f3a" stroke="#8a90a0" strokeWidth="3" />
            <circle cx="50" cy="50" r="34" fill="none" stroke="#5a6070" strokeWidth="2" strokeDasharray="4 3" />
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <line key={a} x1="50" y1="50" x2={50 + 26 * Math.sin((a * Math.PI) / 180)} y2={50 - 26 * Math.cos((a * Math.PI) / 180)} stroke="#c9cdd6" strokeWidth="4" strokeLinecap="round" />
            ))}
            <circle cx="50" cy="50" r="9" fill="#c9cdd6" />
          </motion.svg>
          <motion.span
            className="absolute inset-0 flex items-center justify-center text-6xl"
            aria-hidden="true"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.75, type: 'spring', stiffness: 420, damping: 14 }}
          >
            💰
          </motion.span>
        </div>
        <motion.p
          className="pw-display mt-3 text-sm tracking-[0.25em] text-[#ffc46b]"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          Mission passed
        </motion.p>
        <motion.p
          className="pw-display text-6xl leading-none"
          style={{ textShadow: '3px 3px 0 #ff2e7e, 6px 6px 0 rgb(0 0 0 / 0.35)' }}
          initial={{ scale: 1.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.9, type: 'spring', stiffness: 420, damping: 18 }}
        >
          Heist complete
        </motion.p>
        <motion.p
          className="pw-display mt-2 text-3xl text-[#ffc46b]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.1 }}
        >
          +{xp} XP
        </motion.p>
        <motion.p className="mt-3 max-w-xs text-sm text-white/85" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>
          {name}. {line}
        </motion.p>
        <p className="mt-6 text-[11px] uppercase tracking-[0.2em] text-white/50">Tap to carry on</p>
      </div>
    </>
  );
}

/** A slanted band across the screen, the shape every big moment shares. */
function Banner({
  eyebrow,
  title,
  sub,
  ground,
}: {
  eyebrow: string;
  title: string;
  sub: string;
  ground: string;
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
        className={`pw-display leading-none text-5xl`}
        style={{ textShadow: '3px 3px 0 rgb(11 7 9 / 0.45)' }}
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

function LevelUp({
  level,
  rankName,
  why,
  line,
  paint,
}: {
  level: number;
  rankName: string | null;
  why: string | null;
  line: string;
  paint: { name: string; ground: string } | null;
}) {
  return (
    <>
      <div className="absolute inset-0 bg-[#0b0709]/80" />
      {/* A low sun behind the number: hot pink fading through peach into the
          night, rather than a cartoon sunburst. */}
      <div
        className="absolute left-1/2 top-[42%] h-[120vmax] w-[120vmax] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            'radial-gradient(circle, rgb(255 61 127 / 0.55) 0%, rgb(255 120 110 / 0.30) 18%, rgb(255 165 107 / 0.12) 32%, transparent 55%)',
        }}
      />
      <div className="relative flex flex-col items-center text-center text-white">
        <motion.p
          className="pw-display text-2xl tracking-[0.25em] text-[#ffc46b]"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
        >
          Level up
        </motion.p>
        <motion.p
          className="pw-display text-[132px] leading-[0.95]"
          style={{
            background: 'linear-gradient(180deg, #ffeedd 0%, #ffc46b 40%, #ff8a3d 70%, #ff2e7e 100%)',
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
            className="pw-display mt-1 rounded-md bg-white px-3 py-1 text-lg text-[#140a10]"
            initial={{ scale: 0, rotate: 8 }}
            animate={{ scale: 1, rotate: -2 }}
            transition={{ delay: 0.45, type: 'spring', stiffness: 500, damping: 16 }}
          >
            New rank · {rankName}
          </motion.p>
        )}
        {paint && (
          <motion.p
            className="mt-2 flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-xs font-semibold text-white ring-1 ring-white/25"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
          >
            <span className="h-5 w-8 rounded-full ring-1 ring-white/40" style={{ background: paint.ground }} aria-hidden="true" />
            Unlocked · {paint.name} paint job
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
      {/* A soft dark pool, so the white type holds on the light themes too.
          Centred with margins: the scale animation's inline transform would
          override a translate class and push it off centre. */}
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 -ml-[140px] -mt-[140px] h-[280px] w-[280px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(11 7 9 / 0.5) 0%, rgb(11 7 9 / 0.25) 45%, transparent 70%)' }}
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
        <span className="pw-display whitespace-nowrap text-sm tracking-[0.2em] text-[#ffc46b]" style={{ textShadow: '2px 2px 0 rgb(0 0 0 / 0.5)' }}>
          Loot drop
        </span>
        <span className="pw-display whitespace-nowrap text-6xl text-white" style={{ textShadow: '3px 3px 0 #ff2e7e, 6px 6px 0 rgb(0 0 0 / 0.35)' }}>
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
              <span className="pw-display block text-xs tracking-[0.18em] text-[#ffc46b]">Trophy unlocked</span>
              <span className="pw-display block truncate text-xl leading-tight">{head.trophy.name}</span>
              <span className="block truncate text-xs text-white/80">{head.trophy.how}</span>
              <span className="block truncate text-[11px] font-semibold text-[#ffc46b]">New title to wear · {head.trophy.title}</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
