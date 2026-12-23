import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ANNIV_ENDS, ANNIV_STARTS, anniversaryPhase, canUseItem, catalog, collectionOf, ITEM_KINDS, itemInfo } from "./cosmetics";

const AN = ITEM_KINDS.flatMap((kind) => catalog(kind).filter((it) => it.id.startsWith("an_")).map((it) => [kind, it.id] as const));
const sql = readFileSync("docs/database/anniversary_decorations.sql", "utf8");

describe("50-day anniversary", () => {
  it("opens on day 50, counting 7 November 2026 as day 1", () => {
    const day = (ANNIV_STARTS.getTime() - Date.UTC(2026, 10, 7)) / 86_400_000 + 1;
    expect(day).toBe(50);
  });

  it("is only open for the anniversary week", () => {
    expect(anniversaryPhase(ANNIV_STARTS.getTime() - 1)).toBe("soon");
    expect(anniversaryPhase(ANNIV_STARTS.getTime())).toBe("open");
    expect(anniversaryPhase(ANNIV_ENDS.getTime() - 1)).toBe("open");
    expect(anniversaryPhase(ANNIV_ENDS.getTime())).toBe("over");
  });

  it("has items of every kind that must be owned to wear", () => {
    expect(AN).toHaveLength(15);
    expect(new Set(AN.map(([kind]) => kind)).size).toBe(ITEM_KINDS.length);
    for (const [kind, id] of AN) {
      expect(collectionOf(kind, id)).toBe("anniv");
      expect(canUseItem(kind, id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem(kind, id, { isOwner: false, owned: [`${kind}:${id}`] })).toBe(true);
    }
  });

  it("matches the prices and dates in the database file", () => {
    for (const [kind, id] of AN) {
      const { price, rarity } = itemInfo(kind, id);
      expect(sql).toContain(`('${kind}:${id}', '${kind}', ${price}, '${rarity}', false)`);
    }
    for (const d of [ANNIV_STARTS, ANNIV_ENDS]) expect(sql).toContain(`${d.toISOString().slice(0, 10)} 00:00:00+00`);
  });
});
