// Open World's fixed colours, for the places a CSS variable cannot reach:
// canvas particles, SVG fills, and art that depicts the game while a calm theme
// is showing. Anything that should follow the theme uses the --play-* tokens in
// tokens.css instead. (Tailwind classes need their colour written out, so the
// few bg-[#ffd23f] classes in markup are this same gold.)

/** The bounty gold, and the dark ink that sits on it. */
export const PW_GOLD = '#FFD23F';
export const PW_GOLD_INK = '#3A2400';

/** The XP teal, as a fallback where --play-xp is not set. */
export const PW_XP = '#00A9B7';

/** The sunset the Open World card and its art are set on. */
export const PW_SUNSET = 'linear-gradient(135deg, #FFB347 0%, #FF5E8A 48%, #7B3FE4 100%)';

/** The poster type, with fallbacks for before Anton arrives (see font.ts). */
export const PW_DISPLAY_FONT = "'Anton', 'Impact', 'Arial Narrow Bold', system-ui, sans-serif";

/** Particle sprays. */
export const GOLD_SPRAY = ['#ffd23f', '#ffb703', '#fff4c2', '#ff8a3d'] as const;
export const SUNSET_SPRAY = ['#ff8a3d', '#f23d6d', '#7b2ff7', '#ffd23f', '#2de2e6', '#ffffff'] as const;
