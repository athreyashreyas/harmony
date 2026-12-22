import { useMemo, useState } from 'react';
import BayCanvas from './BayCanvas';
import { cityOf } from '../../lib/play/city';
import { useSceneHour } from '../../lib/play/scene/useSceneHour';
import type { Area } from '@harmony/shared';
import BottomSheet from '../BottomSheet/BottomSheet';
import { hexToRgba } from '../../lib/color';
import type { PlayState, StatLine } from '../../lib/play/engine';
import { TROPHIES, trophyInPlay } from '../../lib/play/trophies';
import { HEIST_TOTAL_XP } from '../../lib/play/heist';
import { XP } from '../../lib/play/rules';
import { STAT_NAME_MAX, cleanStatName, statOptions } from '../../lib/play/statNames';
import { PAINT_JOBS, wornPaint, wornTitle } from '../../lib/play/unlocks';
import { useLooks, usePlay } from '../../lib/play/usePlay';

// The player card, opened from the HUD. Four views of the same real life:
// who you are becoming (each stat beside the reason you gave for that area,
// and named however you like), your record, your trophies, and your style:
// the paint jobs your ranks unlocked and the titles your trophies earned. The
// progress here can only be read, never edited: it is all earned off screen.

type Tab = 'becoming' | 'record' | 'trophies' | 'style';

export default function PlayerSheet({
  open,
  onClose,
  userId,
  name,
  state,
  areas,
  onReplayTour,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  name: string;
  state: PlayState;
  areas: Area[];
  onReplayTour: () => void;
}) {
  const [tab, setTab] = useState<Tab>('becoming');
  const { paint: paintId, title: titleId } = useLooks(userId);
  const paint = wornPaint(paintId, state.level);
  const title = wornTitle(titleId, state);
  const hour = useSceneHour();
  const city = useMemo(() => cityOf(state), [state]);
  const earned = new Set(state.trophies);
  const catalogue = TROPHIES.filter((t) => trophyInPlay(t, state.trophyContext));
  const toNextRank = state.nextRank ? `${state.nextRank.name} at level ${state.nextRank.min}` : 'Top rank reached';

  return (
    <BottomSheet open={open} onClose={onClose} label="Player card">
      <div
        className={`relative -mx-1 overflow-hidden rounded-[18px] px-4 py-4 text-white shadow-lift ${paint.animated ? 'pw-paint-shimmer' : ''}`}
        style={{ background: paint.ground }}
      >
        <BayCanvas drift paused={!open} districts={city} hour={hour} painted={paint.id !== 'stock'} accent={paint.trim} />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[180px] bg-gradient-to-b from-black/45 to-transparent" />
        <div className="relative">
          <p className="pw-display text-xs tracking-[0.2em] opacity-85">Player card</p>
          <p className="pw-display mt-1 text-4xl leading-none">{name}</p>
          <p className="mt-1 text-sm font-semibold">
            Level {state.level} · {state.rank.name}
            {title && (
              <>
                {' · '}
                <span className="rounded-md bg-black/25 px-1.5 py-px">“{title}”</span>
              </>
            )}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="Total XP" value={state.xp.toLocaleString()} />
            <Stat label="Trophies" value={`${state.trophies.length}/${catalogue.length}`} />
            <Stat label="Next rank" value={state.nextRank ? `Lv ${state.nextRank.min}` : 'Max'} />
          </div>
          {/* Leaves the bay in view, on dark glass so it reads over any of it. */}
          <p className="mt-[76px] inline-block rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
            Next: {toNextRank}.
          </p>
        </div>
      </div>

      <div className="mt-4 flex w-full rounded-full bg-parchment-raised p-0.5" role="tablist">
        {(
          [
            ['becoming', 'Becoming'],
            ['record', 'Record'],
            ['trophies', 'Trophies'],
            ['style', 'Style'],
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

      {tab === 'becoming' && <Becoming state={state} areas={areas} />}

      {tab === 'record' && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 pb-4">
          <RecordTile label="Habits done" value={state.totals.jobs} />
          <RecordTile label="Days on the map" value={state.totals.daysActive} />
          <RecordTile label="Clean sweeps" value={state.totals.sweeps} />
          <RecordTile label="Heists pulled" value={state.totals.heists} sub={`${HEIST_TOTAL_XP} XP each`} />
          <RecordTile label="Bounties claimed" value={state.totals.bounties} />
          <RecordTile label="Loot found" value={state.totals.loot} sub={state.totals.lootXp ? `${state.totals.lootXp} XP inside` : undefined} />
          <RecordTile label="Best combo" value={state.totals.bestCombo ? `×${state.totals.bestCombo}` : '0'} />
          <RecordTile label="City events caught" value={state.totals.events} />
          <RecordTile label="Comebacks" value={state.totals.comebacks} sub="Returns after time away" />
          <RecordTile label="Rituals chained" value={state.totals.rituals} />
          <div className="col-span-2 rounded-card bg-parchment-raised px-3.5 py-3 text-xs leading-relaxed text-ink-muted">
            A habit pays {XP.base} XP. The day's bounty pays double, each job in a combo adds {XP.comboStep}, clearing the whole
            board adds {XP.sweep}, and a weekly heist pays {HEIST_TOTAL_XP} across its stages. Missed days cost nothing, ever.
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
                <span className="mt-0.5 text-[10px] leading-tight text-ink-faint">{got ? `Title: ${t.title}` : t.how}</span>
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

      {tab === 'style' && <Style state={state} userId={userId} />}

      <div className="flex justify-center pb-5">
        <button type="button" onClick={onReplayTour} className="text-xs font-medium text-accent-emphasis">
          Replay the tour
        </button>
      </div>
    </BottomSheet>
  );
}

function Becoming({ state, areas }: { state: PlayState; areas: Area[] }) {
  const whyById = useMemo(() => new Map(areas.map((a) => [a.id, a.whySentence])), [areas]);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="mt-4 space-y-2.5 pb-4">
      <p className="text-xs text-ink-faint">
        Each stat is an area of your life, grown only by what you actually do. Under it, the reason you gave. Tap a stat's
        name to call it whatever you like.
      </p>
      {state.stats.length === 0 && <p className="text-sm text-ink-faint">Add an area to start a stat.</p>}
      {state.stats.map((s) => {
        const why = whyById.get(s.areaId);
        const pct = Math.round((s.into / Math.max(1, s.need)) * 100);
        return (
          <div key={s.areaId} className="rounded-card bg-parchment-surface px-3.5 py-3 shadow-card">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <button
                  type="button"
                  onClick={() => setEditing(editing === s.areaId ? null : s.areaId)}
                  aria-expanded={editing === s.areaId}
                  aria-label={`Rename ${s.name}`}
                  className="flex max-w-full items-baseline gap-1.5 text-left"
                >
                  <span className="pw-display block truncate text-xl leading-none" style={{ color: s.color }}>
                    {s.name}
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ink-faint" aria-hidden="true">
                    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
                {s.name !== s.areaName && <span className="block truncate text-xs text-ink-faint">{s.areaName}</span>}
              </span>
              <span className="pw-display shrink-0 text-lg leading-none text-ink-strong">Lv {s.level}</span>
            </div>
            {editing === s.areaId && (
              <RenameStat
                stat={s}
                others={state.stats.filter((o) => o.areaId !== s.areaId).map((o) => o.name)}
                onDone={() => setEditing(null)}
              />
            )}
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
  );
}

/** Pick one of the suggested names, the area's own, or type a new one. The
 *  points and level stay exactly where they are: only the name changes. A
 *  name another stat already wears is not offered, since taking it would
 *  quietly rename that stat too. */
function RenameStat({ stat, others, onDone }: { stat: StatLine; others: string[]; onDone: () => void }) {
  const custom = usePlay((s) => s.statNames[stat.areaId]);
  const setStatName = usePlay((s) => s.setStatName);
  const [draft, setDraft] = useState(stat.name);
  const taken = new Set(others.map((n) => n.toLowerCase()));
  const options = [...new Set([...statOptions(stat.areaName), stat.areaName.trim()].filter(Boolean))].filter(
    (o) => o === stat.name || !taken.has(o.toLowerCase()),
  );
  const typed = cleanStatName(draft);
  const clash = typed !== '' && taken.has(typed.toLowerCase());

  function save(name: string) {
    setStatName(stat.areaId, name);
    onDone();
  }

  return (
    <div className="mt-2.5 rounded-xl bg-parchment-raised p-2.5">
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => save(o)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              o === stat.name ? 'bg-accent-base text-on-accent' : 'bg-parchment-surface text-ink-strong shadow-card'
            }`}
          >
            {o}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed && !clash) save(draft);
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={STAT_NAME_MAX}
          aria-label="Your own name for this stat"
          className="min-w-0 flex-1 rounded-lg bg-parchment-surface px-2.5 py-1.5 text-sm text-ink-strong outline-none ring-1 ring-parchment-edge focus:ring-accent-base"
        />
        <button
          type="submit"
          disabled={!typed || clash}
          className="shrink-0 rounded-full bg-accent-base px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-40"
        >
          Save
        </button>
      </form>
      {clash && <p className="mt-1.5 text-[11px] text-ink-muted">Another stat already goes by that name.</p>}
      {custom && (
        <button type="button" onClick={() => save('')} className="mt-2 text-[11px] font-medium text-accent-emphasis">
          Back to the suggested name
        </button>
      )}
    </div>
  );
}

/** Paint jobs from the ranks, titles from the trophies. Locked ones say how to
 *  get them, so the next one is always something to work towards. */
function Style({ state, userId }: { state: PlayState; userId: string }) {
  const { paint: paintId, title: titleId } = useLooks(userId);
  const setPaint = usePlay((s) => s.setPaint);
  const setTitle = usePlay((s) => s.setTitle);
  const worn = wornPaint(paintId, state.level);
  const earned = new Set<string>(state.trophies);
  const titles = TROPHIES.filter((t) => trophyInPlay(t, state.trophyContext));

  return (
    <div className="mt-4 pb-4">
      <p className="text-xs font-medium uppercase tracking-[0.1em] text-ink-faint">Paint jobs</p>
      <p className="mt-0.5 text-xs text-ink-faint">Every new rank unlocks one for your card.</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {PAINT_JOBS.map((p) => {
          const open = state.level >= p.minLevel;
          const on = worn.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              disabled={!open}
              onClick={() => setPaint(userId, p.id)}
              aria-pressed={on}
              className={`relative overflow-hidden rounded-xl px-3 py-2.5 text-left text-white ${on ? 'ring-2 ring-accent-base ring-offset-2 ring-offset-parchment-surface' : ''} ${
                p.animated && open ? 'pw-paint-shimmer' : ''
              }`}
              style={{ background: p.ground, opacity: open ? 1 : 0.45 }}
            >
              <span className="pw-display block text-base leading-none">{p.name}</span>
              <span className="mt-1 block text-[10px] font-semibold opacity-85">
                {on ? 'Wearing' : open ? 'Tap to wear' : `🔒 Level ${p.minLevel}`}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-5 text-xs font-medium uppercase tracking-[0.1em] text-ink-faint">Titles</p>
      <p className="mt-0.5 text-xs text-ink-faint">Every trophy earns one to wear under your name.</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setTitle(userId, null)}
          aria-pressed={!titleId || !earned.has(titleId)}
          className={`rounded-full px-3 py-1.5 text-xs font-medium ${
            !titleId || !earned.has(titleId) ? 'bg-accent-base text-on-accent' : 'bg-parchment-raised text-ink-muted'
          }`}
        >
          None
        </button>
        {titles.map((t) => {
          const got = earned.has(t.id);
          const on = titleId === t.id && got;
          return (
            <button
              key={t.id}
              type="button"
              disabled={!got}
              onClick={() => setTitle(userId, t.id)}
              aria-pressed={on}
              title={got ? `From ${t.name}` : t.how}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                on
                  ? 'bg-accent-base text-on-accent'
                  : got
                    ? 'bg-parchment-surface text-ink-strong shadow-card'
                    : 'bg-parchment-raised/60 text-ink-faint'
              }`}
            >
              {got ? t.title : `🔒 ${t.title}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/35 px-1 py-2 backdrop-blur-sm">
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
