import { describe, expect, it } from "vitest";
import { badgeForUser, equippedPlusTier, findBadge, GRANTABLE_BADGES, PLUS_BASE_TIER, PLUS_TIERS, plusTierFor, POWER_BADGES, SHOP_BADGES } from "./badges";

const granted = "2026-01-15T12:00:00.000Z";
const at = (date: string) => new Date(`${date}T12:00:00.000Z`);

describe("HorizonPLUS tenure badges", () => {
  it("keeps the base emblem before one month", () => {
    expect(plusTierFor(granted, at("2026-02-14")).id).toBe("standard");
  });
  it("unlocks Bronze at one month", () => {
    expect(plusTierFor(granted, at("2026-02-15")).id).toBe("bronze");
  });
  it("unlocks Silver at three months", () => {
    expect(plusTierFor(granted, at("2026-04-15")).id).toBe("silver");
  });
  it("unlocks Gold at six months", () => {
    expect(plusTierFor(granted, at("2026-07-15")).id).toBe("gold");
  });
  it("unlocks Platinum at one year", () => {
    expect(plusTierFor(granted, at("2027-01-15")).id).toBe("platinum");
  });
  it("unlocks Diamond at two years", () => {
    expect(plusTierFor(granted, at("2028-01-15")).id).toBe("diamond");
  });
  it("unlocks Emerald at three years", () => {
    expect(plusTierFor(granted, at("2029-01-15")).id).toBe("emerald");
  });
  it("unlocks Ruby at four years", () => {
    expect(plusTierFor(granted, at("2030-01-15")).id).toBe("ruby");
  });
  it("unlocks Opal at five years", () => {
    expect(plusTierFor(granted, at("2031-01-15")).id).toBe("opal");
  });
});

describe("owner PLUS selection", () => {
  it.each([PLUS_BASE_TIER, ...PLUS_TIERS])("equips $name without waiting for tenure", (tier) => {
    const user = { user_badges: [{ badge: "plus", expires_at: null, granted_at: granted, plus_tier: tier.id }] };
    expect(equippedPlusTier(user, at("2026-01-16")).id).toBe(tier.id);
    expect(badgeForUser("plus", user)?.name).toBe(tier.months ? `HorizonPLUS ${tier.name}` : "HorizonPLUS");
  });
  it("keeps automatic milestones when no selection is saved", () => {
    expect(equippedPlusTier({ user_badges: [{ badge: "plus", expires_at: null, granted_at: granted }] }, at("2026-04-15")).id).toBe("silver");
  });
});

describe("shop badges", () => {
  it("no longer has the Glome milestone badges", () => {
    expect(findBadge("glome_master")).toBeUndefined();
    expect(findBadge("glome_king")).toBeUndefined();
  });
  it("lists buyable badges cheapest first, each with a price", () => {
    expect(SHOP_BADGES.map((b) => b.id)).toEqual(["shop_sprout", "shop_heart", "shop_bolt", "shop_moon", "shop_flame", "shop_diamond"]);
    expect(SHOP_BADGES.every((b) => b.shop.price > 0)).toBe(true);
  });
  it("can't be handed out by admins", () => {
    expect(SHOP_BADGES.some((b) => GRANTABLE_BADGES.includes(b.id) || POWER_BADGES.includes(b.id))).toBe(false);
  });
});
