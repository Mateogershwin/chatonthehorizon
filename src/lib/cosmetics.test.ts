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

  it("sells eight original gothic bug-kingdom decorations in the Hollow Knight shelf", () => {
    const ids = ["hk_mothwing", "hk_lantern", "hk_antlers", "hk_thorns", "hk_spores", "hk_wisp", "hk_spire", "hk_silk"];
    for (const id of ids) {
      expect(DECORATIONS.some((d) => d.id === id)).toBe(true);
      expect(collectionOf("deco", id)).toBe("hk");
      expect(itemInfo("deco", id).price).toBeGreaterThan(0);
      expect(isLimited("deco", id)).toBe(false);
    }
  });

  it("sells six headsets in their own collection", () => {
    const ids = DECORATIONS.filter((d) => collectionOf("deco", d.id) === "headset").map((d) => d.id);
    expect(ids).toEqual(["hs_horizon", "hs_pond", "hs_alleycat", "hs_pilot", "hs_mixtape", "hs_scrapyard"]);
    for (const id of ids) {
      expect(itemInfo("deco", id).price).toBeGreaterThan(0);
      expect(canUseItem("deco", id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem("deco", id, { isOwner: false, owned: [`deco:${id}`] })).toBe(true);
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
