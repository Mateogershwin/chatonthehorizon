import { afterEach, describe, expect, it } from "vitest";
import { ANNIV_ENDS, catalog, collectionOf, COLLECTIONS, DECORATIONS, groupByCollection, itemInfo, setReleasedDrops, setShopRows, shopCollections } from "./cosmetics";

const DEC_23 = Date.parse("2026-12-23T12:00:00Z");
const ids = (opts = {}, now = DEC_23) => shopCollections(opts, now).map((c) => c.id);

describe("avatar decoration collections", () => {
  afterEach(() => {
    setReleasedDrops([]);
    setShopRows([]);
  });

  it("puts every decoration in exactly one collection", () => {
    const grouped = groupByCollection("deco", DECORATIONS).flatMap((c) => c.items.map((it) => it.id));
    expect([...grouped].sort()).toEqual(DECORATIONS.map((d) => d.id).sort());
  });

  it("names the collections Steve asked for", () => {
    const names = COLLECTIONS.map((c) => c.name);
    for (const n of ["Minions", "Mario & Kirby", "Horizon 50th Anniversary", "First Christmas with Horizon", "Food"]) expect(names).toContain(n);
  });

  it("gathers the Ramen Bowl and food_ items under Food", () => {
    const food = groupByCollection("deco", [{ id: "ramen" }, { id: "food_sushi" }, { id: "koi" }]).find((c) => c.id === "food");
    expect(food?.items.map((it) => it.id)).toEqual(["ramen", "food_sushi"]);
  });

  it("puts every kind of aq_ item under Aquatic", () => {
    const items = [["fx", "aq_leap", 1400], ["deco", "aq_swirl", 900], ["deco", "aq_dolphins", 1500], ["frame", "aq_waves", 800]] as const;
    for (const [kind, id, price] of items) {
      expect(catalog(kind).some((it) => it.id === id)).toBe(true);
      expect(collectionOf(kind, id)).toBe("aqua");
      expect(itemInfo(kind, id).price).toBe(price);
    }
  });

  it("lists what the shop sells, without vault, owner or admin items", () => {
    expect(ids()).toEqual(["anniv", "xmas", "aqua", "food", "mn", "mk", "hk", "classic"]);
  });

  it("shows New Year to the true owner only, until it's released", () => {
    expect(ids({ isTrueOwner: true })).toContain("ny");
    setReleasedDrops(["newyear"]);
    expect(ids()).toContain("ny");
  });

  it("drops the anniversary once its week is over", () => {
    expect(ids({}, ANNIV_ENDS.getTime())).not.toContain("anniv");
  });

  it("leaves out items an admin took off sale", () => {
    const food = DECORATIONS.filter((d) => d.id === "ramen" || d.id.startsWith("food_"));
    setShopRows(food.map((d) => ({ id: `deco:${d.id}`, price: 900, rarity: "Epic", exclusive: false, hidden: true })));
    expect(ids()).not.toContain("food");
  });
});
