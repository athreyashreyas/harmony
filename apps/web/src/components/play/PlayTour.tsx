import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

// The one-time walkthrough the first time Open World opens on a device. Coach
// marks: the screen dims, a spotlight opens on one real part of Home, and a
// card with an arrow says what it is. It teaches the one idea that matters
// before any of the mechanics: nothing is played on screen. You live it, then
// tick it.
//
// Targets are found by `data-tour` attributes, so the tour never reaches into
// another component's internals. A step whose target is not on screen (no tugs,
// no bounty today) is skipped rather than pointing at nothing.

/** What the job step shows a tick paying, read off the card it points at. */
export interface TourExample {
  stat: string;
  gain: number;
  xp: number;
}

interface Step {
  id: string;
  /** The `data-tour` value to spotlight; none for a centred card. */
  target?: string;
  title: string;
  body: string;
}

/** The steps, with the job step showing the stat the person will actually
 *  see on the card it points at. */
function stepsFor(example: TourExample | null): Step[] {
  return [
    {
      id: 'intro',
      title: 'Your life is the game',
      body: "Nothing here is played on a screen. You do the thing for real, tick it, and the reward lands that second. Show up and you level up into who you said you wanted to be.",
    },
    {
      id: 'hud',
      target: 'hud',
      title: 'Your player card',
      body: "Level, rank and today's board, with the city's event for the day. XP only ever goes up, and a missed day costs nothing. Tap the card to see who you're becoming.",
    },
    {
      id: 'city',
      target: 'city',
      title: 'Your city',
      body: 'Every job you do adds a floor to a building down here, and nothing ever takes one away. Your past is already standing in it. Come in and look around.',
    },
    {
      id: 'drive',
      target: 'drive',
      title: 'The Drive',
      body: 'Hard to get going? Pick a job, set two minutes, and a coast road with its own radio keeps you company while you do it. Pulling over costs nothing.',
    },
    {
      id: 'phone',
      target: 'phone',
      title: 'Your phone',
      body: 'A few characters text you about your actual day: the city, the week\'s heist, a coach, and a future you who remembers why you started.',
    },
    {
      id: 'heist',
      target: 'heist',
      title: 'The weekly heist',
      body: 'One big job a week, planned around your habits. Every habit you tick moves it on, and each stage pays. Pull it off by Saturday for the big score.',
    },
    {
      id: 'radar',
      target: 'radar',
      title: 'Your map',
      body: "Each district is an area of your life. The blips on the rim are today's jobs. Hold a district to see its stat and the reason you gave for it.",
    },
    {
      id: 'job',
      target: 'job',
      title: 'Do it, then tick it',
      body: example
        ? `Go and actually do it. When it is done, tick the circle and it pays right off the card: +${example.gain} ${example.stat}, +${example.xp} XP.`
        : 'Go and actually do it. When it is done, tick the circle and the stat for its area pops right off the card, with the XP.',
    },
    {
      id: 'bounty',
      target: 'bounty',
      title: "Today's bounty",
      body: 'One habit a day carries a bounty and pays double. It moves to a different one tomorrow.',
    },
    {
      id: 'tugs',
      target: 'tugs',
      title: 'Heat',
      body: 'Tugs are the pulls you are easing off. Noting one turns the heat up for a while. It cools down on its own and never takes XP away.',
    },
    {
      id: 'finish',
      title: 'Go live it',
      body: 'Combos, loot, city events, paint jobs and trophies are hiding in there. You will find them. The guide lists every one if you want to know now.',
    },
  ];
}

const PAD = 8;
const CARD_W = 300;
const GAP = 14;

/** The dimmer as one path: the whole screen, with a rounded hole cut out of
 *  it (even-odd fill). A huge box-shadow does the same job in theory, but
 *  browsers decline to paint shadows that size, so the dim never showed. */
function dimPath(vw: number, vh: number, x: number, y: number, w: number, h: number, r = 18): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return (
    `M0 0H${vw}V${vh}H0Z ` +
    `M${x + rr} ${y}H${x + w - rr}A${rr} ${rr} 0 0 1 ${x + w} ${y + rr}V${y + h - rr}` +
    `A${rr} ${rr} 0 0 1 ${x + w - rr} ${y + h}H${x + rr}A${rr} ${rr} 0 0 1 ${x} ${y + h - rr}` +
    `V${y + rr}A${rr} ${rr} 0 0 1 ${x + rr} ${y}Z`
  );
}

const DIM = 'rgb(11 7 9 / 0.74)';

function findTarget(target: string | undefined): HTMLElement | null {
  if (!target) return null;
  return document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
}

export default function PlayTour({
  open,
  onDone,
  example,
}: {
  open: boolean;
  onDone: () => void;
  example: TourExample | null;
}) {
  const reduce = useReducedMotion();
  // The steps that can run, decided once when the tour opens so the count in
  // the dots does not change underfoot.
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // Read when the tour opens; later ticks do not rewrite a step mid-tour.
  const exampleRef = useRef(example);
  exampleRef.current = example;
  useEffect(() => {
    if (!open) return;
    setSteps(stepsFor(exampleRef.current).filter((s) => !s.target || findTarget(s.target)));
    setIndex(0);
  }, [open]);

  const step = steps[index];

  // Bring the target into view, then follow it: measuring on every scroll and
  // resize keeps the spotlight glued to it while the page settles.
  useLayoutEffect(() => {
    if (!open || !step) return;
    const el = findTarget(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    const measure = () => setRect(el.getBoundingClientRect());
    measure();
    const settle = window.setTimeout(measure, 420);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [open, step, reduce]);

  const finish = useCallback(() => {
    setRect(null);
    onDone();
  }, [onDone]);

  const next = useCallback(() => {
    if (index >= steps.length - 1) finish();
    else setIndex((i) => i + 1);
  }, [index, steps.length, finish]);

  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, finish, next, back]);

  useEffect(() => {
    if (open && step) nextRef.current?.focus({ preventScroll: true });
  }, [open, step]);

  // Where the card sits: below the spotlight when there is room, otherwise
  // above it, with the arrow pointing at the target's centre.
  const layout = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const width = Math.min(CARD_W, vw - 32);
    if (!rect) return { width, vw, vh, centred: true as const };
    const hole = {
      left: rect.left - PAD,
      top: rect.top - PAD,
      width: rect.width + PAD * 2,
      height: rect.height + PAD * 2,
    };
    const below = vh - (hole.top + hole.height) > 220 || hole.top < 220;
    const left = Math.max(16, Math.min(vw - width - 16, rect.left + rect.width / 2 - width / 2));
    const arrowX = Math.max(18, Math.min(width - 18, rect.left + rect.width / 2 - left));
    return {
      width,
      vw,
      vh,
      centred: false as const,
      hole,
      below,
      left,
      top: below ? hole.top + hole.height + GAP : undefined,
      bottom: below ? undefined : vh - hole.top + GAP,
      arrowX,
    };
  }, [rect]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && step && (
        <motion.div
          key="tour"
          className="fixed inset-0 z-[110]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-tour-title"
          aria-describedby="pw-tour-body"
        >
          {/* The dimmer, with the target cut out of it and ringed in light. A
              tap anywhere moves on, including on the target itself, so nothing
              underneath is ticked by accident mid-tour. */}
          <div className="absolute inset-0" onClick={next} aria-hidden="true" />
          {layout.centred ? (
            <div className="pointer-events-none absolute inset-0" style={{ background: DIM }} aria-hidden="true" />
          ) : (
            <>
              <svg
                className="pointer-events-none absolute inset-0"
                width={layout.vw}
                height={layout.vh}
                viewBox={`0 0 ${layout.vw} ${layout.vh}`}
                aria-hidden="true"
              >
                <motion.path
                  fill={DIM}
                  fillRule="evenodd"
                  initial={false}
                  animate={{
                    d: dimPath(layout.vw, layout.vh, layout.hole.left, layout.hole.top, layout.hole.width, layout.hole.height),
                  }}
                  transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 30 }}
                />
              </svg>
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-[18px]"
                initial={false}
                animate={{
                  left: layout.hole.left,
                  top: layout.hole.top,
                  width: layout.hole.width,
                  height: layout.hole.height,
                }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 30 }}
                style={{
                  boxShadow: '0 0 0 2px var(--play-sun, #ffb347), 0 0 26px 4px var(--play-glow, rgba(255,90,140,0.5))',
                }}
              />
            </>
          )}

          <motion.div
            key={step.id}
            className="absolute rounded-[20px] bg-parchment-surface p-4 text-ink-body shadow-lift"
            style={
              layout.centred
                ? { width: layout.width, left: '50%', top: '50%', x: '-50%', y: '-50%' }
                : { width: layout.width, left: layout.left, top: layout.top, bottom: layout.bottom }
            }
            initial={reduce ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            {!layout.centred && (
              <span
                aria-hidden="true"
                className="absolute h-3.5 w-3.5 rotate-45 bg-parchment-surface"
                style={{
                  left: layout.arrowX - 7,
                  ...(layout.below ? { top: -7 } : { bottom: -7 }),
                }}
              />
            )}
            {step.id === 'intro' && (
              <p className="pw-display mb-1 text-xs tracking-[0.25em] text-accent-emphasis">Open World</p>
            )}
            <h2 id="pw-tour-title" className="pw-display text-2xl leading-tight text-ink-strong">
              {step.title}
            </h2>
            <p id="pw-tour-body" className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {step.body}
            </p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <button type="button" onClick={finish} className="text-xs font-medium text-ink-faint">
                Skip
              </button>
              <span className="flex gap-1.5" aria-label={`Step ${index + 1} of ${steps.length}`}>
                {steps.map((s, i) => (
                  <span
                    key={s.id}
                    className={`h-1.5 rounded-full transition-all ${
                      i === index ? 'w-4 bg-accent-base' : 'w-1.5 bg-parchment-edge'
                    }`}
                  />
                ))}
              </span>
              <button
                ref={nextRef}
                type="button"
                onClick={next}
                className="rounded-full bg-accent-base px-4 py-1.5 text-sm font-semibold text-on-accent"
              >
                {index >= steps.length - 1 ? "Let's go" : 'Next'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
