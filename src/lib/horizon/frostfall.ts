// The Frostfall Festival, Horizon's January 2027 event: dates, daily quests, the 30-step reward track and server
// goals. The database (docs/database/frostfall_festival.sql) holds the same numbers and decides every reward;
// frostfall.test.ts checks the two agree.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { catalog, isItemKind, itemInfo, type ItemKind, type Rarity } from "@/lib/cosmetics";

// frostfall_* isn't in the generated Supabase types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = supabase as unknown as SupabaseClient<any>;

/** 1 January to the end of 31 January 2027, UK time (the same as UTC in winter). */
export const FROST_STARTS = new Date("2027-01-01T00:00:00Z");
export const FROST_ENDS = new Date("2027-02-01T00:00:00Z");
/** Rewards already reached can still be collected until the end of 7 February. */
export const FROST_COLLECT_ENDS = new Date("2027-02-08T00:00:00Z");

export type FrostPhase = "soon" | "open" | "collect" | "over";
export function frostPhase(now: number = Date.now()): FrostPhase {
  if (now < FROST_STARTS.getTime()) return "soon";
  if (now < FROST_ENDS.getTime()) return "open";
  return now < FROST_COLLECT_ENDS.getTime() ? "collect" : "over";
}

/** "3 days", "5 hours" or "12 minutes" until a date, rounded up. */
export function timeLeft(until: Date, now: number = Date.now()) {
  const minutes = Math.max(0, Math.ceil((until.getTime() - now) / 60_000));
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (minutes >= 2 * 1440) return say(Math.ceil(minutes / 1440), "day");
  if (minutes > 90) return say(Math.ceil(minutes / 60), "hour");
  return say(minutes, "minute");
}

export type FrostQuestId = "visit" | "chat" | "reply" | "react" | "game" | "social";
export interface FrostQuest {
  id: FrostQuestId;
  title: string;
  hint: string;
  snowflakes: number;
  goal: number;
}
export const FROST_QUESTS: FrostQuest[] = [
  {
    id: "visit",
    title: "Visit the festival",
    hint: "You're here, so this one's done.",
    snowflakes: 10,
    goal: 1,
  },
  {
    id: "chat",
    title: "Send 10 messages",
    hint: "In servers, groups or DMs.",
    snowflakes: 20,
    goal: 10,
  },
  {
    id: "reply",
    title: "Reply to someone",
    hint: "Use Reply on a message someone else sent.",
    snowflakes: 20,
    goal: 1,
  },
  { id: "react", title: "React to 3 messages", hint: "Any emoji counts.", snowflakes: 15, goal: 3 },
  {
    id: "game",
    title: "Finish a minigame",
    hint: "You'll find them in Community.",
    snowflakes: 15,
    goal: 1,
  },
  {
    id: "social",
    title: "Join in",
    hint: "Vote in a poll, or spend 3 minutes in a voice channel.",
    snowflakes: 20,
    goal: 1,
  },
];
export const FROST_DAILY_MAX = FROST_QUESTS.reduce((n, q) => n + q.snowflakes, 0);

export const FROST_STEP = 60;
/** What each step gives, in order: "glomes:<amount>", "badge:<id>" or an item key like "deco:ff_fox". */
export const FROST_TRACK = [
  "glomes:50",
  "plate:ff_pines",
  "glomes:50",
  "glomes:75",
  "deco:ff_hat",
  "glomes:75",
  "glomes:75",
  "name:ff_ice",
  "glomes:100",
  "badge:frostfall",
  "glomes:100",
  "glomes:100",
  "frame:ff_icicles",
  "glomes:100",
  "deco:ff_penguin",
  "glomes:125",
  "glomes:125",
  "mat:ff_pond",
  "glomes:125",
  "fx:ff_cabin",
  "glomes:150",
  "glomes:150",
  "plate:ff_tracks",
  "glomes:150",
  "deco:ff_globe",
  "glomes:200",
  "glomes:200",
  "glomes:200",
  "glomes:300",
  "deco:ff_fox",
] as const;

export type FrostReward =
  | { type: "glomes"; amount: number }
  | { type: "badge"; id: string; name: string }
  | { type: "item"; kind: ItemKind; id: string; name: string; rarity: Rarity };
export function frostReward(key: string): FrostReward {
  const [kind = "", id = ""] = key.split(":");
  if (kind === "glomes") return { type: "glomes", amount: Number(id) };
  if (isItemKind(kind))
    return {
      type: "item",
      kind,
      id,
      name: catalog(kind).find((it) => it.id === id)?.name ?? id,
      rarity: itemInfo(kind, id).rarity,
    };
  return { type: "badge", id, name: "Frostfall 2027 badge" };
}
/** How many steps this many Snowflakes reaches. */
export const stepsReached = (snowflakes: number) =>
  Math.min(FROST_TRACK.length, Math.floor(snowflakes / FROST_STEP));

export const FROST_SERVER_GOALS = [
  {
    id: "emojis",
    need: 600,
    title: "Four frosty emojis",
    blurb: "A fox, a penguin, a snowman and a mitten for the server's emoji list.",
  },
  {
    id: "banner",
    need: 1500,
    title: "Frosty server banner",
    blurb: "Works without any boosts. It replaces the banner you have now.",
  },
] as const;
export type FrostServerGoal = (typeof FROST_SERVER_GOALS)[number]["id"];

export interface FrostState {
  snowflakes: number;
  progress: Record<FrostQuestId, number> & { voice_minutes: number };
  done_today: FrostQuestId[];
  claimed: number[];
  server: { id: string; snowflakes: number; can_manage: boolean } | null;
}

export function isFrostSetupMissing(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  return (
    !!err &&
    (err.code === "PGRST202" ||
      err.code === "42883" ||
      /could not find the function/i.test(err.message ?? ""))
  );
}

/** The player's festival. null = frostfall_festival.sql hasn't been run yet. */
export function useFrostState(uid: string, enabled = true) {
  return useQuery({
    queryKey: ["frostfall", uid],
    enabled,
    retry: 1,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await db.rpc("frostfall_state");
      if (error) {
        if (isFrostSetupMissing(error)) return null;
        throw error;
      }
      return data as FrostState;
    },
  });
}

export function useFrostRefresh(uid: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [
        ["frostfall", uid],
        ["wallet", uid],
        ["items", uid],
        ["profile", uid],
        ["user", uid],
        ["emojis"],
        ["server"],
        ["servers", uid],
      ].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
}

/** Rewards and finished quests waiting to be collected, for the sidebar's number. */
export function frostWaiting(s: FrostState | null | undefined, now: number = Date.now()) {
  if (!s) return 0;
  const phase = frostPhase(now);
  if (phase !== "open" && phase !== "collect") return 0;
  const steps = stepsReached(s.snowflakes) - s.claimed.length;
  const quests =
    phase === "open"
      ? FROST_QUESTS.filter((q) => !s.done_today.includes(q.id) && s.progress[q.id] >= q.goal)
          .length
      : 0;
  return Math.max(0, steps) + quests;
}

/** Tells the festival about a minute spent in voice, for the "Join in" quest. Quietly does nothing if it can't. */
export async function sendVoiceMinute(channelId: string) {
  if (frostPhase() !== "open") return;
  try {
    await db.rpc("frostfall_voice_minute", { _channel: channelId });
  } catch {
    // Offline: the next minute counts instead.
  }
}
