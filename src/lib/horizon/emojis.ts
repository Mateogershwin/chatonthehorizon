// Custom server emojis. People who can manage a server upload them in Server settings → Emojis.
// Members use them in messages (type :name: or pick one from the 😀 button) and as reactions,
// in that server and in DMs. A message stores one as <:name:id> (<a:name:id> when animated), so
// it still shows if the emoji is renamed, and falls back to :name: text if it's deleted.
// Needs docs/database/server_emojis.sql; until it's run the emoji tab says "almost ready".
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { boostLevel, uploadImage } from "./data";

// server_emojis isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Emoji slots by boost level (0 to 3). Keep in sync with server_emoji_slots in docs/database/server_emojis.sql. */
export const EMOJI_SLOTS = [50, 100, 150, 300] as const;
export const MAX_EMOJI_BYTES = 512 * 1024;
export const MAX_EMOJI_LABEL = "512 KB";
/** Largest side of an uploaded emoji, in pixels (animated GIFs are kept as they are). */
export const EMOJI_PX = 128;

export function emojiSlotsForBoosts(boostCount: number): number {
  return EMOJI_SLOTS[boostLevel(boostCount)] ?? EMOJI_SLOTS[0];
}

export interface ServerEmoji {
  id: string;
  server_id: string;
  name: string;
  image_url: string;
  animated: boolean;
  created_at?: string;
  server?: { id: string; name: string } | null;
}

export interface EmojisState {
  /** False until the database file has been run. */
  ready: boolean;
  emojis: ServerEmoji[];
}

export function isEmojiSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    (/server_emojis|message_reactions/.test(e.message ?? "") &&
      /exist|schema cache/.test(e.message ?? ""))
  );
}

const COLUMNS = "id, server_id, name, image_url, animated, created_at";

/** Emojis from every server you're in, for the picker and for turning :name: into emojis. */
export function useMyEmojis(serverIds: string[], enabled = true) {
  const ids = [...new Set(serverIds)].sort();
  return useQuery({
    queryKey: ["emojis", "mine", ids.join(",")],
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
    queryFn: async (): Promise<EmojisState> => {
      const { data, error } = await db
        .from("server_emojis")
        .select(`${COLUMNS}, server:servers(id, name)`)
        .in("server_id", ids)
        .order("created_at");
      if (error) {
        if (isEmojiSetupMissing(error)) return { ready: false, emojis: [] };
        throw error;
      }
      return { ready: true, emojis: (data ?? []) as unknown as ServerEmoji[] };
    },
  });
}

/** One server's emojis, for its settings page. */
export function useServerEmojis(serverId: string) {
  return useQuery({
    queryKey: ["emojis", "server", serverId],
    queryFn: async (): Promise<EmojisState> => {
      const { data, error } = await db
        .from("server_emojis")
        .select(COLUMNS)
        .eq("server_id", serverId)
        .order("created_at");
      if (error) {
        if (isEmojiSetupMissing(error)) return { ready: false, emojis: [] };
        throw error;
      }
      return { ready: true, emojis: (data ?? []) as ServerEmoji[] };
    },
  });
}

/** Looks up emojis by id (for messages and reactions that use emojis from servers you aren't in). */
export function useEmojisById(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["emojis", "ids", sorted.join(",")],
    enabled: sorted.length > 0,
    staleTime: 5 * 60_000,
    retry: (count, error) => !isEmojiSetupMissing(error) && count < 2,
    queryFn: async (): Promise<ServerEmoji[]> => {
      const { data, error } = await db.from("server_emojis").select(COLUMNS).in("id", sorted);
      if (error) {
        if (isEmojiSetupMissing(error)) return [];
        throw error;
      }
      return (data ?? []) as ServerEmoji[];
    },
  });
}

/** Turns a file name or typed text into an emoji name: letters, numbers and _, 2 to 32 long. */
export function cleanEmojiName(raw: string): string {
  return raw
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 32);
}

export function isValidEmojiName(name: string) {
  return /^[A-Za-z0-9_]{2,32}$/.test(name);
}

// ---------- Emojis inside message text ----------

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const TOKEN = new RegExp(`<(a?):([A-Za-z0-9_]{2,32}):(${UUID})>`, "g");

export function emojiToken(e: Pick<ServerEmoji, "id" | "name" | "animated">) {
  return `<${e.animated ? "a" : ""}:${e.name}:${e.id}>`;
}

export type EmojiPart =
  { type: "text"; text: string } | { type: "emoji"; id: string; name: string; animated: boolean };

/** Splits message text into plain text and custom emojis. */
export function splitEmojis(content: string): EmojiPart[] {
  const parts: EmojiPart[] = [];
  let last = 0;
  for (const m of content.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ type: "text", text: content.slice(last, at) });
    parts.push({ type: "emoji", animated: m[1] === "a", name: m[2]!, id: m[3]! });
    last = at + m[0].length;
  }
  if (last < content.length) parts.push({ type: "text", text: content.slice(last) });
  return parts;
}

/** Ids of every custom emoji in some messages. */
export function emojiIdsIn(contents: (string | null | undefined)[]): string[] {
  const ids = new Set<string>();
  for (const c of contents)
    if (c && c.includes("<")) for (const m of c.matchAll(TOKEN)) ids.add(m[3]!);
  return [...ids];
}

/** Message text with custom emojis shown as :name:, for previews, quotes and notifications. */
export function emojisAsText(content: string): string {
  return content.includes("<")
    ? content.replace(TOKEN, (_, _a, name: string) => `:${name}:`)
    : content;
}

/** True when a message is only custom emojis (up to 27) and spaces, so they're shown big. */
export function isEmojiOnly(content: string): boolean {
  const parts = splitEmojis(content);
  const emojis = parts.filter((p) => p.type === "emoji").length;
  return emojis > 0 && emojis <= 27 && parts.every((p) => p.type === "emoji" || !p.text.trim());
}

/**
 * Before sending: turns every :name: that matches one of your emojis into its <:name:id> form.
 * The current server's emojis win when two servers use the same name. Names are matched
 * case-insensitively. Anything already in <:name:id> form is left alone.
 */
export function encodeEmojis(
  text: string,
  emojis: ServerEmoji[],
  currentServerId?: string | null,
): string {
  if (!emojis.length || !text.includes(":")) return text;
  const byName = new Map<string, ServerEmoji>();
  for (const e of emojis) {
    const key = e.name.toLowerCase();
    const have = byName.get(key);
    if (!have || (e.server_id === currentServerId && have.server_id !== currentServerId))
      byName.set(key, e);
  }
  // Keep existing tokens as they are, and only swap :name: outside them.
  return splitEmojis(text)
    .map((p) =>
      p.type === "emoji"
        ? emojiToken(p)
        : p.text.replace(
            /(^|[^<a-zA-Z0-9_]):([A-Za-z0-9_]{2,32}):/g,
            (whole, before: string, name: string) => {
              const e = byName.get(name.toLowerCase());
              return e ? `${before}${emojiToken(e)}` : whole;
            },
          ),
    )
    .join("");
}

/** The :word being typed at the caret (at least 2 letters), for emoji suggestions. */
export function activeEmojiQuery(
  text: string,
  caret: number,
): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const m = /(^|[\s(])(:([A-Za-z0-9_]{2,32}))$/.exec(before);
  if (!m) return null;
  return { query: m[3]!.toLowerCase(), start: caret - m[2]!.length };
}

/** Emojis whose names start with (then contain) the query. Current server first. */
export function matchEmojis(
  emojis: ServerEmoji[],
  query: string,
  currentServerId?: string | null,
  limit = 8,
) {
  const q = query.toLowerCase();
  const score = (e: ServerEmoji) => {
    const n = e.name.toLowerCase();
    const pos = n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2;
    return pos * 2 + (e.server_id === currentServerId ? 0 : 1);
  };
  return emojis
    .filter((e) => e.name.toLowerCase().includes(q))
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Groups emojis by server, the current server first, then the rest by name. */
export function groupEmojis(emojis: ServerEmoji[], currentServerId?: string | null) {
  const groups = new Map<string, { serverId: string; name: string; emojis: ServerEmoji[] }>();
  for (const e of emojis) {
    const g = groups.get(e.server_id) ?? {
      serverId: e.server_id,
      name: e.server?.name ?? "Server",
      emojis: [],
    };
    g.emojis.push(e);
    groups.set(e.server_id, g);
  }
  return [...groups.values()].sort((a, b) =>
    a.serverId === currentServerId
      ? -1
      : b.serverId === currentServerId
        ? 1
        : a.name.localeCompare(b.name),
  );
}

// ---------- Managing a server's emojis ----------

export async function addEmoji(uid: string, serverId: string, name: string, file: File) {
  const clean = cleanEmojiName(name);
  if (!isValidEmojiName(clean)) throw new Error("Emoji names need 2 to 32 letters, numbers or _");
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > MAX_EMOJI_BYTES) throw new Error(`Emojis must be under ${MAX_EMOJI_LABEL}`);
  const url = await uploadImage(uid, file, "emoji", EMOJI_PX);
  const { error } = await db.from("server_emojis").insert({
    server_id: serverId,
    name: clean,
    image_url: url,
    animated: file.type === "image/gif",
    created_by: uid,
  });
  if (error) {
    if (error.code === "23505")
      throw new Error(`This server already has an emoji called :${clean}:`);
    throw error;
  }
}

export async function renameEmoji(id: string, name: string) {
  const clean = cleanEmojiName(name);
  if (!isValidEmojiName(clean)) throw new Error("Emoji names need 2 to 32 letters, numbers or _");
  const { error } = await db.from("server_emojis").update({ name: clean }).eq("id", id);
  if (error) {
    if (error.code === "23505")
      throw new Error(`This server already has an emoji called :${clean}:`);
    throw error;
  }
}

export async function deleteEmoji(id: string) {
  const { error } = await db.from("server_emojis").delete().eq("id", id);
  if (error) throw error;
}
