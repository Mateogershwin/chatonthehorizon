/**
 * Things you can pick up in shops and pay for at the till.
 * In Horizon World you pay with Horizon cash; in your own city, with city coins.
 */
import type { Perk } from "./scene";

export type ItemId =
  | "icecream"
  | "cola"
  | "sandwich"
  | "plush"
  | "jetpack"
  | "skateboard"
  | "dog"
  | "sportscar"
  | "suitcase";

export interface ShopItem {
  id: ItemId;
  name: string;
  price: number;
  color: string;
  /** What it does once bought. */
  effect: { perk: Perk } | { boost: number } | { car: true } | { keepsake: true } | { snack: true };
  blurb: string;
}

export const ITEMS: Record<ItemId, ShopItem> = {
  icecream: {
    id: "icecream",
    name: "Ice cream",
    price: 15,
    color: "#ffd1e8",
    effect: { boost: 30 },
    blurb: "Run faster for 30 seconds.",
  },
  cola: {
    id: "cola",
    name: "Glome Cola",
    price: 10,
    color: "#e04848",
    effect: { boost: 20 },
    blurb: "Fizzy! Faster for 20 seconds.",
  },
  sandwich: {
    id: "sandwich",
    name: "Sandwich",
    price: 12,
    color: "#e8c07a",
    effect: { snack: true },
    blurb: "Tasty.",
  },
  plush: {
    id: "plush",
    name: "Glome plush",
    price: 40,
    color: "#ffc24a",
    effect: { keepsake: true },
    blurb: "A soft glowing Glome toy.",
  },
  jetpack: {
    id: "jetpack",
    name: "Jetpack",
    price: 1500,
    color: "#9aa0aa",
    effect: { perk: "jetpack" },
    blurb: "Hold Space (or the jump button) to fly.",
  },
  skateboard: {
    id: "skateboard",
    name: "Skateboard",
    price: 300,
    color: "#e85aa8",
    effect: { perk: "skateboard" },
    blurb: "Get around much faster.",
  },
  dog: {
    id: "dog",
    name: "Pet dog",
    price: 400,
    color: "#b8844a",
    effect: { perk: "dog" },
    blurb: "A loyal friend who follows you.",
  },
  sportscar: {
    id: "sportscar",
    name: "Sports car keys",
    price: 900,
    color: "#e0201a",
    effect: { car: true },
    blurb: "Call your fast red car anywhere.",
  },
  suitcase: {
    id: "suitcase",
    name: "Suitcase",
    price: 60,
    color: "#7a4ad0",
    effect: { perk: "suitcase" },
    blurb: "Rolls along behind you. Very airport.",
  },
};

/** What's on the shelves in each kind of shop room. */
export const SHELVES: Record<"shop" | "mall", ItemId[]> = {
  shop: ["icecream", "cola", "sandwich", "plush"],
  mall: ["jetpack", "skateboard", "dog", "sportscar", "suitcase", "icecream"],
};

/** Things you only need to buy once. */
export const isOneOff = (id: ItemId) => {
  const e = ITEMS[id].effect;
  return "perk" in e || "car" in e;
};

export function basketTotal(ids: ItemId[]) {
  return ids.reduce((sum, id) => sum + ITEMS[id].price, 0);
}
