import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** A message waiting to be sent later (docs/database/scheduled_messages.sql). */
export type ScheduledMessage = {
  id: string;
  author_id: string;
  channel_id: string | null;
  conversation_id: string | null;
  content: string;
  send_at: string;
  failed_reason: string | null;
  created_at: string;
};

export type ScheduleTarget = { kind: "channel" | "conversation"; id: string };

export const MAX_SCHEDULED = 50;
export const SCHEDULED_ALMOST_READY =
  "Scheduled messages are almost ready. They need a quick database update first.";

// The table isn't in the generated types until the SQL is run.
const table = () => supabase.from("scheduled_messages" as never);
const rpc = (name: string, args?: Record<string, unknown>) =>
  (
    supabase.rpc as unknown as (
      n: string,
      a?: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>
  )(name, args);

/** True when docs/database/scheduled_messages.sql hasn't been run yet. */
export function isScheduledSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    e.code === "42883" ||
    (/scheduled_messages|send_my_scheduled_messages|send_scheduled_message_now/.test(
      e.message ?? "",
    ) &&
      /does not exist|schema cache|Could not find/.test(e.message ?? ""))
  );
}

/** Formats a Date for an <input type="datetime-local"> in the viewer's own time zone. */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Reads a datetime-local value (local time). Returns null when it isn't a real date. */
export function fromLocalInput(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** What's wrong with a send time, or null when it's fine (1 minute to 1 year ahead). */
export function validateSendTime(at: Date | null, now = new Date()): string | null {
  if (!at) return "Pick a date and time";
  if (at.getTime() < now.getTime() + 60_000) return "Pick a time at least 1 minute from now";
  if (at.getTime() > now.getTime() + 365 * 24 * 3600_000) return "Pick a time within the next year";
  return null;
}

/** Handy times to offer: in 1 hour, later today at 6 PM, tomorrow at 9 AM, next Monday at 9 AM. */
export function quickTimes(now = new Date()): { label: string; at: Date }[] {
  const out: { label: string; at: Date }[] = [];
  const hour = new Date(now.getTime() + 3600_000);
  hour.setSeconds(0, 0);
  out.push({ label: "In 1 hour", at: hour });
  const evening = new Date(now);
  evening.setHours(18, 0, 0, 0);
  if (evening.getTime() - now.getTime() > 3600_000) out.push({ label: "Today, 6 PM", at: evening });
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  out.push({ label: "Tomorrow, 9 AM", at: tomorrow });
  const monday = new Date(now);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
  monday.setHours(9, 0, 0, 0);
  if (monday.toDateString() !== tomorrow.toDateString())
    out.push({ label: "Monday, 9 AM", at: monday });
  return out;
}

/** "Today at 6:00 PM", "Tomorrow at 9:00 AM" or "Mon 5 Jan at 9:00 AM". */
export function describeSendTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86_400_000);
  if (diff === 0) return `Today at ${time}`;
  if (diff === 1) return `Tomorrow at ${time}`;
  const opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return `${d.toLocaleDateString([], opts)} at ${time}`;
}

export function scheduledForTarget(
  rows: ScheduledMessage[],
  target: ScheduleTarget,
): ScheduledMessage[] {
  return rows
    .filter((r) => (target.kind === "channel" ? r.channel_id : r.conversation_id) === target.id)
    .sort((a, b) => a.send_at.localeCompare(b.send_at));
}

const KEY = (uid: string) => ["scheduled-messages", uid];

/** All of my scheduled messages. `missing` is true until the database update is run. */
export function useScheduledMessages(uid: string) {
  return useQuery({
    queryKey: KEY(uid),
    queryFn: async () => {
      const { data, error } = await table().select("*").eq("author_id", uid).order("send_at");
      if (error) {
        if (isScheduledSetupMissing(error))
          return { rows: [] as ScheduledMessage[], missing: true };
        throw error;
      }
      return { rows: (data ?? []) as unknown as ScheduledMessage[], missing: false };
    },
    staleTime: 30_000,
  });
}

export async function scheduleMessage(
  uid: string,
  target: ScheduleTarget,
  content: string,
  at: Date,
) {
  const row = {
    author_id: uid,
    content: content.slice(0, 2000),
    send_at: at.toISOString(),
    ...(target.kind === "channel" ? { channel_id: target.id } : { conversation_id: target.id }),
  };
  const { error } = await table().insert(row as never);
  if (error) throw error;
}

export async function updateScheduledMessage(
  id: string,
  patch: { content?: string; send_at?: string },
) {
  const { error } = await table()
    .update(patch as never)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteScheduledMessage(id: string) {
  const { error } = await table().delete().eq("id", id);
  if (error) throw error;
}

export async function sendScheduledNow(id: string) {
  const { error } = await rpc("send_scheduled_message_now", { _id: id });
  if (error) throw error;
}

/**
 * Backup sender: while the app is open, sends my messages whose time has come. The database
 * normally sends them every minute on its own (pg_cron), so this only matters if that's off.
 */
export function useScheduledSender(uid: string) {
  const qc = useQueryClient();
  const q = useScheduledMessages(uid);
  const rows = q.data?.rows ?? [];
  const pending = rows.filter((r) => !r.failed_reason);
  const next = pending.length
    ? Math.min(...pending.map((r) => new Date(r.send_at).getTime()))
    : null;
  useEffect(() => {
    if (next === null) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || Date.now() < next) return;
      const { error } = await rpc("send_my_scheduled_messages");
      if (!error) await qc.invalidateQueries({ queryKey: KEY(uid) });
    };
    // Check shortly after the next one is due, then every 30 seconds.
    const first = setTimeout(() => void tick(), Math.max(0, next - Date.now()) + 2000);
    const every = setInterval(() => void tick(), 30_000);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(every);
    };
  }, [next, uid, qc]);
}

export function refreshScheduled(qc: ReturnType<typeof useQueryClient>, uid: string) {
  return qc.invalidateQueries({ queryKey: KEY(uid) });
}
