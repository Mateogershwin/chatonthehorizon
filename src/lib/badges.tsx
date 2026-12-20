import { BadgeCheck, Bug, Code2, Crown, Diamond, Flame, Gem, Heart, Moon, ShieldCheck, Sprout, Terminal, Zap } from "lucide-react";
import type { ReactNode } from "react";
import type { HUser } from "@/lib/horizon/data";
import type { Rarity } from "@/lib/cosmetics";

export type BadgeId = "owner" | "coowner" | "devmode" | "bug" | "og" | "admin" | "dev" | "staff" | "plus" | "plus_admin" | "verified_blue" | "verified_gold" | ShopBadgeId;

/** Badges anyone can buy with Glomes in the shop. Prices must match public.shop_badges. */
export type ShopBadgeId = "shop_sprout" | "shop_heart" | "shop_bolt" | "shop_moon" | "shop_flame" | "shop_diamond";

export interface BadgeDef {
  id: BadgeId;
  name: string;
  description: string;
  colorClass: string;
  icon: (className?: string) => ReactNode;
  /** Hidden badges are powers, not shown on profiles. */
  hidden?: boolean;
  /** Set on badges sold in the Glome Shop. */
  shop?: { price: number; rarity: Rarity };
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
  { id: "shop_sprout", name: "Sprout", description: "Growing on Horizon. Bought in the Glome Shop.", colorClass: "text-emerald-400", icon: (c) => <Sprout className={c} />, shop: { price: 300, rarity: "Rare" } },
  { id: "shop_heart", name: "Kind Heart", description: "Spreads good vibes. Bought in the Glome Shop.", colorClass: "text-pink-400", icon: (c) => <Heart className={c} fill="currentColor" />, shop: { price: 500, rarity: "Rare" } },
  { id: "shop_bolt", name: "Lightning", description: "Fast replies only. Bought in the Glome Shop.", colorClass: "text-sky-400", icon: (c) => <Zap className={c} fill="currentColor" />, shop: { price: 800, rarity: "Epic" } },
  { id: "shop_moon", name: "Night Owl", description: "Chats long after dark. Bought in the Glome Shop.", colorClass: "text-violet-400", icon: (c) => <Moon className={c} fill="currentColor" />, shop: { price: 1200, rarity: "Epic" } },
  { id: "shop_flame", name: "On Fire", description: "Always on a streak. Bought in the Glome Shop.", colorClass: "text-orange-400", icon: (c) => <Flame className={c} fill="currentColor" />, shop: { price: 2000, rarity: "Legendary" } },
  { id: "shop_diamond", name: "Glome Diamond", description: "The rarest badge in the shop.", colorClass: "text-cyan-300", icon: (c) => <Diamond className={c} fill="currentColor" />, shop: { price: 3500, rarity: "Legendary" } },
  { id: "devmode", name: "Dev Mode", description: "Dev mode access: full owner powers.", colorClass: "text-badge-devmode", icon: (c) => <Terminal className={c} />, hidden: true },
];

export const findBadge = (id: string) => BADGES.find((b) => b.id === id);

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
