import { describe, expect, it } from "vitest";
import {
  countdownLabel,
  daysToChristmas,
  isChristmasSeason,
  isFestiveMessage,
} from "./christmas-snow";
import { catalog, itemInfo, missingShopRows, setShopRows, collectionOf } from "@/lib/cosmetics";

describe("Christmas season extras", () => {
  it("is Christmas season from 1 December until the collection leaves the shop", () => {
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 21))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 6, 12))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 8))).toBe(false);
  });

  it("counts down to Christmas", () => {
    expect(daysToChristmas(new Date(2026, 11, 21, 13))).toBe(4);
    expect(countdownLabel(new Date(2026, 11, 24))).toBe("Christmas is tomorrow! 🎅");
    expect(countdownLabel(new Date(2026, 11, 25, 20))).toBe("Merry Christmas! 🎄");
    expect(countdownLabel(new Date(2027, 0, 2))).toBe("Happy holidays! ❄");
  });

  it("spots festive messages", () => {
    expect(isFestiveMessage("Merry Christmas everyone!")).toBe(true);
    expect(isFestiveMessage("merry xmas")).toBe(true);
    expect(isFestiveMessage("HO HO HO")).toBe(true);
    expect(isFestiveMessage("christmas is soon")).toBe(false);
  });
});

describe("new Christmas items", () => {
  const added: [Parameters<typeof catalog>[0], string][] = [
    ["deco", "xm_mistletoe"],
    ["deco", "xm_baubles"],
    ["deco", "xm_snowman"],
    ["deco", "xm_gingerbread"],
    ["fx", "xm_cocoa"],
    ["fx", "xm_cookies"],
    ["plate", "xm_fireplace"],
    ["plate", "xm_snowyroof"],
    ["frame", "xm_peppermint"],
    ["name", "xm_icing"],
  ];

  it("are priced, limited Christmas items", () => {
    setShopRows([]);
    for (const [kind, id] of added) {
      expect(catalog(kind).some((it) => it.id === id)).toBe(true);
      expect(itemInfo(kind, id).price).toBeGreaterThan(0);
      expect(collectionOf(kind, id)).toBe("xmas");
    }
  });

  it("lists priced items without a shop row so an admin's browser can add them", () => {
    setShopRows([{ id: "deco:xm_mistletoe", price: 777, rarity: "Rare", exclusive: false }]);
    const keys = missingShopRows().map((m) => m.key);
    expect(keys).toContain("deco:xm_baubles");
    expect(keys).not.toContain("deco:xm_mistletoe");
    expect(keys).not.toContain("deco:crown");
    setShopRows([]);
  });
});
