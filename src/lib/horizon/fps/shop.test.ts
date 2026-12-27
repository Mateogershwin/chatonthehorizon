import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  BOXES,
  BOX_IDS,
  BUNDLES,
  BUNDLE_IDS,
  CATALOG,
  MOST_BOXES,
  RARITIES,
  RARITY,
  bundleDeal,
  itemInfo,
  mostBoxes,
  oddsFor,
  EFFECT_IDS,
  usable,
} from "./catalog";
import { EMOTES, EMOTE_IDS, FREE_EMOTES, emotePages, poseAt } from "./emotes";
import { MOVES, type MoveId } from "./moves";
import { openBoxes } from "./rewards";
import { Match, idle } from "./sim";
import { LOOKS, LOOK_IDS, ownedSkins } from "./skins";
import {
  DEFAULT_LOADOUT,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  carries,
  carry,
  cleanLoadout,
} from "./weapons";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

const sql = readFileSync("docs/database/duskfire_shop.sql", "utf8");
const weapons = [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS];

describe("the shop list", () => {
  it("is the same in the database file", () => {
    const rows = [...sql.matchAll(/\('(\w+:\w+)', '(\w+)', '(\w+)'\)/g)].map((m) => m.slice(1, 4));
    expect(rows.sort()).toEqual(CATALOG.map((x) => [x.item, x.kind, x.rarity]).sort());
  });
  it("has the same prices and odds in the database file", () => {
    for (const r of RARITIES) expect(sql).toContain(`WHEN '${r}' THEN ${RARITY[r].price}`);
    for (const id of BOX_IDS) {
      const { price, kinds, odds } = BOXES[id];
      const list = kinds.map((k) => `'${k}'`).join(", ");
      expect(sql).toContain(
        `('${id}', ${price}, ARRAY[${list}], ${RARITIES.map((r) => odds[r]).join(", ")})`,
      );
      expect(RARITIES.reduce((n, r) => n + odds[r], 0)).toBe(100);
    }
  });
  it("has a skin for every weapon", () => {
    const made = LOOK_IDS.flatMap((id) => LOOKS[id].weapon ?? []);
    expect([...new Set(made)].sort()).toEqual([...weapons].sort());
  });
});

describe("Glome bundles", () => {
  it("are the same in the database file", () => {
    for (const id of BUNDLE_IDS) {
      const { items, each, back } = BUNDLES[id];
      const list = items.map((x) => `'${x}'`).join(", ");
      expect(sql).toContain(`('${id}', ARRAY[${list}], ${each}, ${back})`);
    }
  });
  it("only hold legendary skins, cost less than one by one and never pay out", () => {
    for (const id of BUNDLE_IDS) {
      const b = BUNDLES[id];
      for (const x of b.items)
        expect(itemInfo(x)).toMatchObject({ kind: "skin", rarity: "legendary" });
      const { price, back, apart } = bundleDeal(b, []);
      expect(price).toBeLessThan(apart);
      expect(back).toBeLessThan(price);
    }
  });
  it("don't charge for skins you have", () => {
    expect(bundleDeal(BUNDLES.rush, ["skin:akglome"])).toEqual({
      left: 1,
      price: 1000,
      back: 125,
      apart: 1200,
    });
    expect(bundleDeal(BUNDLES.rush, BUNDLES.rush.items).price).toBe(0);
  });
});

describe("box odds", () => {
  it("shares out the chance of a rarity you've finished", () => {
    const commons = CATALOG.filter((x) => x.rarity === "common").map((x) => x.item);
    const odds = oddsFor(BOXES.box1, commons)!;
    expect(odds.common).toBe(0);
    expect(odds.rare).toBeCloseTo(80);
    expect(odds.legendary).toBeCloseTo(100 / 30);
  });
  it("closes a box when there's nothing left in it", () => {
    const looks = CATALOG.filter((x) => x.look).map((x) => x.item);
    expect(oddsFor(BOXES.skin, looks)).toBeNull();
    expect(oddsFor(BOXES.box3, looks)).not.toBeNull();
  });
});

describe("carrying a weapon", () => {
  it("puts each of them in its own slot and leaves the rest", () => {
    for (const id of weapons) {
      const next = carry(DEFAULT_LOADOUT, id);
      expect(carries(next, id)).toBe(true);
      expect(cleanLoadout(next)).toEqual(next);
      const kept = [next.primary, next.secondary, next.melee].filter((x) =>
        carries(DEFAULT_LOADOUT, x),
      );
      expect(kept.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("the owner", () => {
  it("can use every look, effect and emote, Christmas ones too", () => {
    const all = usable([], true);
    for (const id of LOOK_IDS)
      if (id !== "standard" && !LOOKS[id].loan) expect(all).toContain(`${LOOKS[id].kind}:${id}`);
    for (const id of EFFECT_IDS) expect(all).toContain(`effect:${id}`);
    for (const id of EMOTE_IDS) if (EMOTES[id].rarity) expect(all).toContain(`emote:${id}`);
    expect(new Set(all).size).toBe(all.length);
  });
  it("is the only one who can", () => {
    expect(usable(["wrap:koi"], false)).toEqual(["wrap:koi"]);
  });
});

describe("opening several boxes", () => {
  it("stops at ten, at what you can pay for and at what's left", () => {
    expect(mostBoxes(BOXES.box1, [], 5000)).toBe(MOST_BOXES);
    expect(mostBoxes(BOXES.box1, [], 399)).toBe(3);
    expect(mostBoxes(BOXES.box1, [], 0)).toBe(0);
    const all = CATALOG.map((x) => x.item);
    const rare = CATALOG.filter((x) => x.rarity === "rare").map((x) => x.item);
    expect(
      mostBoxes(
        BOXES.box3,
        all.filter((x) => x !== rare[0] && x !== rare[1]),
        5000,
      ),
    ).toBe(2);
    // a box with no commons in it can't be opened for the commons that are left
    const commons = CATALOG.filter((x) => x.rarity === "common").map((x) => x.item);
    expect(
      mostBoxes(
        BOXES.box3,
        all.filter((x) => !commons.includes(x)),
        5000,
      ),
    ).toBe(0);
  });
  it("keeps what was opened when one fails", async () => {
    rpc.mockResolvedValueOnce({ data: { item: "wrap:koi" }, error: null });
    rpc.mockResolvedValueOnce({ data: null, error: new Error("Not enough Glomes") });
    const { items, error } = await openBoxes("box1", 3);
    expect(items).toEqual(["wrap:koi"]);
    expect(error).toEqual(new Error("Not enough Glomes"));
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe("skins", () => {
  it("only go on their own weapon, and only when owned", () => {
    const wish = { rifle: "dragon", flamer: "dragon", bow: "koi", knife: "frostshard" };
    expect(ownedSkins(wish, ["skin:dragon", "wrap:koi"], weapons)).toEqual({
      flamer: "dragon",
      bow: "koi",
    });
  });
});

describe("emotes", () => {
  const start = () => {
    const m = new Match("teams", "easy", { name: "Me", loadout: DEFAULT_LOADOUT });
    m.countdown = 0;
    for (const f of m.fighters) f.safe = 99;
    m.step(1 / 60, { ...idle(), emote: "stretch" });
    return m;
  };
  it("carry on until you move", () => {
    const m = start();
    for (let i = 0; i < 300; i++) m.step(1 / 60, idle());
    expect(m.fighters[0]!.emote?.id).toBe("stretch");
    m.step(1 / 60, { ...idle(), mz: 1 });
    expect(m.fighters[0]!.emote).toBeNull();
  });
  it("end by themselves when they only play once", () => {
    const m = start();
    m.step(1 / 60, { ...idle(), emote: "wave" });
    for (let i = 0; i < 60 * (EMOTES.wave.time + 0.2); i++) m.step(1 / 60, idle());
    expect(m.fighters[0]!.emote).toBeNull();
  });
  it("always give the robot a real pose, and every dance is free", () => {
    for (const id of EMOTE_IDS) if (EMOTES[id].kind !== "move") expect(FREE_EMOTES).toContain(id);
    for (const id of EMOTE_IDS)
      for (let t = 0; t < 12; t += 0.13)
        expect(Object.values(poseAt(id, t)).flat().every(Number.isFinite)).toBe(true);
  });
  it("go round without a jump", () => {
    // a whole turn is back where it was
    const apart = (x: number, y: number) =>
      Math.min(...[0, 1, 2].map((n) => Math.abs(Math.abs(x - y) - n * Math.PI * 2)));
    const jumps: string[] = [];
    for (const id of Object.keys(MOVES) as MoveId[]) {
      const end = EMOTES[id].time * 2;
      const [a, b] = [poseAt(id, end - 0.004), poseAt(id, end + 0.004)];
      for (const k of Object.keys(a) as (keyof typeof a)[]) {
        const [x, y] = [[a[k]].flat(), [b[k]].flat()];
        if (x.some((v, i) => apart(v, y[i]!) > 0.1)) jumps.push(`${id} ${k}`);
      }
    }
    expect(jumps).toEqual([]);
  });
  it("all fit in the menu, ten to a page", () => {
    const pages = emotePages(EMOTE_IDS);
    expect(pages.map((p) => p.name)).toEqual(["Dances", "Cheeky", "Moves"]);
    expect(pages.flatMap((p) => p.ids)).toHaveLength(EMOTE_IDS.length);
  });
});
