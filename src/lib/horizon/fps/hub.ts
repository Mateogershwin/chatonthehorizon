/** The lobby you walk around in: where everything stands, and the pads you step on. */
import { PLAIN, type Avatar } from "./avatar";
import { isChristmas } from "./christmas";
import type { EmoteId } from "./emotes";
import { MAPS, type MapDef } from "./maps";
import type { Loadout } from "./weapons";
import type { MatchId } from "./sim";
import type { Skins } from "./skins";

export const HUB_START = { x: 0, z: 12 };
export type QueueId = MatchId | "ranked" | "range";
export type PageId =
  "play" | "weapons" | "shop" | "backpack" | "leaders" | "passes" | "avatar" | "presents";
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
/** The pads that start a match stand in a row, with the busiest one right ahead. */
const queues: [QueueId, string, number][] = [
  ["ranked", "RANKED", 0xffb52e],
  ["1v1", "1V1", 0xff8fd8],
  ["2v2", "2V2", 0xb48cff],
  ["3v3", "3V3", 0x7d9bff],
  ["teams", "4V4", 0x4cc3ff],
  ["5v5", "5V5", 0x3fe0c5],
  ["1v1v1", "1V1V1", 0xff9a5a],
  ["solo", "FREE-FOR-ALL", 0xff5a6a],
  ["range", "RANGE", 0x6aff9a],
];
const row = queues.map(([queue, name, color], i): Spot => {
  const at = i - (queues.length - 1) / 2;
  return { x: at * 4.4, z: -12.6 + Math.abs(at) * 0.35, r: 1.6, color, name, does: { queue } };
});
/** On until the end of 6 January. */
export const FESTIVE = isChristmas();
/** Either side of the way to the tree. */
const festive: Spot[] = [
  {
    x: -4.7,
    z: 7.6,
    r: 1.6,
    color: 0x9fe4ff,
    name: "SNOWBALLS",
    does: { queue: "snowball" },
  },
  { x: 4.7, z: 7.6, r: 1.6, color: 0xff5a5a, name: "PRESENTS", does: { open: "presents" } },
];
/** Where the big tree stands, on the stage. */
export const TREE = { x: 0, y: 0.8, z: -1, h: 7.4, r: 2 };
/** The best three in Ranked stand at the front of the stage: first in the middle, second on its left. */
export const PODIUM = [
  { x: 0, z: 2.35, tall: 1.7 },
  { x: -1.4, z: 2.45, tall: 1.3 },
  { x: 1.4, z: 2.45, tall: 1 },
].map((p) => ({ ...p, y: 0.8, wide: 1.34, deep: 1.2 }));
/** The board behind them, so they stand out from the tree. */
export const BOARD = { x: 0, y: 0.8, z: 1.62, wide: 4.9, tall: 5.75 };
export const SPOTS: Spot[] = [
  ...row,
  ...(FESTIVE ? festive : []),
  { x: -15.5, z: 0.5, r: 1.6, color: 0xffd34a, name: "SHOP", does: { open: "shop" } },
  { x: -15.5, z: 9, r: 1.6, color: 0xc07aff, name: "BACKPACK", does: { open: "backpack" } },
  { x: -16.6, z: -5.6, r: 1.5, color: 0xffcf4a, name: "GAME PASS", does: { open: "passes" } },
  { x: 16.6, z: -5.6, r: 1.5, color: 0xff7ad0, name: "AVATAR", does: { open: "avatar" } },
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
  avatar: Avatar;
}[] = [
  {
    name: "Shopkeeper",
    x: -18.4,
    z: 0.5,
    yaw: -Math.PI / 2,
    emote: null,
    skins: { rifle: "aug" },
    avatar: {
      ...PLAIN,
      head: "tv",
      face: "happy",
      hat: "cap",
      chest: "vest",
      shoulders: "bare",
      main: "sand",
      trim: "teal",
      light: "gold",
    },
  },
  {
    name: "Armourer",
    x: 18.4,
    z: 0.5,
    yaw: Math.PI / 2,
    emote: null,
    loadout: { primary: "minigun" },
    avatar: {
      ...PLAIN,
      head: "knight",
      face: "angry",
      chest: "heavy",
      shoulders: "domes",
      build: "heavy",
      main: "cocoa",
      trim: "dusk",
      light: "dusk",
      coat: "metal",
    },
  },
  {
    name: "DJ",
    // at the back, for everyone on the way to a match
    x: FESTIVE ? 2.5 : 0,
    z: -2.7,
    yaw: 0,
    emote: "drums",
    avatar: {
      ...PLAIN,
      head: "scout",
      face: "wink",
      hat: "phones",
      chest: "reactor",
      shoulders: "fins",
      back: "none",
      main: "night",
      trim: "violet",
      light: "pink",
    },
  },
];

/** Everyone who works here dresses up for it. */
if (FESTIVE) STAFF.forEach((s, i) => (s.avatar = { ...s.avatar, hat: i % 2 ? "elf" : "santa" }));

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
    ...row.flatMap((s): MapDef["whole"] => [
      ["pillar", s.x - 1.85, 0, s.z - 2.3, 0.5, 4.2, 0.5],
      ["pillar", s.x + 1.85, 0, s.z - 2.3, 0.5, 4.2, 0.5],
      ["roof", s.x, 4.2, s.z - 2.3, 4.2, 0.35, 0.9],
    ]),
    ...stall(18, 0.5),
    ...stall(-18, 0.5),
    ["container", 19.4, 0, 9, 2.4, 2.6, 6],
    ["container", -19.4, 0, 9, 2.4, 2.6, 6],
    ["container", -19.6, 0, -5.6, 2.2, 2.6, 4.6],
    ["container", 19.6, 0, -5.6, 2.2, 2.6, 4.6],
    // a stage in the middle, with steps on two sides
    ["platform", 0, 0, 0, 7, 0.8, 7],
    ["platform", 0, 0, 4, 4, 0.4, 1],
    ["platform", 0, 0, -4, 4, 0.4, 1],
    ["podium", BOARD.x, BOARD.y, BOARD.z, BOARD.wide, BOARD.tall, 0.14],
    ...PODIUM.map((p): MapDef["whole"][number] => [
      "podium",
      p.x,
      p.y,
      p.z,
      p.wide,
      p.tall,
      p.deep,
    ]),
    ...(FESTIVE
      ? ([["tree", TREE.x, TREE.y, TREE.z, 2.2, TREE.h, 2.2]] satisfies MapDef["whole"])
      : []),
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
    if (festive.includes(s))
      return { text: s.name, color: s.color, x: s.x, y: 2.75, z: s.z - 1.75, w: 3, turn: 0 };
    const wall = "queue" in s.does ? 0 : Math.sign(s.x);
    return {
      text: s.name,
      color: s.color,
      x: wall ? s.x + wall * (s.z > 5 ? 2.6 : s.z < 0 ? 1.82 : 0.2) : s.x,
      y: wall ? (s.z > 5 || s.z < 0 ? 2 : 3.9) : 3.5,
      z: wall ? s.z : s.z - 1.8,
      w: wall ? 4.4 : 3.5,
      turn: wall ? (-wall * Math.PI) / 2 : 0,
    };
  }),
  theme: {
    ...MAPS.depot.theme,
    ...(FESTIVE ? { ground: "snow" as const } : {}),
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
