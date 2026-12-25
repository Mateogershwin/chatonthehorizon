// Horizon Recap: your year in numbers. Every number comes from my_recap() in docs/database/year_recap.sql, which only
// ever answers about the person who is signed in.
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// my_recap isn't in the generated Supabase types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export interface Recap {
  year: number;
  messages: number;
  dm_messages: number;
  active_days: number;
  longest_streak: number;
  busiest_day: { day: string; messages: number } | null;
  /** Messages sent in each hour of the day, midnight first, in the person's own time zone. */
  hours: number[];
  top_server: { name: string; messages: number } | null;
  servers_chatted: number;
  glomes: number;
  top_friend: { name: string; messages: number } | null;
  new_friends: number;
  new_items: number;
  gifts_sent: number;
  calls_started: number;
  /** null when the database doesn't have minigames or reactions switched on. */
  games_played: number | null;
  reactions_received: number | null;
  top_emoji: {
    emoji: string | null;
    name: string | null;
    image_url: string | null;
    count: number;
  } | null;
}

/** The year to look back on: this year in December, last year for the rest of the time. */
export function recapYear(now = new Date()) {
  return Math.max(2026, now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1);
}
/** The sidebar link shows from 20 December to the end of January. */
export function isRecapSeason(now = new Date()) {
  return now.getMonth() === 0
    ? now.getFullYear() > 2026
    : now.getMonth() === 11 && now.getDate() >= 20;
}
/** True while the year is still going, so the numbers can still grow. */
export const isStillCounting = (year: number, now = new Date()) => now.getFullYear() === year;

export function isRecapMissing(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  return (
    !!err &&
    (err.code === "PGRST202" ||
      err.code === "42883" ||
      /could not find the function/i.test(err.message ?? ""))
  );
}

/** My own recap. null = year_recap.sql hasn't been run yet. */
export function useRecap(uid: string, year: number) {
  return useQuery({
    queryKey: ["recap", uid, year],
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await db.rpc("my_recap", {
        _year: year,
        _tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      if (error) {
        if (isRecapMissing(error)) return null;
        throw error;
      }
      return data as Recap;
    },
  });
}

/** "9 am", "12 noon", "midnight". */
export function hourLabel(h: number) {
  if (h === 0) return "midnight";
  if (h === 12) return "noon";
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}
export const peakHour = (hours: number[]) => hours.indexOf(Math.max(...hours));

/** "12 December" from "2026-12-12". */
export function dayLabel(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export interface RecapTitle {
  name: string;
  why: string;
}
/** The title on the card. The first one that fits wins, and each is earned from the numbers. */
export function recapTitle(r: Recap): RecapTitle {
  const share = (from: number, to: number) =>
    r.hours.slice(from, to).reduce((a, b) => a + b, 0) / Math.max(1, r.messages);
  const percent = (n: number) => `${Math.round(n * 100)}%`;
  if (r.messages < 20)
    return { name: "Fresh Face", why: "Your Horizon story is only just starting." };
  const night = share(22, 24) + share(0, 4);
  if (night >= 0.4)
    return {
      name: "Night Owl",
      why: `${percent(night)} of your messages were sent between 10 pm and 4 am.`,
    };
  const morning = share(5, 9);
  if (morning >= 0.3)
    return {
      name: "Early Bird",
      why: `${percent(morning)} of your messages were sent between 5 am and 9 am.`,
    };
  if (r.longest_streak >= 14)
    return { name: "Always Around", why: `You chatted ${r.longest_streak} days in a row.` };
  if ((r.reactions_received ?? 0) >= Math.max(20, r.messages / 2))
    return {
      name: "Crowd Favourite",
      why: `People reacted to your messages ${r.reactions_received!.toLocaleString("en-GB")} times.`,
    };
  if ((r.games_played ?? 0) >= 50)
    return { name: "Arcade Regular", why: `You finished ${r.games_played} minigames.` };
  const dms = r.dm_messages / r.messages;
  if (dms >= 0.7)
    return {
      name: "Close Confidant",
      why: `${percent(dms)} of your messages were in DMs and groups.`,
    };
  if (dms <= 0.2)
    return {
      name: "Life of the Server",
      why: `${percent(1 - dms)} of your messages were in servers.`,
    };
  return { name: "All-Rounder", why: "Servers, DMs, any time of day. You were everywhere." };
}

export interface CardOptions {
  showServer: boolean;
  showFriend: boolean;
}
export interface CardStat {
  value: string;
  label: string;
}
/** The six numbers on the card. Zeros and stats the database can't give are swapped for the next in line. */
export function cardStats(r: Recap, { showServer, showFriend }: CardOptions): CardStat[] {
  const n = (v: number) => v.toLocaleString("en-GB");
  const count = (v: number | null, one: string, many: string): CardStat | null =>
    v ? { value: n(v), label: v === 1 ? one : many } : null;
  const list: (CardStat | null)[] = [
    count(r.glomes, "Glome collected", "Glomes collected"),
    count(r.active_days, "day chatting", "days chatting"),
    showServer && r.top_server ? { value: r.top_server.name, label: "top server" } : null,
    showFriend && r.top_friend ? { value: r.top_friend.name, label: "most chatted with" } : null,
    count(r.reactions_received, "reaction received", "reactions received"),
    r.longest_streak > 1 ? { value: `${r.longest_streak} days`, label: "best streak" } : null,
    count(r.new_friends, "new friend", "new friends"),
    count(r.games_played, "minigame finished", "minigames finished"),
    count(r.new_items, "new item", "new items"),
    count(r.calls_started, "call started", "calls started"),
    count(r.gifts_sent, "gift sent", "gifts sent"),
    count(r.servers_chatted, "server chatted in", "servers chatted in"),
  ];
  return list.filter((s): s is CardStat => !!s).slice(0, 6);
}
