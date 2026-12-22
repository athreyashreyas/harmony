import { useEffect, useState } from 'react';
import { useTheme } from '../../theme/theme';
import { sceneHour } from './sky';

/** The hour the bay is lit for, moving with the clock. */
export function useSceneHour(): number {
  const night = useTheme((s) => s.showingId) === 'neon-nights';
  const [hour, setHour] = useState(() => sceneHour(new Date(), night));
  useEffect(() => {
    const read = () => setHour(sceneHour(new Date(), night));
    read();
    const t = window.setInterval(read, 60_000);
    return () => window.clearInterval(t);
  }, [night]);
  return hour;
}
