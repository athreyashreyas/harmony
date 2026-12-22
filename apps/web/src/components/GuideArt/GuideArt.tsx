import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import type { GuideArtKind } from '../../lib/guide';
import { ensurePlayFont } from '../../lib/play/font';
import { PW_DISPLAY_FONT, PW_GOLD, PW_GOLD_INK, PW_SUNSET, PW_XP } from '../../lib/play/palette';
import { THEMES } from '../../lib/theme/themes';
import { buildingsFor, type District } from '../../lib/play/city';
import { Road } from '../../lib/play/scene/road';
import BayCanvas from '../play/BayCanvas';
import MiniBloom from '../MiniBloom/MiniBloom';

const ASH = '#5a636f';

// Small, calm illustrations so the guide (and the "What's new" cards) instruct
// by showing, not only telling. Shared by GuideScreen and ReleaseRow.
//
// THEME RULE (these render on every theme, light and dark): never assume a light
// background. Use the parchment/ink CSS variables for anything structural (they
// flip per theme), and for colour accents use a *semi-transparent solid* fill
// (hexToRgba(color, ~0.8) or a hex with an opacity attribute), the way MiniBloom
// does. Do NOT use `mixBlendMode: 'multiply'` or any blend mode: multiply turns
// to mud on a dark ground. A quick check: glance at each new art in a dark theme
// (Me -> Appearance -> Indigo Night) before shipping it.
export default function GuideArt({ kind }: { kind: GuideArtKind }) {
  switch (kind) {
    case 'openworld':
      return <OpenWorldArt />;
    case 'statpop':
      return <StatPopArt />;
    case 'loot':
      return <LootArt />;
    case 'heat':
      return <HeatArt />;
    case 'radar':
      return <RadarArt />;
    case 'city':
      return <CityArt />;
    case 'drive':
      return <DriveArt />;
    case 'heist':
      return <HeistArt />;
    case 'phone':
      return <PhoneArt />;
    case 'style':
      return <StyleArt />;
    case 'bloom':
      return (
        <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden="true">
          <circle cx="60" cy="60" r="44" fill="none" stroke="var(--parchment-edge)" strokeDasharray="2 4" />
          <g>
            <path d="M60 60 L60 18 A42 42 0 0 1 96 39 Z" fill="#b5532f" opacity="0.85" />
            <path d="M60 60 L96 39 A42 42 0 0 1 96 81 Z" fill="#b7902a" opacity="0.5" />
            <path d="M60 60 L96 81 A42 42 0 0 1 60 102 Z" fill="#5b7a35" opacity="0.7" />
            <path d="M60 60 L60 102 A42 42 0 0 1 24 81 Z" fill="#7a3b6e" opacity="0.35" />
            <path d="M60 60 L24 81 A42 42 0 0 1 24 39 Z" fill="#3a7ca8" opacity="0.6" />
            <path d="M60 60 L24 39 A42 42 0 0 1 60 18 Z" fill="#944021" opacity="0.5" />
          </g>
          <circle cx="60" cy="60" r="16" fill="var(--parchment-surface)" />
          <text x="60" y="61" textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-serif)" fontSize="20" fill="var(--accent-base)">h</text>
        </svg>
      );
    case 'habit':
      return (
        <div className="w-full max-w-[240px] space-y-2">
          <div className="flex items-center gap-3 rounded-card bg-parchment-surface py-3 pl-3 pr-4 shadow-card" style={{ borderLeft: '3px solid #5b7a35' }}>
            <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full" style={{ backgroundColor: '#5b7a35' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
            </span>
            <span className="flex-1 text-sm text-ink-faint line-through">Morning walk</span>
          </div>
          <div className="flex items-center gap-3 rounded-card bg-parchment-surface py-3 pl-3 pr-4 shadow-card" style={{ borderLeft: '3px solid #944021' }}>
            <span className="h-[22px] w-[22px] rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--parchment-edge)' }} />
            <span className="flex-1 text-sm text-ink-strong">Read a few pages</span>
          </div>
        </div>
      );
    case 'areas':
      return (
        <div className="flex flex-wrap justify-center gap-2">
          {[
            ['Body', '#9E343C'],
            ['Mind', '#404780'],
            ['Connection', '#94405E'],
          ].map(([name, c]) => (
            <span key={name} className="flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium" style={{ backgroundColor: `${c}1f`, color: c }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />
              {name}
            </span>
          ))}
        </div>
      );
    case 'weights':
      return (
        <div className="w-full max-w-[240px]">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-parchment-raised">
            <span style={{ width: '55%', backgroundColor: '#b5532f' }} />
            <span style={{ width: '30%', backgroundColor: '#b7902a' }} />
            <span style={{ width: '15%', backgroundColor: '#5b7a35' }} />
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-ink-faint">
            <span>55%</span>
            <span>30%</span>
            <span>15%</span>
          </div>
        </div>
      );
    case 'weightsfine':
      // Fine sliders with exact percents that add to 100, showing you can tune a
      // habit's share to the precise point. The fills glide out to their values
      // in turn, like the sliders settling. Theme-safe: parchment track and
      // thumb, solid accent fill. A fixed width so it takes its own row (rather
      // than being squeezed narrow beside another illustration) and the label
      // and percent always sit at comfortable opposite ends.
      return (
        <div className="w-[248px] max-w-full space-y-4">
          {([
            ['Run', '#5b7a35', 63],
            ['Stretch', '#3a7ca8', 22],
            ['Walk', '#b7902a', 15],
          ] as const).map(([label, c, pct], i) => (
            <div key={label}>
              <div className="mb-1.5 flex items-center justify-between gap-4 text-[11px]">
                <span className="flex min-w-0 items-center gap-1.5 text-ink-body">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c }} />
                  <span className="truncate">{label}</span>
                </span>
                <span className="shrink-0 font-medium text-ink-muted">{pct}%</span>
              </div>
              {/* Track, and a filled portion that glides out to the percent. The
                  thumb rides the fill's leading edge, so it follows along for
                  free as the width animates. */}
              <div className="relative h-2 rounded-full bg-parchment-raised">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ backgroundColor: c }}
                  initial={{ width: '0%' }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.15 + i * 0.15 }}
                >
                  <span
                    className="absolute h-3.5 w-3.5 rounded-full bg-parchment-surface shadow-card"
                    style={{ top: '50%', right: -7, marginTop: -7, boxShadow: `0 0 0 1.5px ${c}` }}
                  />
                </motion.div>
              </div>
            </div>
          ))}
        </div>
      );
    case 'tug':
      return (
        <div className="flex w-full max-w-[240px] items-center gap-3 rounded-card border border-dashed px-3 py-3" style={{ borderColor: `${ASH}73` }}>
          <span className="h-[22px] w-[22px] rounded-full" style={{ boxShadow: `inset 0 0 0 1.5px ${ASH}88` }} />
          <span className="flex-1 text-sm text-ink-strong">Late-night scrolling</span>
          <span className="text-[10px] uppercase tracking-wide text-ink-faint">tug</span>
        </div>
      );
    case 'log':
      return (
        <div className="grid grid-cols-7 gap-1.5" style={{ width: 'fit-content' }}>
          {Array.from({ length: 21 }).map((_, i) => {
            const on = [1, 2, 4, 8, 9, 11, 15, 16, 18].includes(i);
            return <span key={i} className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: on ? '#b5532f' : 'var(--parchment-edge)' }} />;
          })}
        </div>
      );
    case 'sync':
      return (
        <div className="flex items-center gap-5">
          {[
            ['#c0392b', 'Offline'],
            ['#b7902a', 'Syncing'],
            ['var(--sage-base)', 'Synced'],
          ].map(([c, label]) => (
            <span key={label} className="flex flex-col items-center gap-1.5">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c }} />
              <span className="text-[10px] text-ink-faint">{label}</span>
            </span>
          ))}
        </div>
      );
    case 'reminder':
      return (
        <div className="w-full max-w-[240px] rounded-card bg-parchment-surface px-3.5 py-3 shadow-card">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-accent-base font-serif text-sm text-on-accent">h</span>
            <span className="text-xs font-semibold text-ink-strong">Harmony</span>
            <span className="ml-auto text-[10px] text-ink-faint">now</span>
          </div>
          <p className="mt-1.5 text-sm text-ink-body">A little time for your morning walk.</p>
        </div>
      );
    case 'logo':
      // The Harmony brand logo on its light ground. (The installed home-screen
      // icon is the espresso tile; this in-app mark stays on paper.)
      return (
        <img
          src="/icons/logo-192.png"
          alt="Harmony"
          width={84}
          height={84}
          className="shadow-card"
          style={{ borderRadius: '21px' }}
        />
      );
    case 'themes':
      // Accent-forward "theme coins": a small paper centre ringed by the theme's
      // accent, with a neutral gray hairline that reads on any current theme.
      // The vivid accent dominates (legible on light and dark alike) while the
      // paper dot hints light-vs-dark without glaring as a solid block.
      // Driven from THEMES so adding or retiring a theme never leaves this stale.
      return (
        <div className="grid max-w-[210px] grid-cols-4 justify-items-center gap-3.5">
          {THEMES.map((theme) => (
            <span
              key={theme.id}
              className="h-[42px] w-[42px] rounded-full"
              style={{
                background: `radial-gradient(circle at center, ${theme.bg} 0 44%, ${theme.primary} 46% 100%)`,
                boxShadow: '0 0 0 1px rgba(128,128,128,0.35)',
              }}
            />
          ))}
        </div>
      );
    case 'darkthemes':
      // The darks, each shown as what they actually are: a card sitting on a
      // page. The card carries its theme's own edge colour, which is the thing
      // that changed — on a dark ground a shadow alone leaves a card with no
      // edge at all. Literal theme colours here are deliberate: this art
      // depicts other themes rather than following the active one.
      return (
        <div className="grid w-full max-w-[240px] grid-cols-3 gap-2.5">
          {THEMES.filter((t) => t.dark).map((theme) => (
            <div
              key={theme.id}
              className="rounded-[9px] p-2"
              style={{ background: theme.bg, boxShadow: '0 0 0 1px rgba(128,128,128,0.3)' }}
            >
              <div
                className="flex items-center gap-1.5 rounded-[6px] px-1.5 py-1.5"
                style={{ background: theme.surface, boxShadow: `0 0 0 1px ${theme.edge}` }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: theme.primary }}
                />
                <span className="flex-1 space-y-1">
                  <span className="block h-1 rounded-full" style={{ background: theme.primary, opacity: 0.5 }} />
                  <span className="block h-1 w-2/3 rounded-full" style={{ background: theme.edge }} />
                </span>
              </div>
            </div>
          ))}
        </div>
      );
    case 'sort':
      return (
        <div className="w-full max-w-[240px]">
          <div className="mb-2.5 flex items-center gap-1.5" style={{ color: 'var(--ink-faint)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6h13M4 12h9M4 18h5" />
            </svg>
            <span className="rounded-full bg-parchment-raised px-2.5 py-1 text-[11px] font-medium text-ink-body">Time of day</span>
          </div>
          <div className="space-y-1.5">
            {[
              ['Morning', '#e0962a'],
              ['Afternoon', '#3a7ca8'],
              ['Evening', '#7a3b6e'],
              ['Anytime', '#8a8f98'],
            ].map(([label, c]) => (
              <div key={label} className="flex items-center gap-2 rounded-card bg-parchment-surface px-3 py-2 shadow-card">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
                <span className="text-xs text-ink-body">{label}</span>
              </div>
            ))}
          </div>
        </div>
      );
    case 'insights':
      return (
        <div className="w-full max-w-[240px]">
          {/* A range switcher and a week of pebbles. */}
          <div className="mb-2.5 flex gap-1 rounded-full bg-parchment-raised p-0.5 text-[10px] font-medium">
            <span className="flex-1 rounded-full bg-parchment-surface py-1 text-center text-ink-strong shadow-card">Week</span>
            {['Month', 'Year', 'All'].map((l) => (
              <span key={l} className="flex-1 py-1 text-center text-ink-faint">{l}</span>
            ))}
          </div>
          <div className="rounded-card bg-parchment-surface p-3 shadow-card">
            <div className="flex items-end justify-between" style={{ height: 78 }}>
              {[['a', 'b'], ['a', 'b', 'c'], ['b'], ['a', 'a', 'b', 'd'], [], ['a', 'b', 'd'], ['a', 'a', 'b', 'c', 'd']].map((day, i) => (
                <span key={i} className="flex flex-col-reverse items-center gap-[3px] rounded-lg px-1 pb-0.5 pt-1" style={i === 6 ? { backgroundColor: 'var(--accent-wash)' } : undefined}>
                  {day.length === 0 && <span className="mb-1 h-1 w-1 rounded-full bg-parchment-edge" />}
                  {day.map((area, k) => (
                    <span key={k} className="h-[11px] w-[18px] rounded-[4px]" style={{ backgroundColor: { a: '#D65B4A', b: '#3A7CA8', c: '#B7902A', d: '#1F9A6D' }[area] }} />
                  ))}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
    case 'palette':
      return (
        <div className="grid grid-cols-6 gap-2">
          {[
            '#7BA834', '#1F9A6D', '#3A7CA8', '#6A6FD0', '#9B6FC0', '#D65B4A',
            '#C66A2C', '#B7902A', '#94405E', '#2E8C8C', '#404780', '#5A636F',
          ].map((c) => (
            <span key={c} className="h-7 w-7 rounded-full" style={{ backgroundColor: c, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.06)' }} />
          ))}
        </div>
      );
    case 'garden': {
      const bloom = (vals: number[]) =>
        vals.map((value, i) => ({ id: String(i), name: '', color: ['#b5532f', '#3a7ca8', '#5b7a35', '#7a3b6e'][i], value }));
      return (
        <div className="flex items-end gap-2.5">
          <MiniBloom petals={bloom([0.9, 0.7, 0.85, 0.6])} size={64} />
          <MiniBloom petals={bloom([0.45, 0.6, 0.3, 0.5])} size={64} />
          <MiniBloom petals={bloom([0.2, 0.12, 0.28, 0.15])} size={64} />
        </div>
      );
    }
    case 'ritual':
      return (
        <div className="w-full max-w-[240px] space-y-1.5">
          {[
            ['Stretch', '#5b7a35', true],
            ['Journal', '#3a7ca8', true],
            ['A glass of water', '#b7902a', false],
          ].map(([label, c, done], i) => (
            <div key={label as string} className="flex items-center gap-2.5 rounded-card bg-parchment-surface px-3 py-2 shadow-card">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold" style={done ? { backgroundColor: c as string, color: '#fff' } : { boxShadow: `inset 0 0 0 1.5px ${c as string}`, color: c as string }}>
                {i + 1}
              </span>
              <span className="text-xs text-ink-body">{label as string}</span>
            </div>
          ))}
        </div>
      );
    case 'confetti': {
      // A Bloom at its fullest, every petal reaching the ring, with a scatter of
      // confetti lifting off it in the areas' own colours, the exact moment the
      // celebration marks.
      // x, y, size, rotation(deg), colour — a loose, upward-drifting scatter.
      const pieces: [number, number, number, number, string][] = [
        [24, 20, 7, 20, '#b5532f'],
        [46, 10, 6, -25, '#b7902a'],
        [70, 8, 7, 40, '#5b7a35'],
        [92, 16, 6, 15, '#3a7ca8'],
        [104, 34, 7, -30, '#7a3b6e'],
        [14, 40, 6, 45, '#3a7ca8'],
        [100, 60, 6, 30, '#b7902a'],
        [16, 66, 7, -20, '#5b7a35'],
        [58, 4, 6, 10, '#944021'],
        [34, 8, 5, -40, '#7a3b6e'],
      ];
      return (
        <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden="true">
          <circle cx="60" cy="60" r="44" fill="none" stroke="var(--parchment-edge)" strokeDasharray="2 4" />
          <g>
            <path d="M60 60 L60 18 A42 42 0 0 1 96 39 Z" fill="#b5532f" opacity="0.9" />
            <path d="M60 60 L96 39 A42 42 0 0 1 96 81 Z" fill="#b7902a" opacity="0.85" />
            <path d="M60 60 L96 81 A42 42 0 0 1 60 102 Z" fill="#5b7a35" opacity="0.9" />
            <path d="M60 60 L60 102 A42 42 0 0 1 24 81 Z" fill="#7a3b6e" opacity="0.82" />
            <path d="M60 60 L24 81 A42 42 0 0 1 24 39 Z" fill="#3a7ca8" opacity="0.88" />
            <path d="M60 60 L24 39 A42 42 0 0 1 60 18 Z" fill="#944021" opacity="0.85" />
          </g>
          <circle cx="60" cy="60" r="16" fill="var(--parchment-surface)" />
          <text x="60" y="61" textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-serif)" fontSize="20" fill="var(--accent-base)">h</text>
          {pieces.map(([x, y, s, r, c], i) => (
            <rect
              key={i}
              x={x - s / 2}
              y={y - s / 2}
              width={s}
              height={s * 0.62}
              rx={1}
              fill={c}
              transform={`rotate(${r} ${x} ${y})`}
            />
          ))}
        </svg>
      );
    }
    case 'guide':
      return (
        <div className="w-full max-w-[240px]">
          <div className="flex gap-1 rounded-full bg-parchment-raised p-1 text-[11px] font-medium">
            <span className="flex-1 rounded-full bg-parchment-surface py-1 text-center text-ink-strong shadow-card">What's new</span>
            <span className="flex-1 py-1 text-center text-ink-faint">Guide</span>
          </div>
          <div className="mt-2 space-y-1.5">
            <span className="block h-2 w-3/4 rounded-full bg-parchment-edge" />
            <span className="block h-2 w-full rounded-full bg-parchment-raised" />
            <span className="block h-2 w-5/6 rounded-full bg-parchment-raised" />
          </div>
        </div>
      );
    // A message written in Me, and where it gets to. The line under the card is
    // what the app attaches for you.
    case 'message':
      return (
        <div className="w-full max-w-[240px] space-y-2.5">
          <div className="flex gap-1 rounded-full bg-parchment-raised p-1 text-[11px] font-medium">
            <span className="flex-1 rounded-full bg-parchment-surface py-1 text-center text-ink-strong shadow-card">Broken</span>
            <span className="flex-1 py-1 text-center text-ink-faint">An idea</span>
          </div>

          <div className="rounded-card bg-parchment-surface p-3 shadow-card">
            <p className="text-xs leading-relaxed text-ink-body">
              I tended a habit and the petal for that area stayed where it was.
            </p>
            <p className="mt-2 text-[10px] text-ink-faint">Harmony 1.4.0 · iPhone</p>
          </div>

          <motion.div
            className="flex items-center justify-center gap-2"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut', delay: 0.35 }}
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-base">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-on-accent"><path d="M5 13l4 4L19 7" /></svg>
            </span>
            <span className="text-[11px] text-ink-muted">It is with them</span>
          </motion.div>
        </div>
      );
  }
}

// ── Open World ──────────────────────────────────────────────────────────────
// These depict the game's own palette, so the sunset colours are literal on
// purpose: white type on the gradient reads on every theme, light or dark.


/** The poster type, fetched once the first time one of these is shown. */
function usePlayType() {
  useEffect(() => ensurePlayFont(), []);
}

function OpenWorldArt() {
  usePlayType();
  return (
    <div className="w-full max-w-[240px] rounded-[14px] p-3 text-white shadow-lift" style={{ background: PW_SUNSET }}>
      <div className="flex items-center gap-2.5">
        <span
          className="flex h-10 w-10 flex-col items-center justify-center rounded-full bg-white/20 leading-none"
          style={{ fontFamily: PW_DISPLAY_FONT }}
        >
          <span className="text-[8px] tracking-[0.15em] opacity-90">LV</span>
          <span className="text-lg">7</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-none" style={{ fontFamily: PW_DISPLAY_FONT }}>
            Hustler
          </span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/25">
            <span className="block h-full w-3/5 rounded-full bg-white" />
          </span>
        </span>
      </div>
      <div className="mt-2.5 flex gap-1.5 text-[10px] font-semibold">
        <span className="rounded-full bg-white/20 px-2 py-0.5">Jobs 3/5</span>
        <span className="rounded-full px-2 py-0.5 " style={{ background: PW_GOLD, color: PW_GOLD_INK }}>
          🎯 Bounty
        </span>
        <span className="rounded-full bg-white/20 px-2 py-0.5">Combo ×2</span>
      </div>
    </div>
  );
}

function StatPopArt() {
  usePlayType();
  return (
    <div className="relative w-full max-w-[240px] pt-12">
      <motion.span
        className="absolute left-3 top-0 text-2xl leading-none"
        style={{ fontFamily: PW_DISPLAY_FONT, color: '#5B6FD6' }}
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        +1 Big Brain
      </motion.span>
      <motion.span
        className="absolute left-3 top-7 text-sm leading-none"
        style={{ fontFamily: PW_DISPLAY_FONT, color: PW_XP }}
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.12 }}
      >
        +10 XP
      </motion.span>
      <div
        className="flex items-center gap-3 rounded-card bg-parchment-surface py-3 pl-3 pr-4 shadow-card"
        style={{ borderLeft: '3px solid #404780' }}
      >
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full" style={{ backgroundColor: '#404780' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
        </span>
        <span className="flex-1 text-sm text-ink-faint line-through">Read ten pages</span>
      </div>
    </div>
  );
}

function LootArt() {
  usePlayType();
  return (
    <div className="flex w-full max-w-[240px] items-center justify-center gap-4">
      <div className="flex flex-col items-center">
        <motion.span
          className="text-4xl"
          animate={{ rotate: [0, -8, 8, -5, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 1.4 }}
          aria-hidden="true"
        >
          🎁
        </motion.span>
        <span className="mt-1 text-sm leading-none" style={{ fontFamily: PW_DISPLAY_FONT, color: PW_XP }}>
          +25 XP
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span
          className="rounded-full px-2.5 py-1 text-[11px] leading-none tracking-[0.08em] shadow-card"
          style={{ fontFamily: PW_DISPLAY_FONT, background: PW_GOLD, color: PW_GOLD_INK }}
        >
          🎯 Bounty ×2
        </span>
        <span
          className="rounded-full bg-parchment-surface px-2.5 py-1 text-[11px] leading-none tracking-[0.08em] text-ink-strong shadow-card"
          style={{ fontFamily: PW_DISPLAY_FONT }}
        >
          Combo ×3
        </span>
        <span
          className="rounded-full bg-parchment-surface px-2.5 py-1 text-[11px] leading-none tracking-[0.08em] text-ink-strong shadow-card"
          style={{ fontFamily: PW_DISPLAY_FONT }}
        >
          Clean sweep +50
        </span>
      </div>
    </div>
  );
}

function HeatArt() {
  usePlayType();
  return (
    <div className="flex w-full max-w-[240px] flex-col items-center gap-3">
      <span className="text-xl tracking-[0.15em]" aria-hidden="true">
        <span style={{ color: '#FF2E7E' }}>★★</span>
        <span className="text-ink-faint opacity-40">★★★</span>
      </span>
      <div className="grid grid-cols-3 gap-2">
        {[
          ['🧹', 'Clean Sweep', true],
          ['🔁', 'Comeback Kid', true],
          ['😎', 'Laying Low', false],
        ].map(([icon, name, got]) => (
          <span
            key={name as string}
            className={`flex w-[68px] flex-col items-center rounded-card px-1 py-2 ${got ? 'bg-parchment-surface shadow-card' : 'bg-parchment-raised'}`}
          >
            <span className={`text-2xl ${got ? '' : 'opacity-30 grayscale'}`} aria-hidden="true">
              {icon}
            </span>
            <span className={`mt-0.5 text-center text-[9px] leading-tight ${got ? 'text-ink-strong' : 'text-ink-faint'}`}>{name}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function RadarArt() {
  usePlayType();
  const districts = ['#9E343C', '#404780', '#5b7a35', '#b7902a', '#94405E'];
  const fills = [0.9, 0.55, 0.75, 0.35, 0.6];
  const cx = 60;
  const cy = 60;
  const arc = (r0: number, r1: number, a0: number, a1: number) => {
    const p = (r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    const [x0, y0] = p(r1, a0);
    const [x1, y1] = p(r1, a1);
    const [x2, y2] = p(r0, a1);
    const [x3, y3] = p(r0, a0);
    return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
  };
  const slice = (Math.PI * 2) / districts.length;
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden="true">
      <circle cx={cx} cy={cy} r="48" fill="none" stroke="var(--parchment-edge)" />
      <circle cx={cx} cy={cy} r="32" fill="none" stroke="var(--parchment-edge)" strokeDasharray="2 3" />
      {districts.map((c, i) => (
        <path
          key={c}
          d={arc(14, 14 + 32 * fills[i], i * slice + 0.05, (i + 1) * slice - 0.05)}
          fill={c}
          opacity="0.82"
        />
      ))}
      <motion.g
        style={{ originX: '60px', originY: '60px' }}
        animate={{ rotate: 360 }}
        transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
      >
        <path d={`M${cx} ${cy} L${cx} ${cy - 48} A48 48 0 0 1 ${cx + 48 * Math.sin(0.6)} ${cy - 48 * Math.cos(0.6)} Z`} fill="#FF3D7F" opacity="0.22" />
      </motion.g>
      <circle cx={cx + 52 * Math.sin(0.5)} cy={cy - 52 * Math.cos(0.5)} r="3" fill="#9E343C" />
      <circle cx={cx + 52 * Math.sin(2.1)} cy={cy - 52 * Math.cos(2.1)} r="3" fill="none" stroke="#404780" strokeWidth="1.5" />
      <rect x={cx + 52 * Math.sin(3.9) - 3.5} y={cy - 52 * Math.cos(3.9) - 3.5} width="7" height="7" fill={PW_GOLD} transform={`rotate(45 ${cx + 52 * Math.sin(3.9)} ${cy - 52 * Math.cos(3.9)})`} />
      <circle cx={cx} cy={cy} r="13" fill="var(--parchment-surface)" />
      <text x={cx} y={cy - 3} textAnchor="middle" fontFamily={PW_DISPLAY_FONT} fontSize="6" fill="var(--ink-faint)">LV</text>
      <text x={cx} y={cy + 7} textAnchor="middle" fontFamily={PW_DISPLAY_FONT} fontSize="11" fill="var(--accent-base)">7</text>
    </svg>
  );
}

const HEIST_GROUND = 'linear-gradient(118deg, #0b0709 0%, #2a0d1f 58%, #3d1030 100%)';

function HeistArt() {
  usePlayType();
  const pips = [25, 50, 75, 100];
  return (
    <div className="w-full max-w-[240px] rounded-[14px] px-3 pb-3 pt-2.5 text-white shadow-lift" style={{ background: HEIST_GROUND }}>
      <div className="flex items-baseline justify-between text-[9px] tracking-[0.18em]" style={{ fontFamily: PW_DISPLAY_FONT }}>
        <span style={{ color: PW_GOLD }}>WEEKLY HEIST</span>
        <span className="opacity-60">3 DAYS LEFT</span>
      </div>
      <div className="flex items-baseline justify-between" style={{ fontFamily: PW_DISPLAY_FONT }}>
        <span className="text-lg leading-tight">The Sunrise Job</span>
        <span className="text-sm">
          8<span className="opacity-50">/13</span>
        </span>
      </div>
      <div className="relative mt-2 h-4">
        <span className="absolute inset-x-0 inset-y-0 my-auto h-1 rounded-full bg-white/15" />
        <motion.span
          className="absolute inset-y-0 left-0 my-auto h-1 rounded-full"
          style={{ background: 'linear-gradient(90deg, #ff3d7f, #ffa56b)' }}
          initial={{ width: '30%' }}
          animate={{ width: '62%' }}
          transition={{ duration: 1.2, repeat: Infinity, repeatType: 'reverse', repeatDelay: 1.2 }}
        />
        {pips.map((p, i) => (
          <span
            key={p}
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: `${p}%`, background: i < 2 ? PW_GOLD : '#2a0d1f', boxShadow: i < 2 ? 'none' : 'inset 0 0 0 1.5px rgb(255 255 255 / 0.3)' }}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-1 whitespace-nowrap text-[10px] font-semibold">
        <span className="rounded-full bg-white/15 px-1.5 py-0.5">🌅 Rush hour</span>
        <span className="rounded-full bg-white/15 px-1.5 py-0.5">💸 Payday</span>
        <span className="rounded-full bg-white/15 px-1.5 py-0.5">🍀 Lucky</span>
      </div>
    </div>
  );
}

function PhoneArt() {
  usePlayType();
  const texts = [
    { avatar: '🕶️', name: 'Bunty', tint: PW_GOLD, text: 'Gear up: done. 7 of 13 and we are halfway to the vault.' },
    { avatar: '🔮', name: 'Future You', tint: '#E59BFF', text: 'You said Reading matters because “I want to think more clearly.”' },
  ];
  return (
    <div className="w-full max-w-[240px] space-y-2 rounded-[16px] p-2.5" style={{ background: 'linear-gradient(170deg, #120b10 0%, #2a0d1f 100%)' }}>
      {texts.map((t, i) => (
        <motion.div
          key={t.name}
          className="flex items-start gap-2"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 + i * 0.35 }}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs" style={{ boxShadow: `inset 0 0 0 1.5px ${t.tint}` }}>
            {t.avatar}
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-semibold" style={{ color: t.tint }}>
              {t.name}
            </span>
            <span className="block rounded-xl rounded-tl-sm bg-white/10 px-2 py-1 text-[10px] leading-snug text-white/95">{t.text}</span>
          </span>
        </motion.div>
      ))}
    </div>
  );
}

function StyleArt() {
  usePlayType();
  const paints = [
    ['Chrome', 'linear-gradient(118deg, #20242d 0%, #5d6679 36%, #2a2f39 60%, #79839a 100%)', true],
    ['Gold Rush', 'linear-gradient(118deg, #4a2c00 0%, #9a6a08 42%, #5e3b00 68%, #a8780f 100%)', true],
    ['Holo', 'linear-gradient(118deg, #4b1d8f, #12607f, #8f1d6b)', false],
  ] as const;
  return (
    <div className="flex w-full max-w-[240px] flex-col items-center gap-2.5">
      <div className="grid w-full grid-cols-3 gap-1.5">
        {paints.map(([name, ground, open]) => (
          <span
            key={name}
            className="rounded-lg px-1.5 py-2 text-center text-[10px] leading-none text-white"
            style={{ background: ground, opacity: open ? 1 : 0.45, fontFamily: PW_DISPLAY_FONT }}
          >
            {open ? name : `🔒 ${name}`}
          </span>
        ))}
      </div>
      <div className="flex gap-1.5 text-[10px] font-medium">
        <span className="rounded-full bg-accent-base px-2 py-1 text-on-accent">Night Owl</span>
        <span className="rounded-full bg-parchment-surface px-2 py-1 text-ink-strong shadow-card">Mastermind</span>
        <span className="rounded-full bg-parchment-raised px-2 py-1 text-ink-faint">🔒 Kingpin</span>
      </div>
    </div>
  );
}

const DEMO_CITY: District[] = (
  [
    ['guide-body', 'Body', 'Stamina', '#e2624a', 58],
    ['guide-mind', 'Mind', 'Big Brain', '#4a8fd0', 34],
  ] as const
).map(([areaId, areaName, stat, color, floors]) => {
  const buildings = buildingsFor(areaId, floors);
  return { areaId, areaName, stat, color, floors, buildings, rising: buildings[buildings.length - 1], lit: true };
});

/** The real scene in miniature, with a made-up city in it. */
/** One still frame of the coast road. */
function DriveArt() {
  const el = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = el.current;
    if (!c) return;
    const road = new Road(c, true);
    road.resize(c.clientWidth, c.clientHeight);
    road.set({ districts: DEMO_CITY, hour: 18.7, along: 0.7, plate: 'LV 12', signs: ['Two minutes counts'] });
    return () => road.destroy();
  }, []);
  return <canvas ref={el} aria-hidden="true" className="h-56 w-full max-w-[300px] rounded-[18px] shadow-lift" />;
}

function CityArt() {
  return (
    <div className="relative h-44 w-full max-w-[300px] overflow-hidden rounded-[18px] shadow-lift">
      <BayCanvas drift districts={DEMO_CITY} hour={19.4} />
    </div>
  );
}
