import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canUseItem,
  collectionOf,
  isFestival,
  missingShopRows,
  shopCollections,
} from "@/lib/cosmetics";
import { BADGE_ORDER } from "./data";
import { findBadge, SHOP_BADGES } from "@/lib/badges";
import { countdownLabel, isSnowSeason } from "@/components/horizon/christmas-snow";
import {
  FROST_COLLECT_ENDS,
  FROST_DAILY_MAX,
  FROST_ENDS,
  FROST_QUESTS,
  FROST_SERVER_GOALS,
  FROST_STARTS,
  FROST_STEP,
  FROST_TRACK,
  frostPhase,
  frostReward,
  frostWaiting,
  stepsReached,
  timeLeft,
  type FrostState,
} from "./frostfall";

const sql = readFileSync("docs/database/frostfall_festival.sql", "utf8");
const items = FROST_TRACK.map(frostReward).flatMap((r) => (r.type === "item" ? [r] : []));

describe("Frostfall Festival", () => {
  it("runs for January, with a week afterwards to collect", () => {
    expect(frostPhase(FROST_STARTS.getTime() - 1)).toBe("soon");
    expect(frostPhase(FROST_STARTS.getTime())).toBe("open");
    expect(frostPhase(FROST_ENDS.getTime() - 1)).toBe("open");
    expect(frostPhase(FROST_ENDS.getTime())).toBe("collect");
    expect(frostPhase(FROST_COLLECT_ENDS.getTime())).toBe("over");
    for (const d of [FROST_STARTS, FROST_ENDS, FROST_COLLECT_ENDS])
      expect(sql).toContain(`'${d.toISOString().slice(0, 10)} 00:00:00+00'`);
  });

  it("matches the quests, steps and server goals in the database file", () => {
    expect(sql).toContain(
      FROST_QUESTS.map((q) => `('${q.id}', ${q.snowflakes}, ${q.goal})`).join(", "),
    );
    expect(
      [...sql.matchAll(/\((\d+), '([a-z]+:[a-z0-9_]+)'\)/g)].map((m) => [Number(m[1]), m[2]]),
    ).toEqual(FROST_TRACK.map((r, i) => [i + 1, r]));
    expect(sql).toContain(`_step * ${FROST_STEP}`);
    for (const g of FROST_SERVER_GOALS) expect(sql).toContain(`WHEN '${g.id}' THEN ${g.need}`);
  });

  it("has 30 rewards that take 18 full days", () => {
    expect(FROST_TRACK).toHaveLength(30);
    expect(FROST_DAILY_MAX).toBe(100);
    expect(Math.ceil((30 * FROST_STEP) / FROST_DAILY_MAX)).toBe(18);
    expect(stepsReached(59)).toBe(0);
    expect(stepsReached(60)).toBe(1);
    expect(stepsReached(99999)).toBe(30);
  });

  it("never sells its items, and only lets people who earned them wear them", () => {
    expect(items).toHaveLength(10);
    const shop = shopCollections({}).flatMap((c) => c.items.map((it) => it.id));
    const missing = missingShopRows().map((m) => m.key);
    for (const { kind, id, name, rarity } of items) {
      expect(name).not.toBe(id);
      expect(isFestival(kind, id)).toBe(true);
      expect(collectionOf(kind, id)).toBe("frost");
      expect(sql).toContain(`('${kind}:${id}', '${kind}', 0, '${rarity}', true, true)`);
      expect(canUseItem(kind, id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem(kind, id, { isOwner: false, owned: [`${kind}:${id}`] })).toBe(true);
      expect(shop).not.toContain(id);
      expect(missing).not.toContain(`${kind}:${id}`);
    }
  });

  it("has a badge that shows on profiles and isn't for sale", () => {
    expect(findBadge("frostfall")).toBeTruthy();
    expect(BADGE_ORDER).toContain("frostfall");
    expect(SHOP_BADGES.some((b) => b.id === "frostfall")).toBe(false);
    // Re-running the shop badges file must not take the festival badge off the allowed list.
    expect(readFileSync("docs/database/shop_badges.sql", "utf8")).toContain("'frostfall'");
  });

  it("ships the pictures the server rewards point at", () => {
    for (const f of ["fox", "penguin", "snowman", "mitten", "banner"])
      expect(existsSync(`public/frostfall/${f}.png`)).toBe(true);
  });

  it("counts what's waiting to be collected", () => {
    const state: FrostState = {
      snowflakes: 130,
      progress: { visit: 1, chat: 10, reply: 0, react: 0, game: 0, social: 0, voice_minutes: 0 },
      done_today: ["visit"],
      claimed: [1],
      server: null,
    };
    expect(frostWaiting(state, FROST_STARTS.getTime())).toBe(2);
    expect(frostWaiting(state, FROST_ENDS.getTime())).toBe(1);
    expect(frostWaiting(state, FROST_STARTS.getTime() - 1)).toBe(0);
    expect(frostWaiting(null, FROST_STARTS.getTime())).toBe(0);
  });

  it("says how long is left", () => {
    const t = FROST_ENDS.getTime();
    expect(timeLeft(FROST_ENDS, t - 10 * 86_400_000)).toBe("10 days");
    expect(timeLeft(FROST_ENDS, t - 5 * 3_600_000)).toBe("5 hours");
    expect(timeLeft(FROST_ENDS, t - 60_000)).toBe("1 minute");
  });

  it("keeps the snow on until the festival ends", () => {
    expect(isSnowSeason(new Date("2027-01-20T12:00:00Z"))).toBe(true);
    expect(isSnowSeason(new Date("2027-02-01T12:00:00Z"))).toBe(false);
    expect(countdownLabel(new Date("2027-01-20T12:00:00Z"))).toBe(
      "Frostfall Festival: 12 days left",
    );
  });
});
