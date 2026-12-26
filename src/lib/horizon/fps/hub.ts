/** The lobby you walk around in: where everything stands, and the pads you step on. */
import type { EmoteId } from "./emotes";
import { MAPS, type MapDef } from "./maps";
import type { Loadout } from "./weapons";
import type { Skins } from "./skins";

export const HUB_START = { x: 0, z: 12 };
export type QueueId = "teams" | "ranked" | "solo" | "range";
export type PageId = "play" | "weapons" | "shop" | "backpack" | "leaders" | "passes";
export interface Spot {
  x: number;
  z: number;
  r: number;
  color: number;
  name: string;
  /** Stand on it for a few seconds to play, or step on it to open a page. */
  does: { queue: QueueId } | { open: PageId };
}
/** Seconds on a pad before the match starts. */
export const QUEUE_TIME = 3;
export const SPOTS: Spot[] = [
  { x: -12, z: -10.5, r: 2.1, color: 0x4cc3ff, name: "TEAM CLASH", does: { queue: "teams" } },
  { x: -4, z: -12, r: 2.1, color: 0xffb52e, name: "RANKED", does: { queue: "ranked" } },
  { x: 4, z: -12, r: 2.1, color: 0xff5a6a, name: "FREE-FOR-ALL", does: { queue: "solo" } },
  { x: 12, z: -10.5, r: 2.1, color: 0x6aff9a, name: "SHOOTING RANGE", does: { queue: "range" } },
  { x: -15.5, z: 0.5, r: 1.6, color: 0xffd34a, name: "SHOP", does: { open: "shop" } },
  { x: -15.5, z: 9, r: 1.6, color: 0xc07aff, name: "BACKPACK", does: { open: "backpack" } },
  { x: -16.6, z: -5.6, r: 1.5, color: 0xffcf4a, name: "GAME PASS", does: { open: "passes" } },
  { x: 15.5, z: 0.5, r: 1.6, color: 0xff8a3c, name: "WEAPONS", does: { open: "weapons" } },
  { x: 15.5, z: 9, r: 1.6, color: 0x5ad8ff, name: "LEADERBOARD", does: { open: "leaders" } },
];

/** People who work here. They stay where they are. */
export const STAFF: {
  name: string;
  x: number;
  z: number;
  yaw: number;
  emote: EmoteId | null;
  loadout?: Partial<Loadout>;
  skins?: Skins;
}[] = [
  { name: "Shopkeeper", x: -18.4, z: 0.5, yaw: -Math.PI / 2, emote: null, skins: { rifle: "aug" } },
  {
    name: "Armourer",
    x: 18.4,
    z: 0.5,
    yaw: Math.PI / 2,
    emote: null,
    loadout: { primary: "minigun" },
  },
  { name: "DJ", x: 0, z: 1.5, yaw: Math.PI, emote: "drums" },
];

const stall = (x: number, z: number): MapDef["whole"] => {
  const s = Math.sign(x);
  return [
    ["roof", x + s * 0.4, 3.3, z, 4.6, 0.25, 6.4],
    ["post", x - s * 1.6, 0, z - 2.9, 0.3, 3.3, 0.3],
    ["post", x - s * 1.6, 0, z + 2.9, 0.3, 3.3, 0.3],
    ["barrier", x - s * 0.2, 0, z, 0.7, 1.05, 3.6],
  ];
};
export const HUB: MapDef = {
  id: "hub",
  name: "Lobby",
  blurb: "Walk around, meet people and step on a pad to play.",
  halfX: 21,
  halfZ: 17,
  whole: [
    // gates behind the pads
    ...SPOTS.filter((s) => "queue" in s.does).flatMap((s): MapDef["whole"] => [
      ["pillar", s.x - 2.5, 0, s.z - 2.9, 0.7, 4.4, 0.7],
      ["pillar", s.x + 2.5, 0, s.z - 2.9, 0.7, 4.4, 0.7],
      ["roof", s.x, 4.4, s.z - 2.9, 6.2, 0.35, 1],
    ]),
    ...stall(18, 0.5),
    ...stall(-18, 0.5),
    ["container", 19.4, 0, 9, 2.4, 2.6, 6],
    ["container", -19.4, 0, 9, 2.4, 2.6, 6],
    ["container", -19.6, 0, -5.6, 2.2, 2.6, 4.6],
    // a stage in the middle, with steps on two sides
    ["platform", 0, 0, 0, 7, 0.8, 7],
    ["platform", 0, 0, 4, 4, 0.4, 1],
    ["platform", 0, 0, -4, 4, 0.4, 1],
    // things to climb on
    ["crate", 8.6, 0, 5.4, 1.3, 1.3, 1.3],
    ["crate", 9.9, 0, 5.4, 1.3, 1.3, 1.3],
    ["crate", 9.9, 1.3, 5.4, 1.3, 1.3, 1.3],
    ["platform", -9.4, 0, 6, 2.6, 1.6, 2.6],
    ["platform", -9.4, 0, 3.7, 1.6, 0.8, 2],
    ["barrier", 5, 0, 14.6, 3.4, 0.6, 0.6],
    ["barrier", -5, 0, 14.6, 3.4, 0.6, 0.6],
  ],
  half: [],
  spawns: [[HUB_START.x, HUB_START.z]],
  pads: [[7.5, -3.5]],
  signs: SPOTS.map((s) => {
    const wall = "queue" in s.does ? 0 : Math.sign(s.x);
    return {
      text: s.name,
      color: s.color,
      x: wall ? s.x + wall * (s.z > 5 ? 2.6 : s.z < 0 ? 1.82 : 0.2) : s.x,
      y: wall ? (s.z > 5 || s.z < 0 ? 2 : 3.9) : 3.75,
      z: wall ? s.z : s.z - 2.5,
      w: wall ? 4.4 : 4.6,
      turn: wall ? (-wall * Math.PI) / 2 : 0,
    };
  }),
  theme: {
    ...MAPS.depot.theme,
    fog: [0x5a3a6a, 60, 240],
    sun: [-0.45, 0.42, 0.6],
    sunColor: 0xffc08a,
    sunPower: 2.8,
    ambient: 0.9,
    exposure: 0.95,
    wallColor: 0x6a5a86,
    neon: [0xff7a3c, 0xff4f9a],
    sign: "DUSKFIRE",
  },
};

/** The pad someone is standing on. */
export const spotAt = (p: { x: number; y: number; z: number }) =>
  p.y > 0.6 ? null : (SPOTS.find((s) => Math.hypot(p.x - s.x, p.z - s.z) < s.r) ?? null);
