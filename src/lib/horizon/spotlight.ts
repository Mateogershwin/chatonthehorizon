import {
  DECORATIONS,
  EFFECTS,
  FRAMES,
  MATERIALS,
  NAMEPLATES,
  NAME_STYLES,
  collectionOf,
  isUnreleased,
  type ItemKind,
} from "@/lib/cosmetics";
import type { HUser } from "./data";

/**
 * Made-up example profiles for the Watch & earn videos, like "Nova" on the landing page.
 * They are never real members: each one is dressed in random shop cosmetics, and the line-up changes every day.
 */

const NAMES = [
  "Nova",
  "Kai",
  "Mira",
  "Juno",
  "Rex",
  "Pip",
  "Zed",
  "Luma",
  "Orin",
  "Skye",
  "Ember",
  "Atlas",
  "Willow",
  "Echo",
  "Blaze",
  "Pixel",
  "Sol",
  "Iris",
  "Comet",
  "Ivy",
  "Rio",
  "Sage",
  "Onyx",
  "Fern",
];
const STATUSES = [
  "Watching the sunrise ☀️",
  "Collecting Glomes 🪙",
  "In voice, come say hi 🎧",
  "New decoration day ✨",
  "Grinding the daily spin 🎰",
  "Building my server 🛠️",
  "Snacking 🍪",
  "Shopping for nameplates 🛍️",
];
const BIOS = [
  "Artist, gamer and professional Glome collector.",
  "I change my profile every day. Ask me about my frames!",
  "Here for the memes and the decorations.",
  "Server owner. Daily streak: unbroken.",
  "Lover of neon, night skies and good music.",
  "Say hi, I don't bite 🙂",
];
const BADGE_SETS = [
  ["plus"],
  ["og", "plus"],
  ["rank_knight"],
  ["rank_captain", "plus"],
  ["verified_blue"],
  ["rank_scout"],
  ["og"],
  [],
];
const TAGS = [
  {
    id: "demo-hq",
    name: "Horizon HQ",
    tag: "HRZN",
    icon_emoji: "☀️",
    icon_url: null,
    is_official: true,
  },
  {
    id: "demo-art",
    name: "Pixel Artists",
    tag: "ART",
    icon_emoji: "🎨",
    icon_url: null,
    is_official: false,
  },
  {
    id: "demo-games",
    name: "Game Night",
    tag: "GG",
    icon_emoji: "🎮",
    icon_url: null,
    is_official: false,
  },
  null,
];

/** Only items any member could wear: no admin-only, owner-exclusive or not-yet-released cosmetics. */
const wearable = (kind: ItemKind, items: { id: string }[]) =>
  items.map((i) => i.id).filter((id) => !["admin", "owner"].includes(collectionOf(kind, id)) && !isUnreleased(kind, id));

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
 * Makes `count` different example profiles for one video on one day.
 * The same seed always gives the same profiles; a new day gives a new line-up.
 */
export function makeDemoProfiles(seed: string, count: number): HUser[] {
  const rand = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
  const maybe = <T>(list: readonly T[], chance: number): T | null =>
    list.length && rand() < chance ? pick(list) : null;
  const names = [...NAMES];
  const out: HUser[] = [];
  for (let i = 0; i < count; i++) {
    const name = names.splice(Math.floor(rand() * names.length), 1)[0] ?? `Guest ${i + 1}`;
    out.push({
      id: `demo-${seed}-${i}`,
      username: name.toLowerCase(),
      display_name: name,
      status: maybe(STATUSES, 0.7) ?? "",
      bio: pick(BIOS),
      avatar_url: null,
      banner_url: null,
      decoration: pick(wearable("deco", DECORATIONS)),
      effect: maybe(wearable("fx", EFFECTS), 0.85),
      nameplate: pick(wearable("plate", NAMEPLATES)),
      frame: maybe(wearable("frame", FRAMES), 0.8),
      card_material: maybe(wearable("mat", MATERIALS), 0.5),
      name_style: maybe(wearable("name", NAME_STYLES), 0.6),
      presence: pick(["online", "online", "idle", "dnd"] as const),
      server_tag_id: null,
      hidden_badges: [],
      created_at: "2026-01-01T00:00:00Z",
      user_badges: pick(BADGE_SETS).map((badge) => ({ badge, expires_at: null })),
      tag_server: pick(TAGS),
    });
  }
  return out;
}

export const todayUtc = () => new Date().toISOString().slice(0, 10);
