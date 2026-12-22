/**
 * The ready-made Horizon World: a big city with districts, an airport just outside it,
 * jobs that pay Horizon cash, and shops to spend it in. Always built from the same seed,
 * so everyone gets the same world.
 */
import { DIRS, faceRoad, idx, type City, type Kind, type Rot } from "./city";

/** Tiles along each side of the world (480 m). */
export const WORLD_GRID = 48;
/** A road every this many tiles. */
const BLOCK = 6;

export const WORLD_SEED = 20261222;

export type District = "downtown" | "shopping" | "homes" | "services" | "fun" | "suburbs";

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function districtAt(x: number, y: number, size = WORLD_GRID): District {
  const c = size / 2;
  const dx = x - c;
  const dy = y - c;
  if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return "downtown";
  if (dx >= 0 && dy < 0) return "shopping";
  if (dx < 0 && dy < 0) return "homes";
  if (dx < 0 && dy >= 0) return "services";
  if (dx >= 0 && dy >= 0 && Math.hypot(dx, dy) < 18) return "fun";
  return "suburbs";
}

/** Builds the Horizon World map. */
export function makeWorld(size = WORLD_GRID): City {
  const r = rng(WORLD_SEED);
  const city: City = {
    v: 1,
    name: "Horizon World",
    money: 0,
    tiles: Array(size * size).fill(null),
    days: 0,
  };
  const put = (x: number, y: number, kind: Kind, rot: Rot = 0) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    city.tiles[idx(x, y)] = { kind, rot, seed: Math.floor(r() * 1_000_000) };
  };
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size ? city.tiles[idx(x, y)] : undefined;
  // roads: a grid, plus a ring road
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j += BLOCK) {
      put(i, j, "road");
      put(j, i, "road");
    }
    put(i, size - 1, "road");
    put(size - 1, i, "road");
  }
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]!;
  const choices: Record<District, readonly Kind[]> = {
    downtown: ["tower", "tower", "office", "office", "hotel", "shop", "apartment"],
    shopping: ["shop", "shop", "shop", "carpark", "apartment", "office", "hotel"],
    homes: ["house", "house", "house", "apartment", "apartment", "shop", "tree"],
    services: ["apartment", "house", "shop", "office", "house"],
    fun: ["shop", "hotel", "apartment", "house", "tree"],
    suburbs: ["house", "house", "house", "house", "tree", "apartment"],
  };
  // fill every block: buildings along the roads, parks and ponds in the middle
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (at(x, y)) continue;
      const d = districtAt(x, y, size);
      const byRoad = DIRS.some(([dx, dy]) => at(x + dx, y + dy)?.kind === "road");
      if (byRoad) put(x, y, pick(choices[d]));
      else
        put(
          x,
          y,
          d === "downtown"
            ? pick(["fountain", "park", "tree"] as const)
            : d === "fun"
              ? pick(["park", "pond", "fountain"] as const)
              : pick(["park", "tree", "tree", "pond"] as const),
        );
    }
  }
  // landmarks, placed on block edges so they touch a road
  const c = Math.floor(size / 2);
  const landmark = (x: number, y: number, kind: Kind) => put(x, y, kind);
  landmark(c + 3, c + 3, "spire"); // the middle of downtown (a block's inner corner)
  landmark(c - 5, c - 5, "exchange");
  landmark(c - 1, c - 5, "jobs");
  landmark(c + 7, c - 11, "mall");
  landmark(c + 13, c - 17, "mall");
  landmark(c + 19, c - 5, "mall");
  landmark(c - 17, c + 7, "hospital");
  landmark(c - 11, c + 7, "fire");
  landmark(c - 5, c + 7, "police");
  landmark(c - 17, c + 13, "school");
  landmark(c - 17, c - 17, "school");
  landmark(c + 7, c + 13, "stadium");
  landmark(c + 9, c + 9, "ferris");
  landmark(c + 13, c + 7, "ferris");
  landmark(c - 11, c + 13, "fire");
  landmark(c + 1, c + 13, "carpark");
  landmark(c - 7, c - 1, "carpark");
  // face everything at a road
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = at(x, y);
      if (t && t.kind !== "road") t.rot = faceRoad(city, x, y, t.rot);
    }
  return city;
}

/** Where the airport sits, just past the south (+z) edge of the map. Metres from the map centre. */
export function airportLayout(size = WORLD_GRID, tile = 10) {
  const edge = (size * tile) / 2;
  return {
    /** Runway centre line runs along x. */
    runway: { x: 0, z: edge + 95, length: 700, width: 34 },
    terminal: { x: -120, z: edge + 40, w: 70, d: 26 },
    /** Where the terminal door is (on the north side, facing the city). */
    door: { x: -120, z: edge + 26.5 },
    /** Planes parked on the apron, nose to the runway. */
    stands: [
      { x: -40, z: edge + 58 },
      { x: 0, z: edge + 58 },
      { x: 40, z: edge + 58 },
    ],
    /** A road from the city to the terminal. */
    road: { x: -120, z0: edge, z1: edge + 26 },
  };
}
