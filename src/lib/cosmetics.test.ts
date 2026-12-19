import { describe, expect, it } from "vitest";
import { canUseItem, DECORATIONS, EFFECTS, FRAMES, itemInfo, NAMEPLATES, PLUS_GBP_MONTHLY, PLUS_PRICE } from "./cosmetics";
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

  it("prices HorizonPLUS at 2000 Glomes", () => {
    expect(PLUS_PRICE).toBe(2000);
  });

  it("prices real-money HorizonPLUS at £4 a month", () => {
    expect(PLUS_GBP_MONTHLY).toBe(4);
  });

  it("lets admins hand out every badge, with owner-only powers kept separate", () => {
    for (const id of ["dev", "staff", "bug", "og", "plus"] as const) expect(GRANTABLE_BADGES).toContain(id);
    expect(GRANTABLE_BADGES).not.toContain("art");
    expect(POWER_BADGES).toEqual(["admin", "coowner", "devmode"]);
  });

  it("includes every requested badge", () => {
    const ids = BADGES.map((b) => b.id);
    for (const id of ["owner", "bug", "art", "og", "admin", "dev", "staff", "plus"]) expect(ids).toContain(id);
  });
});
