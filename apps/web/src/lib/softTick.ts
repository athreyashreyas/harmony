// A touch on the bottom bar. Android gets the shortest vibration it can make. An
// iPhone gets none, on purpose: the only haptic a web page can play there is the
// tap of the system's own switch, at one fixed strength Safari gives no way to
// soften, and on a tab bar it felt harsh. There the glide does the work.
export function softTick(): void {
  try {
    navigator.vibrate?.(5);
  } catch {
    // ignore: a nicety, never needed
  }
}
