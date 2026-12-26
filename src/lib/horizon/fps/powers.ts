/**
 * Overpowered switches that only Horizon's owner gets. They work in every mode, ranked
 * too, and Steve wants matches with them on to count like any other.
 */
import { LOOKS, lookOf, skinOf, type Skins } from "./skins";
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

/** Whether any of the owner's things are in use. */
export const isOverpowered = (loadout: Loadout, skins: Skins, powers: Powers) =>
  Object.keys(powers).length > 0 ||
  ([loadout.primary, loadout.secondary, loadout.melee] satisfies WeaponId[]).some(
    (id) => LOOKS[skinOf(lookOf(skins, id))].owner,
  );
