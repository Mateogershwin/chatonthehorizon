// Polls in chat. A poll is a normal message whose text is the question and whose attachment_type is
// "poll", plus a row in `polls` with the answers and votes in `poll_votes`.
// Needs docs/database/polls.sql; until it's run, making a poll says "almost ready".
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// polls and poll_votes aren't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Marks a message as a poll. Keep in sync with docs/database/polls.sql. */
export const POLL_TYPE = "poll";
export const MAX_POLL_QUESTION = 300;
export const MAX_POLL_OPTION = 55;
export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 10;

export const POLL_DURATIONS = [
  { label: "1 hour", hours: 1 },
  { label: "4 hours", hours: 4 },
  { label: "8 hours", hours: 8 },
  { label: "24 hours", hours: 24 },
  { label: "3 days", hours: 72 },
  { label: "1 week", hours: 168 },
  { label: "2 weeks", hours: 336 },
] as const;
export const DEFAULT_POLL_HOURS = 24;

export interface PollVote {
  user_id: string;
  option_index: number;
}

export interface Poll {
  message_id: string;
  created_by: string;
  options: string[];
  allow_multiple: boolean;
  ends_at: string;
  votes: PollVote[];
}

export interface PollDraft {
  question: string;
  options: string[];
  allowMultiple: boolean;
  hours: number;
}

/** True when the database doesn't have polls yet (docs/database/polls.sql not run). */
export function isPollsSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    e.code === "42883" ||
    (/polls|poll_votes|vote_poll|end_poll/.test(e.message ?? "") &&
      /does not exist|schema cache|Could not find/.test(e.message ?? ""))
  );
}

export const POLLS_ALMOST_READY =
  "Polls are almost ready. They need a quick database update first.";

/** Returns what's wrong with a draft poll, or null when it can be posted. Blank answers are skipped. */
export function validatePoll(d: PollDraft): string | null {
  const question = d.question.trim();
  const options = d.options.map((o) => o.trim()).filter(Boolean);
  if (!question) return "Ask a question first.";
  if (question.length > MAX_POLL_QUESTION)
    return `Questions can be up to ${MAX_POLL_QUESTION} characters.`;
  if (options.length < MIN_POLL_OPTIONS) return `Add at least ${MIN_POLL_OPTIONS} answers.`;
  if (options.length > MAX_POLL_OPTIONS) return `Polls can have up to ${MAX_POLL_OPTIONS} answers.`;
  if (options.some((o) => o.length > MAX_POLL_OPTION))
    return `Answers can be up to ${MAX_POLL_OPTION} characters.`;
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
    return "Two answers are the same.";
  if (!POLL_DURATIONS.some((x) => x.hours === d.hours)) return "Pick how long the poll runs.";
  return null;
}

export function isPollOpen(p: Pick<Poll, "ends_at">, now = Date.now()) {
  return new Date(p.ends_at).getTime() > now;
}

/** Vote counts per answer, the total number of people who voted, and which answers you picked. */
export function tallyPoll(p: Poll, uid: string) {
  const counts = p.options.map(() => 0);
  const voters = new Set<string>();
  const mine = new Set<number>();
  for (const v of p.votes) {
    if (v.option_index >= 0 && v.option_index < counts.length) counts[v.option_index]! += 1;
    voters.add(v.user_id);
    if (v.user_id === uid) mine.add(v.option_index);
  }
  const top = Math.max(0, ...counts);
  return { counts, voters: voters.size, mine, top };
}

/** "Ends in 3h", "Ends in 2 days", "Ended". */
export function pollTimeLeft(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "Poll ended";
  const mins = Math.ceil(ms / 60_000);
  if (mins < 60) return `${mins}m left`;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 48) return `${hours}h left`;
  return `${Math.round(ms / 86_400_000)} days left`;
}

/**
 * Posts a poll: first the message (so the normal message rules, AutoMod and timeouts apply), then its answers.
 * If the answers can't be saved, the message is taken down again so no empty poll is left behind.
 */
export async function createPoll(base: Record<string, unknown>, d: PollDraft) {
  // Find out up front whether polls are switched on, so nothing is posted if they aren't.
  const probe = await db.from("polls").select("message_id", { head: true }).limit(1);
  if (probe.error)
    throw isPollsSetupMissing(probe.error) ? new Error(POLLS_ALMOST_READY) : probe.error;

  const id = crypto.randomUUID();
  const options = d.options.map((o) => o.trim()).filter(Boolean);
  const { error: msgError } = await db.from("messages").insert({
    ...base,
    id,
    content: d.question.trim().slice(0, MAX_POLL_QUESTION),
    attachment_type: POLL_TYPE,
    attachment_url: null,
    attachment_name: null,
    attachment_size: null,
  });
  if (msgError) throw msgError;
  const { error } = await db.from("polls").insert({
    message_id: id,
    created_by: base["author_id"],
    options,
    allow_multiple: d.allowMultiple,
    ends_at: new Date(Date.now() + d.hours * 3_600_000).toISOString(),
  });
  if (error) {
    await db.from("messages").delete().eq("id", id);
    throw isPollsSetupMissing(error) ? new Error(POLLS_ALMOST_READY) : error;
  }
  return id;
}

/** Sets your answers on a poll. An empty list takes your vote back. */
export async function votePoll(messageId: string, options: number[]) {
  const { error } = await db.rpc("vote_poll", { _message: messageId, _options: options });
  if (error) throw isPollsSetupMissing(error) ? new Error(POLLS_ALMOST_READY) : error;
}

/** Closes your own poll early. */
export async function endPoll(messageId: string) {
  const { error } = await db.rpc("end_poll", { _message: messageId });
  if (error) throw isPollsSetupMissing(error) ? new Error(POLLS_ALMOST_READY) : error;
}

export const pollsKey = (ids: string[]) => ["polls", ids] as const;

/** Loads the polls (with votes) for the given poll messages and keeps them live. */
export function usePolls(messageIds: string[]) {
  const qc = useQueryClient();
  const ids = [...new Set(messageIds)].sort();
  const joined = ids.join(",");

  useEffect(() => {
    if (!ids.length) return;
    const watching = new Set(ids);
    const refresh = (payload: { new?: Record<string, unknown>; old?: Record<string, unknown> }) => {
      const id = (payload.new?.["message_id"] ?? payload.old?.["message_id"]) as string | undefined;
      if (!id || watching.has(id)) qc.invalidateQueries({ queryKey: ["polls"] });
    };
    const channel = supabase
      .channel(`polls-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "polls" }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);

  return useQuery({
    queryKey: pollsKey(ids),
    enabled: ids.length > 0,
    retry: (count, error) => !isPollsSetupMissing(error) && count < 2,
    // Re-check now and then so a poll flips to "ended" without a reload.
    refetchInterval: 60_000,
    queryFn: async (): Promise<Poll[]> => {
      const { data, error } = await db
        .from("polls")
        .select(
          "message_id, created_by, options, allow_multiple, ends_at, votes:poll_votes(user_id, option_index)",
        )
        .in("message_id", ids);
      if (error) throw error;
      return (data ?? []) as Poll[];
    },
  });
}
