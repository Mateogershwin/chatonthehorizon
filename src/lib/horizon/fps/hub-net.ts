/**
 * Other people in Duskfire's lobby. Uses Supabase realtime, so nothing is stored in the database.
 * Everything that arrives was made in someone else's browser, so all of it is checked first.
 */
import type { V3 } from "./arena";
import { cleanAvatar, type Avatar } from "./avatar";
import { OWNER_ITEMS } from "./catalog";
import { EMOTE_IDS, type EmoteId } from "./emotes";
import { readPass, type PassId } from "./passes";
import { ownedSkins, type Skins } from "./skins";
import {
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  cleanLoadout,
  type Loadout,
  type WeaponId,
} from "./weapons";

export const HUB_CAP = 14;
export const HUBS = 6;
const WEAPONS: WeaponId[] = [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS];

/** What's written over someone's head, and what they carry. */
export interface Card {
  name: string;
  xp: number;
  rp: number;
  streak: number;
  loadout: Loadout;
  skins: Skins;
  avatar: Avatar;
  /** Seven extra arms. Only for Horizon's owner. */
  octo: boolean;
  pass: PassId | null;
}
export interface Move {
  pos: V3;
  yaw: number;
  slot: 0 | 1 | 2;
  emote: EmoteId | null;
}

const count = (x: unknown, most: number) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) ? Math.max(0, Math.min(most, n)) : 0;
};
export function readCard(x: unknown): Card {
  const m = (x && typeof x === "object" ? x : {}) as Partial<Record<keyof Card, unknown>>;
  const name = typeof m.name === "string" ? m.name.trim().slice(0, 24) : "";
  return {
    name: name || "Player",
    xp: count(m.xp, 1e7),
    rp: count(m.rp, 1e5),
    streak: count(m.streak, 9999),
    loadout: cleanLoadout(m.loadout),
    skins: ownedSkins(m.skins, OWNER_ITEMS, WEAPONS),
    avatar: cleanAvatar(m.avatar),
    octo: m.octo === true,
    pass: readPass(m.pass),
  };
}

const round = (n: number) => Math.round(n * 100) / 100;
/** Short, because it goes out several times a second. */
export const packMove = (id: string, m: Move) => ({
  id,
  m: [
    round(m.pos.x),
    round(m.pos.y),
    round(m.pos.z),
    round(m.yaw),
    m.slot,
    m.emote ? EMOTE_IDS.indexOf(m.emote) : -1,
  ],
});
export function readMove(x: unknown): { id: string; move: Move } | null {
  const p = x as { id?: unknown; m?: unknown } | null;
  if (!p || typeof p.id !== "string" || !Array.isArray(p.m) || p.m.length !== 6) return null;
  const n = p.m.map(Number);
  if (n.some((v) => !Number.isFinite(v) || Math.abs(v) > 1000)) return null;
  const [px, py, pz, yaw, slot, emote] = n as [number, number, number, number, number, number];
  return {
    id: p.id.slice(0, 64),
    move: {
      pos: {
        x: Math.max(-30, Math.min(30, px)),
        y: Math.max(0, Math.min(20, py)),
        z: Math.max(-30, Math.min(30, pz)),
      },
      yaw,
      slot: slot === 1 ? 1 : slot === 2 ? 2 : 0,
      emote: EMOTE_IDS[emote] ?? null,
    },
  };
}
