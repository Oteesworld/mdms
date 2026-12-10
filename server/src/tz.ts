// Time zone helpers: meters report wall-clock text with no zone ("2026-12-09 23:59:59").

/** UTC offset (minutes) of a time zone at a given instant, e.g. +120 for Africa/Gaborone. */
export function zoneOffsetMin(timeZone: string, at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Wall-clock text read in `timeZone`, as epoch ms (null when it isn't "YYYY-MM-DD hh:mm:ss"). */
export function wallClockToMs(text: unknown, timeZone: string, near: Date = new Date()): number | null {
  if (typeof text !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text);
  if (!m) return null;
  const wallAsUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return wallAsUtc - zoneOffsetMin(timeZone, near) * 60000;
}
