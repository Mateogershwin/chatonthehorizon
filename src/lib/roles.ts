// Role-aware labels so developers, co-owners and staff aren't told they are "the owner".

export interface RoleFlags {
  /** Owner powers: the real owner, co-owners and dev mode users. */
  isOwner: boolean;
  isTrueOwner: boolean;
  devMode: boolean;
  coOwner: boolean;
  isAdmin: boolean;
  isMod: boolean;
}

/** Banner shown where everything is unlocked (shop, settings, earn). Null when nothing is unlocked. */
export function unlockLabel(a: RoleFlags): string | null {
  if (a.isTrueOwner) return "👑 As the Owner — everything is unlocked for you";
  if (a.devMode) return "🛠️ Unlocked — You are a Developer";
  if (a.coOwner) return "👑 Unlocked — You are a Co-Owner";
  if (a.isOwner) return "👑 Unlocked — You have owner powers";
  return null;
}

/** Short tag shown on unlocked item tiles. */
export function roleTag(a: RoleFlags): string | null {
  if (a.isTrueOwner) return "OWNER";
  if (a.devMode) return "DEV";
  if (a.coOwner) return "CO-OWNER";
  if (a.isOwner) return "OWNER POWERS";
  return null;
}

/** Account line in settings, including staff and admins who don't get free items. */
export function accountLabel(a: RoleFlags): string | null {
  if (a.isTrueOwner) return "👑 Owner account";
  if (a.devMode) return "🛠️ Developer account";
  if (a.coOwner) return "👑 Co-Owner account";
  if (a.isOwner) return "👑 Owner powers";
  if (a.isAdmin || a.isMod) return "🛡️ Staff / Admin privileges active";
  return null;
}
