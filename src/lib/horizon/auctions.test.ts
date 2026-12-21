import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RELIC_LORE,
  RELICS,
  canUseItem,
  collectionOf,
  itemInfo,
  missingShopRows,
} from "@/lib/cosmetics";
import {
  ANTI_SNIPE_MS,
  AUCTION_DURATIONS,
  MAX_BID,
  MAX_MINUTES,
  MIN_MINUTES,
  MIN_RAISE,
  RAISE_PERCENT,
  auctionPhase,
  auctioneerCall,
  bidCost,
  bidProblem,
  countdownParts,
  isAuctionsMissing,
  minNextBid,
  msLeft,
  quickBids,
  sortAuctions,
  type Auction,
} from "./auctions";

const sql = readFileSync(resolve(__dirname, "../../../docs/database/glome_auctions.sql"), "utf8");
const now = Date.parse("2026-12-21T12:00:00Z");
const at = (ms: number) => new Date(now + ms).toISOString();
const auction = (over: Partial<Auction> = {}): Auction => ({
  id: "a",
  item_id: "deco:au_orrery",
  starts_at: at(-60_000),
  ends_at: at(3_600_000),
  start_bid: 1000,
  top_bid: null,
  top_bidder: null,
  bid_count: 0,
  status: "live",
  created_by: "admin",
  created_at: at(-60_000),
  settled_at: null,
  ...over,
});

describe("bidding rules", () => {
  it("starts at the starting bid, then needs +5% (at least +10)", () => {
    expect(minNextBid(auction())).toBe(1000);
    expect(minNextBid(auction({ top_bid: 1000 }))).toBe(1050);
    expect(minNextBid(auction({ top_bid: 100 }))).toBe(110);
    expect(minNextBid(auction({ top_bid: 1001 }))).toBe(1052);
  });

  it("offers quick bids at or above the minimum", () => {
    const a = auction({ top_bid: 2000 });
    const q = quickBids(a);
    expect(q[0]).toBe(minNextBid(a));
    expect(q.every((n) => n >= minNextBid(a))).toBe(true);
    expect(new Set(q).size).toBe(q.length);
  });

  it("checks bids before sending", () => {
    const a = auction({ top_bid: 1000, top_bidder: "other" });
    expect(bidProblem(1049, a, { uid: "me", wallet: 5000 })).toMatch(/at least 1,050/);
    expect(bidProblem(1050, a, { uid: "me", wallet: 1000 })).toMatch(/enough/);
    expect(bidProblem(1050, a, { uid: "me", wallet: 1050 })).toBeNull();
    expect(bidProblem(1.5, a, { uid: "me", wallet: 5000 })).toMatch(/whole/);
    expect(bidProblem(MAX_BID + 1, a, { uid: "me", wallet: 1e9 })).toMatch(/too big/);
  });

  it("only charges the difference when raising my own top bid", () => {
    const a = auction({ top_bid: 1000, top_bidder: "me" });
    expect(bidCost(1200, a, "me")).toBe(200);
    expect(bidProblem(1200, a, { uid: "me", wallet: 200 })).toBeNull();
    expect(bidCost(1200, a, "other")).toBe(1200);
  });
});

describe("auction timing", () => {
  it("knows when an auction is upcoming, live, closing or finished", () => {
    expect(auctionPhase(auction(), now)).toBe("live");
    expect(auctionPhase(auction({ starts_at: at(60_000) }), now)).toBe("upcoming");
    expect(auctionPhase(auction({ ends_at: at(-1) }), now)).toBe("closing");
    expect(auctionPhase(auction({ status: "sold" }), now)).toBe("sold");
  });

  it("counts down to the start for upcoming auctions and to the end otherwise", () => {
    expect(msLeft(auction(), now)).toBe(3_600_000);
    expect(msLeft(auction({ starts_at: at(5000), ends_at: at(99_000) }), now)).toBe(5000);
    expect(msLeft(auction({ ends_at: at(-5000) }), now)).toBe(0);
    expect(countdownParts(90_061_000)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
  });

  it("calls out the final moments", () => {
    expect(auctioneerCall(ANTI_SNIPE_MS + 1)).toBeNull();
    expect(auctioneerCall(60_000)).toMatch(/add time/);
    expect(auctioneerCall(20_000)).toMatch(/once/);
    expect(auctioneerCall(5_000)).toMatch(/twice/);
  });

  it("lists live (ending soonest), then upcoming, then finished", () => {
    const list = sortAuctions(
      [
        auction({ id: "done", status: "sold", settled_at: at(-10) }),
        auction({ id: "later", ends_at: at(9e6) }),
        auction({ id: "soon", ends_at: at(1e5) }),
        auction({ id: "next", starts_at: at(1e5), ends_at: at(2e6) }),
      ],
      now,
    );
    expect(list.map((a) => a.id)).toEqual(["soon", "later", "next", "done"]);
  });

  it("only offers durations the database accepts", () => {
    for (const d of AUCTION_DURATIONS) {
      expect(d.minutes).toBeGreaterThanOrEqual(MIN_MINUTES);
      expect(d.minutes).toBeLessThanOrEqual(MAX_MINUTES);
    }
  });

  it("spots the missing SQL", () => {
    expect(isAuctionsMissing({ code: "42P01" })).toBe(true);
    expect(
      isAuctionsMissing({
        message: "Could not find the table 'public.auctions' in the schema cache",
      }),
    ).toBe(true);
    expect(isAuctionsMissing({ message: "Not enough Glomes" })).toBe(false);
  });
});

describe("the SQL matches the app", () => {
  it("uses the same raise, anti-snipe, limits and durations", () => {
    expect(sql).toContain(`greatest(${MIN_RAISE}, ceil(_top * 0.0${RAISE_PERCENT})::int)`);
    expect(sql).toContain(`interval '${ANTI_SNIPE_MS / 60_000} minutes'`);
    expect(sql).toContain(`_amount > ${MAX_BID}`);
    expect(sql).toContain(`_minutes < ${MIN_MINUTES} OR _minutes > 60 * 24 * 7`);
    expect(MAX_MINUTES).toBe(60 * 24 * 7);
  });

  it("adds an exclusive, hidden shop row for every relic", () => {
    for (const r of RELICS)
      expect(sql).toContain(`('deco:${r.id}', 'deco', 0, 'Mythic', true, true)`);
  });

  it("refunds outbid bidders and stops the owner bidding", () => {
    expect(sql).toMatch(/Give the person I outbid their Glomes back/);
    expect(sql).toMatch(/owner can''t bid/);
  });
});

describe("relics", () => {
  it("has eight relics, each with lore", () => {
    expect(RELICS).toHaveLength(8);
    for (const r of RELICS) expect(RELIC_LORE[r.id]).toBeTruthy();
  });

  it("are Mythic, never sold and only usable once won", () => {
    for (const r of RELICS) {
      const info = itemInfo("deco", r.id);
      expect(info).toMatchObject({ rarity: "Mythic", price: 0, exclusive: true });
      expect(collectionOf("deco", r.id)).toBe("relic");
      expect(canUseItem("deco", r.id, { isOwner: false, owned: [] })).toBe(false);
      expect(canUseItem("deco", r.id, { isOwner: false, owned: [`deco:${r.id}`] })).toBe(true);
    }
    expect(missingShopRows().some((m) => m.key.startsWith("deco:au_"))).toBe(false);
  });
});
