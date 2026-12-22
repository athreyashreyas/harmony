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
  | 'heist-4'
  | 'cold-case'
  | 'bounty-30'
  | 'chain-8'
  | 'sweeps-30'
  | 'loot-50'
  | 'heist-12'
  | 'events-10'
  | 'full-map-7'
  | 'rituals-10'
  | 'laying-low-30'
  | 'well-rounded-5'
  | 'level-25'
  | 'thousand'
  | 'early-50'
  | 'late-50';

/** Everything the trophies are judged on, gathered by the engine in one pass. */
export interface TrophyContext {
  jobs: number;
  sweeps: number;
  bestCombo: number;
  bounties: number;
  /** Bounties claimed on a job left a week or more. */
  coldCases: number;
  /** Jobs that caught a city event. */
  events: number;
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
  /** Tend habits and mapped areas someone has now. */
  dailyJobs?: number;
  mapAreas?: number;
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

/** Every stat to `level`, counted stat by stat. Needs two or more to balance. */
const rounded = (level: number) => (c: TrophyContext) => ({
  current: c.statLevels.length < 2 ? 0 : c.statLevels.filter((l) => l >= level).length,
  goal: Math.max(2, c.statLevels.length),
});

export const TROPHIES: Trophy[] = [
  { id: 'first-job', name: 'First Job', title: 'Rookie', how: 'Tend your very first habit.', icon: '🏁', progress: count((c) => c.jobs, 1) },
  { id: 'clean-sweep', name: 'Clean Sweep', title: 'Neat Freak', how: 'Clear every job on the board in one day.', icon: '🧹', progress: count((c) => c.sweeps, 1) },
  { id: 'chain-3', name: 'Chain Reaction', title: 'Chain Starter', how: 'Tend three jobs back to back for a combo.', icon: '💥', progress: count((c) => c.bestCombo, 3) },
  { id: 'bounty-1', name: 'Bounty Hunter', title: 'Bounty Hunter', how: "Claim a day's bounty.", icon: '🎯', progress: count((c) => c.bounties, 1) },
  { id: 'loot-1', name: 'Lucky Find', title: 'Lucky', how: 'Find your first loot drop.', icon: '🎁', progress: count((c) => c.loot, 1) },
  { id: 'comeback', name: 'Comeback Kid', title: 'Comeback Kid', how: 'Come back after a few days away. It pays.', icon: '🔁', progress: count((c) => c.comebacks, 1) },
  { id: 'full-crew', name: 'Full Crew', title: 'Ritualist', how: 'Finish every step of a ritual in one day.', icon: '🤝', progress: count((c) => c.rituals, 1) },
  { id: 'cold-case', name: 'Cold Case', title: 'Detective', how: 'Claim a bounty on a job you had left for a week or more.', icon: '🕵️', progress: count((c) => c.coldCases, 1) },
  { id: 'heist-1', name: 'Mastermind', title: 'Mastermind', how: 'Pull off a weekly heist, every stage.', icon: '🕶️', progress: count((c) => c.heists, 1) },
  { id: 'events-10', name: 'Out and About', title: 'Regular', how: 'Catch ten city events: rush hour, the night shift, Payday.', icon: '🏙️', progress: count((c) => c.events, 10) },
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
  { id: 'well-rounded', name: 'Well Rounded', title: 'All-Rounder', how: 'Get every stat to level 3 (two or more areas).', icon: '⚖️', progress: rounded(3) },
  { id: 'rituals-10', name: 'Creature of Habit', title: 'Creature of Habit', how: 'Finish a whole ritual on ten days.', icon: '🕯️', progress: count((c) => c.rituals, 10) },
  { id: 'double-digits', name: 'Double Digits', title: 'Veteran', how: 'Reach level 10.', icon: '🔟', progress: count((c) => c.level, 10) },
  { id: 'chain-8', name: 'Chain Lightning', title: 'Live Wire', how: 'Land an eight job combo.', icon: '🌩️', progress: count((c) => c.bestCombo, 8) },
  { id: 'full-map-7', name: 'Cartographer', title: 'Cartographer', how: 'Tend every area in one day, on seven days.', icon: '🧭', progress: count((c) => c.fullMapDays, 7) },
  { id: 'century', name: 'Century', title: 'Centurion', how: 'Tend 100 habits.', icon: '💯', progress: count((c) => c.jobs, 100) },
  { id: 'bounty-30', name: 'Most Wanted', title: 'Most Wanted', how: 'Claim thirty bounties.', icon: '📜', progress: count((c) => c.bounties, 30) },
  { id: 'sweeps-30', name: 'Spotless', title: 'Spotless', how: 'Clear the whole board on thirty days.', icon: '🫧', progress: count((c) => c.sweeps, 30) },
  { id: 'early-50', name: 'Sunrise Club', title: 'Dawn Patrol', how: 'Tend fifty habits before 8 in the morning.', icon: '☀️', progress: count((c) => c.early, 50) },
  { id: 'late-50', name: 'After Hours', title: 'Moonlighter', how: 'Tend fifty habits after 10 at night.', icon: '🌙', progress: count((c) => c.late, 50) },
  {
    id: 'laying-low-30',
    name: 'Ghost',
    title: 'Ghost',
    how: 'Go thirty days without a tug.',
    icon: '👻',
    progress: count((c) => c.longestLowStretch ?? 0, 30),
  },
  { id: 'loot-50', name: 'Treasure Hunter', title: 'Treasure Hunter', how: 'Find fifty loot drops.', icon: '💎', progress: count((c) => c.loot, 50) },
  { id: 'heist-12', name: 'Untouchable', title: 'Untouchable', how: 'Pull off twelve weekly heists.', icon: '🎩', progress: count((c) => c.heists, 12) },
  { id: 'well-rounded-5', name: 'Renaissance', title: 'Polymath', how: 'Get every stat to level 5 (two or more areas).', icon: '🎨', progress: rounded(5) },
  { id: 'level-25', name: 'Big Time', title: 'Big Timer', how: 'Reach level 25.', icon: '🌟', progress: count((c) => c.level, 25) },
  { id: 'five-hundred', name: 'Five Hundred Club', title: 'Unstoppable', how: 'Tend 500 habits.', icon: '🏆', progress: count((c) => c.jobs, 500) },
  { id: 'thousand', name: 'Four Figures', title: 'Legendary', how: 'Tend 1,000 habits.', icon: '👑', progress: count((c) => c.jobs, 1000) },
];

/** Whether a trophy can be won with this setup at all, or already has been. A
 *  combo needs that many habits, and Full Map three areas. After Hours is only
 *  kept for those who have it: fifty late nights are nothing to aim for. Laying Low and Ghost
 *  need tugs to lay low from; Well Rounded and Renaissance need at least two
 *  stats to balance. */
export function trophyInPlay(t: Trophy, c: TrophyContext): boolean {
  const { current, goal } = t.progress(c);
  if (current >= goal) return true;
  if (t.id === 'late-50') return false;
  if (t.id === 'chain-3' || t.id === 'chain-5' || t.id === 'chain-8') return (c.dailyJobs ?? Infinity) >= goal;
  if (t.id === 'full-map' || t.id === 'full-map-7') return (c.mapAreas ?? Infinity) >= 3;
  if (t.id === 'laying-low' || t.id === 'laying-low-30') return c.longestLowStretch != null;
  if (t.id === 'well-rounded' || t.id === 'well-rounded-5') return c.statLevels.length >= 2;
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
