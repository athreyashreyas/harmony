import type { Log } from '@harmony/shared';

/** The live window merged with the older archive. Inside the live window the
 *  live logs are the truth (a log deleted there must stay deleted), so the
 *  archive only fills in the days before it, and a copy in both counts once. */
export function mergeLogs(archive: Log[], live: Log[], liveStart: string): Log[] {
  if (archive.length === 0) return live;
  const liveIds = new Set(live.map((l) => l.id));
  return [...archive.filter((l) => l.date < liveStart && !liveIds.has(l.id)), ...live];
}
