import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOXES, BOX_IDS, CATALOG, RARITIES, RARITY, oddsFor } from "./catalog";
import { EMOTES, EMOTE_IDS, FREE_EMOTES, poseAt } from "./emotes";
import { Match, idle } from "./sim";
import { LOOKS, LOOK_IDS, ownedSkins } from "./skins";
import { DEFAULT_LOADOUT, MELEE_IDS, PRIMARIES, SECONDARIES } from "./weapons";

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
  it("has one skin for every weapon", () => {
    const made = LOOK_IDS.flatMap((id) => LOOKS[id].weapon ?? []);
    expect(made.sort()).toEqual([...weapons].sort());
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
  it("always give the robot a real pose, and three are free", () => {
    expect(FREE_EMOTES).toHaveLength(3);
    for (const id of EMOTE_IDS)
      for (let t = 0; t < 12; t += 0.13)
        expect(Object.values(poseAt(id, t)).flat().every(Number.isFinite)).toBe(true);
  });
});
