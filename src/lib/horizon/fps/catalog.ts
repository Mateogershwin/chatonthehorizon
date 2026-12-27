/**
 * Everything Duskfire's shop and boxes can give. docs/database/duskfire_shop.sql holds the same
 * list and does all the paying and rolling; a test checks that the two agree.
 */
import { EMOTES, EMOTE_IDS, type EmoteId } from "./emotes";
import { PRESENT_SKINS } from "./christmas";
import { EARNED } from "./progress";
import { PASSES, PASS_IDS, passItem } from "./passes";
import {
  CHRISTMAS_LOOKS,
  LOOKS,
  LOOK_IDS,
  OWNER_LOOKS,
  itemOf,
  type LookId,
  type Rarity,
} from "./skins";

export type EffectId = "confetti" | "bubbles" | "petals" | "frost" | "voltage" | "collapse";
export interface Effect {
  id: EffectId;
  name: string;
  blurb: string;
  rarity: Rarity;
}
/** What happens where you eliminate someone. */
export const EFFECTS: Record<EffectId, Effect> = {
  confetti: {
    id: "confetti",
    name: "Confetti Pop",
    blurb: "A burst of paper in every colour.",
    rarity: "common",
  },
  bubbles: {
    id: "bubbles",
    name: "Bubble Bath",
    blurb: "They float away in soap bubbles.",
    rarity: "common",
  },
  petals: {
    id: "petals",
    name: "Petal Fall",
    blurb: "Pink petals drift down.",
    rarity: "rare",
  },
  frost: {
    id: "frost",
    name: "Deep Freeze",
    blurb: "Shatters into splinters of ice.",
    rarity: "rare",
  },
  voltage: {
    id: "voltage",
    name: "Overload",
    blurb: "Lightning jumps out of every joint.",
    rarity: "epic",
  },
  collapse: {
    id: "collapse",
    name: "Collapse",
    blurb: "Pulled into a dark star, then gone.",
    rarity: "legendary",
  },
};
export const EFFECT_IDS = Object.keys(EFFECTS) as EffectId[];

export const RARITIES: Rarity[] = ["common", "rare", "epic", "legendary"];
export const RARITY: Record<Rarity, { name: string; color: string; price: number }> = {
  common: { name: "Common", color: "#9fb3c8", price: 150 },
  rare: { name: "Rare", color: "#4aa8ff", price: 300 },
  epic: { name: "Epic", color: "#c06bff", price: 600 },
  legendary: { name: "Legendary", color: "#ffb52e", price: 1200 },
};

export type ItemKind = "wrap" | "skin" | "effect" | "emote";
export interface Item {
  /** `wrap:dune`, `skin:tiger`, `effect:frost` or `emote:reboot`. */
  item: string;
  kind: ItemKind;
  name: string;
  blurb: string;
  rarity: Rarity;
  look?: LookId;
  effect?: EffectId;
  emote?: EmoteId;
}
export const CATALOG: Item[] = [
  ...LOOK_IDS.flatMap((id): Item[] => {
    const { kind, name, blurb, rarity } = LOOKS[id];
    return rarity ? [{ item: itemOf(id), kind, name, blurb, rarity, look: id }] : [];
  }),
  ...EFFECT_IDS.map((id): Item => {
    const { name, blurb, rarity } = EFFECTS[id];
    return { item: `effect:${id}`, kind: "effect", name, blurb, rarity, effect: id };
  }),
  ...EMOTE_IDS.flatMap((id): Item[] => {
    const { name, blurb, rarity } = EMOTES[id];
    return rarity ? [{ item: `emote:${id}`, kind: "emote", name, blurb, rarity, emote: id }] : [];
  }),
];
export const itemInfo = (item: string) => CATALOG.find((x) => x.item === item);
/** The name of anything that can be a gift, passes too. */
export const itemName = (item: string) =>
  itemInfo(item)?.name ??
  PRESENT_SKINS.map((p) => LOOKS[p.look]).find((l) => itemOf(l.id) === item)?.name ??
  OWNER_LOOKS.map((id) => LOOKS[id]).find((l) => itemOf(l.id) === item)?.name ??
  PASS_IDS.map((id) => PASSES[id]).find((p) => passItem(p.id) === item)?.name ??
  "a Duskfire item";

export type BoxId = "skin" | "box1" | "box2" | "box3";
export interface Box {
  id: BoxId;
  name: string;
  blurb: string;
  price: number;
  kinds: ItemKind[];
  /** Chances in a hundred. */
  odds: Record<Rarity, number>;
}
const EVERYTHING: ItemKind[] = ["wrap", "skin", "effect", "emote"];
export const BOXES: Record<BoxId, Box> = {
  skin: {
    id: "skin",
    name: "Skin Box",
    blurb: "Always a skin or a wrap.",
    price: 300,
    kinds: ["wrap", "skin"],
    odds: { common: 40, rare: 35, epic: 18, legendary: 7 },
  },
  box1: {
    id: "box1",
    name: "Loot Box 1",
    blurb: "Skins, wraps, effects or emotes.",
    price: 100,
    kinds: EVERYTHING,
    odds: { common: 70, rare: 24, epic: 5, legendary: 1 },
  },
  box2: {
    id: "box2",
    name: "Loot Box 2",
    blurb: "Better odds of something rare.",
    price: 250,
    kinds: EVERYTHING,
    odds: { common: 35, rare: 42, epic: 18, legendary: 5 },
  },
  box3: {
    id: "box3",
    name: "Loot Box 3",
    blurb: "Never common. The best odds.",
    price: 500,
    kinds: EVERYTHING,
    odds: { common: 0, rare: 45, epic: 38, legendary: 17 },
  },
};
export const BOX_IDS = Object.keys(BOXES) as BoxId[];

export type BundleId = "rush" | "breaker" | "vault";
/** Legendary Glome skins together, for less than one by one, with some Glomes back. */
export interface Bundle {
  id: BundleId;
  name: string;
  blurb: string;
  items: string[];
  /** The price of each skin in it, and the Glomes that come back with it. */
  each: number;
  back: number;
}
export const BUNDLES: Record<BundleId, Bundle> = {
  rush: {
    id: "rush",
    name: "Glome Rush",
    blurb: "A golden AK-47 and the pistol to match.",
    items: ["skin:akglome", "skin:glomeagle"],
    each: 1000,
    back: 125,
  },
  breaker: {
    id: "breaker",
    name: "Glome Breaker",
    blurb: "For getting up close: a crystal scythe and a giant hammer.",
    items: ["skin:glomereaper", "skin:glomehammer"],
    each: 1000,
    back: 125,
  },
  vault: {
    id: "vault",
    name: "Glome Vault",
    blurb: "Five Glome skins in one go.",
    items: [
      "skin:akglome",
      "skin:glomeagle",
      "skin:glomereaper",
      "skin:glomehammer",
      "skin:glomeyrambit",
    ],
    each: 950,
    back: 150,
  },
};
export const BUNDLE_IDS = Object.keys(BUNDLES) as BundleId[];

/** What a bundle costs someone: only the skins they don't have yet. */
export function bundleDeal(b: Bundle, found: readonly string[]) {
  const n = b.items.filter((x) => !found.includes(x)).length;
  const apart = b.items.reduce(
    (sum, x) => sum + (found.includes(x) ? 0 : RARITY[itemInfo(x)!.rarity].price),
    0,
  );
  return { left: n, price: n * b.each, back: n * b.back, apart };
}

/** Every item there is, with the things that the shop never sells one by one. */
export const ALL_ITEMS: readonly string[] = [
  ...CATALOG.map((x) => x.item),
  ...CHRISTMAS_LOOKS.map(itemOf),
  ...EARNED.map((x) => itemOf(x.look)),
  ...PRESENT_SKINS.map((x) => itemOf(x.look)),
  ...PASS_IDS.flatMap((id) => [passItem(id), ...PASSES[id].looks.map(itemOf)]),
];

/** Everything, with the overpowered weapons only Horizon's owner has. */
export const OWNER_ITEMS: readonly string[] = [...ALL_ITEMS, ...OWNER_LOOKS.map(itemOf)];

/** What someone can use: what they've found, or everything for Horizon's owner. */
export const usable = (found: readonly string[], isTrueOwner: boolean) =>
  isTrueOwner ? OWNER_ITEMS : found;

/** The most boxes you can open in one go. */
export const MOST_BOXES = 10;

/** How many of a box someone can open right now: what's left to find, and what they can pay for. */
export function mostBoxes(box: Box, owned: readonly string[], glomes: number): number {
  const left = CATALOG.filter(
    (x) => box.odds[x.rarity] > 0 && box.kinds.includes(x.kind) && !owned.includes(x.item),
  ).length;
  return Math.min(MOST_BOXES, left, Math.floor(glomes / box.price));
}

/**
 * The real odds for someone: nothing comes twice, so a rarity they've finished drops out and the
 * others share its chance. Null when there's nothing left to find.
 */
export function oddsFor(box: Box, owned: readonly string[]): Record<Rarity, number> | null {
  const left = RARITIES.map((r) =>
    CATALOG.some((x) => x.rarity === r && box.kinds.includes(x.kind) && !owned.includes(x.item))
      ? box.odds[r]
      : 0,
  );
  const total = left.reduce((a, b) => a + b, 0);
  if (!total) return null;
  return Object.fromEntries(RARITIES.map((r, i) => [r, (left[i]! / total) * 100])) as Record<
    Rarity,
    number
  >;
}
