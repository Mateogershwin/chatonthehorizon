import { afterEach, describe, expect, it } from "vitest";
import { canUseItem, collectionOf, itemInfo, setShopRows } from "./cosmetics";

describe("live shop rows", () => {
  afterEach(() => setShopRows([]));

  it("uses built-in prices when the database has no row", () => {
    expect(itemInfo("deco", "prime")).toMatchObject({ price: 1500, rarity: "Legendary", hidden: false });
  });

  it("uses the admin's price, rarity and off-sale flag", () => {
    setShopRows([{ id: "deco:prime", price: 700, rarity: "Epic", exclusive: false, hidden: true }]);
    expect(itemInfo("deco", "prime")).toMatchObject({ price: 700, rarity: "Epic", hidden: true });
  });

  it("price 0 makes an item free for everyone", () => {
    setShopRows([{ id: "deco:prime", price: 0, rarity: "Rare", exclusive: false }]);
    expect(itemInfo("deco", "prime").rarity).toBe("Free");
    expect(canUseItem("deco", "prime", { isOwner: false, owned: [] })).toBe(true);
  });

  it("owner exclusives need owning", () => {
    setShopRows([{ id: "deco:neon", price: 0, rarity: "Rare", exclusive: true }]);
    expect(collectionOf("deco", "neon")).toBe("owner");
    expect(canUseItem("deco", "neon", { isOwner: false, owned: [] })).toBe(false);
    expect(canUseItem("deco", "neon", { isOwner: false, owned: ["deco:neon"] })).toBe(true);
  });
});
