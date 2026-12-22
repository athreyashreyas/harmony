// The gentlest touch a web app can give. An iPhone will only play one haptic for
// a web page, the light tick of its own switch control, and only when a real
// finger lands on one. So this lays an invisible switch over a tab: the finger
// flips it, the phone ticks, and the tap is handed on to the link underneath.
// Everywhere else it is not shown at all (.tap-tick in the stylesheet), and
// Android gets the shortest vibration it can make (softTick).

import type { MouseEvent } from 'react';

export function TapTick() {
  return (
    <input
      type="checkbox"
      {...{ switch: '' }}
      className="tap-tick"
      tabIndex={-1}
      aria-hidden="true"
      onClick={(e: MouseEvent<HTMLInputElement>) => {
        e.stopPropagation();
        e.currentTarget.closest('a')?.click();
      }}
    />
  );
}

export function softTick(): void {
  try {
    navigator.vibrate?.(5);
  } catch {
    // ignore: a nicety, never needed
  }
}
