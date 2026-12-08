// Every area of life becomes a stat in Open World, named the way a game would
// name it: a Fitness area grows your Buffness, Reading grows your Big Brain.
// The name is read from the person's own area name, so it is theirs without a
// setup step. When nothing matches, or two areas would share a name, the stat
// simply is the area's own name, exactly as they wrote it.

import type { Area } from '@harmony/shared';

// Whole words only, so "Housework" stays out of Hustle and "Breathwork" is
// not read as eating. A trailing `\w*` lets a stem take its endings
// ("meditat" covers meditate and meditation) without matching mid-word.
function words(...alts: string[]): RegExp {
  return new RegExp(`\\b(?:${alts.join('|')})\\b`);
}

// Most specific first: "strength training" should read as Heft before the
// broader fitness words claim it as Buffness, and "self love" is a Glow Up
// before "love" can claim it for Rizz.
const STAT_WORDS: Array<[RegExp, string]> = [
  [words('lift\\w*', 'weights?', 'strength', 'muscles?', 'gains'), 'Heft'],
  [words('self[- ]?(?:love|care)'), 'Glow Up'],
  [words('gym', 'fit', 'fitness', 'work ?outs?', 'exercis\\w*', 'body', 'run\\w*', 'sports?', 'yoga', 'pilates', 'move', 'movement', 'training', 'cardio', 'walk\\w*', 'swim\\w*', 'cycl\\w*', 'bik\\w*', 'steps'), 'Buffness'],
  [words('sleep\\w*', 'rest', 'restful', 'resting', 'recover\\w*', 'bedtime', 'naps?'), 'Recharge'],
  [words('health\\w*', 'wellness', 'well-being', 'wellbeing', 'nutrition', 'diet', 'food', 'eat', 'eating', 'water', 'hydrat\\w*', 'vitamins?', 'meals?'), 'Vitality'],
  [words('mind\\w*', 'mental\\w*', 'calm', 'meditat\\w*', 'peace\\w*', 'zen', 'breath\\w*', 'journal\\w*', 'therapy', 'anxiety', 'stress'), 'Zen'],
  [words('spirit\\w*', 'soul', 'faith', 'pray\\w*', 'gratitude', 'worship', 'god'), 'Aura'],
  [words('learn\\w*', 'read', 'reading', 'study', 'studies', 'studying', 'books?', 'school', 'skills?', 'knowledge', 'brain', 'courses?', 'languages?', 'class', 'classes', 'uni', 'university', 'college', 'exams?'), 'Big Brain'],
  [words('money', 'financ\\w*', 'wealth', 'saving\\w*', 'invest\\w*', 'budget\\w*', 'bank\\w*', 'debt', 'bills'), 'Bag'],
  [words('work', 'career', 'jobs?', 'business', 'hustle', 'startup', 'focus', 'productiv\\w*', 'projects?', 'office', 'side'), 'Hustle'],
  [words('love', 'partner\\w*', 'relationships?', 'romance', 'dating', 'marriage', 'couple', 'wife', 'husband', 'girlfriend', 'boyfriend', 'us'), 'Rizz'],
  [words('friend\\w*', 'social\\w*', 'people', 'connect\\w*', 'community', 'network\\w*', 'squad'), 'Squad'],
  [words('family', 'families', 'kids?', 'child', 'children', 'parent\\w*', 'mum', 'mom', 'dad', 'siblings?', 'brothers?', 'sisters?'), 'Family Ties'],
  [words('home', 'house', 'household', 'housework', 'clean\\w*', 'chores?', 'tidy\\w*', 'kitchen', 'laundry', 'declutter\\w*', 'plants?', 'garden\\w*'), 'Home Base'],
  [words('creat\\w*', 'art', 'arts', 'artistic', 'music\\w*', 'writ\\w*', 'draw\\w*', 'paint\\w*', 'design\\w*', 'photo\\w*', 'craft\\w*', 'instruments?', 'guitar', 'piano', 'sing', 'singing', 'danc\\w*', 'code', 'coding'), 'Flair'],
  [words('self', 'care', 'beauty', 'skin\\w*', 'style', 'fashion', 'groom\\w*', 'hair', 'glow'), 'Glow Up'],
  [words('fun', 'play', 'playing', 'hobby', 'hobbies', 'games?', 'gaming', 'adventure\\w*', 'travel\\w*', 'explor\\w*', 'joy', 'outdoors?', 'nature'), 'Vibes'],
  [words('purpose', 'volunteer\\w*', 'giv\\w*', 'charity', 'service', 'impact', 'kind', 'kindness'), 'Karma'],
  [words('digital', 'screen\\w*', 'phone', 'detox', 'offline'), 'Willpower'],
];

/** The playful stat a name suggests, or null when nothing fits. */
export function suggestStatName(areaName: string): string | null {
  const n = areaName.toLowerCase();
  for (const [re, stat] of STAT_WORDS) if (re.test(n)) return stat;
  return null;
}

/** Stat names for a set of areas, in their order. The first area to claim a
 *  playful name keeps it; later ones fall back to their own name, so two stats
 *  never read the same on the player card. */
export function statNamesFor(areas: Area[]): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  for (const a of [...areas].sort((x, y) => x.order - y.order)) {
    const suggested = suggestStatName(a.name);
    const name = suggested && !taken.has(suggested) ? suggested : a.name.trim() || 'Stat';
    taken.add(name);
    out.set(a.id, name);
  }
  return out;
}
