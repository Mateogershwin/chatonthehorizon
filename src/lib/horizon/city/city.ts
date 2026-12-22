/**
 * Horizon City: the plain game rules (no 3D here, so it can be tested).
 * The city is a square grid of tiles. Each tile is empty or holds one piece.
 * Money comes in every few seconds from the people who live and work in the city.
 */

/** Tiles along each side of a player's own city. */
export const CITY_GRID = 20;
/**
 * Tiles along each side of the map being played right now: CITY_GRID for your own city,
 * bigger for the ready-made Horizon World. Only one map is open at a time, so this is set
 * (with setGrid) when a game opens.
 */
export let GRID = CITY_GRID;
export function setGrid(size: number) {
  GRID = size;
}
/** Size of one tile in metres (3D units). */
export const TILE = 10;
/** Seconds between paydays. */
export const PAYDAY_SECONDS = 5;
export const START_MONEY = 3000;
/** Share of the price you get back when you bulldoze something. */
export const REFUND = 0.5;

export type Kind =
  | "road"
  | "house"
  | "apartment"
  | "shop"
  | "office"
  | "tower"
  | "park"
  | "tree"
  | "fountain"
  | "spire"
  | "school"
  | "hospital"
  | "fire"
  | "police"
  | "hotel"
  | "stadium"
  | "pond"
  | "ferris"
  | "carpark"
  | "mall"
  | "exchange"
  | "jobs";

/** Groups for the build bar. */
export type Group = "roads" | "homes" | "work" | "services" | "fun";
export const GROUPS: { id: Group; name: string }[] = [
  { id: "roads", name: "Roads" },
  { id: "homes", name: "Homes" },
  { id: "work", name: "Work" },
  { id: "services", name: "Services" },
  { id: "fun", name: "Fun" },
];

export interface PieceDef {
  kind: Kind;
  group: Group;
  name: string;
  blurb: string;
  cost: number;
  /** People who live here. */
  pop: number;
  /** Jobs here. */
  jobs: number;
  /** Happiness it adds to the whole city. */
  joy: number;
  /** Homes and workplaces only count when they touch a road. */
  needsRoad: boolean;
  /** You can't walk through it in walk mode. */
  solid: boolean;
  /** Only one allowed per city. */
  unique?: boolean;
  /** Only found in the ready-made Horizon World, not in the build bar. */
  worldOnly?: boolean;
}

export const PIECES: PieceDef[] = [
  {
    kind: "road",
    group: "roads",
    name: "Road",
    blurb: "Connects everything. Cars drive here.",
    cost: 10,
    pop: 0,
    jobs: 0,
    joy: 0,
    needsRoad: false,
    solid: false,
  },
  {
    kind: "house",
    group: "homes",
    name: "House",
    blurb: "A cosy home for 4 people.",
    cost: 60,
    pop: 4,
    jobs: 0,
    joy: 0,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "apartment",
    group: "homes",
    name: "Apartments",
    blurb: "Homes for 24 people.",
    cost: 250,
    pop: 24,
    jobs: 0,
    joy: 0,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "shop",
    group: "work",
    name: "Shop",
    blurb: "8 jobs and a bit of fun.",
    cost: 150,
    pop: 0,
    jobs: 8,
    joy: 1,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "office",
    group: "work",
    name: "Office",
    blurb: "Glass offices with 40 jobs.",
    cost: 500,
    pop: 0,
    jobs: 40,
    joy: 0,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "tower",
    group: "homes",
    name: "Skyscraper",
    blurb: "A huge tower: 80 homes and 60 jobs.",
    cost: 1500,
    pop: 80,
    jobs: 60,
    joy: 0,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "park",
    group: "fun",
    name: "Park",
    blurb: "Grass, trees and a bench. People love it.",
    cost: 80,
    pop: 0,
    jobs: 0,
    joy: 4,
    needsRoad: false,
    solid: false,
  },
  {
    kind: "tree",
    group: "fun",
    name: "Trees",
    blurb: "Cheap and cheerful.",
    cost: 15,
    pop: 0,
    jobs: 0,
    joy: 1,
    needsRoad: false,
    solid: false,
  },
  {
    kind: "fountain",
    group: "fun",
    name: "Fountain",
    blurb: "A plaza with a sparkling fountain.",
    cost: 300,
    pop: 0,
    jobs: 0,
    joy: 8,
    needsRoad: false,
    solid: false,
  },
  {
    kind: "spire",
    group: "fun",
    name: "Glome Spire",
    blurb: "The city's glowing landmark. Only one per city.",
    cost: 5000,
    pop: 0,
    jobs: 20,
    joy: 25,
    needsRoad: false,
    solid: true,
    unique: true,
  },

  {
    kind: "carpark",
    group: "roads",
    name: "Car Park",
    blurb: "Parked cars you can hop in and drive.",
    cost: 100,
    pop: 0,
    jobs: 2,
    joy: 0,
    needsRoad: false,
    solid: false,
  },
  {
    kind: "hotel",
    group: "work",
    name: "Hotel",
    blurb: "Visitors stay here. 25 jobs.",
    cost: 900,
    pop: 0,
    jobs: 25,
    joy: 3,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "school",
    group: "services",
    name: "School",
    blurb: "Kids learn here. Families love it.",
    cost: 400,
    pop: 0,
    jobs: 15,
    joy: 6,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "hospital",
    group: "services",
    name: "Hospital",
    blurb: "Keeps everyone healthy. 30 jobs.",
    cost: 800,
    pop: 0,
    jobs: 30,
    joy: 8,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "fire",
    group: "services",
    name: "Fire Station",
    blurb: "Brave firefighters with a red truck.",
    cost: 450,
    pop: 0,
    jobs: 12,
    joy: 5,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "police",
    group: "services",
    name: "Police Station",
    blurb: "Keeps the streets safe.",
    cost: 450,
    pop: 0,
    jobs: 12,
    joy: 5,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "pond",
    group: "fun",
    name: "Pond",
    blurb: "A calm pond with lily pads.",
    cost: 120,
    pop: 0,
    jobs: 0,
    joy: 4,
    needsRoad: false,
    solid: true,
  },
  {
    kind: "ferris",
    group: "fun",
    name: "Ferris Wheel",
    blurb: "A big glowing wheel that turns.",
    cost: 1200,
    pop: 0,
    jobs: 6,
    joy: 12,
    needsRoad: false,
    solid: true,
  },
  {
    kind: "stadium",
    group: "fun",
    name: "Stadium",
    blurb: "Match night! 40 jobs and lots of fun.",
    cost: 2500,
    pop: 0,
    jobs: 40,
    joy: 15,
    needsRoad: true,
    solid: true,
  },
  {
    kind: "mall",
    group: "work",
    name: "Shopping Centre",
    blurb: "Shops for everything.",
    cost: 3000,
    pop: 0,
    jobs: 60,
    joy: 10,
    needsRoad: true,
    solid: true,
    worldOnly: true,
  },
  {
    kind: "exchange",
    group: "services",
    name: "Glome Exchange",
    blurb: "Swap Horizon cash for Glomes.",
    cost: 3000,
    pop: 0,
    jobs: 10,
    joy: 5,
    needsRoad: true,
    solid: true,
    worldOnly: true,
  },
  {
    kind: "jobs",
    group: "services",
    name: "Job Centre",
    blurb: "Pick up jobs and earn cash.",
    cost: 1000,
    pop: 0,
    jobs: 10,
    joy: 2,
    needsRoad: true,
    solid: true,
    worldOnly: true,
  },
];

export const PIECE: Record<Kind, PieceDef> = Object.fromEntries(
  PIECES.map((p) => [p.kind, p]),
) as Record<Kind, PieceDef>;

export type Rot = 0 | 1 | 2 | 3;

export interface Tile {
  kind: Kind;
  /** Which way the front faces: 0 = +z, 1 = +x, 2 = -z, 3 = -x. */
  rot: Rot;
  /** Random number that picks colours and heights, so the city doesn't look copy-pasted. */
  seed: number;
}

export interface City {
  v: 1;
  name: string;
  money: number;
  /** GRID * GRID tiles, row by row (index = y * GRID + x). */
  tiles: (Tile | null)[];
  /** Paydays so far. */
  days: number;
}

export function newCity(name = "My Horizon City"): City {
  return { v: 1, name, money: START_MONEY, tiles: Array(GRID * GRID).fill(null), days: 0 };
}

export const inGrid = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID;
export const idx = (x: number, y: number) => y * GRID + x;

export function tileAt(city: City, x: number, y: number): Tile | null {
  return inGrid(x, y) ? (city.tiles[idx(x, y)] ?? null) : null;
}

/** The 4 neighbours in rot order: +z (y+1), +x, -z (y-1), -x. */
export const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

export function isRoad(city: City, x: number, y: number) {
  return tileAt(city, x, y)?.kind === "road";
}

export function touchesRoad(city: City, x: number, y: number) {
  return DIRS.some(([dx, dy]) => isRoad(city, x + dx, y + dy));
}

/** Point the front of a building at a road next to it, if there is one. */
export function faceRoad(city: City, x: number, y: number, fallback: Rot): Rot {
  if (isRoad(city, x + DIRS[fallback]![0], y + DIRS[fallback]![1])) return fallback;
  const i = DIRS.findIndex(([dx, dy]) => isRoad(city, x + dx, y + dy));
  return i >= 0 ? (i as Rot) : fallback;
}

export type PlaceResult = { ok: true } | { ok: false; reason: string };

export function canPlace(city: City, x: number, y: number, kind: Kind): PlaceResult {
  if (!inGrid(x, y)) return { ok: false, reason: "That's outside the city." };
  const def = PIECE[kind];
  const here = tileAt(city, x, y);
  if (here?.kind === kind)
    return { ok: false, reason: `There's already a ${def.name.toLowerCase()} here.` };
  if (here) return { ok: false, reason: "Bulldoze this spot first." };
  if (def.unique && city.tiles.some((t) => t?.kind === kind))
    return { ok: false, reason: `Your city already has a ${def.name}.` };
  if (city.money < def.cost)
    return { ok: false, reason: `You need ${def.cost - city.money} more coins.` };
  return { ok: true };
}

export function place(
  city: City,
  x: number,
  y: number,
  kind: Kind,
  rot: Rot,
  rng: () => number = Math.random,
): PlaceResult {
  const can = canPlace(city, x, y, kind);
  if (!can.ok) return can;
  const facing = kind === "road" ? 0 : faceRoad(city, x, y, rot);
  city.tiles[idx(x, y)] = { kind, rot: facing, seed: Math.floor(rng() * 1_000_000) };
  city.money -= PIECE[kind].cost;
  return { ok: true };
}

/** Removes whatever is on the tile and pays back part of its price. Returns the refund. */
export function bulldoze(city: City, x: number, y: number): number {
  const here = tileAt(city, x, y);
  if (!here) return 0;
  city.tiles[idx(x, y)] = null;
  const back = Math.floor(PIECE[here.kind].cost * REFUND);
  city.money += back;
  return back;
}

export interface CityStats {
  pop: number;
  jobs: number;
  /** 0 to 100. */
  joy: number;
  /** Coins per payday. */
  income: number;
  /** Homes or workplaces that don't touch a road. */
  unconnected: number;
}

export function cityStats(city: City): CityStats {
  let pop = 0;
  let jobs = 0;
  let joyPoints = 0;
  let unconnected = 0;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const t = tileAt(city, x, y);
      if (!t) continue;
      const def = PIECE[t.kind];
      joyPoints += def.joy;
      if (def.pop === 0 && def.jobs === 0) continue;
      if (def.needsRoad && !touchesRoad(city, x, y)) {
        unconnected++;
        continue;
      }
      pop += def.pop;
      jobs += def.jobs;
    }
  }
  // Happiness starts at 50. Fun places push it up, a crowded city with nothing to do pulls it down.
  const crowd = pop / 40;
  const joy = Math.round(Math.max(0, Math.min(100, 50 + joyPoints * 2 - crowd)));
  const workers = Math.min(pop, jobs);
  const mult = 0.6 + joy / 125; // 0.6x when miserable, 1.4x when everyone is happy
  const income = Math.round((workers * 0.8 + pop * 0.15 + jobs * 0.1) * mult);
  return { pop, jobs, joy, income, unconnected };
}

/** One payday. Returns the coins earned. */
export function payday(city: City): number {
  const { income } = cityStats(city);
  city.money += income;
  city.days += 1;
  return income;
}

/** Turns saved text back into a city. Anything broken gives null. */
export function parseCity(text: string | null): City | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<City>;
    if (raw.v !== 1 || !Array.isArray(raw.tiles) || raw.tiles.length !== GRID * GRID) return null;
    const tiles = raw.tiles.map((t) => {
      if (!t || typeof t !== "object") return null;
      const tile = t as Partial<Tile>;
      if (!tile.kind || !(tile.kind in PIECE)) return null;
      const rot = ([0, 1, 2, 3] as const).includes(tile.rot as Rot) ? (tile.rot as Rot) : 0;
      return { kind: tile.kind, rot, seed: Number(tile.seed) || 0 };
    });
    const money = Number(raw.money);
    return {
      v: 1,
      name:
        typeof raw.name === "string" && raw.name.trim() ? raw.name.slice(0, 40) : "My Horizon City",
      money: Number.isFinite(money) ? Math.max(0, Math.floor(money)) : START_MONEY,
      tiles,
      days: Math.max(0, Math.floor(Number(raw.days) || 0)),
    };
  } catch {
    return null;
  }
}

/** A small ready-made town to start from: a cross of roads with homes, shops and a park. */
export function starterTown(rng: () => number = Math.random): City {
  const city = newCity();
  city.money = 1500;
  const put = (x: number, y: number, kind: Kind, rot: Rot = 0) => {
    city.tiles[idx(x, y)] = { kind, rot, seed: Math.floor(rng() * 1_000_000) };
  };
  const mid = Math.floor(GRID / 2);
  for (let i = 3; i < GRID - 3; i++) {
    put(i, mid, "road");
    put(mid, i, "road");
  }
  for (let i = 5; i < GRID - 5; i++) {
    put(i, mid - 4, "road");
    put(i, mid + 4, "road");
  }
  for (let i = mid - 4; i <= mid + 4; i++) {
    put(5, i, "road");
    put(GRID - 6, i, "road");
  }
  const homes: [number, number][] = [
    [6, mid - 3],
    [7, mid - 3],
    [8, mid - 3],
    [6, mid + 3],
    [7, mid + 3],
    [mid + 2, mid - 3],
    [mid + 3, mid - 3],
    [mid + 2, mid + 3],
  ];
  for (const [x, y] of homes) put(x, y, "house", faceRoad(city, x, y, 0));
  put(mid - 1, mid + 1, "shop", faceRoad(city, mid - 1, mid + 1, 0));
  put(mid + 1, mid - 1, "shop", faceRoad(city, mid + 1, mid - 1, 2));
  put(mid - 1, mid - 1, "apartment", faceRoad(city, mid - 1, mid - 1, 2));
  put(mid + 1, mid + 1, "office", faceRoad(city, mid + 1, mid + 1, 0));
  put(mid - 2, mid + 2, "park");
  put(mid - 2, mid + 3, "park");
  put(mid + 4, mid + 2, "fountain");
  put(mid + 2, mid + 1, "carpark");
  put(mid + 3, mid - 1, "fire", faceRoad(city, mid + 3, mid - 1, 0));
  put(mid - 3, mid + 1, "police", faceRoad(city, mid - 3, mid + 1, 2));
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(rng() * GRID);
    const y = Math.floor(rng() * GRID);
    if (!tileAt(city, x, y) && (x < 4 || y < 4 || x > GRID - 5 || y > GRID - 5)) put(x, y, "tree");
  }
  return city;
}
