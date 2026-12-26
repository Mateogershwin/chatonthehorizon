import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_ITEMS, CATALOG } from "./catalog";
import { readCard } from "./hub-net";
import { PASSES, PASS_IDS, passItem, passOf, passPrice } from "./passes";
import { LOOKS, itemOf } from "./skins";

const sql = readFileSync("docs/database/duskfire_shop.sql", "utf8");
const looks = PASS_IDS.flatMap((id) => PASSES[id].looks);

describe("passes", () => {
  it("cost and hold the same in the app and in the database", () => {
    for (const id of PASS_IDS) {
      const items = PASSES[id].looks.map((l) => `'${itemOf(l)}'`).join(", ");
      expect(sql).toContain(`('${id}', ${PASSES[id].price}, ARRAY[${items}])`);
    }
  });
  it("have skins that the shop and boxes never give", () => {
    expect(new Set(looks).size).toBe(looks.length);
    for (const l of looks) {
      expect(LOOKS[l], l).toBeDefined();
      expect(LOOKS[l].rarity, l).toBeUndefined();
      expect(
        CATALOG.some((i) => i.item === itemOf(l)),
        l,
      ).toBe(false);
      expect(ALL_ITEMS).toContain(itemOf(l));
    }
    for (const id of PASS_IDS) expect(ALL_ITEMS).toContain(passItem(id));
  });
  it("show the best one on the name tag", () => {
    expect(passOf([])).toBeNull();
    expect(passOf(["pass:prime"])).toBe("prime");
    expect(passOf(["pass:prime", "pass:aurum"])).toBe("aurum");
  });
  it("take what you paid for Prime off Aurum", () => {
    expect(passPrice("aurum", [])).toBe(3500);
    expect(passPrice("aurum", ["pass:prime"])).toBe(2000);
    expect(passPrice("prime", [])).toBe(1500);
  });
  it("only take a real pass from another player", () => {
    const card = { name: "A", pass: "aurum" };
    expect(readCard(card)?.pass).toBe("aurum");
    expect(readCard({ ...card, pass: "df-x" })?.pass).toBeNull();
  });
});
