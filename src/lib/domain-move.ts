/**
 * DOMAIN MOVE
 *
 * Horizon now lives at NEW_SITE. Anyone who opens the old Lovable address
 * (OLD_HOSTS) sees a "Horizon has moved" screen and is then sent to the same
 * page on the new site. Lovable's editor preview is not affected.
 */
export const NEW_SITE = "https://horizon-chat-im.vercel.app";

export const OLD_HOSTS = ["chatonthehorizon.lovable.app"];

/** Seconds the "Horizon has moved" screen shows before redirecting. */
export const REDIRECT_SECONDS = 5;

export function isOldDomain(): boolean {
  if (typeof window === "undefined") return false;
  return OLD_HOSTS.includes(window.location.hostname);
}

export function newSiteUrl(): string {
  if (typeof window === "undefined") return NEW_SITE;
  const { pathname, search, hash } = window.location;
  return NEW_SITE + pathname + search + hash;
}
