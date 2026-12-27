/**
 * Levels, win streaks and ranked. docs/database/duskfire_progress.sql counts and decides all of it;
 * this holds the same numbers so the app can show them, and a test checks that the two agree.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { cleanAvatar, type Avatar } from "./avatar";
import type { Difficulty } from "./bots";
import { EMOTE_IDS, type EmoteId } from "./emotes";
import { readPass, type PassId } from "./passes";
import type { LookId } from "./skins";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** XP from level `n` to the next one. */
export const levelStep = (n: number) => Math.min(1000, 50 + 50 * n);
export interface Level {
  level: number;
  /** XP into this level, and what the whole level takes. */
  into: number;
  need: number;
}
export function levelOf(xp: number): Level {
  let level = 1;
  let into = xp;
  while (into >= levelStep(level)) into -= levelStep(level++);
  return { level, into, need: levelStep(level) };
}

export type TierId = "bronze" | "silver" | "gold" | "platinum" | "diamond" | "eclipse" | "duskfire";
export interface Tier {
  id: TierId;
  name: string;
  /** Light, middle and dark. */
  colors: [string, string, string];
  loss: number;
  bots: Difficulty;
}
export const TIER_POINTS = 300;
export const TIERS: Tier[] = [
  {
    id: "bronze",
    name: "Bronze",
    colors: ["#f0b48a", "#b06a3c", "#5e3219"],
    loss: 8,
    bots: "easy",
  },
  {
    id: "silver",
    name: "Silver",
    colors: ["#f4f8fc", "#a9b7c6", "#566373"],
    loss: 12,
    bots: "normal",
  },
  {
    id: "gold",
    name: "Gold",
    colors: ["#ffe9a0", "#f0ae2c", "#8a5608"],
    loss: 16,
    bots: "normal",
  },
  {
    id: "platinum",
    name: "Platinum",
    colors: ["#d5fff4", "#4cc9b0", "#17695d"],
    loss: 20,
    bots: "hard",
  },
  {
    id: "diamond",
    name: "Diamond",
    colors: ["#dcf1ff", "#58a8ff", "#1c4fae"],
    loss: 24,
    bots: "hard",
  },
  {
    id: "eclipse",
    name: "Eclipse",
    colors: ["#e6c8ff", "#8f46e8", "#36106e"],
    loss: 27,
    bots: "hard",
  },
  {
    id: "duskfire",
    name: "Duskfire",
    colors: ["#ffd9a0", "#ff5a2a", "#8a0f3c"],
    loss: 30,
    bots: "hard",
  },
];
export interface Rank {
  tier: Tier;
  /** Which tier, from 0. */
  at: number;
  /** "Gold II". The last tier has no divisions. */
  name: string;
  /** 3, 2 or 1, and 0 at the very top. */
  division: number;
  /** Points into this division, out of 100. */
  into: number;
}
export function rankOf(rp: number): Rank {
  const at = Math.min(TIERS.length - 1, Math.floor(rp / TIER_POINTS));
  const tier = TIERS[at]!;
  if (at === TIERS.length - 1) return { tier, at, name: tier.name, division: 0, into: 100 };
  const past = rp - at * TIER_POINTS;
  const division = 3 - Math.floor(past / 100);
  return { tier, at, name: `${tier.name} ${"I".repeat(division)}`, division, into: past % 100 };
}

export interface Progress {
  xp: number;
  rp: number;
  best_rp: number;
  streak: number;
  best_streak: number;
  matches: number;
  wins: number;
  kills: number;
  ranked_wins: number;
  ranked_losses: number;
  /** Set when Horizon's owner has banned you from Duskfire. */
  banned?: boolean;
  last: { run: string; xp: number; rp: number; ranked: boolean; won: boolean } | null;
}

export type Need = "level" | "rank" | "streak";
/** Skins that can't be bought: you play until they're yours. */
export const EARNED: { look: LookId; need: Need; goal: number }[] = [
  { look: "emberfang", need: "level", goal: 10 },
  { look: "stormcoil", need: "level", goal: 20 },
  { look: "wyrmbone", need: "level", goal: 35 },
  { look: "starblade", need: "level", goal: 50 },
  { look: "laureate", need: "rank", goal: 600 },
  { look: "prism", need: "rank", goal: 1200 },
  { look: "eclipse", need: "rank", goal: 1800 },
  { look: "hotstreak", need: "streak", goal: 10 },
];

export function needText({ need, goal }: { need: Need; goal: number }) {
  if (need === "level") return `Reach level ${goal}`;
  if (need === "streak") return `Win ${goal} matches in a row`;
  return `Reach ${rankOf(goal).tier.name} in ranked`;
}
/** How far along you are, from 0 to 1. */
export function needDone(p: Progress, { need, goal }: { need: Need; goal: number }) {
  const [have, want] =
    need === "level"
      ? [levelOf(p.xp).level, goal]
      : need === "streak"
        ? [p.best_streak, goal]
        : [p.best_rp, goal];
  return Math.min(1, have / want);
}

/** A ranked win has to take this long to give points, and only so many a day do. */
export const RANKED_SECONDS = 75;
export const RANKED_WINS_A_DAY = 25;
/** Why a win gave less than it should have, or null when all is well. */
export function winProblem(o: {
  ranked: boolean;
  /** How long the match took, in seconds. */
  took: number;
  /** What the server wrote down for it, or null if it never heard about it. */
  last: Progress["last"];
}): string | null {
  if (!o.last)
    return "This win couldn't be saved, so it gave nothing. Check your connection before the next match.";
  if (!o.last.won)
    return "The match ended too fast for the server to believe it, so it didn't count as a win.";
  if (!o.ranked || o.last.rp > 0) return null;
  return o.took < RANKED_SECONDS
    ? `No ranked points, because the win took less than ${RANKED_SECONDS} seconds.`
    : `No ranked points, because ${RANKED_WINS_A_DAY} wins a day give them and you've had them all. More tomorrow!`;
}

export async function duskfireProgress(): Promise<Progress> {
  const { data, error } = await db.rpc("duskfire_progress");
  if (error) throw error;
  return data as Progress;
}
/** Starts a ranked match. It counts as lost until it's won. */
export async function startRanked(): Promise<string> {
  const { data, error } = await db.rpc("duskfire_start_ranked");
  if (error) throw error;
  return data as string;
}

export type BoardBy = "rank" | "level" | "streak";
export interface Leader {
  place: number;
  user_id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  decoration: string | null;
  xp: number;
  rp: number;
  streak: number;
  best_streak: number;
  wins: number;
  /** Which pass they have. Missing until the database knows about passes. */
  pass?: string | null;
}
export async function duskfireLeaders(by: BoardBy): Promise<Leader[]> {
  const { data, error } = await db.rpc("duskfire_leaderboard", { _by: by });
  if (error) throw error;
  return (data ?? []) as Leader[];
}

/** Someone on the podium in the lobby. */
export interface Champion {
  id: string;
  name: string;
  pass: PassId | null;
  avatar: Avatar;
  emote: EmoteId;
}
/** The best three in Ranked. */
export async function duskfirePodium(): Promise<Champion[]> {
  const { data, error } = await db.rpc("duskfire_podium");
  // without its SQL there are names, but nobody's look
  const rows = error
    ? (await duskfireLeaders("rank")).filter((l) => l.place <= 3)
    : ((data ?? []) as (Leader & { avatar?: unknown; emote?: unknown })[]);
  return rows.slice(0, 3).map((r) => readChampion(r));
}
export const readChampion = (
  r: Pick<Leader, "user_id" | "display_name" | "username" | "pass"> & {
    avatar?: unknown;
    emote?: unknown;
  },
): Champion => ({
  id: r.user_id,
  name: r.display_name || r.username || "Player",
  pass: readPass(r.pass),
  avatar: cleanAvatar(r.avatar),
  emote: EMOTE_IDS.find((x) => x === r.emote) ?? "cheer",
});
/** Keeps your look for the podium. */
export async function saveLook(avatar: Avatar, emote: EmoteId) {
  const { error } = await db.rpc("duskfire_save_look", { _avatar: avatar, _emote: emote });
  if (error) throw error;
}

export interface ArmedPlayer {
  user_id: string;
  username: string | null;
  display_name: string;
  items: string[];
}
/** Who has been given owner weapons. Only Horizon's owner gets an answer. */
export async function ownerWeapons(): Promise<ArmedPlayer[]> {
  const { data, error } = await db.rpc("duskfire_owner_weapons");
  if (error) throw error;
  return (data ?? []) as ArmedPlayer[];
}
/** Gives someone an owner weapon, or takes it back. The database checks that you're the owner. */
export async function setOwnerWeapon(username: string, item: string, on: boolean) {
  const { error } = await db.rpc("duskfire_set_owner_weapon", {
    _username: username,
    _item: item,
    _on: on,
  });
  if (error) throw error;
}

export interface BannedPlayer {
  user_id: string;
  username: string | null;
  display_name: string;
  banned_at: string;
}
/** Who can't play Duskfire. Only Horizon's owner gets an answer. */
export async function duskfireBans(): Promise<BannedPlayer[]> {
  const { data, error } = await db.rpc("duskfire_bans_list");
  if (error) throw error;
  return (data ?? []) as BannedPlayer[];
}
/** Bans someone from Duskfire, or lets them back in. The database checks that you're the owner. */
export async function duskfireBan(user: string, on: boolean) {
  const { error } = await db.rpc("duskfire_ban", { _user: user, _on: on });
  if (error) throw error;
}
