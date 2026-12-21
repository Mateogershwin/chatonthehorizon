import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PROFILE_SELECT, activeBadges, type HUser } from "./data";

/** How many profiles to load when choosing who the Watch & earn videos show off. */
const POOL_FETCH = 200;
/** Only the best dressed profiles make it into the daily rotation. */
const POOL_SIZE = 60;

/** How much there is to show off on a profile card. Plain guest accounts score 0. */
export function showcaseScore(u: HUser): number {
  let s = 0;
  if (u.avatar_url) s += 3;
  if (u.banner_url) s += 3;
  if (u.decoration) s += 2;
  if (u.effect) s += 2;
  if (u.nameplate) s += 2;
  if (u.frame) s += 2;
  if (u.card_material) s += 2;
  if (u.name_style) s += 1;
  if (u.bio?.trim()) s += 1;
  if (u.status?.trim()) s += 1;
  if (u.tag_server) s += 1;
  s += Math.min(activeBadges(u).length, 4);
  return s;
}

/** Small seeded random number generator, so everyone sees the same profiles on the same day. */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks `count` different profiles to feature in one video on one day.
 * The same day and video always give the same profiles; a new day gives a new line-up.
 */
export function pickSpotlight(profiles: HUser[], seed: string, count: number): HUser[] {
  const pool = profiles
    .filter((p) => showcaseScore(p) > 0)
    .sort((a, b) => showcaseScore(b) - showcaseScore(a) || a.id.localeCompare(b.id))
    .slice(0, POOL_SIZE);
  const rand = seeded(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const swap = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = swap;
  }
  return pool.slice(0, count);
}

export const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Profiles that the Watch & earn videos can feature. */
export function useSpotlightPool(enabled: boolean) {
  return useQuery({
    queryKey: ["spotlight-pool"],
    enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .limit(POOL_FETCH);
      if (error) throw error;
      return (data ?? []) as unknown as HUser[];
    },
  });
}
