import { BadgeCheck, Bug, Code2, Coins, Crown, Gem, Palette, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import type { ReactNode } from "react";

export type BadgeId = "owner" | "coowner" | "devmode" | "bug" | "art" | "og" | "admin" | "dev" | "staff" | "plus" | "glome_master" | "glome_king" | "verified_blue" | "verified_gold";

export interface BadgeDef {
  id: BadgeId;
  name: string;
  description: string;
  colorClass: string;
  icon: (className?: string) => ReactNode;
  /** Hidden badges are powers, not shown on profiles. */
  hidden?: boolean;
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
      <text x="12" y="14.6" fontSize="6.4" fontWeight="900" textAnchor="middle" className="fill-background">
        OG
      </text>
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
  { id: "art", name: "Horizon Artist", description: "Submitted artwork to the community.", colorClass: "text-badge-art", icon: (c) => <Palette className={c} /> },
  { id: "og", name: "OG Early Adopter", description: "Signed up during Horizon's early days.", colorClass: "text-badge-og", icon: (c) => OgStar(c) },
  { id: "glome_king", name: "King of Glomes", description: "Held 3,000 Glomes at once.", colorClass: "text-badge-owner", icon: (c) => <Crown className={c} /> },
  { id: "glome_master", name: "Master of Glomes", description: "Held 1,000 Glomes at once.", colorClass: "text-sun", icon: (c) => <Coins className={c} /> },
  { id: "plus", name: "HorizonPLUS", description: "Premium HorizonPLUS member.", colorClass: "text-badge-plus", icon: (c) => <Sparkles className={c} /> },
  { id: "verified_blue", name: "Blue Verified", description: "Horizon has verified this account's identity.", colorClass: "text-badge-verified-blue", icon: (c) => <BadgeCheck className={c} fill="currentColor" stroke="var(--panel)" /> },
  { id: "verified_gold", name: "Gold Verified", description: "Verified HorizonPLUS member.", colorClass: "text-badge-verified-gold", icon: (c) => <BadgeCheck className={c} fill="currentColor" stroke="var(--panel)" /> },
  { id: "devmode", name: "Dev Mode", description: "Dev mode access: full owner powers.", colorClass: "text-badge-devmode", icon: (c) => <Terminal className={c} />, hidden: true },
];

export const findBadge = (id: string) => BADGES.find((b) => b.id === id);
/** Badges any admin can give or take away. */
export const GRANTABLE_BADGES: BadgeId[] = ["dev", "staff", "bug", "art", "og", "plus", "verified_blue", "verified_gold"];
/** Powers only the owner, co-owners and dev mode users can hand out. */
export const POWER_BADGES: BadgeId[] = ["admin", "coowner", "devmode"];
