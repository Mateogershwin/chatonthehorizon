/**
 * Looks for weapons. A wrap is wrapping paper for any weapon. A skin is made for one weapon. One of
 * each can go on together. The drawings are in paints.ts.
 */
import type { GadgetId } from "./gadgets";
import { isEquip, type EquipId, type GearId, type WeaponId } from "./weapons";

export type Rarity = "common" | "rare" | "epic" | "legendary";

interface LookInfo {
  kind: "wrap" | "skin";
  name: string;
  blurb: string;
  /** Looks without one are never sold. */
  rarity?: Rarity;
  /** The only weapon a skin fits. */
  weapon?: WeaponId;
  /** Or the only equipment. */
  gear?: EquipId;
  /** Overpowered on purpose, and only for Horizon's owner. */
  owner?: true;
  /** Only handed out inside a mode. Nobody owns one. */
  loan?: true;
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

const gadget = (gear: EquipId, name: string, blurb: string, rarity: Rarity): LookInfo => ({
  kind: "skin",
  name,
  blurb,
  rarity,
  gear,
});

/** A skin that can't be bought or found in a box. */
const prize = (weapon: WeaponId, name: string, blurb: string): LookInfo => ({
  kind: "skin",
  name,
  blurb,
  weapon,
});

const ALL = {
  standard: wrap("Standard", "How it left the workshop."),
  candycane: wrap("Candy Cane", "Glossy peppermint stripes."),
  gingerbread: wrap("Gingerbread", "Baked, iced and decorated by hand."),
  knit: wrap("Cosy Knit", "Paper with a winter jumper printed on it."),
  lights: wrap("Fairy Lights", "Fir branches with bulbs that glow."),

  dune: wrap("Dune", "Desert camouflage.", "common"),
  canopy: wrap("Canopy", "Layers of jungle leaves.", "common"),
  blueprint: wrap("Blueprint", "Still at the drawing board.", "common"),
  whiteout: wrap("Whiteout", "Broken sheets of ice.", "rare"),
  carbon: wrap("Carbon", "Woven fibre print with a racing stripe.", "rare"),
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
  // skins from here on turn a weapon into another one: see twists.ts
  ak47: skin("rifle", "AK-47", "Wood, steel and a curved magazine.", "epic"),
  aug: skin("rifle", "AUG", "Magazine behind the grip, wide scope on top.", "epic"),
  xmasak: skin(
    "rifle",
    "Christmas AK-47",
    "Candy cane barrel, fairy lights and fresh snow.",
    "epic",
  ),
  akglome: skin("rifle", "AKGlome7", "Black, gold and loaded with Glomes.", "legendary"),
  seaking: skin("burst", "Sea King", "A trident with a nautilus for a stock.", "epic"),
  p90: skin("smg", "P90", "Its magazine lies flat along the top.", "epic"),
  toyblaster: skin("shotgun", "Toy Blaster", "Big, bright and full of foam darts.", "rare"),
  m60: skin("lmg", "M60", "Long barrel, folded legs and a belt of brass.", "epic"),
  snowmachine: skin(
    "minigun",
    "Snow Machine",
    "A fan at the front and a snow globe below.",
    "epic",
  ),
  compound: skin("bow", "Compound Bow", "Its wheels turn as you draw.", "rare"),
  rpg: skin("rocket", "RPG-7", "Wooden shield, green warhead.", "epic"),
  babydragon: skin("flamer", "Baby Dragon", "Runs on hot sauce.", "legendary"),
  glomeagle: skin("pistol", "Glome Eagle", "A hand cannon cut from gold.", "legendary"),
  outlaw: skin("revolver", "Outlaw", "Long barrel, ivory grip, spins on your finger.", "rare"),
  uzi: skin("machinepistol", "Uzi", "Small, square and in a hurry.", "rare"),
  raygun: skin("energy", "Ray Guns", "From the future, as seen in 1955.", "epic"),
  blunderbuss: skin("shorty", "Blunderbuss", "A brass trumpet full of trouble.", "rare"),
  popper: skin("flare", "Party Popper", "Every shot is a celebration.", "common"),
  karambit: skin("knife", "Karambit", "A curved claw that spins into your hand.", "epic"),
  balisong: skin("knife", "Balisong", "Two handles that flip open around the blade.", "epic"),
  glomeyrambit: skin(
    "knife",
    "Glomeyrambit",
    "A claw of Glome crystal on a golden ring.",
    "legendary",
  ),
  boxing: skin("fists", "Boxing Gloves", "Ding ding.", "rare"),
  laserblade: skin("katana", "Laser Blade", "The blade lights up when you draw it.", "legendary"),
  guitar: skin("axe", "Guitar Axe", "The other kind of axe, sharpened.", "epic"),
  glomereaper: skin("scythe", "Glome Reaper", "A crescent of Glome crystal.", "legendary"),
  glomehammer: skin("sledge", "Glome Hammer", "One enormous Glome on a stick.", "legendary"),
  pixel: skin("sniper", "Pixel", "Escaped from an old arcade game.", "epic"),
  octo: skin("sniper", "Octo", "Eight arms, eight shots, and it blinks.", "epic"),
  void: skin("sniper", "Void", "Splinters around a hole in space.", "legendary"),
  nightowl: skin("sniper", "Night Owl", "Midnight feathers with golden eyes.", "legendary"),
  clockwork: skin("lmg", "Clockwork", "Brass gears from end to end.", "legendary"),
  dragon: skin("flamer", "Dragon Hide", "Scales with embers underneath.", "legendary"),
  marble: skin("scythe", "Black Marble", "Polished stone with veins of gold.", "legendary"),

  // for the weapons that joined later
  gumball: skin("lobber", "Gumball Machine", "One turn of the crank, one sticky surprise.", "epic"),
  lighthouse: skin("laser", "Lighthouse", "The lamp goes round, faster as you fire.", "epic"),
  vinyl: skin("disc", "Turntable", "Drop the needle, then launch the record.", "epic"),
  bullfrog: skin("slingshot", "Bullfrog", "You're pulling his tongue. He doesn't mind.", "rare"),
  anchor: skin("hook", "Anchor", "A brass ship's gun with a rattling chain.", "rare"),
  glomelance: skin(
    "spear",
    "Glome Lance",
    "Crystal shards that snap to a point as you stab.",
    "legendary",
  ),
  magichat: skin("warper", "Magic Hat", "Now you see you. Now you don't. Rabbit included.", "epic"),
  glomefangs: skin(
    "daggers",
    "Glome Fangs",
    "Shards of Glome crystal that close up as you stab.",
    "legendary",
  ),
  oldshell: skin("wall", "Old Shell", "On loan from a tortoise who's still in it.", "epic"),

  // for equipment: the models are in gadgets.ts
  sandwich: gadget("medkit", "Sandwich", "Three big bites and you're good as new.", "rare"),
  icecream: gadget("medkit", "Ice Cream", "Three scoops, sprinkles, and a cherry on top.", "rare"),
  ramen: gadget("medkit", "Ramen", "Slurp. Egg, fish cake and all.", "epic"),
  cocoa: gadget("medkit", "Hot Cocoa", "Extra marshmallows, doctor's orders.", "rare"),
  glomekit: gadget("medkit", "Glome Heart", "A crystal heart that mends yours.", "legendary"),
  emojismoke: gadget("smoke", "Emoji Smoke", "Pops into a cloud full of silly faces.", "epic"),
  stinkcheese: gadget("smoke", "Stink Cheese", "Green fog. Bring a peg for your nose.", "rare"),
  pineapple: gadget("frag", "Pineapple", "Goes off in a splash of juice.", "rare"),
  alarm: gadget("frag", "Alarm Clock", "Rings, rings, and wakes everybody up.", "epic"),
  glomenade: gadget("frag", "Glomenade", "Bursts into golden crystal shards.", "legendary"),
  camera: gadget("flash", "Say Cheese", "One big flash, and photos everywhere.", "rare"),
  hotsauce: gadget("molotov", "Hot Sauce", "Four chillies out of three.", "rare"),
  paperplane: gadget("recon", "Paper Plane", "Folded in class, flies like a dart.", "common"),
  snowglobe: gadget("bubble", "Snow Globe", "It's always snowing inside.", "epic"),
  discoball: gadget("bubble", "Disco Ball", "Nobody shoots on the dance floor.", "epic"),
  glomedome: gadget("bubble", "Glome Dome", "A dome of golden light.", "legendary"),
  toaster: gadget("jumppad", "Toaster", "You pop up, and so does the toast.", "epic"),
  mushroom: gadget("jumppad", "Bouncy Mushroom", "Squishy, spotty and very springy.", "rare"),

  // only with a pass: see PASSES in passes.ts
  polaris: prize("rifle", "Polaris", "A star held between two silver rails."),
  quicksilver: prize("pistol", "Quicksilver", "Liquid metal that pulls itself together."),
  moonblade: prize("katana", "Moonblade", "Every phase of the moon, along one blade."),
  lionheart: prize("shotgun", "Lionheart", "A golden lion that roars when it fires."),
  sunking: prize("burst", "Sun King", "A sun that turns faster with every shot."),
  crownjewel: prize("sledge", "Crown Jewel", "The heaviest crown there is."),
  goldapple: {
    kind: "skin",
    name: "Golden Apple",
    blurb: "One a day. Maybe two.",
    gear: "medkit",
  },

  // only for playing: see EARNED in progress.ts for how
  emberfang: prize("knife", "Emberfang", "Volcanic glass with fire still inside."),
  stormcoil: prize("smg", "Stormcoil", "Lightning in a bottle, with a trigger."),
  wyrmbone: prize("rifle", "Wyrmbone", "A dragon's skull that roars when it fires."),
  starblade: prize("katana", "Shattered Star", "Floating shards that snap into a sword."),
  laureate: prize("revolver", "Laureate", "White marble and a wreath of gold."),
  prism: prize("sniper", "Prism", "Drifting crystal that locks together as you aim."),
  eclipse: prize("scythe", "Total Eclipse", "A black sun that burns at the edges."),
  hotstreak: prize("pistol", "Hot Streak", "Every shot fans the flames."),

  // inside the presents under the tree: see PRESENT_SKINS in christmas.ts
  snowblaster: prize("lobber", "Snowball Blaster", "Half sled, half cannon. Keep the drum cold."),
  peppermint: prize("scythe", "Peppermint", "One giant candy cane, licked to a point."),
  gingerpistol: prize("pistol", "Gingerbread Pistol", "Freshly baked. He waves at everyone."),
  nutcracker: prize("shotgun", "Nutcracker", "He opens wide, and out it comes."),
  rednose: prize("sniper", "Red Nose", "It shines brighter while you aim."),
  // what everyone fires in a Snowball Fight
  snowcannon: { ...prize("lobber", "Snowball Cannon", "Quick, cold and fair."), loan: true },

  // only for Horizon's owner: see OWNER_GUNS in twists.ts for what they do
  supernova: { ...prize("rifle", "Supernova", "Every bullet is an exploding star."), owner: true },
  judgement: {
    ...prize("sniper", "Judgement", "Goes through walls, and through everyone behind them."),
    owner: true,
  },
  aimbot: {
    ...prize("sniper", "Aimbot", "Aim or fire, and it finds their head by itself."),
    owner: true,
  },
  singularity: {
    ...prize("rocket", "Singularity", "Fires a black hole that swallows the whole room."),
    owner: true,
  },
  thunderclap: {
    ...prize("revolver", "Thunderclap", "Hit one robot and the lightning finds the rest."),
    owner: true,
  },
  banhammer: {
    ...prize("sledge", "Ban Hammer", "One hit and they're out of the match."),
    owner: true,
  },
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
export const OWNER_LOOKS = LOOK_IDS.filter((id) => LOOKS[id].owner);
export const STANDARD: LookId = "standard";
export const CHRISTMAS_LOOKS: LookId[] = ["candycane", "gingerbread", "knit", "lights"];
/** What owning a look is called in the database. */
export const itemOf = (id: LookId) => `${LOOKS[id].kind}:${id}`;
export const fits = (id: LookId, on: GearId) => {
  const { weapon, gear } = LOOKS[id];
  // wrapping paper is for weapons
  return isEquip(on) ? gear === on : !gear && (!weapon || weapon === on);
};
/** The skin someone's equipment wears, if any. */
export const gadgetOf = (skins: Skins, id: EquipId) => {
  const skin = skinOf(lookOf(skins, id));
  return isGadget(skin) && fits(skin, id) ? skin : null;
};
export const isGadget = (id: LookId): id is GadgetId => LOOKS[id].gear !== undefined;

/** What a weapon wears: one look, or a skin with a wrap over it, written "skin+wrap". */
export type Worn = LookId | `${LookId}+${LookId}`;
/** What each weapon and piece of equipment wears. */
export type Skins = Partial<Record<GearId, Worn>>;

export const lookOf = (skins: Skins, id: GearId): Worn => skins[id] ?? STANDARD;
/** The skin under the wrap, or standard. */
export function skinOf(worn: Worn): LookId {
  const look = worn.split("+")[0] as LookId;
  return LOOKS[look].kind === "skin" ? look : STANDARD;
}
/** The wrap on top, or standard for none. */
export function wrapOf(worn: Worn): LookId {
  const look = worn.split("+").at(-1) as LookId;
  return LOOKS[look].kind === "wrap" ? look : STANDARD;
}
/** Glome skins make an entrance: they spin and sparkle when you switch to them. */
export const isGlome = (worn: Worn) => skinOf(worn).includes("glome");
export const dress = (skin: LookId, wrap: LookId): Worn =>
  skin === STANDARD ? wrap : wrap === STANDARD ? skin : `${skin}+${wrap}`;
/** Puts a look on and leaves the other layer as it is. */
export const putOn = (worn: Worn, look: LookId): Worn =>
  LOOKS[look].kind === "skin" ? dress(look, wrapOf(worn)) : dress(skinOf(worn), look);
export const nameOf = (worn: Worn) =>
  worn
    .split("+")
    .map((l) => LOOKS[l as LookId].name)
    .join(" + ");

/** Keeps only the looks someone owns, on things they fit. */
export function ownedSkins(raw: unknown, owned: readonly string[], ids: readonly GearId[]) {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Skins = {};
  for (const id of ids) {
    const parts = String(s[id] ?? "").split("+");
    const has = (kind: Look["kind"]) =>
      LOOK_IDS.find(
        (x) =>
          LOOKS[x].kind === kind &&
          x !== STANDARD &&
          parts.includes(x) &&
          fits(x, id) &&
          owned.includes(itemOf(x)),
      ) ?? STANDARD;
    const worn = dress(has("skin"), has("wrap"));
    if (worn !== STANDARD) out[id] = worn;
  }
  return out;
}

const WRAPS = LOOK_IDS.filter((id) => LOOKS[id].kind === "wrap");
/** Some bots show off a wrap. */
export function randomLook(r: () => number): LookId {
  return r() < 0.35 ? WRAPS[Math.floor(r() * WRAPS.length)]! : STANDARD;
}
