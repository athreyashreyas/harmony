import { motion, useReducedMotion } from 'framer-motion';
import { hexToRgba } from '../../lib/color';
import { ROOTED_AT } from '../../lib/insights/depth';

// One dot for each time, up to the number it takes most people before a habit
// feels like second nature. It only ever fills. A quiet week leaves it be.
const COLS = 33;
const GAP = 10;

export default function RootLine({ times, color }: { times: number; color: string }) {
  const reduce = useReducedMotion();
  const rows = Math.ceil(ROOTED_AT / COLS);
  return (
    <motion.svg
      viewBox={`0 0 ${COLS * GAP} ${rows * GAP}`}
      className="block w-full"
      aria-hidden="true"
      initial={reduce ? false : 'off'}
      whileInView="on"
      viewport={{ once: true, margin: '-24px' }}
      transition={{ staggerChildren: 0.012 }}
    >
      {Array.from({ length: ROOTED_AT }, (_, i) => {
        const cx = (i % COLS) * GAP + GAP / 2;
        const cy = Math.floor(i / COLS) * GAP + GAP / 2;
        return i < times ? (
          <motion.circle
            key={i}
            cx={cx}
            cy={cy}
            r={3.6}
            fill={hexToRgba(color, 0.5 + 0.5 * (i / Math.max(1, Math.min(times, ROOTED_AT) - 1)))}
            variants={{ off: { scale: 0 }, on: { scale: 1 } }}
            transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        ) : (
          <circle key={i} cx={cx} cy={cy} r={1.6} fill="var(--parchment-edge)" />
        );
      })}
    </motion.svg>
  );
}
