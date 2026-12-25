/** When Duskfire, the limited-time first-person game, is open. Change these two dates to move it. */
export const DUSKFIRE_STARTS = new Date("2026-12-25T00:00:00Z");
export const DUSKFIRE_ENDS = new Date("2027-01-09T00:00:00Z");

export type EventPhase = "soon" | "open" | "over";

export function duskfirePhase(now: number = Date.now()): EventPhase {
  if (now < DUSKFIRE_STARTS.getTime()) return "soon";
  return now < DUSKFIRE_ENDS.getTime() ? "open" : "over";
}

/** "13 days left", "5 hours left"... */
export function duskfireLeft(now: number = Date.now()) {
  const minutes = Math.max(0, Math.ceil((DUSKFIRE_ENDS.getTime() - now) / 60_000));
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"} left`;
  if (minutes >= 48 * 60) return unit(Math.floor(minutes / 1440), "day");
  if (minutes >= 120) return unit(Math.floor(minutes / 60), "hour");
  return unit(minutes, "minute");
}
