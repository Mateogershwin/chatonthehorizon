/**
 * Duskfire at Christmas: when it's on, and the presents under the tree.
 * docs/database/duskfire_christmas.sql hands the presents out; a test checks that the two agree.
 */
import type { LookId } from "./skins";

export const CHRISTMAS_ENDS = new Date("2027-01-07T00:00:00Z");
export const isChristmas = (now = Date.now()) => now < CHRISTMAS_ENDS.getTime();

/** In every present. */
export const PRESENT_GLOMES = 40;
/** What's in there as well, by how many you've opened. */
export const PRESENT_SKINS = [
  { at: 1, look: "snowblaster" },
  { at: 3, look: "peppermint" },
  { at: 5, look: "gingerpistol" },
  { at: 7, look: "nutcracker" },
  { at: 9, look: "rednose" },
] as const satisfies readonly { at: number; look: LookId }[];
export type PresentLook = (typeof PRESENT_SKINS)[number]["look"];

export const presentWith = (look: LookId) => PRESENT_SKINS.find((p) => p.look === look);
/** Days left to open one, today included. */
export const presentDays = (now = Date.now()) =>
  Math.max(0, Math.ceil((CHRISTMAS_ENDS.getTime() - now) / 864e5));
export const presentText = (look: LookId) => {
  const p = presentWith(look);
  if (!p) return null;
  return p.at === 1
    ? "Inside your first Christmas present"
    : `Inside Christmas present number ${p.at}`;
};
