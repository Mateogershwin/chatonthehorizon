/** Duskfire's Glomes and tasks. docs/database/duskfire.sql decides and pays; this describes it.
 * The shop and boxes are in docs/database/duskfire_shop.sql. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { BoxId, BundleId } from "./catalog";
import type { PassId } from "./passes";
import type { Tally } from "./game";
import type { LookId } from "./skins";

// These rpcs come from docs/database/duskfire.sql, which isn't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const KO_GLOMES = 1;
export const KO_DAY_CAP = 100;
export const TASK_GLOMES = 25;

export type TaskKind = "ko" | "head" | "melee" | "play" | "win" | "snow" | "maps";
export interface Task {
  task: TaskKind;
  goal: number;
  count: number;
}
export interface DuskfireState {
  owned: string[];
  earned_today: number;
  daily: (Task & { done: boolean })[];
  christmas: (Task & { item: `wrap:${LookId}` })[];
}
export interface Payout {
  counted: boolean;
  ko_glomes: number;
  task_glomes: number;
  tasks: TaskKind[];
  items: string[];
}

export function taskText({ task, goal }: Pick<Task, "task" | "goal">) {
  const s = goal === 1 ? "" : "s";
  switch (task) {
    case "ko":
      return `Get ${goal} elimination${s}`;
    case "head":
      return `Get ${goal} headshot elimination${s}`;
    case "melee":
      return `Get ${goal} melee elimination${s}`;
    case "play":
      return `Finish ${goal} match${goal === 1 ? "" : "es"}`;
    case "win":
      return `Win ${goal === 1 ? "a match" : `${goal} matches`}`;
    case "snow":
      return `Finish ${goal} matches on Frostline Station`;
    case "maps":
      return `Finish matches on ${goal} different maps`;
  }
}

/** True when duskfire.sql hasn't been run yet. */
export function isMissingDuskfire(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883" || err.code === "42P01") return true;
  return /duskfire.*(could not find|does not exist)/i.test(err.message ?? "");
}

export async function duskfireState(): Promise<DuskfireState> {
  const { data, error } = await db.rpc("duskfire_state");
  if (error) throw error;
  return data as DuskfireState;
}
export async function startRun(): Promise<string> {
  const { data, error } = await db.rpc("duskfire_start");
  if (error) throw error;
  return data as string;
}
export async function finishRun(run: string, tally: Tally): Promise<Payout> {
  for (let go = 1; ; go++) {
    const { data, error } = await db.rpc("duskfire_finish", { _run: run, _stats: tally });
    if (!error) return data as Payout;
    // a dropped connection has no code. It's worth trying again, because an unsaved win is a loss
    if (error.code || go === 3) throw error;
    await new Promise((r) => setTimeout(r, go * 1500));
  }
}

/** Today's shop: which items, and when they change. */
export interface Shop {
  items: string[];
  ends: string;
}
export async function todaysShop(): Promise<Shop> {
  const { data, error } = await db.rpc("duskfire_shop");
  if (error) throw error;
  return data as Shop;
}
export async function buyItem(item: string): Promise<void> {
  const { error } = await db.rpc("duskfire_buy", { _item: item });
  if (error) throw error;
}
/** Buys the skins of a bundle that you don't have yet. */
export async function buyBundle(bundle: BundleId): Promise<void> {
  const { error } = await db.rpc("duskfire_buy_bundle", { _bundle: bundle });
  if (error) throw error;
}
/** Buys a pass, with its name tag and skins. */
export async function buyPass(pass: PassId): Promise<void> {
  const { error } = await db.rpc("duskfire_buy_pass", { _pass: pass });
  if (error) throw error;
}
/** Sends someone an item from today's shop or a pass, by username. The sender pays. */
export async function giftItem(username: string, item: string): Promise<void> {
  const { error } = await db.rpc("duskfire_gift", { _username: username, _item: item });
  if (error) throw error;
}
export interface GiftGot {
  item: string;
  from: string;
  at: string;
}
const GIFT = "duskfire:";
/** The latest Duskfire gifts someone got, newest first. */
export async function recentGifts(uid: string): Promise<GiftGot[]> {
  const { data, error } = await db
    .from("gifts")
    .select("item_id, created_at, sender:profiles!gifts_from_user_fkey(username, display_name)")
    .eq("to_user", uid)
    .like("item_id", `${GIFT}%`)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []).map((g) => {
    const sender = g.sender as unknown as { username: string; display_name: string } | null;
    return {
      item: String(g.item_id).slice(GIFT.length),
      from: sender?.display_name || sender?.username || "Someone",
      at: String(g.created_at),
    };
  });
}
export async function openBox(box: BoxId): Promise<{ item: string }> {
  const { data, error } = await db.rpc("duskfire_open", { _box: box });
  if (error) throw error;
  return data as { item: string };
}
/**
 * Opens several boxes, one after another. Each is paid for on its own, so if one fails you keep
 * (and have only paid for) the ones before it, and `error` says why it stopped.
 */
export async function openBoxes(
  box: BoxId,
  count: number,
): Promise<{ items: string[]; error: unknown }> {
  const items: string[] = [];
  try {
    while (items.length < count) items.push((await openBox(box)).item);
  } catch (error) {
    return { items, error };
  }
  return { items, error: null };
}

/** The presents under the tree: how many you've opened, and whether today's is one of them. */
export interface Presents {
  opened: number;
  today: boolean;
}
export async function presents(): Promise<Presents> {
  const { data, error } = await db.rpc("duskfire_presents");
  if (error) throw error;
  return data as Presents;
}
export interface Unwrapped {
  opened: number;
  glomes: number;
  item: string | null;
}
export async function openPresent(): Promise<Unwrapped> {
  const { data, error } = await db.rpc("duskfire_open_present");
  if (error) throw error;
  return data as Unwrapped;
}
