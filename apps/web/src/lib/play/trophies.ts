// Trophies: small, permanent marks for the ways someone shows up. Every one is
// read from the log history (see engine.ts), so they are the same on every
// device and can never be lost. Each says plainly how it is earned, because a
// trophy you cannot work towards is just a surprise.

export type TrophyId =
  | 'first-job'
  | 'clean-sweep'
  | 'seven-sweeps'
  | 'chain-3'
  | 'chain-5'
  | 'bounty-1'
  | 'bounty-10'
  | 'loot-1'
  | 'loot-10'
  | 'early-bird'
  | 'night-owl'
  | 'comeback'
  | 'well-rounded'
  | 'century'
  | 'five-hundred'
  | 'laying-low'
  | 'full-crew'
  | 'full-map'
  | 'double-digits'
  | 'heist-1'
  | 'heist-4';

/** Everything the trophies are judged on, gathered by the engine in one pass. */
export interface TrophyContext {
  jobs: number;
  sweeps: number;
  bestCombo: number;
  bounties: number;
  loot: number;
  early: number;
  late: number;
  comebacks: number;
  rituals: number;
  fullMapDays: number;
  heists: number;
  level: number;
  /** Stat levels, one per active area. */
  statLevels: number[];
  /** Longest run of days without a tug, or null when there are no tugs at all. */
  longestLowStretch: number | null;
}

export interface Trophy {
  id: TrophyId;
  name: string;
  /** How to earn it, in one line. */
  how: string;
  icon: string;
  /** The title it lets someone wear on their player card. */
  title: string;
  /** Where someone stands against the goal, for the locked card's progress. */
  progress: (c: TrophyContext) => { current: number; goal: number };
}

const count = (pick: (c: TrophyContext) => number, goal: number) => (c: TrophyContext) => ({
  current: Math.min(goal, pick(c)),
  goal,
});

export const TROPHIES: Trophy[] = [
  { id: 'first-job', name: 'First Job', title: 'Rookie', how: 'Tend your very first habit.', icon: '🏁', progress: count((c) => c.jobs, 1) },
  { id: 'clean-sweep', name: 'Clean Sweep', title: 'Neat Freak', how: 'Clear every job on the board in one day.', icon: '🧹', progress: count((c) => c.sweeps, 1) },
  { id: 'chain-3', name: 'Chain Reaction', title: 'Chain Starter', how: 'Tend three jobs back to back for a combo.', icon: '💥', progress: count((c) => c.bestCombo, 3) },
  { id: 'bounty-1', name: 'Bounty Hunter', title: 'Bounty Hunter', how: "Claim a day's bounty.", icon: '🎯', progress: count((c) => c.bounties, 1) },
  { id: 'loot-1', name: 'Lucky Find', title: 'Lucky', how: 'Find your first loot drop.', icon: '🎁', progress: count((c) => c.loot, 1) },
  { id: 'comeback', name: 'Comeback Kid', title: 'Comeback Kid', how: 'Come back after a few days away. It pays.', icon: '🔁', progress: count((c) => c.comebacks, 1) },
  { id: 'full-crew', name: 'Full Crew', title: 'Ritualist', how: 'Finish every step of a ritual in one day.', icon: '🤝', progress: count((c) => c.rituals, 1) },
  { id: 'heist-1', name: 'Mastermind', title: 'Mastermind', how: 'Pull off a weekly heist, every stage.', icon: '🕶️', progress: count((c) => c.heists, 1) },
  { id: 'early-bird', name: 'Early Bird', title: 'Early Riser', how: 'Tend ten habits before 8 in the morning.', icon: '🌅', progress: count((c) => c.early, 10) },
  { id: 'night-owl', name: 'Night Owl', title: 'Night Owl', how: 'Tend ten habits after 10 at night.', icon: '🦉', progress: count((c) => c.late, 10) },
  { id: 'chain-5', name: 'Combo Fiend', title: 'Combo Fiend', how: 'Land a five job combo.', icon: '⚡', progress: count((c) => c.bestCombo, 5) },
  { id: 'seven-sweeps', name: 'Seven Sweeps', title: 'Clean Machine', how: 'Clear the whole board on seven days.', icon: '✨', progress: count((c) => c.sweeps, 7) },
  { id: 'bounty-10', name: 'Sharpshooter', title: 'Sharpshooter', how: 'Claim ten bounties.', icon: '🏹', progress: count((c) => c.bounties, 10) },
  { id: 'loot-10', name: 'Loot Goblin', title: 'Loot Goblin', how: 'Find ten loot drops.', icon: '💰', progress: count((c) => c.loot, 10) },
  { id: 'heist-4', name: 'Crew Legend', title: 'Kingpin', how: 'Pull off four weekly heists.', icon: '💼', progress: count((c) => c.heists, 4) },
  { id: 'full-map', name: 'Full Map', title: 'Explorer', how: 'Tend every area in a single day (three or more areas).', icon: '🗺️', progress: count((c) => c.fullMapDays, 1) },
  {
    id: 'laying-low',
    name: 'Laying Low',
    title: 'Low Profile',
    how: 'Go seven days without a tug.',
    icon: '😎',
    progress: count((c) => c.longestLowStretch ?? 0, 7),
  },
  {
    id: 'well-rounded',
    name: 'Well Rounded',
    title: 'All-Rounder',
    how: 'Get every stat to level 3 (two or more areas).',
    icon: '⚖️',
    progress: (c) => ({
      current: c.statLevels.length < 2 ? 0 : c.statLevels.filter((l) => l >= 3).length,
      goal: Math.max(2, c.statLevels.length),
    }),
  },
  { id: 'double-digits', name: 'Double Digits', title: 'Veteran', how: 'Reach level 10.', icon: '🔟', progress: count((c) => c.level, 10) },
  { id: 'century', name: 'Century', title: 'Centurion', how: 'Tend 100 habits.', icon: '💯', progress: count((c) => c.jobs, 100) },
  { id: 'five-hundred', name: 'Five Hundred Club', title: 'Unstoppable', how: 'Tend 500 habits.', icon: '🏆', progress: count((c) => c.jobs, 500) },
];

/** Whether a trophy can be won with this setup at all. Laying Low needs tugs to
 *  lay low from; Well Rounded needs at least two stats to balance. */
export function trophyInPlay(t: Trophy, c: TrophyContext): boolean {
  if (t.id === 'laying-low') return c.longestLowStretch != null;
  if (t.id === 'well-rounded') return c.statLevels.length >= 2;
  return true;
}

const BY_ID = new Map(TROPHIES.map((t) => [t.id, t]));

export function trophyById(id: TrophyId): Trophy | undefined {
  return BY_ID.get(id);
}

/** Every trophy the context has earned, in catalogue order. Laying Low only
 *  exists for someone with tugs, and Well Rounded needs at least two stats, so
 *  neither is handed out for an empty setup. */
export function earnedTrophies(c: TrophyContext): TrophyId[] {
  return TROPHIES.filter((t) => {
    if (!trophyInPlay(t, c)) return false;
    const { current, goal } = t.progress(c);
    return current >= goal;
  }).map((t) => t.id);
}
