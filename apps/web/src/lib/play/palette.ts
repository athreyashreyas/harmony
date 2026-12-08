// Open World's fixed colours, for the places a CSS variable cannot reach:
// canvas particles, SVG fills, and art that depicts the game while a calm theme
// is showing. Anything that should follow the theme uses the --play-* tokens in
// tokens.css instead. (Tailwind classes need their colour written out, so the
// few bg-[#ffc46b] classes in markup are this same gold.)

/** The bounty gold, and the dark ink that sits on it. */
export const PW_GOLD = '#FFC46B';
export const PW_GOLD_INK = '#3A2400';

/** The XP pink, as a fallback where --play-xp is not set. */
export const PW_XP = '#E8236F';

/** The sunset over black the Open World card and its art are set on (the same
 *  as --play-hud-ground in tokens.css). */
export const PW_SUNSET = 'linear-gradient(180deg, #1a0626 0%, #4a0d4f 20%, #a3136a 42%, #ff3d7f 62%, #ff7a45 80%, #ffb35c 100%)';

/** The poster type, with fallbacks for before Anton arrives (see font.ts). */
export const PW_DISPLAY_FONT = "'Anton', 'Impact', 'Arial Narrow Bold', system-ui, sans-serif";

/** Particle sprays. */
export const GOLD_SPRAY = ['#ffc46b', '#ffa56b', '#ffe6d1', '#ff8a3d'] as const;
export const SUNSET_SPRAY = ['#ff8a3d', '#ff2e7e', '#c13bd6', '#ffc46b', '#ffa56b', '#ffffff'] as const;
