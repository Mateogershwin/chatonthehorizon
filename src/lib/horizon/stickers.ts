// Custom server stickers. People who can manage a server upload them in Server settings → Stickers,
// and every member can send them from the GIF & sticker button in the message box (also in DMs).
// Needs docs/database/gifs_and_stickers.sql; until it's run the sticker tab says "almost ready".
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { uploadImage } from "./data";

// server_stickers isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Limits. Keep in sync with docs/database/gifs_and_stickers.sql. */
export const MAX_STICKERS = 30;
export const MAX_STICKER_NAME = 30;
/** Largest side of an uploaded sticker, in pixels (animated GIFs are kept as they are). */
export const STICKER_PX = 320;

/** Attachment type a sent sticker is stored with, so the chat shows it as a sticker. */
export const STICKER_TYPE = "sticker";

export interface Sticker {
  id: string;
  server_id: string;
  name: string;
  image_url: string;
  created_at: string;
  server?: { id: string; name: string } | null;
}

export interface StickersState {
  /** False until the database file has been run. */
  ready: boolean;
  stickers: Sticker[];
}

export function isStickerSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    (/server_stickers/.test(e.message ?? "") && /exist|schema cache/.test(e.message ?? ""))
  );
}

/** Stickers from every server you're in (the database only shows your own servers'). */
export function useMyStickers(enabled = true) {
  return useQuery({
    queryKey: ["stickers", "mine"],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<StickersState> => {
      const { data, error } = await db
        .from("server_stickers")
        .select("id, server_id, name, image_url, created_at, server:servers(id, name)")
        .order("created_at");
      if (error) {
        if (isStickerSetupMissing(error)) return { ready: false, stickers: [] };
        throw error;
      }
      return { ready: true, stickers: (data ?? []) as unknown as Sticker[] };
    },
  });
}

/** One server's stickers, for its settings page. */
export function useServerStickers(serverId: string) {
  return useQuery({
    queryKey: ["stickers", "server", serverId],
    queryFn: async (): Promise<StickersState> => {
      const { data, error } = await db
        .from("server_stickers")
        .select("id, server_id, name, image_url, created_at")
        .eq("server_id", serverId)
        .order("created_at");
      if (error) {
        if (isStickerSetupMissing(error)) return { ready: false, stickers: [] };
        throw error;
      }
      return { ready: true, stickers: (data ?? []) as Sticker[] };
    },
  });
}

/** Cleans up a sticker name: letters, numbers, spaces, - and _, up to 30 characters. */
export function cleanStickerName(raw: string): string {
  return raw
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^\p{L}\p{N} _-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_STICKER_NAME);
}

/** Puts current server's stickers first, then the rest grouped by server name. */
export function groupStickers(stickers: Sticker[], currentServerId?: string | null) {
  const groups = new Map<string, { serverId: string; name: string; stickers: Sticker[] }>();
  for (const s of stickers) {
    const g = groups.get(s.server_id) ?? {
      serverId: s.server_id,
      name: s.server?.name ?? "Server",
      stickers: [],
    };
    g.stickers.push(s);
    groups.set(s.server_id, g);
  }
  return [...groups.values()].sort((a, b) =>
    a.serverId === currentServerId
      ? -1
      : b.serverId === currentServerId
        ? 1
        : a.name.localeCompare(b.name),
  );
}

export async function addSticker(uid: string, serverId: string, name: string, file: File) {
  const clean = cleanStickerName(name);
  if (!clean) throw new Error("Give the sticker a name");
  if (file.size > 2 * 1024 * 1024) throw new Error("Stickers must be under 2 MB");
  const url = await uploadImage(uid, file, "sticker", STICKER_PX);
  const { error } = await db
    .from("server_stickers")
    .insert({ server_id: serverId, name: clean, image_url: url, created_by: uid });
  if (error) throw error;
}

export async function deleteSticker(id: string) {
  const { error } = await db.from("server_stickers").delete().eq("id", id);
  if (error) throw error;
}
