// Emoji reactions on messages: normal emojis (👍) and custom server emojis.
// Needs docs/database/server_emojis.sql; until it's run, reacting says "almost ready".
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isEmojiSetupMissing, type ServerEmoji } from "./emojis";

// message_reactions isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const REACTIONS_ALMOST_READY =
  "Reactions are almost ready. They need a quick database update first.";
export const MAX_REACTION_KINDS = 20;
/** Shown first in the reaction picker. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"] as const;

export interface ReactionRow {
  message_id: string;
  user_id: string;
  emoji: string;
  emoji_id: string | null;
  created_at: string;
}

export interface ReactionGroup {
  /** The normal emoji, or the custom emoji's id. */
  key: string;
  emojiId: string | null;
  count: number;
  mine: boolean;
  userIds: string[];
}

/** What to react with: a normal emoji, or a custom one. */
export type ReactionPick = { emoji: string } | { custom: Pick<ServerEmoji, "id"> };

export function reactionKey(p: ReactionPick) {
  return "custom" in p ? p.custom.id : p.emoji;
}

/** Groups a message's reactions in the order each emoji was first used. */
export function groupReactions(rows: ReactionRow[], uid: string): ReactionGroup[] {
  const groups = new Map<string, ReactionGroup>();
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const r of sorted) {
    const g = groups.get(r.emoji) ?? {
      key: r.emoji,
      emojiId: r.emoji_id,
      count: 0,
      mine: false,
      userIds: [],
    };
    g.count += 1;
    g.userIds.push(r.user_id);
    if (r.user_id === uid) g.mine = true;
    groups.set(r.emoji, g);
  }
  return [...groups.values()];
}

/** Loads reactions for the given messages and keeps them live. Returns rows grouped by message id. */
export function useReactions(messageIds: string[]) {
  const qc = useQueryClient();
  const ids = [...new Set(messageIds)].sort();
  const joined = ids.join(",");

  useEffect(() => {
    if (!ids.length) return;
    const watching = new Set(ids);
    const channel = supabase
      .channel(`reactions-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        (payload) => {
          const row = (
            payload.new && Object.keys(payload.new).length ? payload.new : payload.old
          ) as Partial<ReactionRow> | undefined;
          if (!row?.message_id || watching.has(row.message_id))
            qc.invalidateQueries({ queryKey: ["reactions"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);

  return useQuery({
    queryKey: ["reactions", joined],
    enabled: ids.length > 0,
    retry: (count, error) => !isEmojiSetupMissing(error) && count < 2,
    queryFn: async (): Promise<{ ready: boolean; byMessage: Map<string, ReactionRow[]> }> => {
      const byMessage = new Map<string, ReactionRow[]>();
      const { data, error } = await db
        .from("message_reactions")
        .select("message_id, user_id, emoji, emoji_id, created_at")
        .in("message_id", ids);
      if (error) {
        if (isEmojiSetupMissing(error)) return { ready: false, byMessage };
        throw error;
      }
      for (const r of (data ?? []) as ReactionRow[]) {
        const list = byMessage.get(r.message_id) ?? [];
        list.push(r);
        byMessage.set(r.message_id, list);
      }
      return { ready: true, byMessage };
    },
  });
}

/** Adds your reaction, or takes it back if you already reacted with that emoji. */
export async function toggleReaction(
  messageId: string,
  uid: string,
  pick: ReactionPick,
  alreadyMine: boolean,
) {
  const key = reactionKey(pick);
  if (alreadyMine) {
    const { error } = await db
      .from("message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", uid)
      .eq("emoji", key);
    if (error) throw isEmojiSetupMissing(error) ? new Error(REACTIONS_ALMOST_READY) : error;
    return;
  }
  const { error } = await db.from("message_reactions").insert({
    message_id: messageId,
    user_id: uid,
    emoji: key,
    emoji_id: "custom" in pick ? pick.custom.id : null,
  });
  // Already there (e.g. a double click): that's fine.
  if (error && error.code !== "23505")
    throw isEmojiSetupMissing(error) ? new Error(REACTIONS_ALMOST_READY) : error;
}
