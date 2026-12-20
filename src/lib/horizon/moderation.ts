import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Moderation: reports, timeouts, bans, Horizon-wide suspensions and AutoMod.
 * The tables come from docs/database/moderation.sql. They aren't in the generated
 * Supabase types yet, so queries here cast table and function names.
 */

export const MODERATION_ALMOST_READY = "Moderation tools are almost ready. They need a quick database update first.";

/** True when docs/database/moderation.sql hasn't been run yet. */
export function isModerationSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" || // table does not exist
    e.code === "PGRST205" || // table not in schema cache
    e.code === "PGRST202" || // function not found
    e.code === "42883" || // function does not exist
    /server_permissions_valid|server_roles_permissions_valid/.test(e.message ?? "")
  );
}

export const REPORT_REASONS = [
  "Spam",
  "Bullying or harassment",
  "Hate or slurs",
  "Inappropriate or sexual content",
  "Threats or violence",
  "Scam or dangerous link",
  "Other",
] as const;

export const TIMEOUT_OPTIONS = [
  { minutes: 5, label: "5 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 60 * 24, label: "1 day" },
  { minutes: 60 * 24 * 7, label: "1 week" },
] as const;

export const SUSPEND_OPTIONS = [
  { hours: 24, label: "1 day" },
  { hours: 24 * 7, label: "1 week" },
  { hours: 24 * 30, label: "30 days" },
  { hours: 0, label: "Until lifted" },
] as const;

export interface ModPerson {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface MessageReport {
  id: string;
  message_id: string | null;
  server_id: string | null;
  channel_id: string | null;
  conversation_id: string | null;
  author_id: string | null;
  content: string;
  reporter_id: string;
  reason: string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  action: string;
  created_at: string;
  author: ModPerson | null;
  reporter: ModPerson | null;
  channel: { name: string } | null;
  server: { name: string } | null;
}

export interface ServerBan {
  user_id: string;
  reason: string;
  created_at: string;
  user: ModPerson | null;
}

export interface ServerTimeout {
  user_id: string;
  until: string;
  reason: string;
}

export interface Suspension {
  user_id: string;
  until: string | null;
  reason: string;
  created_at: string;
  user: ModPerson | null;
}

export interface Automod {
  block_bad_words: boolean;
  custom_words: string[];
  block_links: boolean;
  block_invites: boolean;
}

export const AUTOMOD_OFF: Automod = { block_bad_words: false, custom_words: [], block_links: false, block_invites: false };

export interface ModLogEntry {
  id: string;
  action: string;
  reason: string;
  created_at: string;
  actor: ModPerson | null;
  target: ModPerson | null;
}

const PERSON = "id, username, display_name, avatar_url";
const REPORT_SELECT = `id, message_id, server_id, channel_id, conversation_id, author_id, content, reporter_id, reason, details, status, action, created_at,
  author:profiles!message_reports_author_id_fkey(${PERSON}),
  reporter:profiles!message_reports_reporter_id_fkey(${PERSON}),
  channel:channels(name), server:servers(name)`;

/** Runs a query that may hit tables from moderation.sql. `missing: true` means the update hasn't been run. */
async function guarded<T>(run: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<{ rows: T; missing: boolean }> {
  const { data, error } = await run();
  if (error) {
    if (isModerationSetupMissing(error)) return { rows: [] as unknown as T, missing: true };
    throw error;
  }
  return { rows: (data ?? []) as T, missing: false };
}

const table = (name: string) => supabase.from(name as never);

/** Re-fetch moderation lists when reports change. */
function useLiveReports(key: unknown[], filter?: string) {
  const qc = useQueryClient();
  const keyString = JSON.stringify(key);
  useEffect(() => {
    const channel = supabase
      .channel(`reports-${keyString}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reports", ...(filter ? { filter } : {}) }, () =>
        qc.invalidateQueries({ queryKey: JSON.parse(keyString) as unknown[] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc, keyString, filter]);
}

/** A server's reports, open first. */
export function useServerReports(serverId: string, enabled = true) {
  const key = ["mod-reports", serverId];
  useLiveReports(key, `server_id=eq.${serverId}`);
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: () => guarded<MessageReport[]>(() =>
      table("message_reports").select(REPORT_SELECT).eq("server_id", serverId).order("created_at", { ascending: false }).limit(100)),
  });
}

/** Every report on Horizon (DMs included), for admins and Staff. */
export function useAllReports(enabled = true) {
  const key = ["mod-reports", "all"];
  useLiveReports(key);
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: () => guarded<MessageReport[]>(() =>
      table("message_reports").select(REPORT_SELECT).order("created_at", { ascending: false }).limit(150)),
  });
}

export function useServerBans(serverId: string, enabled = true) {
  return useQuery({
    queryKey: ["mod-bans", serverId],
    enabled,
    queryFn: () => guarded<ServerBan[]>(() =>
      table("server_bans").select(`user_id, reason, created_at, user:profiles!server_bans_user_id_fkey(${PERSON})`).eq("server_id", serverId).order("created_at", { ascending: false })),
  });
}

/** Active timeouts in a server (members can see these, so the composer can explain itself). */
export function useServerTimeouts(serverId: string | undefined) {
  return useQuery({
    queryKey: ["mod-timeouts", serverId],
    enabled: !!serverId,
    refetchInterval: 60_000,
    queryFn: () => guarded<ServerTimeout[]>(() =>
      table("server_timeouts").select("user_id, until, reason").eq("server_id", serverId!).gt("until", new Date().toISOString())),
  });
}

export function useAutomod(serverId: string) {
  return useQuery({
    queryKey: ["automod", serverId],
    queryFn: async () => {
      const { rows, missing } = await guarded<Automod[]>(() =>
        table("server_automod").select("block_bad_words, custom_words, block_links, block_invites").eq("server_id", serverId));
      return { settings: rows[0] ?? AUTOMOD_OFF, missing };
    },
  });
}

export function useModLog(serverId: string | null, enabled = true) {
  return useQuery({
    queryKey: ["mod-log", serverId ?? "horizon"],
    enabled,
    queryFn: () => guarded<ModLogEntry[]>(() => {
      const q = table("mod_log").select(`id, action, reason, created_at,
        actor:profiles!mod_log_actor_id_fkey(${PERSON}), target:profiles!mod_log_target_id_fkey(${PERSON})`);
      return (serverId ? q.eq("server_id", serverId) : q.is("server_id", null)).order("created_at", { ascending: false }).limit(50);
    }),
  });
}

export function useSuspensions(enabled = true) {
  return useQuery({
    queryKey: ["mod-suspensions"],
    enabled,
    queryFn: () => guarded<Suspension[]>(() =>
      table("user_suspensions").select(`user_id, until, reason, created_at, user:profiles!user_suspensions_user_id_fkey(${PERSON})`).order("created_at", { ascending: false })),
  });
}

/** True while `until` is still in the future. */
export function isActive(until: string | null | undefined, now = Date.now()) {
  return until == null || new Date(until).getTime() > now;
}

async function call(fn: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn as never, args as never);
  if (!error) return;
  if (isModerationSetupMissing(error)) throw new Error(MODERATION_ALMOST_READY);
  throw error;
}

export const reportMessage = (messageId: string, reason: string, details: string) =>
  call("report_message", { _message: messageId, _reason: reason, _details: details });
export const handleReport = (reportId: string, action: "dismiss" | "delete" | "resolve") =>
  call("handle_report", { _report: reportId, _action: action });
export const timeoutMember = (serverId: string, userId: string, minutes: number, reason = "") =>
  call("timeout_member", { _server: serverId, _user: userId, _minutes: minutes, _reason: reason });
export const banMember = (serverId: string, userId: string, reason: string, deleteHours: number) =>
  call("ban_member", { _server: serverId, _user: userId, _reason: reason, _delete_hours: deleteHours });
export const unbanMember = (serverId: string, userId: string) => call("unban_member", { _server: serverId, _user: userId });
export const saveAutomod = (serverId: string, s: Automod) =>
  call("save_automod", {
    _server: serverId,
    _block_bad_words: s.block_bad_words,
    _custom_words: s.custom_words,
    _block_links: s.block_links,
    _block_invites: s.block_invites,
  });
export const suspendUser = (username: string, hours: number, reason: string) =>
  call("suspend_user", { _username: username, _hours: hours, _reason: reason });
export const unsuspendUser = (userId: string) => call("unsuspend_user", { _user: userId });

/** Splits the blocked-words box (commas or new lines) into a clean list. */
export function parseWordList(text: string): string[] {
  const seen = new Set<string>();
  for (const raw of text.split(/[,\n]/)) {
    const w = raw.trim().toLowerCase().slice(0, 40);
    if (w) seen.add(w);
  }
  return [...seen].slice(0, 200);
}

/** "timeout 60m" → "Timed out for 1 hour", for the mod log. */
export function describeModAction(action: string): string {
  const timeout = /^timeout (\d+)m$/.exec(action);
  if (timeout) {
    const mins = Number(timeout[1]);
    const opt = TIMEOUT_OPTIONS.find((o) => o.minutes === mins);
    return `Timed out for ${opt?.label ?? `${mins} minutes`}`;
  }
  const suspend = /^suspend(?: (\d+)h)?$/.exec(action);
  if (suspend) {
    if (!suspend[1]) return "Suspended until lifted";
    const opt = SUSPEND_OPTIONS.find((o) => o.hours === Number(suspend[1]));
    return `Suspended for ${opt?.label ?? `${suspend[1]} hours`}`;
  }
  return ({
    untimeout: "Removed timeout",
    ban: "Banned",
    unban: "Unbanned",
    unsuspend: "Lifted suspension",
    delete_message: "Deleted a reported message",
    automod_settings: "Changed AutoMod settings",
  } as Record<string, string>)[action] ?? action;
}

/**
 * Turns a blocked-message error from the database into a friendly line with a local time,
 * e.g. "You're timed out in this server until 3:45 PM." Returns null for other errors.
 */
export function moderationErrorText(error: unknown): string | null {
  const e = error as { hint?: string; details?: string; message?: string } | null;
  if (!e?.hint?.startsWith("horizon:")) return null;
  const until = e.details ? new Date(e.details) : null;
  const when = until && !Number.isNaN(until.getTime())
    ? until.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })
    : null;
  if (e.hint === "horizon:timeout") return when ? `You're timed out in this server until ${when}.` : "You're timed out in this server.";
  if (e.hint === "horizon:suspended") return when ? `Your Horizon account is suspended until ${when}.` : "Your Horizon account is suspended.";
  return e.message ?? null;
}
