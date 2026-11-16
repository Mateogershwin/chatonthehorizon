// Server boosting rules in one place: the boost panel and the chat upload limit both read
// from BOOST_TIERS, so changing a tier changes what the boost actually unlocks.

/** Glomes a single boost costs (the SQL boost_server function charges the same amount). */
export const BOOST_PRICE = 500;
/** Days a boost lasts (must match the interval in boost_server). */
export const BOOST_DAYS = 30;

export interface BoostTier {
  level: number;
  /** Active boosts needed for this level. */
  boosts: number;
  /** Per-file upload limit this level unlocks in the server's channels. */
  uploadMB: number;
  perks: string[];
}

const limit = (mb: number) => (mb >= 1024 ? `${Number((mb / 1024).toFixed(1))} GB` : `${mb} MB`);

export const BOOST_TIERS: readonly BoostTier[] = [
  {
    level: 1,
    boosts: 2,
    uploadMB: 500,
    perks: [`${limit(500)} file attachments in every channel`],
  },
  {
    level: 2,
    boosts: 7,
    uploadMB: 750,
    perks: [`${limit(750)} file attachments in every channel`, "Custom server banner"],
  },
  {
    level: 3,
    boosts: 14,
    uploadMB: 1024,
    perks: [`${limit(1024)} file attachments in every channel`, "Custom vanity invite code"],
  },
] as const;

/** Boosts needed for levels 1, 2 and 3. */
export const BOOST_LEVELS = BOOST_TIERS.map((t) => t.boosts);

export function boostLevel(count: number) {
  return BOOST_TIERS.filter((t) => count >= t.boosts).length;
}

/** Upload limit (bytes) unlocked by a boost level, 0 when the server isn't boosted enough. */
export function boostUploadBytes(level: number) {
  const tier = BOOST_TIERS.find((t) => t.level === level);
  return (tier?.uploadMB ?? 0) * 1024 * 1024;
}
