import { describe, expect, it } from "vitest";
import {
  GRID,
  GROUPS,
  PIECES,
  PIECE,
  START_MONEY,
  bulldoze,
  cityStats,
  faceRoad,
  newCity,
  parseCity,
  payday,
  place,
  starterTown,
  tileAt,
} from "./city";

const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

describe("Horizon City rules", () => {
  it("charges for building and refunds half when bulldozed", () => {
    const c = newCity();
    expect(place(c, 2, 2, "house", 0).ok).toBe(true);
    expect(c.money).toBe(START_MONEY - PIECE.house.cost);
    expect(bulldoze(c, 2, 2)).toBe(PIECE.house.cost / 2);
    expect(tileAt(c, 2, 2)).toBeNull();
  });

  it("refuses busy tiles, outside tiles, a second spire and things you can't afford", () => {
    const c = newCity();
    c.money = 100000;
    place(c, 1, 1, "road", 0);
    expect(place(c, 1, 1, "house", 0).ok).toBe(false);
    expect(place(c, -1, 0, "road", 0).ok).toBe(false);
    expect(place(c, GRID, 0, "road", 0).ok).toBe(false);
    expect(place(c, 5, 5, "spire", 0).ok).toBe(true);
    expect(place(c, 8, 8, "spire", 0).ok).toBe(false);
    c.money = 5;
    expect(place(c, 9, 9, "house", 0)).toEqual({
      ok: false,
      reason: expect.stringMatching(/more coins/),
    });
  });

  it("only counts homes and jobs that touch a road", () => {
    const c = newCity();
    place(c, 3, 3, "house", 0);
    expect(cityStats(c)).toMatchObject({ pop: 0, unconnected: 1 });
    place(c, 3, 4, "road", 0);
    expect(cityStats(c)).toMatchObject({ pop: 4, unconnected: 0 });
  });

  it("turns new buildings to face the road", () => {
    const c = newCity();
    place(c, 4, 4, "road", 0);
    expect(faceRoad(c, 5, 4, 0)).toBe(3); // road is at -x
    place(c, 5, 4, "shop", 0);
    expect(tileAt(c, 5, 4)?.rot).toBe(3);
  });

  it("pays more when people have jobs and parks to enjoy", () => {
    const c = newCity();
    c.money = 100000;
    for (let x = 0; x < 6; x++) place(c, x, 1, "road", 0);
    place(c, 0, 0, "apartment", 0);
    const homesOnly = cityStats(c).income;
    place(c, 1, 0, "office", 0);
    const withJobs = cityStats(c).income;
    place(c, 3, 3, "fountain", 0);
    const withFun = cityStats(c).income;
    expect(withJobs).toBeGreaterThan(homesOnly);
    expect(withFun).toBeGreaterThan(withJobs);
    const before = c.money;
    expect(payday(c)).toBe(withFun);
    expect(c.money).toBe(before + withFun);
    expect(c.days).toBe(1);
  });

  it("saves and loads, and ignores broken saves", () => {
    const c = starterTown(seeded(3));
    const back = parseCity(JSON.stringify(c));
    expect(back).toEqual(c);
    expect(parseCity(null)).toBeNull();
    expect(parseCity("{nope")).toBeNull();
    expect(parseCity(JSON.stringify({ v: 1, tiles: [] }))).toBeNull();
    const bad = {
      ...c,
      money: -50,
      tiles: c.tiles.map((t, i) => (i === 0 ? { kind: "castle" } : t)),
    };
    const fixed = parseCity(JSON.stringify(bad))!;
    expect(fixed.money).toBe(0);
    expect(fixed.tiles[0]).toBeNull();
  });

  it("puts every piece in a build bar group", () => {
    const groups = new Set(GROUPS.map((g) => g.id));
    for (const p of PIECES) expect(groups.has(p.group)).toBe(true);
    expect(new Set(PIECES.map((p) => p.kind)).size).toBe(PIECES.length);
  });

  it("starter town is a working little town", () => {
    const c = starterTown(seeded(9));
    const s = cityStats(c);
    expect(s.pop).toBeGreaterThan(0);
    expect(s.jobs).toBeGreaterThan(0);
    expect(s.unconnected).toBe(0);
    expect(s.income).toBeGreaterThan(0);
  });
});

describe("Horizon World map", () => {
  it("is big, full and every home or workplace touches a road", async () => {
    const { makeWorld, WORLD_GRID } = await import("./world");
    const { setGrid, CITY_GRID } = await import("./city");
    setGrid(WORLD_GRID);
    try {
      const w = makeWorld();
      expect(w.tiles.length).toBe(WORLD_GRID * WORLD_GRID);
      expect(w.tiles.every((t) => t)).toBe(true);
      const s = cityStats(w);
      expect(s.unconnected).toBe(0);
      expect(s.pop).toBeGreaterThan(2000);
      const kinds = new Set(w.tiles.map((t) => t!.kind));
      for (const k of ["mall", "exchange", "jobs", "spire", "stadium", "ferris", "fire", "police"])
        expect(kinds.has(k as never)).toBe(true);
      // the same every time
      expect(makeWorld()).toEqual(w);
    } finally {
      setGrid(CITY_GRID);
    }
  });
});

describe("Horizon World shop", () => {
  it("adds up a basket and knows one-off buys", async () => {
    const { basketTotal, isOneOff, ITEMS } = await import("./shop");
    expect(basketTotal(["icecream", "cola"])).toBe(ITEMS.icecream.price + ITEMS.cola.price);
    expect(isOneOff("jetpack")).toBe(true);
    expect(isOneOff("icecream")).toBe(false);
  });
});

describe("people indoors", () => {
  it("talk about the place they're in", async () => {
    const { ROOM_LINES, roomLines } = await import("./interiors");
    for (const lines of Object.values(ROOM_LINES)) expect(lines.length).toBeGreaterThan(0);
    expect(roomLines("jobs", 81).every((l) => ROOM_LINES.jobs.includes(l))).toBe(true);
    expect(ROOM_LINES.jobs.some((l) => /siren/i.test(l))).toBe(false);
  });
});

describe("lobby messages", () => {
  it("round-trip a position and refuse junk", async () => {
    const { packState, readState } = await import("./lobby");
    const s = {
      x: 1.234,
      y: 0,
      z: -5,
      yaw: 1,
      kind: "drive" as const,
      place: "street",
      moving: true,
    };
    const r = readState(packState("abc", s));
    expect(r?.id).toBe("abc");
    expect(r?.state.kind).toBe("drive");
    expect(r?.state.x).toBeCloseTo(1.23);
    expect(readState({ id: "x", s: [NaN, 0, 0, 0, 0, 0], p: "street" })).toBeNull();
    expect(readState({ id: "x", s: [0, 0, 0, 0, 9, 0], p: "street" })).toBeNull();
    expect(readState({ id: "x", s: [0, 0, 0, 0, 0, 0], p: "<b>" })).toBeNull();
  });
});

describe("Horizon World lands", () => {
  it("sit outside the city with reachable treasures", async () => {
    const { makeLands, TREASURES_PER_LAND } = await import("./lands");
    const { lands, solids } = makeLands();
    expect(lands).toHaveLength(4);
    for (const l of lands) {
      expect(Math.hypot(l.center.x, l.center.z) - l.radius).toBeGreaterThan(300);
      expect(Math.abs(l.center.x) + l.radius).toBeLessThan(1580);
      expect(Math.abs(l.center.z) + l.radius).toBeLessThan(1580);
      expect(l.treasures).toHaveLength(TREASURES_PER_LAND);
      expect(l.people.length).toBeGreaterThan(0);
      for (const t of l.treasures) {
        const x = l.center.x + t.position.x;
        const z = l.center.z + t.position.z;
        expect(solids.some((s) => Math.abs(x - s.x) < s.hw && Math.abs(z - s.z) < s.hd)).toBe(
          false,
        );
      }
    }
  });
});
