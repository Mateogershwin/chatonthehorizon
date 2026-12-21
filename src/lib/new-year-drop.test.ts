import { afterEach, describe, expect, it } from "vitest";
import { canSeeItem, canUseItem, collectionOf, DECORATIONS, isUnreleased, itemInfo, setReleasedDrops } from "./cosmetics";

const NY = DECORATIONS.filter((d) => d.id.startsWith("ny_")).map((d) => d.id);

describe("New Year drop", () => {
  afterEach(() => setReleasedDrops([]));

  it("has six priced decorations in the New Year collection", () => {
    expect(NY).toHaveLength(6);
    for (const id of NY) {
      expect(collectionOf("deco", id)).toBe("ny");
      expect(itemInfo("deco", id).price).toBeGreaterThan(0);
    }
  });

  it("is hidden from everyone but the true owner until released", () => {
    for (const id of NY) {
      expect(isUnreleased("deco", id)).toBe(true);
      expect(canSeeItem("deco", id, { isTrueOwner: false })).toBe(false);
      expect(canSeeItem("deco", id, { isTrueOwner: true })).toBe(true);
      // Co-owners and dev mode have owner powers but still can't wear it yet.
      expect(canUseItem("deco", id, { isOwner: true, isAdmin: true, owned: [`deco:${id}`] })).toBe(false);
      expect(canUseItem("deco", id, { isOwner: true, isTrueOwner: true, owned: [] })).toBe(true);
    }
  });

  it("works like a normal shop item once released", () => {
    setReleasedDrops(["newyear"]);
    const id = NY[0]!;
    expect(canSeeItem("deco", id, {})).toBe(true);
    expect(canUseItem("deco", id, { isOwner: false, owned: [] })).toBe(false);
    expect(canUseItem("deco", id, { isOwner: false, owned: [`deco:${id}`] })).toBe(true);
  });

  it("doesn't touch other items", () => {
    expect(isUnreleased("deco", "hk_spire")).toBe(false);
    expect(canSeeItem("deco", "hk_spire", {})).toBe(true);
  });
});
