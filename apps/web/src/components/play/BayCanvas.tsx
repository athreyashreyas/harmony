import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Bay, type BayLayout, type BayState } from '../../lib/play/scene/bay';

// The living bay on a page. Keeps the canvas the size of its box, and only
// lets it run while it can be seen: scrolled away, behind another tab, or
// under something that covers it, it costs nothing at all. Reduced motion
// gets one still picture, redrawn when something changes.

export interface BayHandle {
  bay: () => Bay | null;
}

/** The scene at the foot of a card: a strip of bay under open sky. */
const cardLayout = (w: number, h: number): BayLayout => {
  const scale = Math.max(1.12, Math.min(1.5, w / 330));
  return { scale, shore: h - 44 * scale, wall: h - 15 * scale, front: 1 };
};

interface Props extends Partial<BayState> {
  layout?: (w: number, h: number) => BayLayout;
  fps?: number;
  drift?: boolean;
  /** Stand still while something else has the screen. */
  paused?: boolean;
  className?: string;
}

const BayCanvas = forwardRef<BayHandle, Props>(function BayCanvas(
  { layout = cardLayout, fps = 30, drift = false, paused = false, className, ...state },
  ref,
) {
  const el = useRef<HTMLCanvasElement>(null);
  const bay = useRef<Bay | null>(null);
  const still = useReducedMotion() ?? false;
  const seen = useRef(true);
  const idle = useRef(paused);

  useImperativeHandle(ref, () => ({ bay: () => bay.current }), []);

  // Made once; the size, what is shown and whether it runs are set below.
  useEffect(() => {
    const canvas = el.current;
    if (!canvas) return;
    const b = new Bay(canvas, { layout, fps, drift, still });
    bay.current = b;
    const run = () => (seen.current && !idle.current && !document.hidden ? b.start() : b.stop());
    const size = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      b.resize(canvas.clientWidth || box.width, canvas.clientHeight || box.height);
    });
    size.observe(canvas);
    const eye = new IntersectionObserver(([e]) => {
      seen.current = e.isIntersecting;
      run();
    });
    eye.observe(canvas);
    document.addEventListener('visibilitychange', run);
    // The rooftop signs are lettered in the poster type once it arrives.
    let alive = true;
    void document.fonts?.ready.then(() => alive && b.resize(canvas.clientWidth, canvas.clientHeight));
    return () => {
      alive = false;
      size.disconnect();
      eye.disconnect();
      document.removeEventListener('visibilitychange', run);
      b.destroy();
      bay.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  useEffect(() => {
    bay.current?.set(state);
  });

  useEffect(() => {
    idle.current = paused;
    if (paused || !seen.current || document.hidden) bay.current?.stop();
    else bay.current?.start();
  }, [paused, still]);

  return <canvas ref={el} aria-hidden="true" className={className ?? 'pointer-events-none absolute inset-0 h-full w-full'} />;
});

export default BayCanvas;
