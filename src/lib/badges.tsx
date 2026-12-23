import { BadgeCheck, Bug, CandyCane, Code2, Crown, Gem, Gift, ShieldCheck, Snowflake, Star, Terminal, TreePine, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import type { HUser } from "@/lib/horizon/data";
import { FrostfallEmblem } from "@/components/horizon/frostfall-art";
import { XMAS_ENDS, type Rarity } from "@/lib/cosmetics";

export type BadgeId = "owner" | "coowner" | "devmode" | "bug" | "og" | "admin" | "dev" | "staff" | "plus" | "plus_admin" | "verified_blue" | "verified_gold" | "frostfall" | ShopBadgeId;

/** Badges anyone can buy with Glomes in the shop. Prices must match public.shop_badges. */
export type ShopBadgeId =
  | "rank_recruit" | "rank_scout" | "rank_knight" | "rank_captain" | "rank_champion" | "rank_legend" | "rank_master"
  | "xmas_snowflake" | "xmas_candy" | "xmas_tree" | "xmas_gift" | "xmas_star";

export type ShopBadgeShelf = "rank" | "xmas";

export interface BadgeDef {
  id: BadgeId;
  name: string;
  description: string;
  colorClass: string;
  icon: (className?: string) => ReactNode;
  /** Hidden badges are powers, not shown on profiles. */
  hidden?: boolean;
  /** Set on badges sold in the Glome Shop. */
  shop?: { price: number; rarity: Rarity; shelf: ShopBadgeShelf; until?: Date };
}

export type PlusTierId = "standard" | "bronze" | "silver" | "gold" | "platinum" | "diamond" | "emerald" | "ruby" | "opal";

export interface PlusTier {
  id: PlusTierId;
  name: string;
  months: number;
}

export const PLUS_BASE_TIER: PlusTier = { id: "standard", name: "HorizonPLUS", months: 0 };
export const PLUS_TIERS: PlusTier[] = [
  { id: "bronze", name: "Bronze", months: 1 },
  { id: "silver", name: "Silver", months: 3 },
  { id: "gold", name: "Gold", months: 6 },
  { id: "platinum", name: "Platinum", months: 12 },
  { id: "diamond", name: "Diamond", months: 24 },
  { id: "emerald", name: "Emerald", months: 36 },
  { id: "ruby", name: "Ruby", months: 48 },
  { id: "opal", name: "Opal", months: 60 },
];

function plusAnniversary(start: Date, months: number) {
  const anniversary = new Date(start);
  anniversary.setUTCDate(1);
  anniversary.setUTCMonth(anniversary.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(anniversary.getUTCFullYear(), anniversary.getUTCMonth() + 1, 0)).getUTCDate();
  anniversary.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return anniversary;
}

/** The tier earned from the member's original HorizonPLUS grant date. */
export function plusTierFor(grantedAt: string | null | undefined, now = new Date()): PlusTier {
  if (!grantedAt) return PLUS_BASE_TIER;
  const start = new Date(grantedAt);
  if (Number.isNaN(start.getTime()) || start > now) return PLUS_BASE_TIER;
  return PLUS_TIERS.reduce((current, tier) => plusAnniversary(start, tier.months) <= now ? tier : current, PLUS_BASE_TIER);
}

export function nextPlusTier(grantedAt: string | null | undefined, now = new Date()): PlusTier | null {
  const current = plusTierFor(grantedAt, now);
  return PLUS_TIERS.find((tier) => tier.months > current.months) ?? null;
}

export function equippedPlusTier(user: Pick<HUser, "user_badges">, now = new Date()): PlusTier {
  const plus = user.user_badges.find((badge) => badge.badge === "plus");
  return [PLUS_BASE_TIER, ...PLUS_TIERS].find((tier) => tier.id === plus?.plus_tier) ?? plusTierFor(plus?.granted_at, now);
}

/** A faceted Horizon gem, rather than the old generic sparkle/star icon. */
export function PlusBadgeIcon({ className, tier = PLUS_BASE_TIER, admin = false }: { className?: string | undefined; tier?: PlusTier | undefined; admin?: boolean | undefined }) {
  return (
    <svg viewBox="0 0 36 36" className={`plus-badge-emblem ${admin ? "plus-tier-admin" : `plus-tier-${tier.id}`} ${className ?? ""}`} aria-hidden="true" focusable="false">
      <path d="M18 1.8 31.2 9.4v17.2L18 34.2 4.8 26.6V9.4Z" fill="var(--plus-tier-dark)" stroke="var(--plus-tier-hi)" strokeWidth="1.2" />
      <path d="m18 4.7 10.4 6L18 16.8l-10.4-6Z" fill="var(--plus-tier-hi)" />
      <path d="M7.6 10.7 18 16.8v12.5L7.6 23.2Z" fill="var(--plus-tier-dark)" />
      <path d="m28.4 10.7-10.4 6.1v12.5l10.4-6.1Z" fill="var(--plus-tier)" />
      <path d="M18 16.8v12.5l10.4-6.1V10.7Z" fill="var(--plus-tier-shine)" opacity=".32" />
      <path d="M10 9.7 18 5.1l8 4.6" fill="none" stroke="var(--plus-tier-shine)" strokeWidth="1.1" strokeLinecap="round" opacity=".9" />
      <text x="18" y="22.2" fontSize="10.5" fontWeight="900" textAnchor="middle" fill="var(--plus-tier-ink)" fontFamily="Sora, sans-serif" letterSpacing="-.8">{admin ? "A+" : "H+"}</text>
      {admin && <path d="m11.2 6.4 1-4 3.3 2 2.5-3.2 2.5 3.2 3.3-2 1 4" fill="none" stroke="var(--plus-tier-hi)" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}

function OgStar(className?: string) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M11.5 2.3a.53.53 0 0 1 .95 0l2.31 4.68a2.1 2.1 0 0 0 1.6 1.16l5.16.76a.53.53 0 0 1 .3.9l-3.74 3.64a2.1 2.1 0 0 0-.61 1.88l.88 5.14a.53.53 0 0 1-.77.56l-4.62-2.43a2.1 2.1 0 0 0-1.97 0L6.4 21a.53.53 0 0 1-.77-.56l.88-5.14a2.1 2.1 0 0 0-.61-1.88L2.16 9.8a.53.53 0 0 1 .3-.91l5.16-.75a2.1 2.1 0 0 0 1.6-1.16z"
        className="fill-badge-og stroke-sun"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <text x="12" y="14.6" fontSize="6.4" fontWeight="900" textAnchor="middle" className="fill-background">OG</text>
    </svg>
  );
}

const SHIELD = "M18 4.5 29 8.4v8.8c0 6.6-4.6 11.4-11 14.2C11.6 28.6 7 23.8 7 17.2V8.4Z";
const STAR = (x: number, y: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    return `${i ? "L" : "M"}${(x + Math.cos(a) * d).toFixed(2)} ${(y + Math.sin(a) * d).toFixed(2)}`;
  }).join("") + "Z";
const chevron = (y: number) => `M12 ${y}l6 4.2 6-4.2`;

/** Each Glome rank: its colours, and what sits on and around the shield. */
const RANKS: { colors: [string, string]; chevrons?: number; swords?: boolean; stars?: number; laurel?: boolean; wings?: boolean; crown?: boolean }[] = [
  { colors: ["#8fd3ff", "#3a7bff"], chevrons: 1 },
  { colors: ["#7dffb5", "#17b26a"], chevrons: 2 },
  { colors: ["#cfa8ff", "#6a4bff"], swords: true },
  { colors: ["#6ff7ee", "#0e9fa8"], stars: 1, laurel: true },
  { colors: ["#ff8af3", "#e0257d"], stars: 2, laurel: true, wings: true },
  { colors: ["#ffb35c", "#ff3d3d"], stars: 3, laurel: true, wings: true },
  { colors: ["#fff07a", "#ff9a1f"], stars: 1, laurel: true, wings: true, crown: true },
];

/** Glome rank emblems: a neon shield that grows chevrons, swords, stars, laurels, wings and a crown as the rank goes up. */
export function RankEmblem({ level, className }: { level: number; className?: string | undefined }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const r = RANKS[Math.min(Math.max(level, 1), RANKS.length) - 1]!;
  const [a, b] = r.colors;
  const rim = `url(#r${id})`;
  const glow = { fill: "none", stroke: rim, strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 36 36" className={`hz-neon ${className ?? ""}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <radialGradient id={`f${id}`} cx=".5" cy=".35" r=".75">
          <stop offset="0" stopColor={a} stopOpacity=".4" />
          <stop offset=".65" stopColor="#0b0716" stopOpacity=".96" />
          <stop offset="1" stopColor="#05030b" />
        </radialGradient>
      </defs>
      {r.wings && (
        <g fill={`url(#f${id})`} stroke={rim} strokeWidth="1.3" strokeLinejoin="round">
          <path d="M7.5 10.5 1 8.2c.4 4.2 2 7.4 4.6 9.2L1.8 17c1.4 3.4 3.8 5.4 6.8 6Z" />
          <path d="M28.5 10.5 35 8.2c-.4 4.2-2 7.4-4.6 9.2l3.8-.4c-1.4 3.4-3.8 5.4-6.8 6Z" />
        </g>
      )}
      {r.laurel && (
        <g {...glow} strokeWidth={1.4}>
          <path d="M7.8 25c2.2 3.6 5.6 6.2 10.2 7.6" />
          <path d="M28.2 25c-2.2 3.6-5.6 6.2-10.2 7.6" />
          <path d="M8.6 27.6l-2.4.6M11 30l-1.8 1.6M27.4 27.6l2.4.6M25 30l1.8 1.6" />
        </g>
      )}
      <path d={SHIELD} fill={`url(#f${id})`} stroke={rim} strokeWidth="2" strokeLinejoin="round" />
      <path d={SHIELD} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".5" transform="translate(18 17.5) scale(.82) translate(-18 -17.5)" />
      {!!r.chevrons && (
        <g {...glow}>
          {Array.from({ length: r.chevrons }, (_, i) => (
            <path key={i} d={chevron(r.chevrons === 1 ? 13.6 : 11.4 + i * 4.6)} />
          ))}
        </g>
      )}
      {r.swords && (
        <g {...glow} strokeWidth={1.9}>
          <path d="m12.6 10.2 10.2 10.6M23.4 10.2 13.2 20.8M11.2 19l3.6 3.6M24.8 19l-3.6 3.6" />
        </g>
      )}
      {!!r.stars && (
        <g fill={rim} stroke="#fff" strokeOpacity=".7" strokeWidth=".4">
          {r.stars === 1 && <path d={STAR(18, 16.6, r.crown ? 5 : 6)} />}
          {r.stars === 2 && (
            <>
              <path d={STAR(14.2, 16.6, 4)} />
              <path d={STAR(21.8, 16.6, 4)} />
            </>
          )}
          {r.stars === 3 && (
            <>
              <path d={STAR(18, 12.6, 3.6)} />
              <path d={STAR(13.6, 19.4, 3.4)} />
              <path d={STAR(22.4, 19.4, 3.4)} />
            </>
          )}
        </g>
      )}
      {r.crown && <path d="m11.6 5.4 2 3.4 4.4-5.6 4.4 5.6 2-3.4-.8 6H12.4Z" fill={rim} stroke="#fff" strokeOpacity=".7" strokeWidth=".5" strokeLinejoin="round" transform="translate(0 -3.4)" />}
    </svg>
  );
}

/** Christmas bauble emblem with a glowing glyph. */
export function XmasEmblem({ Icon, colors, className }: { Icon: LucideIcon; colors: [string, string]; className?: string | undefined }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [a, b] = colors;
  return (
    <svg viewBox="0 0 36 36" className={`hz-neon ${className ?? ""}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <radialGradient id={`f${id}`} cx=".4" cy=".35" r=".75">
          <stop offset="0" stopColor={a} stopOpacity=".42" />
          <stop offset=".65" stopColor="#0b0716" stopOpacity=".96" />
          <stop offset="1" stopColor="#05030b" />
        </radialGradient>
      </defs>
      <path d="M16.4 3.6c0-2.2 3.2-2.2 3.2 0" fill="none" stroke={b} strokeWidth="1.2" />
      <rect x="14.8" y="3.4" width="6.4" height="4" rx="1" fill={`url(#r${id})`} />
      <circle cx="18" cy="20.4" r="13.4" fill={`url(#f${id})`} stroke={`url(#r${id})`} strokeWidth="2" />
      <path d="M10.4 15.4a9 9 0 0 1 5-4.4" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.2" strokeLinecap="round" />
      <Icon x={11} y={13.4} width={14} height={14} stroke={`url(#r${id})`} strokeWidth={2.6} />
      <Icon x={11} y={13.4} width={14} height={14} stroke="#fff" strokeOpacity=".85" strokeWidth={0.9} />
    </svg>
  );
}

type RankRow = [ShopBadgeId, string, string, string, number, Rarity];
type XmasRow = [ShopBadgeId, string, string, LucideIcon, [string, string], number, Rarity];

const rankBadges = (rows: RankRow[]): BadgeDef[] =>
  rows.map(([id, name, description, colorClass, price, rarity], i) => ({
    id,
    name,
    description: `${description} Bought in the Glome Shop.`,
    colorClass,
    icon: (c) => <RankEmblem level={i + 1} className={c} />,
    shop: { price, rarity, shelf: "rank" },
  }));

const xmasBadges = (rows: XmasRow[]): BadgeDef[] =>
  rows.map(([id, name, colorClass, Icon, colors, price, rarity]) => ({
    id,
    name,
    description: "Christmas 2026, limited. Bought in the Glome Shop.",
    colorClass,
    icon: (c) => <XmasEmblem Icon={Icon} colors={colors} className={c} />,
    shop: { price, rarity, shelf: "xmas", until: XMAS_ENDS },
  }));

export const BADGES: BadgeDef[] = [
  { id: "owner", name: "OWNER", description: "Owner and creator of Horizon.", colorClass: "text-badge-owner", icon: (c) => <Crown className={c} /> },
  { id: "coowner", name: "CO-OWNER", description: "Co-owner of Horizon, with full owner powers.", colorClass: "text-badge-coowner", icon: (c) => <Gem className={c} /> },
  { id: "admin", name: "ADMIN", description: "Horizon Administrator.", colorClass: "text-badge-admin", icon: (c) => <ShieldCheck className={c} /> },
  { id: "dev", name: "Current Developer", description: "Builds Horizon's core engine.", colorClass: "text-badge-dev", icon: (c) => <Code2 className={c} /> },
  { id: "staff", name: "Staff Member", description: "Official Horizon team member and moderator.", colorClass: "text-badge-staff", icon: (c) => <BadgeCheck className={c} /> },
  { id: "bug", name: "Bug Hunter", description: "Found and reported bugs in Horizon.", colorClass: "text-badge-bug", icon: (c) => <Bug className={c} /> },
  { id: "og", name: "OG Early Adopter", description: "Signed up during Horizon's early days.", colorClass: "text-badge-og", icon: (c) => OgStar(c) },
  { id: "plus", name: "HorizonPLUS", description: "Premium HorizonPLUS member. The gem evolves with membership tenure.", colorClass: "text-badge-plus", icon: (c) => <PlusBadgeIcon className={c} /> },
  { id: "plus_admin", name: "Admin HorizonPLUS", description: "The ultimate Admin PLUS emblem, only equippable by admins with active HorizonPLUS.", colorClass: "text-badge-plus-admin", icon: (c) => <PlusBadgeIcon className={c} admin /> },
  { id: "verified_blue", name: "Blue Verified", description: "Horizon has verified this account's identity.", colorClass: "text-badge-verified-blue", icon: (c) => <BadgeCheck className={c} fill="currentColor" stroke="var(--panel)" /> },
  { id: "verified_gold", name: "Gold Verified", description: "Verified HorizonPLUS member.", colorClass: "text-badge-verified-gold", icon: (c) => <BadgeCheck className={c} fill="currentColor" stroke="var(--panel)" /> },
  { id: "frostfall", name: "Frostfall 2027", description: "Reached step 10 of the first Frostfall Festival, January 2027.", colorClass: "text-sky-300", icon: (c) => <FrostfallEmblem className={c} /> },
  // Glome ranks, sold in the shop: climb from Recruit to Master.
  ...rankBadges([
    ["rank_recruit", "Glome Recruit", "Rank 1 of 7.", "text-sky-300", 250, "Rare"],
    ["rank_scout", "Glome Scout", "Rank 2 of 7.", "text-emerald-300", 600, "Rare"],
    ["rank_knight", "Glome Knight", "Rank 3 of 7.", "text-violet-400", 1200, "Epic"],
    ["rank_captain", "Glome Captain", "Rank 4 of 7.", "text-teal-300", 2000, "Epic"],
    ["rank_champion", "Glome Champion", "Rank 5 of 7.", "text-fuchsia-400", 3500, "Legendary"],
    ["rank_legend", "Glome Legend", "Rank 6 of 7.", "text-orange-400", 5000, "Legendary"],
    ["rank_master", "Glome Master", "Rank 7 of 7, the very top.", "text-amber-300", 8000, "Legendary"],
  ]),
  // Christmas: limited, on sale until XMAS_ENDS like the Christmas items.
  ...xmasBadges([
    ["xmas_snowflake", "Snowflake", "text-cyan-200", Snowflake, ["#d8fbff", "#4fc3ff"], 400, "Rare"],
    ["xmas_candy", "Candy Cane", "text-rose-400", CandyCane, ["#ff6b7d", "#ffffff"], 600, "Rare"],
    ["xmas_tree", "Christmas Tree", "text-green-400", TreePine, ["#7dff9b", "#ffd34f"], 900, "Epic"],
    ["xmas_gift", "Present", "text-red-500", Gift, ["#ff4a5f", "#5dff8a"], 1200, "Epic"],
    ["xmas_star", "Christmas Star", "text-yellow-300", Star, ["#fff36b", "#ffb21f"], 2000, "Legendary"],
  ]),
  { id: "devmode", name: "Dev Mode", description: "Dev mode access: full owner powers.", colorClass: "text-badge-devmode", icon: (c) => <Terminal className={c} />, hidden: true },
];

export const findBadge = (id: string) => BADGES.find((b) => b.id === id);

export const shopBadgeOnSale = (b: Pick<BadgeDef, "shop">, now = new Date()) => !!b.shop && (!b.shop.until || now < b.shop.until);

/** Badges sold in the Glome Shop, cheapest first. */
export const SHOP_BADGES = BADGES.filter((b): b is BadgeDef & { shop: NonNullable<BadgeDef["shop"]> } => !!b.shop).sort((a, b) => a.shop.price - b.shop.price);

/** Resolves the PLUS artwork and label for this member's current tenure. */
export function badgeForUser(id: string, user: Pick<HUser, "user_badges">): BadgeDef | undefined {
  const badge = findBadge(id);
  if (!badge || (id !== "plus" && id !== "plus_admin")) return badge;
  const admin = id === "plus_admin";
  const tier = equippedPlusTier(user);
  return {
    ...badge,
    name: admin ? "Admin HorizonPLUS" : tier.months ? `HorizonPLUS ${tier.name}` : "HorizonPLUS",
    description: admin
      ? "The ultimate Admin PLUS emblem, only equippable by admins with active HorizonPLUS."
      : tier.months
        ? `${tier.name} HorizonPLUS gem, unlocked after ${tier.months < 12 ? `${tier.months} ${tier.months === 1 ? "month" : "months"}` : `${tier.months / 12} ${tier.months === 12 ? "year" : "years"}`} of membership.`
        : "HorizonPLUS member. Bronze unlocks after one month.",
    icon: (className) => <PlusBadgeIcon className={className} tier={tier} admin={admin} />,
  };
}

/** Badges any admin can give or take away. */
export const GRANTABLE_BADGES: BadgeId[] = ["dev", "staff", "bug", "og", "plus", "verified_blue", "verified_gold"];
/** Powers only the owner, co-owners and dev mode users can hand out. */
export const POWER_BADGES: BadgeId[] = ["admin", "coowner", "devmode"];
