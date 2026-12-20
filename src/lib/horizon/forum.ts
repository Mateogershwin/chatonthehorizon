import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { PROFILE_SELECT, type HUser } from "./data";

// forum_posts isn't in the generated Supabase types yet (docs/database/forum_channels.sql adds it).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export interface ForumPost {
  id: string;
  channel_id: string;
  author_id: string;
  title: string;
  reply_count: number;
  last_activity_at: string;
  created_at: string;
  author: HUser | null;
}

export const MAX_POST_TITLE = 100;

/** True when the database hasn't had forum_channels.sql run yet. */
export function isForumSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" || // table does not exist
    e.code === "PGRST205" || // table not in schema cache
    e.code === "PGRST202" || // function not found
    e.code === "23514" || // check constraint (kind 'forum' not allowed yet)
    /forum_posts|create_forum_post|channels_kind_check/.test(e.message ?? "")
  );
}

/** Posts in a forum channel, newest activity first, kept live. */
export function useForumPosts(channelId: string) {
  const qc = useQueryClient();
  const key = ["forum-posts", channelId];

  useEffect(() => {
    const ch = supabase
      .channel(`forum-${channelId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "forum_posts", filter: `channel_id=eq.${channelId}` }, () => {
        qc.invalidateQueries({ queryKey: key });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  return useQuery({
    queryKey: key,
    retry: (count, error) => !isForumSetupMissing(error) && count < 2,
    queryFn: async (): Promise<ForumPost[]> => {
      const { data, error } = await db
        .from("forum_posts")
        .select(`id, channel_id, author_id, title, reply_count, last_activity_at, created_at, author:profiles!forum_posts_author_id_fkey(${PROFILE_SELECT})`)
        .eq("channel_id", channelId)
        .order("last_activity_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as ForumPost[];
    },
  });
}

export async function createForumPost(channelId: string, title: string, body: string): Promise<string> {
  const { data, error } = await db.rpc("create_forum_post", { _channel: channelId, _title: title.trim(), _body: body.trim() });
  if (error) throw error;
  return data as string;
}

export async function deleteForumPost(postId: string) {
  const { error } = await db.from("forum_posts").delete().eq("id", postId);
  if (error) throw error;
}
