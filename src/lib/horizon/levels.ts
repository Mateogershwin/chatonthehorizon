// Chat levels: members earn XP by chatting in a server, level up and unlock roles. Not to be confused with
// server Boost Levels, so the app always calls these "chat levels".
// Needs docs/database/server_levels.sql, which counts all XP; until it's run Server settings > Levels says
// "almost ready" and nothing else shows.
import { createContext, useContext, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// The level tables aren't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const LEVELS_BOT = { id: "levels", name: "Chat Levels", emoji: "🎉" } as const;
export const MAX_LEVEL = 100;
export const MAX_LEVEL_ROLES = 25;

export interface LevelSettings {
  enabled: boolean;
  announce: boolean;
  /** Where level-up messages go; null means the channel the member was chatting in. */
  channel_id: string | null;
}

export interface MemberXp {
  user_id: string;
  xp: number;
}

export interface LevelRole {
  role_id: string;
  level: number;
}

export interface ServerLevels {
  settings: LevelSettings | null;
  /** Highest XP first. */
  xp: MemberXp[];
  rewards: LevelRole[];
}

/** XP needed to go from `level` to the next one. Keep in sync with server_level_for_xp() in the SQL. */
export function xpForNext(level: number): number {
  return 5 * level * level + 50 * level + 100;
}

export interface LevelProgress {
  level: number;
  /** XP earned since reaching this level. */
  into: number;
  /** XP between this level and the next. 0 at the top level. */
  needed: number;
  percent: number;
}

export function levelProgress(xp: number): LevelProgress {
  let level = 0;
  let into = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && into >= xpForNext(level)) {
    into -= xpForNext(level);
    level += 1;
  }
  if (level >= MAX_LEVEL) return { level, into, needed: 0, percent: 100 };
  const needed = xpForNext(level);
  return { level, into, needed, percent: Math.floor((into / needed) * 100) };
}

/** Current members in rank order. People who left keep their XP but aren't listed. */
export function rankMembers<T extends { id: string }>(xp: MemberXp[], members: T[]) {
  const byId = new Map(members.map((m) => [m.id, m]));
  return xp
    .flatMap((row) => {
      const member = byId.get(row.user_id);
      return member ? [{ member, xp: row.xp }] : [];
    })
    .sort((a, b) => b.xp - a.xp)
    .map((row, i) => ({ ...row, rank: i + 1, level: levelProgress(row.xp).level }));
}

export function isLevelsSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    (/server_level|server_member_xp/.test(e.message ?? "") &&
      /does not exist|schema cache/.test(e.message ?? ""))
  );
}

export function useServerLevels(serverId: string) {
  return useQuery({
    queryKey: ["server-levels", serverId],
    // XP goes up at most once a minute, so there's no need to look more often.
    refetchInterval: (query) => (query.state.data?.settings?.enabled ? 60_000 : false),
    retry: (count, error) => !isLevelsSetupMissing(error) && count < 2,
    queryFn: async (): Promise<ServerLevels> => {
      const [s, x, r] = await Promise.all([
        db
          .from("server_level_settings")
          .select("enabled, announce, channel_id")
          .eq("server_id", serverId)
          .maybeSingle(),
        db
          .from("server_member_xp")
          .select("user_id, xp")
          .eq("server_id", serverId)
          .order("xp", { ascending: false })
          .limit(1000),
        db
          .from("server_level_roles")
          .select("role_id, level")
          .eq("server_id", serverId)
          .order("level"),
      ]);
      if (s.error) throw s.error;
      if (x.error) throw x.error;
      if (r.error) throw r.error;
      return {
        settings: (s.data as LevelSettings | null) ?? null,
        xp: (x.data ?? []) as MemberXp[],
        rewards: (r.data ?? []) as LevelRole[],
      };
    },
  });
}

/** Refreshes the server (and so everyone's roles) when your own level goes up. */
export function useRefreshOnLevelUp(serverId: string, level: number | null) {
  const qc = useQueryClient();
  const last = useRef<{ serverId: string; level: number } | null>(null);
  useEffect(() => {
    if (level === null) return;
    const before = last.current;
    last.current = { serverId, level };
    if (before?.serverId === serverId && level > before.level)
      qc.invalidateQueries({ queryKey: ["server", serverId] });
  }, [qc, serverId, level]);
}

export async function saveLevelSettings(serverId: string, s: LevelSettings) {
  const { error } = await db.rpc("save_server_levels", {
    _server: serverId,
    _enabled: s.enabled,
    _announce: s.announce,
    _channel: s.channel_id,
  });
  if (error) throw error;
}

/** Links a role to a level (null unlinks it). Returns how many members got the role straight away. */
export async function setLevelRole(serverId: string, roleId: string, level: number | null) {
  const { data, error } = await db.rpc("set_level_role", {
    _server: serverId,
    _role: roleId,
    _level: level,
  });
  if (error) throw error;
  return (data as number | null) ?? 0;
}

/** Everyone's chat level in the open server, or null outside servers and where levels are off. */
export const ChatLevelsContext = createContext<Map<string, number> | null>(null);

export function useChatLevel(userId: string): number {
  return useContext(ChatLevelsContext)?.get(userId) ?? 0;
}
