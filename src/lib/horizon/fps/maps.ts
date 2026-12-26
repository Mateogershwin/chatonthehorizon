/** The Duskfire maps: where everything stands, and what each place looks like. */
import type { BoxKind } from "./arena";

/** Kind, middle x, bottom y, middle z, then width, height and depth. */
export type Raw = [BoxKind, number, number, number, number, number, number];
export type MapId = "depot" | "rooftops" | "frostline" | "ruins";

export interface Theme {
  sun: [number, number, number];
  sunColor: number;
  sunPower: number;
  ambient: number;
  exposure: number;
  fog: [color: number, near: number, far: number];
  /** Sky colours (they can go above 1): near the horizon, halfway up and overhead. */
  sky: { low: Rgb; mid: Rgb; top: Rgb; glow: Rgb; cloud: Rgb; shade: Rgb; stars: number };
  /** What stands beyond the walls. */
  beyond: "city" | "towers" | "peaks" | "mesas";
  ground: "concrete" | "roof" | "snow" | "sand";
  wall: "concrete" | "panel" | "timber" | "sandstone";
  wallColor: number;
  /** Paint for the containers: your side, the other side, then stacked ones. */
  paints: [number, number, number, number];
  neon: [number, number];
  lamps: number;
  sign: string;
}
type Rgb = [number, number, number];

export interface MapDef {
  id: MapId | "range" | "hub";
  name: string;
  blurb: string;
  halfX: number;
  halfZ: number;
  /** Things on both sides already. */
  whole: Raw[];
  /** Half of the map. The rest is this turned 180 degrees, so both sides are fair. */
  half: Raw[];
  /** Where people appear on the first side, and the first side's fixed jump pads. */
  spawns: [number, number][];
  pads: [number, number][];
  /** Lit boards, turned to face the west side unless `turn` says otherwise. */
  signs?: {
    text: string;
    x: number;
    y: number;
    z: number;
    w: number;
    turn?: number;
    color?: number;
  }[];
  /** A circle on the floor to stand in. */
  bay?: { x: number; z: number; r: number };
  theme: Theme;
}

const depot: MapDef = {
  id: "depot",
  name: "Horizon Depot",
  blurb: "Shipping yard at sunset. Long lanes and a busy middle.",
  halfX: 32,
  halfZ: 24,
  whole: [["roof", 0, 3.2, 0, 15, 0.35, 13]],
  half: [
    // sniper platform with steps
    ["platform", -28, 0, -20, 6, 1.6, 6],
    ["platform", -29, 0, -16.5, 2, 1.2, 1],
    ["platform", -29, 0, -15.5, 2, 0.8, 1],
    ["platform", -29, 0, -14.5, 2, 0.4, 1],
    ["barrier", -25.2, 1.6, -21.2, 0.35, 0.85, 3.4],
    // containers
    ["container", -15, 0, -15.5, 6, 2.6, 2.4],
    ["container", -14, 2.6, -15.5, 6, 2.6, 2.4],
    ["container", 17, 0, -13, 2.4, 2.6, 6],
    ["container", -8, 0, 17, 6, 2.6, 2.4],
    // depot building in the middle (this half: west wall and north wall)
    ["wall", -7, 0, -3.5, 0.4, 3.2, 5],
    ["wall", -7, 0, 3.5, 0.4, 3.2, 5],
    ["wall", -7, 2.3, 0, 0.4, 0.9, 2],
    ["wall", -6.1, 0, -6, 2.2, 3.2, 0.4],
    ["wall", -3.5, 0, -6, 3, 1.1, 0.4],
    ["wall", -3.5, 2.2, -6, 3, 1, 0.4],
    ["wall", 0, 0, -6, 4, 3.2, 0.4],
    ["wall", 3, 2.3, -6, 2, 0.9, 0.4],
    ["wall", 5.6, 0, -6, 3.2, 3.2, 0.4],
    ["barrier", -3, 0, -1.5, 0.5, 1.15, 3],
    ["crate", 5.9, 0, -4.8, 1.2, 1.2, 1.2],
    // guard post
    ["wall", -22, 0, 11, 0.4, 3, 6.4],
    ["wall", -16, 0, 9, 0.4, 3, 2],
    ["wall", -16, 0, 13, 0.4, 3, 2],
    ["wall", -16, 2.3, 11, 0.4, 0.7, 2],
    ["wall", -21, 0, 8, 2, 3, 0.4],
    ["wall", -17, 0, 8, 2, 3, 0.4],
    ["wall", -19, 2.3, 8, 2, 0.7, 0.4],
    ["wall", -19, 0, 14, 6, 1.1, 0.4],
    ["wall", -21.2, 1.1, 14, 1.6, 1.9, 0.4],
    ["wall", -16.8, 1.1, 14, 1.6, 1.9, 0.4],
    ["wall", -19, 2.2, 14, 2.8, 0.8, 0.4],
    ["roof", -19, 3, 11, 7, 0.3, 7],
    ["crate", -20.9, 0, 12.8, 1.2, 1.2, 1.2],
    // low cover
    ["barrier", -18, 0, 0, 0.5, 1.15, 5],
    ["barrier", -12, 0, -4.5, 3, 1.15, 0.5],
    ["barrier", 3, 0, -10.5, 4, 1.15, 0.5],
    ["barrier", 13, 0, -20, 0.5, 1.15, 3],
    ["barrier", -5, 0, -20.5, 0.5, 1.15, 3],
    ["concrete", -25, 0, -6, 0.6, 2.3, 4],
    ["concrete", -25, 0, 5, 0.6, 2.3, 3],
    // wooden crates (these break)
    ["crate", -20, 0, -9, 1.3, 1.3, 1.3],
    ["crate", -18.6, 0, -9, 1.3, 1.3, 1.3],
    ["crate", -19.3, 1.3, -9, 1.3, 1.3, 1.3],
    ["crate", -9, 0, -11.5, 1.3, 1.3, 1.3],
    ["crate", 10, 0, -9, 1.3, 1.3, 1.3],
    ["crate", 11.4, 0, -9, 1.3, 1.3, 1.3],
    ["crate", 24, 0, -20.5, 1.3, 1.3, 1.3],
    ["crate", 24, 0, -19.1, 1.3, 1.3, 1.3],
    ["crate", 24, 1.3, -20.5, 1.3, 1.3, 1.3],
    ["crate", -12, 0, 2.5, 1.3, 1.3, 1.3],
    ["crate", -12, 0, 1.1, 1.3, 1.3, 1.3],
    // barrels (these explode)
    ["barrel", -11.2, 0, -13.6, 0.7, 1, 0.7],
    ["barrel", 14.9, 0, -10.6, 0.7, 1, 0.7],
    ["barrel", -23.4, 0, 9.2, 0.7, 1, 0.7],
    // lamp posts
    ["post", -11, 0, 8.5, 0.35, 5.2, 0.35],
    ["post", -22, 0, -12, 0.35, 5.2, 0.35],
  ],
  spawns: [
    [-30, -2],
    [-30, 2],
    [-30, 6],
    [-29, 10],
    [-29, 16],
    [-29, -9],
    [-24, 17],
    [-15, 21],
    [-10, -21],
  ],
  pads: [],
  theme: {
    sun: [-0.62, 0.42, -0.66],
    sunColor: 0xffa766,
    sunPower: 4.2,
    ambient: 0.95,
    exposure: 1.02,
    fog: [0xb4687a, 45, 210],
    sky: {
      low: [0.62, 0.26, 0.34],
      mid: [0.3, 0.17, 0.42],
      top: [0.07, 0.075, 0.24],
      glow: [1.25, 0.52, 0.2],
      cloud: [1.35, 0.62, 0.38],
      shade: [0.3, 0.15, 0.33],
      stars: 0.7,
    },
    beyond: "city",
    ground: "concrete",
    wall: "concrete",
    wallColor: 0xffffff,
    paints: [0xe06a2a, 0x6a4fd0, 0x1f9a94, 0xd9a53a],
    neon: [0xff8a3c, 0x9a6cff],
    lamps: 0xffc27a,
    sign: "HORIZON DEPOT",
  },
};

const rooftops: MapDef = {
  id: "rooftops",
  name: "Skyline Rooftops",
  blurb: "Neon night, high above the city. Jump pads take you up top.",
  halfX: 28,
  halfZ: 22,
  whole: [
    ["platform", 0, 0, 0, 10, 1.2, 10],
    ["unit", 0, 1.2, 0, 1.6, 1.4, 1.6],
  ],
  half: [
    // steps up to the helipad
    ["platform", -5.5, 0, 0, 1, 0.8, 4],
    ["platform", -6.5, 0, 0, 1, 0.4, 4],
    ["platform", 0, 0, -5.5, 4, 0.8, 1],
    ["platform", 0, 0, -6.5, 4, 0.4, 1],
    ["barrier", -3, 1.2, -3, 2.4, 0.95, 0.5],
    // stair house, reached by a jump pad
    ["wall", -17.5, 0, -8, 5, 3.4, 5],
    ["roof", -17.5, 3.4, -8, 5.6, 0.25, 5.6],
    // raised deck with steps
    ["platform", -23, 0, -17, 8, 1.6, 6],
    ["platform", -18.5, 0, -18, 1, 1.2, 2],
    ["platform", -17.5, 0, -18, 1, 0.8, 2],
    ["platform", -16.5, 0, -18, 1, 0.4, 2],
    ["barrier", -21, 1.6, -14.3, 3.4, 0.85, 0.35],
    // machinery
    ["unit", -10, 0, -15, 3, 1.5, 2],
    ["unit", -12, 0, 8, 2, 1.5, 3],
    ["unit", -21.5, 0, 4, 2, 1.7, 3],
    ["unit", 9, 0, -8, 2, 1.5, 2],
    ["concrete", -13, 0, 0, 0.6, 2.4, 5],
    ["container", -13, 0, 17, 6, 2.6, 2.4],
    ["barrier", -8, 0, -10, 4, 1.15, 0.5],
    ["barrier", 5, 0, -13, 0.5, 1.15, 4],
    ["barrier", -20, 0, 13, 5, 1.15, 0.5],
    ["barrier", -6, 0, 14, 0.5, 1.15, 4],
    ["barrier", 12, 0, -17, 4, 1.15, 0.5],
    ["crate", -4, 0, -18, 1.3, 1.3, 1.3],
    ["crate", 19.5, 0, -13, 1.3, 1.3, 1.3],
    ["crate", 19.5, 1.3, -13, 1.3, 1.3, 1.3],
    ["crate", 20.9, 0, -13, 1.3, 1.3, 1.3],
    ["barrel", -8.5, 0, 9, 0.7, 1, 0.7],
    ["barrel", -21.5, 0, 6.2, 0.7, 1, 0.7],
    ["post", -9, 0, -5, 0.35, 5.2, 0.35],
  ],
  spawns: [
    [-26, -5],
    [-26, -1],
    [-26, 4],
    [-26, 9],
    [-25, 16],
    [-20, 19],
    [-26, -11],
  ],
  pads: [
    [-13.5, -8.5],
    [-8.6, 17.5],
  ],
  theme: {
    sun: [0.45, 0.62, -0.64],
    sunColor: 0x8fb0ff,
    sunPower: 2.3,
    ambient: 1.5,
    exposure: 1.2,
    fog: [0x231c4a, 40, 190],
    sky: {
      low: [0.42, 0.16, 0.46],
      mid: [0.1, 0.09, 0.32],
      top: [0.015, 0.02, 0.085],
      glow: [0.35, 0.32, 0.6],
      cloud: [0.42, 0.24, 0.55],
      shade: [0.07, 0.05, 0.17],
      stars: 1.5,
    },
    beyond: "towers",
    ground: "roof",
    wall: "panel",
    wallColor: 0x8f97ad,
    paints: [0x1c8fb8, 0xc2358c, 0x3a4660, 0x5a3f8f],
    neon: [0x22d3ff, 0xff3db0],
    lamps: 0xbfe4ff,
    sign: "SKYLINE",
  },
};

const frostline: MapDef = {
  id: "frostline",
  name: "Frostline Station",
  blurb: "Snowy research base. A bunker in the middle, open ice around it.",
  halfX: 30,
  halfZ: 22,
  whole: [
    ["roof", 0, 3, 0, 9.4, 0.35, 19.6],
    ["wall", -2.5, 0, 0, 3, 3, 0.4],
    ["wall", 2.5, 0, 0, 3, 3, 0.4],
    ["wall", 0, 2.3, 0, 2, 0.7, 0.4],
  ],
  half: [
    // bunker
    ["wall", -4, 0, -7.6, 0.4, 3, 3.2],
    ["wall", -4, 2.3, -5, 0.4, 0.7, 2],
    ["wall", -4, 0, -2.5, 0.4, 3, 3],
    ["wall", -4, 0, 0, 0.4, 1.1, 2],
    ["wall", -4, 2.2, 0, 0.4, 0.8, 2],
    ["wall", -4, 0, 5.1, 0.4, 3, 8.2],
    ["wall", -2.6, 0, -9, 3.2, 3, 0.4],
    ["wall", 0, 2.3, -9, 2, 0.7, 0.4],
    ["wall", 2.6, 0, -9, 3.2, 3, 0.4],
    ["crate", 2.8, 0, -7.7, 1.2, 1.2, 1.2],
    ["barrier", -1.5, 0, -4.5, 2, 1.15, 0.5],
    // boulders and drifts
    ["rock", -12, 0, -14, 4, 2.2, 3],
    ["rock", -17, 0, -3, 3, 2.6, 4],
    ["rock", -10, 0, 12, 3, 1.8, 3],
    ["rock", -21, 0, 14, 4, 2.4, 3],
    ["rock", 10, 0, -5, 3, 2, 3],
    ["barrier", -9, 0, -4, 0.5, 1.15, 4],
    ["barrier", -14, 0, 6, 4, 1.15, 0.5],
    ["barrier", -2, 0, -14, 4, 1.15, 0.5],
    ["barrier", -24, 0, -9, 0.5, 1.15, 4],
    ["container", -20, 0, -17, 6, 2.6, 2.4],
    ["container", 9, 0, -17, 2.4, 2.6, 6],
    // lookout with steps
    ["platform", -27, 0, 4, 4, 1.6, 4],
    ["platform", -27, 0, 6.5, 2, 1.2, 1],
    ["platform", -27, 0, 7.5, 2, 0.8, 1],
    ["platform", -27, 0, 8.5, 2, 0.4, 1],
    ["barrier", -25.2, 1.6, 4, 0.35, 0.85, 2.6],
    ["crate", -7, 0, 6, 1.3, 1.3, 1.3],
    ["crate", 15, 0, -11, 1.3, 1.3, 1.3],
    ["crate", 16.4, 0, -11, 1.3, 1.3, 1.3],
    ["crate", 15.7, 1.3, -11, 1.3, 1.3, 1.3],
    ["barrel", -16, 0, -15, 0.7, 1, 0.7],
    ["barrel", -6, 0, -10.5, 0.7, 1, 0.7],
    ["post", -13, 0, 1.5, 0.35, 5.2, 0.35],
  ],
  spawns: [
    [-28, -3],
    [-28, -7],
    [-28, -13],
    [-28, -18],
    [-28, 13],
    [-28, 18],
    [-20, 19],
    [-13, 19],
  ],
  pads: [[-6.5, -1.5]],
  theme: {
    sun: [-0.5, 0.55, 0.67],
    sunColor: 0xfff0dc,
    sunPower: 3.4,
    ambient: 0.85,
    exposure: 0.86,
    fog: [0xb9cfe4, 45, 230],
    sky: {
      low: [0.78, 0.86, 0.98],
      mid: [0.36, 0.56, 0.86],
      top: [0.1, 0.25, 0.6],
      glow: [1.1, 1, 0.85],
      cloud: [1.25, 1.22, 1.18],
      shade: [0.5, 0.58, 0.72],
      stars: 0,
    },
    beyond: "peaks",
    ground: "snow",
    wall: "timber",
    wallColor: 0xb08562,
    paints: [0xc4452f, 0x2f6fb3, 0xd8a12e, 0x4a8a5c],
    neon: [0xff9a4a, 0x54b8ff],
    lamps: 0xffd49a,
    sign: "FROSTLINE",
  },
};

const ruins: MapDef = {
  id: "ruins",
  name: "Sunstone Ruins",
  blurb: "Desert temple at midday. Broken walls, arches and a high altar.",
  halfX: 32,
  halfZ: 22,
  whole: [
    ["platform", 0, 0, 0, 14, 0.4, 14],
    ["platform", 0, 0.4, 0, 10, 0.4, 10],
    ["concrete", 0, 0.8, 0, 2.4, 1.1, 2.4],
  ],
  half: [
    ["pillar", -5.8, 0.4, -5.8, 1.1, 4.4, 1.1],
    ["pillar", -5.8, 0.4, 5.8, 1.1, 4.4, 1.1],
    ["pillar", -5.8, 0.4, 0, 1.1, 2.2, 1.1],
    ["wall", 0, 4.8, -5.8, 12.8, 0.8, 1.3],
    // broken walls and an arch
    ["wall", -14, 0, -9, 8, 2.6, 0.8],
    ["wall", -16, 0, -2, 0.8, 3.4, 3],
    ["wall", -16, 0, 5, 0.8, 3.4, 3],
    ["wall", -16, 2.6, 1.5, 0.8, 0.8, 4],
    ["wall", -10, 0, 13, 0.8, 2.4, 6],
    ["wall", -21, 0, -15, 5, 2.6, 0.8],
    ["wall", -22, 0, 9, 0.8, 2.6, 5],
    ["barrier", -9, 0, -14, 4, 1.15, 0.6],
    ["barrier", 3, 0, -11, 0.6, 1.15, 4],
    ["barrier", -19, 0, 16, 4, 1.15, 0.6],
    ["barrier", -4, 0, 17, 0.6, 1.15, 4],
    ["barrier", 13, 0, -18, 5, 1.15, 0.6],
    ["barrier", -10.5, 0, 2, 0.6, 1.15, 4],
    ["rock", -26, 0, -9, 3, 2, 3],
    ["rock", 9, 0, -14, 3, 2.2, 3],
    // lookout with steps
    ["platform", -28, 0, 16, 6, 1.6, 6],
    ["platform", -29, 0, 12.5, 2, 1.2, 1],
    ["platform", -29, 0, 11.5, 2, 0.8, 1],
    ["platform", -29, 0, 10.5, 2, 0.4, 1],
    ["barrier", -25.2, 1.6, 17, 0.35, 0.85, 3.4],
    ["crate", -13, 0, -5, 1.3, 1.3, 1.3],
    ["crate", -13, 1.3, -5, 1.3, 1.3, 1.3],
    ["crate", 19, 0, -10, 1.3, 1.3, 1.3],
    ["crate", 20.4, 0, -10, 1.3, 1.3, 1.3],
    ["crate", -24, 0, 2, 1.3, 1.3, 1.3],
    ["barrel", -17.5, 0, 7.5, 0.7, 1, 0.7],
    ["barrel", -11, 0, -10.4, 0.7, 1, 0.7],
  ],
  spawns: [
    [-30, -4],
    [-30, 0],
    [-30, 4],
    [-30, -14],
    [-24, -18],
    [-14, -18],
    [-28, -19],
  ],
  pads: [[-6.2, 13.5]],
  theme: {
    sun: [0.5, 0.66, 0.56],
    sunColor: 0xffedcf,
    sunPower: 4,
    ambient: 0.8,
    exposure: 0.88,
    fog: [0xe2c298, 50, 240],
    sky: {
      low: [0.98, 0.84, 0.66],
      mid: [0.42, 0.62, 0.86],
      top: [0.08, 0.28, 0.66],
      glow: [1.3, 1.1, 0.8],
      cloud: [1.25, 1.2, 1.1],
      shade: [0.62, 0.58, 0.6],
      stars: 0,
    },
    beyond: "mesas",
    ground: "sand",
    wall: "sandstone",
    wallColor: 0xf0cf9c,
    paints: [0xc7673a, 0x3b7d8f, 0xb58a3a, 0x7a5a48],
    neon: [0xffb347, 0x4fd6c8],
    lamps: 0xffd9a0,
    sign: "SUNSTONE",
  },
};

export const MAPS: Record<MapId, MapDef> = { depot, rooftops, frostline, ruins };
export const MAP_IDS = Object.keys(MAPS) as MapId[];
