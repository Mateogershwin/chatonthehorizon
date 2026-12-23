import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canUseItem, collectionOf, DECORATIONS, MATERIALS, NAME_STYLES, isLimited, limitedOnSale, EFFECTS, FRAMES, itemInfo, NAMEPLATES, PLUS_GBP_MONTHLY, PLUS_PRICE } from "./cosmetics";
import { BADGES, GRANTABLE_BADGES, POWER_BADGES } from "./badges";

describe("Horizon cosmetics", () => {
  it("has at least 20 of each cosmetic type", () => {
    expect(DECORATIONS.length).toBeGreaterThanOrEqual(20);
    expect(EFFECTS.length).toBeGreaterThanOrEqual(20);
    expect(NAMEPLATES.length).toBeGreaterThanOrEqual(20);
    expect(FRAMES.length).toBeGreaterThanOrEqual(20);
  });

  it("lets the owner use a legendary item for free without owning it", () => {
    expect(itemInfo("deco", "prime").price).toBe(1500);
    expect(canUseItem("deco", "prime", { isOwner: true, owned: [] })).toBe(true);
  });

  it("locks premium items for regular users until they own them", () => {
    expect(canUseItem("fx", "sunrise", { isOwner: false, owned: [] })).toBe(false);
    expect(canUseItem("fx", "sunrise", { isOwner: false, owned: ["fx:sunrise"] })).toBe(true);
  });

  it("keeps free items usable by everyone", () => {
    expect(canUseItem("plate", "ocean", { isOwner: false, owned: [] })).toBe(true);
  });

  it("sells a limited Christmas collection, with lights, for Glomes until early January", () => {
    expect(DECORATIONS.find((d) => d.id === "xm_lights")?.name).toBe("Christmas Lights");
    const xmas = [
      ...DECORATIONS.map((d) => ["deco", d.id] as const),
      ...EFFECTS.map((d) => ["fx", d.id] as const),
      ...NAMEPLATES.map((d) => ["plate", d.id] as const),
      ...FRAMES.map((d) => ["frame", d.id] as const),
      ...MATERIALS.map((d) => ["mat", d.id] as const),
      ...NAME_STYLES.map((d) => ["name", d.id] as const),
    ].filter(([k, id]) => collectionOf(k, id) === "xmas");
    expect(xmas.length).toBeGreaterThanOrEqual(16);
    expect(xmas.some(([k]) => k === "mat")).toBe(true);
    expect(xmas.some(([k]) => k === "name")).toBe(true);
    for (const [k, id] of xmas) {
      expect(isLimited(k, id)).toBe(true);
      expect(itemInfo(k, id).price).toBeGreaterThan(0);
      expect(canUseItem(k, id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem(k, id, { isOwner: false, owned: [`${k}:${id}`] })).toBe(true);
    }
    expect(limitedOnSale(Date.parse("2026-12-25T12:00:00Z"))).toBe(true);
    expect(limitedOnSale(Date.parse("2027-01-06T23:30:00Z"))).toBe(true);
    expect(limitedOnSale(Date.parse("2027-01-07T00:00:00Z"))).toBe(false);
  });

  it("sells the Ramen Bowl decoration all year round", () => {
    expect(DECORATIONS.find((d) => d.id === "ramen")?.name).toBe("Ramen Bowl");
    expect(itemInfo("deco", "ramen")).toMatchObject({ rarity: "Epic", price: 900 });
    expect(collectionOf("deco", "ramen")).toBe("food");
    expect(isLimited("deco", "ramen")).toBe(false);
    expect(canUseItem("deco", "ramen", { isOwner: false, owned: [] })).toBe(false);
    expect(canUseItem("deco", "ramen", { isOwner: false, owned: ["deco:ramen"] })).toBe(true);
  });

  it("sells six food decorations priced around the Ramen Bowl", () => {
    const prices = { food_dumplings: 900, food_sushi: 900, food_pizza: 900, food_boba: 1500, food_onigiri: 500, food_dango: 500 };
    expect(DECORATIONS.filter((d) => d.id.startsWith("food_")).map((d) => d.id).sort()).toEqual(Object.keys(prices).sort());
    for (const [id, price] of Object.entries(prices)) {
      expect(itemInfo("deco", id)?.price).toBe(price);
      expect(isLimited("deco", id)).toBe(false);
      expect(canUseItem("deco", id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem("deco", id, { isOwner: false, owned: [`deco:${id}`] })).toBe(true);
    }
  });

  it("names every animation, because the production build drops shorthands without a name", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const words = /^(infinite|linear|ease|ease-in|ease-out|ease-in-out|alternate|reverse|both|forwards|backwards|[\d.]+m?s|[\d.]+)$/;
    const nameless = [...css.matchAll(/animation:\s*([^;{}]+);/g)]
      .map((m) => m[1]!.trim())
      .filter((v) => v.replace(/(steps|cubic-bezier)\([^)]*\)/g, "").split(/\s+/).filter(Boolean).every((w) => words.test(w)));
    expect(nameless).toEqual([]);
  });

  it("sells eight original gothic bug-kingdom decorations in the Hollow Knight shelf", () => {
    const ids = ["hk_mothwing", "hk_lantern", "hk_antlers", "hk_thorns", "hk_spores", "hk_wisp", "hk_spire", "hk_silk"];
    for (const id of ids) {
      expect(DECORATIONS.some((d) => d.id === id)).toBe(true);
      expect(collectionOf("deco", id)).toBe("hk");
      expect(itemInfo("deco", id).price).toBeGreaterThan(0);
      expect(isLimited("deco", id)).toBe(false);
    }
  });

  it("prices HorizonPLUS at 2000 Glomes", () => {
    expect(PLUS_PRICE).toBe(2000);
  });

  it("prices real-money HorizonPLUS at £4 a month", () => {
    expect(PLUS_GBP_MONTHLY).toBe(4);
  });

  it("lets admins hand out every badge, with owner-only powers kept separate", () => {
    for (const id of ["dev", "staff", "bug", "og", "plus"] as const) expect(GRANTABLE_BADGES).toContain(id);
    expect(POWER_BADGES).toEqual(["admin", "coowner", "devmode"]);
  });

  it("includes every requested badge", () => {
    const ids = BADGES.map((b) => b.id);
    for (const id of ["owner", "bug", "og", "admin", "dev", "staff", "plus"]) expect(ids).toContain(id);
  });
});
