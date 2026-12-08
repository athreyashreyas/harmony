// Anton, the poster type of the Open World HUD. Fetched the first time the game
// is switched on (or its card in Settings is shown) rather than for everyone in
// index.html, so Today on a calm theme never waits on it. If it cannot load (offline on a first visit), play.css
// falls back to the system's condensed bold and everything still reads.

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Anton&display=swap';
let requested = false;

export function ensurePlayFont(): void {
  if (requested || typeof document === 'undefined') return;
  requested = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_HREF;
  document.head.appendChild(link);
}
