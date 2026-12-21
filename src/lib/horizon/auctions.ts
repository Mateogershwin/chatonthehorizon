// Glome auctions: helpers shared by the Auction House (Community tab) and its tests.
// The rules themselves live in docs/database/glome_auctions.sql; these must match it.

export type AuctionStatus = "live" | "sold" | "unsold" | "cancelled";

export interface Auction {
  id: string;
  item_id: string;
  starts_at: string;
  ends_at: string;
  start_bid: number;
  top_bid: number | null;
  top_bidder: string | null;
  bid_count: number;
  status: AuctionStatus;
  created_by: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface AuctionBid {
  id: number;
  auction_id: string;
  user_id: string | null;
  amount: number;
  created_at: string;
}

/** Each bid must beat the last by 5%, and by at least this many Glomes. */
export const MIN_RAISE = 10;
export const RAISE_PERCENT = 5;
/** A bid this close to the end pushes the end back to this long from now. */
export const ANTI_SNIPE_MS = 2 * 60 * 1000;
export const MAX_BID = 1_000_000;
export const MIN_MINUTES = 10;
export const MAX_MINUTES = 60 * 24 * 7;

export const AUCTION_DURATIONS = [
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 60 * 6, label: "6 hours" },
  { minutes: 60 * 24, label: "1 day" },
  { minutes: 60 * 24 * 3, label: "3 days" },
  { minutes: 60 * 24 * 7, label: "7 days" },
] as const;

/** The smallest bid that would be accepted right now (same as auction_min_bid in the SQL). */
export function minNextBid(a: Pick<Auction, "start_bid" | "top_bid">) {
  if (a.top_bid == null) return a.start_bid;
  return a.top_bid + Math.max(MIN_RAISE, Math.ceil((a.top_bid * RAISE_PERCENT) / 100));
}

/** Quick-bid buttons: the minimum, then roughly +10% and +25% on top of the current bid, rounded nicely. */
export function quickBids(a: Pick<Auction, "start_bid" | "top_bid">) {
  const min = minNextBid(a);
  const base = a.top_bid ?? a.start_bid;
  const round = (n: number) => (n >= 1000 ? Math.ceil(n / 50) * 50 : Math.ceil(n / 5) * 5);
  const out = [min, Math.max(min, round(base * 1.1)), Math.max(min, round(base * 1.25))];
  return [...new Set(out)].filter((n) => n <= MAX_BID);
}

/** What the auction is doing at this moment. */
export function auctionPhase(
  a: Pick<Auction, "status" | "starts_at" | "ends_at">,
  now = Date.now(),
): "upcoming" | "live" | "closing" | AuctionStatus {
  if (a.status !== "live") return a.status;
  if (Date.parse(a.starts_at) > now) return "upcoming";
  if (Date.parse(a.ends_at) <= now) return "closing";
  return "live";
}

/** Milliseconds until the auction ends (or starts, when it's upcoming). Never negative. */
export function msLeft(a: Pick<Auction, "status" | "starts_at" | "ends_at">, now = Date.now()) {
  const target = auctionPhase(a, now) === "upcoming" ? a.starts_at : a.ends_at;
  return Math.max(0, Date.parse(target) - now);
}

/** Splits a duration into the pieces the countdown shows. */
export function countdownParts(ms: number) {
  const s = Math.floor(ms / 1000);
  return {
    d: Math.floor(s / 86400),
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
  };
}

/** The auctioneer's call in the final seconds. */
export function auctioneerCall(ms: number) {
  if (ms <= 0) return "Sold!";
  if (ms <= 10_000) return "Going twice…";
  if (ms <= 30_000) return "Going once…";
  if (ms <= ANTI_SNIPE_MS) return "Final moments: bids now add time";
  return null;
}

/** Checks a bid before sending it. Returns the problem, or null when it's fine. */
export function bidProblem(
  amount: number,
  a: Pick<Auction, "start_bid" | "top_bid" | "top_bidder">,
  opts: { uid: string; wallet: number },
) {
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 1)
    return "Enter a whole number of Glomes";
  const need = minNextBid(a);
  if (amount < need) return `Bid at least ${need.toLocaleString()} Glomes`;
  if (amount > MAX_BID) return "That bid is too big";
  // Raising my own top bid only costs the difference.
  const cost = a.top_bidder === opts.uid && a.top_bid != null ? amount - a.top_bid : amount;
  if (cost > opts.wallet) return "You don't have enough Glomes";
  return null;
}

/** Glomes a bid would take from my wallet now. */
export function bidCost(amount: number, a: Pick<Auction, "top_bid" | "top_bidder">, uid: string) {
  return a.top_bidder === uid && a.top_bid != null ? amount - a.top_bid : amount;
}

/** Live auctions first (ending soonest), then upcoming, then finished ones (newest first). */
export function sortAuctions<T extends Auction>(list: T[], now = Date.now()) {
  const rank = (a: Auction) => {
    const p = auctionPhase(a, now);
    return p === "live" || p === "closing" ? 0 : p === "upcoming" ? 1 : 2;
  };
  return [...list].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    if (rank(a) === 2)
      return Date.parse(b.settled_at ?? b.ends_at) - Date.parse(a.settled_at ?? a.ends_at);
    if (rank(a) === 1) return Date.parse(a.starts_at) - Date.parse(b.starts_at);
    return Date.parse(a.ends_at) - Date.parse(b.ends_at);
  });
}

/** "deco:au_orrery" -> "au_orrery". */
export const relicIdOf = (itemId: string) => itemId.replace(/^deco:/, "");

/** True when glome_auctions.sql hasn't been run yet. */
export function isAuctionsMissing(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    err.code === "PGRST202" ||
    err.code === "42883"
  )
    return true;
  return (
    /auction|relic_owners/i.test(err.message ?? "") &&
    /could not find|does not exist|schema cache/i.test(err.message ?? "")
  );
}
