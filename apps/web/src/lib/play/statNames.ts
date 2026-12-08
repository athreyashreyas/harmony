// Every area of life becomes a stat in Open World, named the way a game would
// name it: a Fitness area grows your Buffness, Reading grows your Big Brain.
// The name is read from the person's own area name, so it is theirs without a
// setup step. When nothing matches, or two areas would share a name, the stat
// simply is the area's own name, exactly as they wrote it.

import type { Area } from '@harmony/shared';

// Most specific first: "strength training" should read as Heft before the
// broader fitness words claim it as Buffness.
const STAT_WORDS: Array<[RegExp, string]> = [
  [/\b(lift|lifting|weights?|strength|muscle|gains)\b/, 'Heft'],
  [/(gym|fit|workout|exercis|body|run|sport|yoga|pilates|move|movement|training|cardio|walk|swim|cycl|steps)/, 'Buffness'],
  [/(sleep|rest|recover|bedtime|nap)/, 'Recharge'],
  [/(health|wellness|well-being|wellbeing|nutrition|diet|food|eat|water|hydrat|vitamin|meal)/, 'Vitality'],
  [/(mind|mental|calm|meditat|peace|zen|breath|journal|therapy|anxiety|stress)/, 'Zen'],
  [/(spirit|soul|faith|pray|gratitude|worship|god)/, 'Aura'],
  [/(learn|read|study|book|school|skill|knowledge|brain|course|languag|class|uni|college|exam)/, 'Big Brain'],
  [/(money|financ|wealth|saving|invest|budget|bank|debt|bills)/, 'Bag'],
  [/(work|career|job|business|hustle|startup|focus|productiv|project|office|side)/, 'Hustle'],
  [/(love|partner|relationship|romance|dating|marriage|couple|wife|husband|girlfriend|boyfriend|us\b)/, 'Rizz'],
  [/(friend|social|people|connect|community|network|squad)/, 'Squad'],
  [/(family|kids|children|parent|mum|mom|dad|sibling|brother|sister)/, 'Family Ties'],
  [/(home|house|clean|chore|tidy|kitchen|laundry|declutter|plant|garden)/, 'Home Base'],
  [/(creat|art|music|writ|draw|paint|design|photo|craft|instrument|guitar|piano|sing|danc|code|coding)/, 'Flair'],
  [/(self|care|beauty|skin|style|fashion|groom|hair|glow)/, 'Glow Up'],
  [/(fun|play|hobby|hobbies|game|adventure|travel|explore|joy|outdoors|nature)/, 'Vibes'],
  [/(purpose|volunteer|giv|charity|service|impact|kind)/, 'Karma'],
  [/(digital|screen|phone|detox|offline)/, 'Willpower'],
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
