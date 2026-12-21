// Daily trivia in servers. The owner (or anyone with Manage Server) turns it on in Server settings > Trivia
// and picks a text channel. Once a day (UTC) the "Daily Trivia" bot posts a multiple-choice question there,
// the first time any member opens the server. Everyone gets one guess; the right answer and everyone's
// answers only show after you guess. Your first right answer of the day pays 15 Glomes.
// Needs docs/database/daily_trivia.sql; until it's run the Trivia tab says "almost ready".
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// The trivia tables and functions aren't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Marks a message as a trivia question, and names the bot that posts it. Keep in sync with the SQL. */
export const TRIVIA_TYPE = "trivia";
export const TRIVIA_BOT = { id: "trivia", name: "Daily Trivia", emoji: "🧠" } as const;
/** Glomes for your first right answer of the day, in any server. Keep in sync with the SQL. */
export const TRIVIA_REWARD = 15;

export interface TriviaSettings {
  server_id: string;
  channel_id: string;
  enabled: boolean;
}

export interface TriviaState {
  message_id: string;
  options: string[];
  closes_at: string;
  /** Your guess, or null if you haven't guessed yet. */
  my_choice: number | null;
  /** The right answer. Only known once you've guessed or the question has closed. */
  answer: number | null;
  /** How many people picked each answer. Only known once you've guessed or the question has closed. */
  counts: number[] | null;
  answered: number;
  right_count: number | null;
}

export function isTriviaSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    e.code === "42883" ||
    (/daily_trivia|server_daily_trivia/.test(e.message ?? "") &&
      /does not exist|schema cache|Could not find/.test(e.message ?? ""))
  );
}

export const TRIVIA_ALMOST_READY =
  "Daily trivia is almost ready. It needs a quick database update first.";

/** Today's date in UTC (YYYY-MM-DD), the day a new question is posted. */
export function triviaDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function isTriviaOpen(s: Pick<TriviaState, "closes_at">, now = Date.now()) {
  return new Date(s.closes_at).getTime() > now;
}

/** Whether the answers can be shown: after you've guessed, or once the question has closed. */
export function triviaRevealed(s: Pick<TriviaState, "answer">) {
  return s.answer !== null && s.answer !== undefined;
}

/** "12 answered · 5 got it right (42%)". */
export function triviaSummary(s: Pick<TriviaState, "answered" | "right_count">) {
  const people = `${s.answered} ${s.answered === 1 ? "person" : "people"} answered`;
  if (s.right_count === null || s.right_count === undefined || s.answered === 0) return people;
  const pct = Math.round((s.right_count / s.answered) * 100);
  return `${people} · ${s.right_count} got it right (${pct}%)`;
}

/** Text channels a question can go in. */
export function triviaChannels<T extends { kind?: string | null }>(channels: T[]): T[] {
  return channels.filter((c) => (c.kind ?? "text") === "text");
}

export function useTriviaSettings(serverId: string) {
  return useQuery({
    queryKey: ["daily-trivia-settings", serverId],
    retry: (count, error) => !isTriviaSetupMissing(error) && count < 2,
    queryFn: async (): Promise<TriviaSettings | null> => {
      const { data, error } = await db
        .from("server_daily_trivia")
        .select("server_id, channel_id, enabled")
        .eq("server_id", serverId)
        .maybeSingle();
      if (error) throw error;
      return (data as TriviaSettings | null) ?? null;
    },
  });
}

export async function saveTriviaSettings(serverId: string, channelId: string, enabled: boolean) {
  const { error } = await db
    .from("server_daily_trivia")
    .upsert({ server_id: serverId, channel_id: channelId, enabled });
  if (error) throw isTriviaSetupMissing(error) ? new Error(TRIVIA_ALMOST_READY) : error;
}

/** Posts today's question if it hasn't been posted yet. Returns its message id, or null when trivia is off. */
export async function postTodaysTrivia(serverId: string): Promise<string | null> {
  const { data, error } = await db.rpc("post_daily_trivia", { _server: serverId });
  if (error) throw error;
  return (data as string | null) ?? null;
}

// Servers we've already made sure have today's question, so opening a server again doesn't ask twice.
const checked = new Set<string>();

/**
 * While a server is open: if it has daily trivia on, make sure today's question is posted.
 * Checks again when the day rolls over (UTC) while the server stays open.
 */
export function useDailyTriviaAutoPost(serverId: string) {
  const settings = useTriviaSettings(serverId);
  const qc = useQueryClient();
  const on = !!settings.data?.enabled;
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    const run = () => {
      const key = `${serverId}:${triviaDay()}`;
      if (checked.has(key)) return;
      checked.add(key);
      postTodaysTrivia(serverId)
        .then((id) => {
          if (id && !stopped) qc.invalidateQueries({ queryKey: ["messages"] });
        })
        .catch(() => checked.delete(key));
    };
    run();
    const t = window.setInterval(run, 5 * 60_000);
    return () => {
      stopped = true;
      window.clearInterval(t);
    };
  }, [serverId, on, qc]);
}

export async function answerTrivia(messageId: string, choice: number) {
  const { data, error } = await db.rpc("answer_daily_trivia", {
    _message: messageId,
    _choice: choice,
  });
  if (error) throw isTriviaSetupMissing(error) ? new Error(TRIVIA_ALMOST_READY) : error;
  return data as { correct: boolean; answer: number; glomes: number };
}

/** Loads the trivia questions shown in a chat. */
export function useTriviaStates(messageIds: string[]) {
  const ids = [...new Set(messageIds)].sort();
  return useQuery({
    queryKey: ["daily-trivia", ids],
    enabled: ids.length > 0,
    retry: (count, error) => !isTriviaSetupMissing(error) && count < 2,
    // Keep the answer counts fresh while the chat is open.
    refetchInterval: 30_000,
    queryFn: async (): Promise<TriviaState[]> => {
      const { data, error } = await db.rpc("daily_trivia_state", { _messages: ids });
      if (error) throw error;
      return (data ?? []) as TriviaState[];
    },
  });
}
