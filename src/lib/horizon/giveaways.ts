// Glome code giveaways. In a server text channel, someone types a Glome code (made on the Earn page), how many
// winners and how long it runs. The "Giveaway Bot" posts a card, members press Enter, and when time is up random
// entrants are each paid the code's Glomes. The code itself is never shown.
// Needs docs/database/glome_giveaways.sql; until it's run, starting one says "almost ready".
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// The giveaway functions aren't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Marks a message as a giveaway card, and names the bot that posts it. Keep in sync with the SQL. */
export const GIVEAWAY_TYPE = "giveaway";
export const GIVEAWAY_BOT = { id: "giveaway", name: "Giveaway Bot", emoji: "🎁" } as const;
export const MAX_GIVEAWAY_WINNERS = 20;
export const MAX_GIVEAWAY_TITLE = 100;

export const GIVEAWAY_DURATIONS = [
  { label: "5 minutes", minutes: 5 },
  { label: "30 minutes", minutes: 30 },
  { label: "1 hour", minutes: 60 },
  { label: "6 hours", minutes: 360 },
  { label: "24 hours", minutes: 1440 },
  { label: "3 days", minutes: 4320 },
  { label: "1 week", minutes: 10080 },
] as const;
export const DEFAULT_GIVEAWAY_MINUTES = 60;

export interface GiveawayWinner {
  id: string;
  username: string | null;
  display_name: string | null;
}

export interface GiveawayState {
  message_id: string;
  title: string;
  /** Glomes each winner gets. */
  amount: number;
  winners: number;
  ends_at: string;
  host_id: string;
  entries: number;
  entered: boolean;
  drawn: boolean;
  cancelled: boolean;
  /** The host, or someone who can manage messages in the server. */
  can_manage: boolean;
  winner_list: GiveawayWinner[];
}

export interface GiveawayDraft {
  code: string;
  title: string;
  winners: number;
  minutes: number;
}

export function isGiveawaySetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    e.code === "42883" ||
    (/giveaway/.test(e.message ?? "") &&
      /does not exist|schema cache|Could not find/.test(e.message ?? ""))
  );
}

export const GIVEAWAYS_ALMOST_READY =
  "Giveaways are almost ready. They need a quick database update first.";

/** Same rule as Glome codes on the Earn page. */
export function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

/** Returns what's wrong with a draft giveaway, or null when it can be started. */
export function validateGiveaway(d: GiveawayDraft): string | null {
  const code = normalizeCode(d.code);
  if (!code) return "Type the Glome code to give away.";
  if (!/^[A-Z0-9-]{4,24}$/.test(code)) return "Codes are 4 to 24 letters, numbers or dashes.";
  if (d.title.trim().length > MAX_GIVEAWAY_TITLE)
    return `The title can be up to ${MAX_GIVEAWAY_TITLE} characters.`;
  if (!Number.isInteger(d.winners) || d.winners < 1 || d.winners > MAX_GIVEAWAY_WINNERS)
    return `Pick 1 to ${MAX_GIVEAWAY_WINNERS} winners.`;
  if (!GIVEAWAY_DURATIONS.some((x) => x.minutes === d.minutes)) return "Pick how long it runs.";
  return null;
}

export function isGiveawayOpen(g: Pick<GiveawayState, "ends_at" | "drawn">, now = Date.now()) {
  return !g.drawn && new Date(g.ends_at).getTime() > now;
}

/** Ended but nobody has drawn the winners yet. */
export function needsDraw(g: Pick<GiveawayState, "ends_at" | "drawn">, now = Date.now()) {
  return !g.drawn && new Date(g.ends_at).getTime() <= now;
}

/** "Ends in 42m", "Ends in 5h", "Ends in 3 days", "Drawing winners…". */
export function giveawayTimeLeft(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "Drawing winners…";
  const secs = Math.ceil(ms / 1000);
  if (secs < 60) return `Ends in ${secs}s`;
  const mins = Math.ceil(ms / 60_000);
  if (mins < 60) return `Ends in ${mins}m`;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 48) return `Ends in ${hours}h`;
  return `Ends in ${Math.round(ms / 86_400_000)} days`;
}

export function winnerName(w: GiveawayWinner) {
  return w.display_name || w.username || "Someone";
}

/** Starts a giveaway in a server text channel. Returns the card's message id. */
export async function startGiveaway(channelId: string, d: GiveawayDraft): Promise<string> {
  const { data, error } = await db.rpc("start_glome_giveaway", {
    _channel: channelId,
    _code: normalizeCode(d.code),
    _title: d.title.trim(),
    _winners: d.winners,
    _minutes: d.minutes,
  });
  if (error) throw isGiveawaySetupMissing(error) ? new Error(GIVEAWAYS_ALMOST_READY) : error;
  if (!data) throw new Error("That code doesn't exist");
  return data as string;
}

export async function enterGiveaway(messageId: string, enter = true) {
  const { error } = await db.rpc("enter_glome_giveaway", { _message: messageId, _enter: enter });
  if (error) throw isGiveawaySetupMissing(error) ? new Error(GIVEAWAYS_ALMOST_READY) : error;
}

/** Host or server mods: draw the winners now, or cancel (nobody wins, the code's uses go back). */
export async function closeGiveaway(messageId: string, cancel: boolean) {
  const { error } = await db.rpc("close_glome_giveaway", { _message: messageId, _cancel: cancel });
  if (error) throw isGiveawaySetupMissing(error) ? new Error(GIVEAWAYS_ALMOST_READY) : error;
}

export async function drawGiveaway(messageId: string) {
  const { error } = await db.rpc("draw_glome_giveaway", { _message: messageId });
  if (error) throw error;
}

// Giveaways this browser has already asked the database to draw.
const drawTried = new Set<string>();

/** Asks the database to draw an ended giveaway, once per page load. Resolves true if it asked. */
export async function drawGiveawayOnce(messageId: string): Promise<boolean> {
  if (drawTried.has(messageId)) return false;
  drawTried.add(messageId);
  try {
    await drawGiveaway(messageId);
  } catch {
    // Someone else will draw it; the database only ever draws once.
  }
  return true;
}

/** Loads the giveaways shown in a chat. */
export function useGiveawayStates(messageIds: string[]) {
  const ids = [...new Set(messageIds)].sort();
  return useQuery({
    queryKey: ["giveaways", ids],
    enabled: ids.length > 0,
    retry: (count, error) => !isGiveawaySetupMissing(error) && count < 2,
    // Keep the entry count fresh while the chat is open.
    refetchInterval: 20_000,
    queryFn: async (): Promise<GiveawayState[]> => {
      const { data, error } = await db.rpc("glome_giveaway_state", { _messages: ids });
      if (error) throw error;
      return (data ?? []) as GiveawayState[];
    },
  });
}
