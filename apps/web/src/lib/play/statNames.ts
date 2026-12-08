// Every area of life becomes a stat in Open World, named the way a game would
// name it: a reading area grows your Big Brain, a running one your Stamina. The
// name is read from the person's own area name, so it is theirs without a setup
// step, and each kind of area has a few names to choose from on the player
// card. When nothing matches, the stat simply is the area's own name, exactly
// as they wrote it.

import type { Area } from '@harmony/shared';

// Whole words only, so "Housework" stays out of Hustle and "Breathwork" is
// not read as eating. A trailing `\w*` lets a stem take its endings
// ("meditat" covers meditate and meditation) without matching mid-word.
function words(...alts: string[]): RegExp {
  return new RegExp(`\\b(?:${alts.join('|')})\\b`);
}

interface StatKind {
  re: RegExp;
  /** The default first, then the alternatives offered on the player card. */
  names: readonly string[];
}

// Most specific first: "strength training" should read as Heft before the
// broader fitness words claim it, a run as Stamina before the gym words do,
// and "self love" as a Glow Up before "love" can claim it for Rizz.
const STAT_KINDS: StatKind[] = [
  { re: words('lift\\w*', 'weights?', 'strength', 'muscles?', 'gains', 'powerlift\\w*', 'bodybuild\\w*'), names: ['Heft', 'Power', 'Iron'] },
  { re: words('self[- ]?(?:love|care)'), names: ['Glow Up', 'Drip', 'Shine'] },
  { re: words('run\\w*', 'jog\\w*', 'cardio', 'walk\\w*', 'swim\\w*', 'cycl\\w*', 'bik\\w*', 'steps', 'marathon', 'hik\\w*', 'endurance'), names: ['Stamina', 'Endurance', 'Lungs'] },
  { re: words('yoga', 'pilates', 'stretch\\w*', 'mobility', 'flexib\\w*'), names: ['Bendiness', 'Flow', 'Balance'] },
  { re: words('sports?', 'football', 'soccer', 'tennis', 'basketball', 'climb\\w*', 'martial', 'boxing', 'padel', 'cricket', 'badminton'), names: ['Agility', 'Reflexes', 'Game Sense'] },
  { re: words('gym', 'fit', 'fitness', 'work ?outs?', 'exercis\\w*', 'body', 'move', 'movement', 'training', 'physical'), names: ['Buffness', 'Physique', 'Brawn'] },
  { re: words('sleep\\w*', 'rest', 'restful', 'resting', 'recover\\w*', 'bedtime', 'naps?'), names: ['Recharge', 'Battery', 'Energy'] },
  { re: words('health\\w*', 'wellness', 'well-being', 'wellbeing', 'nutrition', 'diet', 'food', 'eat', 'eating', 'water', 'hydrat\\w*', 'vitamins?', 'meals?'), names: ['Vitality', 'Constitution', 'Fuel'] },
  { re: words('mind\\w*', 'mental\\w*', 'calm', 'meditat\\w*', 'peace\\w*', 'zen', 'breath\\w*', 'journal\\w*', 'therapy', 'anxiety', 'stress'), names: ['Zen', 'Chill', 'Composure'] },
  { re: words('spirit\\w*', 'soul', 'faith', 'pray\\w*', 'gratitude', 'worship', 'god'), names: ['Aura', 'Spirit', 'Soul'] },
  { re: words('learn\\w*', 'read', 'reading', 'study', 'studies', 'studying', 'books?', 'school', 'skills?', 'knowledge', 'brain', 'courses?', 'languages?', 'class', 'classes', 'uni', 'university', 'college', 'exams?'), names: ['Big Brain', 'Smarts', 'Wisdom'] },
  { re: words('money', 'financ\\w*', 'wealth', 'saving\\w*', 'invest\\w*', 'budget\\w*', 'bank\\w*', 'debt', 'bills'), names: ['Bag', 'Net Worth', 'Cash Flow'] },
  { re: words('work', 'career', 'jobs?', 'business', 'hustle', 'startup', 'focus', 'productiv\\w*', 'projects?', 'office', 'side'), names: ['Hustle', 'Grind', 'Drive'] },
  { re: words('love', 'partner\\w*', 'relationships?', 'romance', 'dating', 'marriage', 'couple', 'wife', 'husband', 'girlfriend', 'boyfriend', 'us'), names: ['Rizz', 'Charm', 'Heart'] },
  { re: words('friend\\w*', 'social\\w*', 'people', 'connect\\w*', 'community', 'network\\w*', 'squad'), names: ['Squad', 'Charisma', 'Rep'] },
  { re: words('family', 'families', 'kids?', 'child', 'children', 'parent\\w*', 'mum', 'mom', 'dad', 'siblings?', 'brothers?', 'sisters?'), names: ['Family Ties', 'Home Crew', 'Kin'] },
  { re: words('home', 'house', 'household', 'housework', 'clean\\w*', 'chores?', 'tidy\\w*', 'kitchen', 'laundry', 'declutter\\w*', 'plants?', 'garden\\w*'), names: ['Home Base', 'Safehouse', 'Nest'] },
  { re: words('creat\\w*', 'art', 'arts', 'artistic', 'music\\w*', 'writ\\w*', 'draw\\w*', 'paint\\w*', 'design\\w*', 'photo\\w*', 'craft\\w*', 'instruments?', 'guitar', 'piano', 'sing', 'singing', 'danc\\w*', 'code', 'coding'), names: ['Flair', 'Craft', 'Swagger'] },
  { re: words('self', 'care', 'beauty', 'skin\\w*', 'style', 'fashion', 'groom\\w*', 'hair', 'glow'), names: ['Glow Up', 'Drip', 'Shine'] },
  { re: words('fun', 'play', 'playing', 'hobby', 'hobbies', 'games?', 'gaming', 'adventure\\w*', 'travel\\w*', 'explor\\w*', 'joy', 'outdoors?', 'nature'), names: ['Vibes', 'Joy', 'Thrill'] },
  { re: words('purpose', 'volunteer\\w*', 'giv\\w*', 'charity', 'service', 'impact', 'kind', 'kindness'), names: ['Karma', 'Legacy', 'Respect'] },
  { re: words('digital', 'screen\\w*', 'phone', 'detox', 'offline'), names: ['Willpower', 'Discipline', 'Focus'] },
];

/** Offered on the player card for an area no kind matched. */
const ANY_STAT = ['Skill', 'Mastery', 'Power'] as const;

/** The longest custom stat name the player card accepts. */
export const STAT_NAME_MAX = 18;

function kindOf(areaName: string): StatKind | null {
  const n = areaName.toLowerCase();
  return STAT_KINDS.find((k) => k.re.test(n)) ?? null;
}

/** The playful stat a name suggests, or null when nothing fits. */
export function suggestStatName(areaName: string): string | null {
  return kindOf(areaName)?.names[0] ?? null;
}

/** Every name the player card offers for an area: the kind's names when one
 *  fits (the default first), otherwise a few general ones. */
export function statOptions(areaName: string): string[] {
  return [...(kindOf(areaName)?.names ?? ANY_STAT)];
}

/** A custom name as it will be stored: inner runs of space folded, trimmed,
 *  capped in length. Empty means "no custom name". */
export function cleanStatName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, STAT_NAME_MAX).trim();
}

/** Stat names for a set of areas, in their order. A name the person chose
 *  always wins. Otherwise the first area of a kind gets its default name, a
 *  second area of the same kind its next one (two fitness areas read as two
 *  different stats), and when those run out the area keeps its own name, so
 *  two stats never read the same on the player card. */
export function statNamesFor(areas: Area[], custom: Record<string, string> = {}): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  const ordered = [...areas].sort((x, y) => x.order - y.order);
  for (const a of ordered) {
    const mine = cleanStatName(custom[a.id] ?? '');
    if (mine) {
      out.set(a.id, mine);
      taken.add(mine.toLowerCase());
    }
  }
  for (const a of ordered) {
    if (out.has(a.id)) continue;
    const pick = kindOf(a.name)?.names.find((n) => !taken.has(n.toLowerCase()));
    const name = pick ?? (a.name.trim() || 'Stat');
    taken.add(name.toLowerCase());
    out.set(a.id, name);
  }
  return out;
}
