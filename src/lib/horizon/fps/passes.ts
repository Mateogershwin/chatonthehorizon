/**
 * The Prime Pass and the Aurum Pass: bought once with Glomes and yours to keep. Each gives skins
 * you can't get another way and changes how your name looks. They never make anyone stronger.
 * The numbers have to match docs/database/duskfire_shop.sql.
 */
import type { LookId } from "./skins";

export type PassId = "prime" | "aurum";
export interface Pass {
  id: PassId;
  name: string;
  /** What's on the name tag. */
  tag: string;
  blurb: string;
  price: number;
  looks: LookId[];
}
export const PASSES: Record<PassId, Pass> = {
  prime: {
    id: "prime",
    name: "Prime Pass",
    tag: "Prime",
    blurb: "A silver name tag and three skins made of starlight and liquid metal.",
    price: 1500,
    looks: ["polaris", "quicksilver", "moonblade"],
  },
  aurum: {
    id: "aurum",
    name: "Aurum Pass",
    tag: "Aurum",
    blurb: "A golden name tag that shimmers, four royal skins, and everything in the Prime Pass.",
    price: 3500,
    looks: ["lionheart", "sunking", "crownjewel", "goldapple"],
  },
};
export const PASS_IDS = Object.keys(PASSES) as PassId[];
export const passItem = (id: PassId) => `pass:${id}`;

/** Which name tag someone has: the best one they own. */
export const passOf = (owned: readonly string[]): PassId | null =>
  owned.includes("pass:aurum") ? "aurum" : owned.includes("pass:prime") ? "prime" : null;
export const readPass = (x: unknown): PassId | null => PASS_IDS.find((id) => id === x) ?? null;

/** The Aurum Pass holds the Prime Pass, so whoever has Prime only pays the difference. */
export const passPrice = (id: PassId, found: readonly string[]) =>
  PASSES[id].price - (id === "aurum" && found.includes("pass:prime") ? PASSES.prime.price : 0);

/** The pass a skin comes with. */
export const passWith = (look: LookId) =>
  PASS_IDS.map((id) => PASSES[id]).find((p) => p.looks.includes(look));
