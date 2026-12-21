const DAY = 24 * 60 * 60 * 1000;

/** Days someone has been on Horizon, counting the day they joined as day 1. */
export function daysOnHorizon(createdAt: string, now: number = Date.now()): number {
  const joined = new Date(createdAt);
  if (Number.isNaN(joined.getTime())) return 0;
  const start = Date.UTC(joined.getFullYear(), joined.getMonth(), joined.getDate());
  const today = new Date(now);
  const end = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(1, Math.floor((end - start) / DAY) + 1);
}

/** The day streak is only shown for the owner of Horizon. */
export function showsDayStreak(badges: string[]): boolean {
  return badges.includes("owner");
}
