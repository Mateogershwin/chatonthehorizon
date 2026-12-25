/** Looks for weapons. A wrap covers any weapon from end to end. The drawings are in finish.ts. */
import type { WeaponId } from "./weapons";

export type LookId = "standard" | "candycane" | "gingerbread" | "knit" | "lights";

export interface Look {
  id: LookId;
  name: string;
  blurb: string;
}

export const LOOKS: Record<LookId, Look> = {
  standard: { id: "standard", name: "Standard", blurb: "How it left the workshop." },
  candycane: { id: "candycane", name: "Candy Cane", blurb: "Glossy peppermint stripes." },
  gingerbread: {
    id: "gingerbread",
    name: "Gingerbread",
    blurb: "Baked, iced and decorated by hand.",
  },
  knit: { id: "knit", name: "Cosy Knit", blurb: "A winter jumper for your weapon." },
  lights: { id: "lights", name: "Fairy Lights", blurb: "Fir branches with bulbs that glow." },
};
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];
export const STANDARD: LookId = "standard";
export const CHRISTMAS_LOOKS: LookId[] = ["candycane", "gingerbread", "knit", "lights"];

/** Which look each weapon wears. */
export type Skins = Partial<Record<WeaponId, LookId>>;

export const lookOf = (skins: Skins, id: WeaponId): LookId => skins[id] ?? STANDARD;

/** Keeps only the looks someone owns. */
export function ownedSkins(raw: unknown, owned: readonly string[], ids: readonly WeaponId[]) {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Skins = {};
  for (const id of ids) {
    const look = LOOK_IDS.find((x) => x === s[id]);
    if (look && look !== STANDARD && owned.includes(`wrap:${look}`)) out[id] = look;
  }
  return out;
}

/** Some bots show off a wrap. */
export function randomLook(r: () => number): LookId {
  return r() < 0.35 ? LOOK_IDS[Math.floor(r() * LOOK_IDS.length)]! : STANDARD;
}
