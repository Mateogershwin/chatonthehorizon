// Server events. People with Manage Events or Manage Server (and the owner) schedule events from the
// Events button at the top of the server sidebar; every member can see them and press "Interested".
// Needs docs/database/server_events.sql; until it's run the Events screen says "almost ready".
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { serverHasPermission, type ServerData } from "./data";

// server_events isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Limits. Keep in sync with docs/database/server_events.sql. */
export const MAX_EVENT_TITLE = 100;
export const MAX_EVENT_DESCRIPTION = 1000;
export const MAX_EVENT_LOCATION = 100;
/** An event with no end time counts as running for this long after it starts. */
export const DEFAULT_EVENT_MS = 2 * 60 * 60 * 1000;
/** Finished events stay on the list (greyed out) for this long. */
export const KEEP_ENDED_MS = 24 * 60 * 60 * 1000;

export interface ServerEvent {
  id: string;
  server_id: string;
  created_by: string | null;
  title: string;
  description: string;
  location: string;
  channel_id: string | null;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
  interested: string[];
}

export type EventStatus = "upcoming" | "live" | "ended";

export function eventEnd(e: Pick<ServerEvent, "starts_at" | "ends_at">): number {
  return e.ends_at
    ? new Date(e.ends_at).getTime()
    : new Date(e.starts_at).getTime() + DEFAULT_EVENT_MS;
}

export function eventStatus(
  e: Pick<ServerEvent, "starts_at" | "ends_at">,
  now = Date.now(),
): EventStatus {
  if (now < new Date(e.starts_at).getTime()) return "upcoming";
  return now < eventEnd(e) ? "live" : "ended";
}

/** Live events first, then upcoming by start time, then recently ended. */
export function sortEvents<T extends Pick<ServerEvent, "starts_at" | "ends_at">>(
  list: T[],
  now = Date.now(),
): T[] {
  const rank: Record<EventStatus, number> = { live: 0, upcoming: 1, ended: 2 };
  return [...list].sort(
    (a, b) =>
      rank[eventStatus(a, now)] - rank[eventStatus(b, now)] ||
      new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );
}

/** Friendly start time, e.g. "Today at 7:30 PM", "Tomorrow at 9:00 AM", "Sat 27 Dec at 6:00 PM". */
export function formatEventTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86_400_000);
  if (diff === 0) return `Today at ${time}`;
  if (diff === 1) return `Tomorrow at ${time}`;
  if (diff === -1) return `Yesterday at ${time}`;
  const date = d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
  return `${date} at ${time}`;
}

export interface EventDraft {
  title: string;
  description: string;
  location: string;
  channelId: string | null;
  /** Local date-time strings from <input type="datetime-local">. */
  start: string;
  end: string;
}

/** Checks a new event before it's sent. Returns an error message, or null when it's fine. */
export function validateEvent(d: EventDraft, now = Date.now()): string | null {
  if (!d.title.trim()) return "Give your event a name";
  if (d.title.trim().length > MAX_EVENT_TITLE)
    return `Event names can be up to ${MAX_EVENT_TITLE} characters`;
  if (d.description.length > MAX_EVENT_DESCRIPTION)
    return `Descriptions can be up to ${MAX_EVENT_DESCRIPTION} characters`;
  if (d.location.length > MAX_EVENT_LOCATION)
    return `Locations can be up to ${MAX_EVENT_LOCATION} characters`;
  const start = new Date(d.start).getTime();
  if (!d.start || Number.isNaN(start)) return "Pick when the event starts";
  if (start < now - 5 * 60 * 1000) return "Events must start in the future";
  if (start > now + 365 * 86_400_000) return "Events must start within a year";
  if (d.end) {
    const end = new Date(d.end).getTime();
    if (Number.isNaN(end) || end <= start) return "The end time must be after the start";
  }
  return null;
}

export function canManageEvents(
  data: Pick<ServerData, "server" | "roles" | "assignments">,
  uid: string,
) {
  return (
    serverHasPermission(data, uid, "manage_events") ||
    serverHasPermission(data, uid, "manage_server")
  );
}

export function isEventsSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    (/server_events|server_event_interest/.test(e.message ?? "") &&
      /does not exist|schema cache/.test(e.message ?? ""))
  );
}

type EventRowWithInterest = Omit<ServerEvent, "interested"> & {
  server_event_interest: { user_id: string }[] | null;
};

export function useServerEvents(serverId: string) {
  return useQuery({
    queryKey: ["server-events", serverId],
    retry: (count, error) => !isEventsSetupMissing(error) && count < 2,
    refetchInterval: 60_000,
    queryFn: async (): Promise<ServerEvent[]> => {
      const since = new Date(Date.now() - KEEP_ENDED_MS - DEFAULT_EVENT_MS).toISOString();
      const { data, error } = await db
        .from("server_events")
        .select(
          "id, server_id, created_by, title, description, location, channel_id, starts_at, ends_at, created_at, server_event_interest(user_id)",
        )
        .eq("server_id", serverId)
        .gte("starts_at", since)
        .order("starts_at");
      if (error) throw error;
      const now = Date.now();
      const rows = ((data ?? []) as EventRowWithInterest[])
        .map(({ server_event_interest, ...e }) => ({
          ...e,
          interested: (server_event_interest ?? []).map((i) => i.user_id),
        }))
        .filter((e) => eventEnd(e) > now - KEEP_ENDED_MS);
      return sortEvents(rows, now);
    },
  });
}

export async function createEvent(serverId: string, uid: string, d: EventDraft) {
  const { error } = await db.from("server_events").insert({
    server_id: serverId,
    created_by: uid,
    title: d.title.trim(),
    description: d.description.trim(),
    location: d.channelId ? "" : d.location.trim(),
    channel_id: d.channelId,
    starts_at: new Date(d.start).toISOString(),
    ends_at: d.end ? new Date(d.end).toISOString() : null,
  });
  if (error) throw error;
}

export async function deleteEvent(id: string) {
  const { error } = await db.from("server_events").delete().eq("id", id);
  if (error) throw error;
}

export async function setInterested(eventId: string, uid: string, on: boolean) {
  const { error } = on
    ? await db.from("server_event_interest").insert({ event_id: eventId, user_id: uid })
    : await db.from("server_event_interest").delete().eq("event_id", eventId).eq("user_id", uid);
  if (error && error.code !== "23505") throw error;
}
