import { useRef } from 'react';
import { motion } from 'framer-motion';
import type { Area, Habit, TimeOfDay } from '@harmony/shared';
import TruncatedText from '../TruncatedText/TruncatedText';

const TIME_LABEL: Record<TimeOfDay, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  anytime: 'Anytime',
};

const LONG_PRESS_MS = 500;

/** What Open World adds to a card: the XP it pays, and whether it carries the
 *  day's bounty. Absent on the calm themes, which show the card as it was. */
export interface CardPlay {
  xp: number;
  bounty: boolean;
}

// Section 9.4 and 9.5. Tapping the check toggles the log (optimistic, no
// confirmation). Tapping the rest of the card opens the nested habit view.
// Long-pressing the card opens the note sheet for today.
//
// onToggle hands back where the check sits on screen, so a reward can rise off
// the exact spot that was tapped.
export default function HabitCard({
  habit,
  area,
  done,
  onToggle,
  onOpen,
  onLongPress,
  play,
  tourTarget,
}: {
  habit: Habit;
  area: Area;
  done: boolean;
  onToggle: (checkRect: DOMRect) => void;
  onOpen: () => void;
  onLongPress: () => void;
  play?: CardPlay;
  tourTarget?: string;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasLong = useRef(false);

  function startPress() {
    wasLong.current = false;
    timer.current = setTimeout(() => {
      wasLong.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function endPress() {
    if (timer.current) clearTimeout(timer.current);
    if (!wasLong.current) onOpen();
  }

  function cancelPress() {
    if (timer.current) clearTimeout(timer.current);
  }

  // A habit shows its own colour when set, otherwise it inherits the area's.
  const accent = habit.color ?? area.color;

  return (
    <div
      data-tour={tourTarget}
      className={[
        'relative flex items-center gap-3 rounded-card bg-parchment-surface py-3 pl-3 pr-4 shadow-card',
        play?.bounty && !done ? 'ring-2 ring-[#ffc46b]' : '',
      ].join(' ')}
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      {play?.bounty && !done && (
        <span className="pw-display pointer-events-none absolute -top-2 right-3 rounded-full bg-[#ffc46b] px-2 py-0.5 text-[10px] leading-none tracking-[0.1em] text-[#3a2400] shadow-card">
          🎯 Bounty ×2
        </span>
      )}
      <motion.button
        type="button"
        whileTap={{ scale: play ? 0.8 : 0.9 }}
        onClick={(e) => onToggle(e.currentTarget.getBoundingClientRect())}
        aria-pressed={done}
        aria-label={done ? `Mark ${habit.name} not done` : `Mark ${habit.name} done`}
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full transition-colors"
        style={
          done
            ? { backgroundColor: accent }
            : { boxShadow: 'inset 0 0 0 1.5px var(--parchment-edge)' }
        }
      >
        {done && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 13l4 4L19 7" />
          </svg>
        )}
      </motion.button>

      <button
        type="button"
        onPointerDown={startPress}
        onPointerUp={endPress}
        onPointerLeave={cancelPress}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onOpen();
        }}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <TruncatedText
            text={habit.name}
            className={done ? 'text-sm text-ink-faint line-through' : 'text-sm text-ink-strong'}
          />
          <span className="block truncate text-xs" style={{ color: area.color }}>
            {area.name}
          </span>
        </span>

        {play && !done ? (
          <span className="pw-display shrink-0 rounded-full bg-accent-tint px-2 py-1 text-[12px] leading-none tracking-[0.06em] text-accent-emphasis">
            +{play.xp} XP
          </span>
        ) : (
          <span className="shrink-0 text-xs text-ink-faint">{TIME_LABEL[habit.timeOfDay]}</span>
        )}
      </button>
    </div>
  );
}
