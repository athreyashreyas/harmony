import { useMemo, useState } from 'react';
import type { Area } from '@harmony/shared';
import BottomSheet from '../BottomSheet/BottomSheet';
import { hexToRgba } from '../../lib/color';
import type { PlayState } from '../../lib/play/engine';
import { TROPHIES, trophyInPlay } from '../../lib/play/trophies';
import { XP } from '../../lib/play/rules';

// The player card, opened from the HUD. Three views of the same real life:
// who you are becoming (each stat beside the reason you gave for that area),
// your record, and your trophies. Nothing here can be changed, only read: it is
// all earned off screen.

type Tab = 'becoming' | 'record' | 'trophies';

export default function PlayerSheet({
  open,
  onClose,
  name,
  state,
  areas,
  onReplayTour,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  state: PlayState;
  areas: Area[];
  onReplayTour: () => void;
}) {
  const [tab, setTab] = useState<Tab>('becoming');
  const whyById = useMemo(() => new Map(areas.map((a) => [a.id, a.whySentence])), [areas]);
  const earned = new Set(state.trophies);
  const catalogue = TROPHIES.filter((t) => trophyInPlay(t, state.trophyContext));
  const toNextRank = state.nextRank ? `${state.nextRank.name} at level ${state.nextRank.min}` : 'Top rank reached';

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div
        className="relative -mx-1 overflow-hidden rounded-[18px] px-4 py-4 text-white shadow-lift"
        style={{ background: 'var(--play-hud-ground)' }}
      >
        <p className="pw-display text-xs tracking-[0.2em] opacity-85">Player card</p>
        <p className="pw-display mt-1 text-4xl leading-none">{name}</p>
        <p className="mt-1 text-sm font-semibold">
          Level {state.level} · {state.rank.name}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Total XP" value={state.xp.toLocaleString()} />
          <Stat label="Trophies" value={`${state.trophies.length}/${catalogue.length}`} />
          <Stat label="Next rank" value={state.nextRank ? `Lv ${state.nextRank.min}` : 'Max'} />
        </div>
        <p className="mt-2 text-[11px] opacity-80">Next: {toNextRank}.</p>
      </div>

      <div className="mt-4 flex w-full rounded-full bg-parchment-raised p-0.5" role="tablist">
        {(
          [
            ['becoming', 'Becoming'],
            ['record', 'Record'],
            ['trophies', 'Trophies'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={[
              'flex-1 rounded-full py-1.5 text-sm font-medium transition-colors',
              tab === id ? 'bg-parchment-surface text-ink-strong shadow-card' : 'text-ink-muted',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'becoming' && (
        <div className="mt-4 space-y-2.5 pb-4">
          <p className="text-xs text-ink-faint">
            Each stat is an area of your life, grown only by what you actually do. Under it, the reason you gave.
          </p>
          {state.stats.length === 0 && <p className="text-sm text-ink-faint">Add an area to start a stat.</p>}
          {state.stats.map((s) => {
            const why = whyById.get(s.areaId);
            const pct = Math.round((s.into / Math.max(1, s.need)) * 100);
            return (
              <div key={s.areaId} className="rounded-card bg-parchment-surface px-3.5 py-3 shadow-card">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="pw-display block truncate text-xl leading-none" style={{ color: s.color }}>
                      {s.name}
                    </span>
                    {s.name !== s.areaName && <span className="block truncate text-xs text-ink-faint">{s.areaName}</span>}
                  </span>
                  <span className="pw-display shrink-0 text-lg leading-none text-ink-strong">Lv {s.level}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ backgroundColor: hexToRgba(s.color, 0.16) }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.color }} />
                </div>
                <p className="mt-1 text-[11px] tabular-nums text-ink-faint">
                  {s.into} / {s.need} to level {s.level + 1}
                </p>
                {why && <p className="mt-1.5 line-clamp-2 font-serif text-sm italic text-ink-muted">&ldquo;{why}&rdquo;</p>}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'record' && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 pb-4">
          <RecordTile label="Habits done" value={state.totals.jobs} />
          <RecordTile label="Days on the map" value={state.totals.daysActive} />
          <RecordTile label="Clean sweeps" value={state.totals.sweeps} />
          <RecordTile label="Bounties claimed" value={state.totals.bounties} />
          <RecordTile label="Loot found" value={state.totals.loot} sub={state.totals.lootXp ? `${state.totals.lootXp} XP inside` : undefined} />
          <RecordTile label="Best combo" value={state.totals.bestCombo ? `×${state.totals.bestCombo}` : '0'} />
          <RecordTile label="Comebacks" value={state.totals.comebacks} sub="Returns after time away" />
          <RecordTile label="Rituals chained" value={state.totals.rituals} />
          <div className="col-span-2 rounded-card bg-parchment-raised px-3.5 py-3 text-xs leading-relaxed text-ink-muted">
            A habit pays {XP.base} XP. The day's bounty pays double, a combo adds up to {XP.comboCap}, and clearing the whole
            board adds {XP.sweep}. Missed days cost nothing, ever.
          </div>
        </div>
      )}

      {tab === 'trophies' && (
        <div className="mt-4 grid grid-cols-3 gap-2 pb-4">
          {catalogue.map((t) => {
            const got = earned.has(t.id);
            const { current, goal } = t.progress(state.trophyContext);
            return (
              <div
                key={t.id}
                className={`flex flex-col items-center rounded-card px-2 py-3 text-center ${
                  got ? 'bg-parchment-surface shadow-card' : 'bg-parchment-raised/60'
                }`}
                title={t.how}
              >
                <span className={`text-3xl ${got ? '' : 'opacity-30 grayscale'}`} aria-hidden="true">
                  {t.icon}
                </span>
                <span className={`mt-1 text-xs font-medium leading-tight ${got ? 'text-ink-strong' : 'text-ink-faint'}`}>
                  {t.name}
                </span>
                <span className="mt-0.5 text-[10px] leading-tight text-ink-faint">{got ? 'Earned' : t.how}</span>
                {!got && goal > 1 && (
                  <span className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-parchment-edge">
                    <span
                      className="block h-full rounded-full bg-accent-base"
                      style={{ width: `${Math.round((current / goal) * 100)}%` }}
                    />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex justify-center pb-5">
        <button type="button" onClick={onReplayTour} className="text-xs font-medium text-accent-emphasis">
          Replay the tour
        </button>
      </div>
    </BottomSheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/15 px-1 py-2">
      <p className="pw-display text-xl leading-none">{value}</p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide opacity-85">{label}</p>
    </div>
  );
}

function RecordTile({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-card bg-parchment-surface px-3.5 py-3 shadow-card">
      <p className="pw-display text-3xl leading-none text-ink-strong">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{label}</p>
      {sub && <p className="text-[10px] text-ink-faint">{sub}</p>}
    </div>
  );
}
