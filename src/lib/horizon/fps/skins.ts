/**
 * Looks for weapons. A wrap covers any weapon from end to end. A skin is made for one weapon and
 * paints its parts separately. The drawings are in paints.ts.
 */
import type { WeaponId } from "./weapons";

export type Rarity = "common" | "rare" | "epic" | "legendary";

interface LookInfo {
  kind: "wrap" | "skin";
  name: string;
  blurb: string;
  /** Looks without one are never sold. */
  rarity?: Rarity;
  /** The only weapon a skin fits. */
  weapon?: WeaponId;
}
const wrap = (name: string, blurb: string, rarity?: Rarity): LookInfo => ({
  kind: "wrap",
  name,
  blurb,
  ...(rarity ? { rarity } : {}),
});
const skin = (weapon: WeaponId, name: string, blurb: string, rarity: Rarity): LookInfo => ({
  kind: "skin",
  name,
  blurb,
  rarity,
  weapon,
});

const ALL = {
  standard: wrap("Standard", "How it left the workshop."),
  candycane: wrap("Candy Cane", "Glossy peppermint stripes."),
  gingerbread: wrap("Gingerbread", "Baked, iced and decorated by hand."),
  knit: wrap("Cosy Knit", "A winter jumper for your weapon."),
  lights: wrap("Fairy Lights", "Fir branches with bulbs that glow."),

  dune: wrap("Dune", "Desert camouflage.", "common"),
  canopy: wrap("Canopy", "Layers of jungle leaves.", "common"),
  blueprint: wrap("Blueprint", "Still at the drawing board.", "common"),
  whiteout: wrap("Whiteout", "Broken sheets of ice.", "rare"),
  carbon: wrap("Carbon", "Woven fibre with a racing stripe.", "rare"),
  koi: wrap("Koi Garden", "Fish circling in a quiet pond.", "rare"),
  topo: wrap("Summit Map", "Height lines of a mountain range.", "rare"),
  sundown: wrap("Sundown", "A striped sun over a glowing grid.", "epic"),
  circuit: wrap("Circuit", "Live tracks that light up.", "epic"),
  magma: wrap("Magma", "Cold rock over glowing lava.", "epic"),
  aurum: wrap("Aurum", "Gold leaf curling over black.", "legendary"),
  nebula: wrap("Nebula", "Star clouds that shine in the dark.", "legendary"),

  papercrane: skin("pistol", "Paper Crane", "Folded from pastel paper.", "common"),
  tiger: skin("shorty", "Tiger Stripe", "Short, loud and striped.", "common"),
  hazard: skin("flare", "Roadworks", "Nobody will miss you.", "common"),
  doodle: skin("sledge", "Doodle Smash", "Little monsters, drawn in class.", "common"),
  bumble: skin("burst", "Bumblebee", "Honeycomb and three quick stings.", "rare"),
  ironrose: skin("shotgun", "Iron Rose", "Roses climbing over black steel.", "rare"),
  typhoon: skin("minigun", "Typhoon", "Rolling waves and flying foam.", "rare"),
  blossom: skin("bow", "First Blossom", "Pink flowers on a dark branch.", "rare"),
  macaw: skin("rocket", "Macaw", "Bright feathers from nose to tail.", "rare"),
  jellyfish: skin("machinepistol", "Moon Jelly", "Glowing jellyfish, deep down.", "rare"),
  frostshard: skin("knife", "Frost Shard", "Cut from clear blue ice.", "rare"),
  comet: skin("fists", "Comet Fists", "Blue fire on every punch.", "rare"),
  stormfront: skin("rifle", "Stormfront", "Lightning in dark clouds.", "epic"),
  arcade: skin("smg", "Arcade Night", "One more go before bed.", "epic"),
  highnoon: skin("revolver", "High Noon", "Silver steel, gold scrolls on walnut.", "epic"),
  deepspace: skin("energy", "Star Chart", "Constellations joined with light.", "epic"),
  midnight: skin("katana", "Midnight Ink", "Wet brush strokes on paper.", "epic"),
  runekeeper: skin("axe", "Runekeeper", "Old stone with runes still burning.", "epic"),
  pixel: skin("sniper", "Pixel", "Escaped from an old arcade game.", "epic"),
  octo: skin("sniper", "Octo", "Eight arms, eight shots, and it blinks.", "epic"),
  void: skin("sniper", "Void", "Splinters around a hole in space.", "legendary"),
  nightowl: skin("sniper", "Night Owl", "Midnight feathers with golden eyes.", "legendary"),
  clockwork: skin("lmg", "Clockwork", "Brass gears from end to end.", "legendary"),
  dragon: skin("flamer", "Dragon Hide", "Scales with embers underneath.", "legendary"),
  marble: skin("scythe", "Black Marble", "Polished stone with veins of gold.", "legendary"),
} satisfies Record<string, LookInfo>;

export type LookId = keyof typeof ALL;
export interface Look extends LookInfo {
  id: LookId;
}
export const LOOK_IDS = Object.keys(ALL) as LookId[];
export const LOOKS = Object.fromEntries(LOOK_IDS.map((id) => [id, { id, ...ALL[id] }])) as Record<
  LookId,
  Look
>;
export const STANDARD: LookId = "standard";
export const CHRISTMAS_LOOKS: LookId[] = ["candycane", "gingerbread", "knit", "lights"];
/** What owning a look is called in the database. */
export const itemOf = (id: LookId) => `${LOOKS[id].kind}:${id}`;
export const fits = (id: LookId, weapon: WeaponId) =>
  !LOOKS[id].weapon || LOOKS[id].weapon === weapon;

/** Which look each weapon wears. */
export type Skins = Partial<Record<WeaponId, LookId>>;

export const lookOf = (skins: Skins, id: WeaponId): LookId => skins[id] ?? STANDARD;

/** Keeps only the looks someone owns, on weapons they fit. */
export function ownedSkins(raw: unknown, owned: readonly string[], ids: readonly WeaponId[]) {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Skins = {};
  for (const id of ids) {
    const look = LOOK_IDS.find((x) => x === s[id]);
    if (look && look !== STANDARD && fits(look, id) && owned.includes(itemOf(look))) out[id] = look;
  }
  return out;
}

const WRAPS = LOOK_IDS.filter((id) => LOOKS[id].kind === "wrap");
/** Some bots show off a wrap. */
export function randomLook(r: () => number): LookId {
  return r() < 0.35 ? WRAPS[Math.floor(r() * WRAPS.length)]! : STANDARD;
}
