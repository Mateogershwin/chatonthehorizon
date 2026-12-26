/**
 * Overpowered switches that only Horizon's owner gets. They work in every mode but ranked, and
 * matches with them on don't count for XP, Glomes or the leaderboard.
 */
import { LOOKS, STANDARD, dress, lookOf, skinOf, wrapOf, type Skins } from "./skins";
import type { Loadout, WeaponId } from "./weapons";

export const POWERS = [
  {
    id: "octo",
    name: "Octo Mode",
    blurb: "Seven more arms, each with your gun. They find their own targets, all the way round.",
  },
  {
    id: "hammer",
    name: "Ban Hammer",
    blurb: "Swaps your melee for the hammer. Whoever it hits is out for the rest of the match.",
  },
  { id: "ammo", name: "Endless ammo", blurb: "Never reload, never run out of grenades." },
  { id: "shield", name: "Untouchable", blurb: "Nothing hurts you." },
  { id: "moon", name: "Moon boots", blurb: "Float, and jump again and again in the air." },
  { id: "speed", name: "Super speed", blurb: "Run almost twice as fast." },
] as const;
export type PowerId = (typeof POWERS)[number]["id"];
export type Powers = Partial<Record<PowerId, boolean>>;

export const cleanPowers = (x: unknown): Powers => {
  const p = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return Object.fromEntries(POWERS.filter(({ id }) => p[id] === true).map(({ id }) => [id, true]));
};

/** What someone carries with these switches on. */
export function armed(loadout: Loadout, skins: Skins, powers: Powers) {
  if (!powers.hammer) return { loadout, skins };
  return {
    loadout: { ...loadout, melee: "sledge" as const },
    skins: { ...skins, sledge: "banhammer" as const },
  };
}

/** The skins without the owner's weapons, for ranked. */
export const fairSkins = (skins: Skins): Skins =>
  Object.fromEntries(
    Object.entries(skins).flatMap(([id, worn]) => {
      const left = LOOKS[skinOf(worn)].owner ? dress(STANDARD, wrapOf(worn)) : worn;
      return left === STANDARD ? [] : [[id, left]];
    }),
  );

/** Whether a match with these is only for fun. */
export const isOverpowered = (loadout: Loadout, skins: Skins, powers: Powers) =>
  Object.keys(powers).length > 0 ||
  ([loadout.primary, loadout.secondary, loadout.melee] satisfies WeaponId[]).some(
    (id) => LOOKS[skinOf(lookOf(skins, id))].owner,
  );
