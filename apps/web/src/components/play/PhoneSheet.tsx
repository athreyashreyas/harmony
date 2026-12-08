import { motion } from 'framer-motion';
import BottomSheet from '../BottomSheet/BottomSheet';
import type { PhoneText } from '../../lib/play/phone';

// The phone, opened from the player card. Texts from the city's characters
// about your real day, each in its own bubble, the new ones marked. It reads
// like a phone's lock screen rather than a feed: a handful of texts, all about
// today and this week, nothing to scroll back through.

export default function PhoneSheet({
  open,
  onClose,
  texts,
  fresh,
}: {
  open: boolean;
  onClose: () => void;
  texts: PhoneText[];
  /** Ids that were unread when the phone was opened, to mark as new. */
  fresh: Set<string>;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Messages">
      <div
        className="relative -mx-1 overflow-hidden rounded-[22px] px-3 pb-4 pt-3 text-white shadow-lift"
        style={{ background: 'linear-gradient(170deg, #120b10 0%, #2a0d1f 55%, #0b0709 100%)' }}
      >
        <div className="flex items-center justify-between px-1">
          <p className="pw-display text-xs tracking-[0.25em] text-white/70">Messages</p>
          <p className="text-[11px] text-white/50">Today</p>
        </div>
        <div className="mt-3 space-y-2.5">
          {texts.map((t, i) => {
            const isNew = fresh.has(t.id);
            return (
              <motion.div
                key={t.id}
                className="flex items-start gap-2.5"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 + i * 0.09, type: 'spring', stiffness: 420, damping: 30 }}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg"
                  style={{ background: `${t.contact.tint}26`, boxShadow: `inset 0 0 0 1.5px ${t.contact.tint}` }}
                  aria-hidden="true"
                >
                  {t.contact.avatar}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline gap-1.5">
                    <span className="text-sm font-semibold" style={{ color: t.contact.tint }}>
                      {t.contact.name}
                    </span>
                    <span className="truncate text-[11px] text-white/45">{t.contact.role}</span>
                    {isNew && (
                      <span className="ml-auto shrink-0 rounded-full bg-[#ff2e7e] px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wide">
                        New
                      </span>
                    )}
                  </p>
                  <p className="mt-1 rounded-2xl rounded-tl-md bg-white/10 px-3 py-2 text-sm leading-snug text-white/95">{t.text}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
      <p className="px-2 pb-5 pt-3 text-center text-[11px] text-ink-faint">
        Every text is written from what you actually did. New ones arrive as your day moves.
      </p>
    </BottomSheet>
  );
}
