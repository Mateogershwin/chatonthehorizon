// Approved community avatar decorations and nameplates, so they can be worn and shown anywhere.
// A worn community item is stored in profiles.decoration / profiles.nameplate as "c-<item id>".
import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type CommunityKind = "deco" | "plate";

export interface CommunityCosmetic {
  id: string;
  kind: CommunityKind;
  name: string;
  image_url: string;
  scale?: number | null | undefined;
  offset_x?: number | null | undefined;
  offset_y?: number | null | undefined;
}

export const COMMUNITY_PREFIX = "c-";
export const communityCosmeticId = (itemId: string) => `${COMMUNITY_PREFIX}${itemId}`;
export const isCommunityCosmeticId = (value?: string | null): value is string =>
  !!value && value.startsWith(COMMUNITY_PREFIX);

// ---------- Size and position ----------
/** Limits for the size, left/right and up/down sliders. Keep in sync with docs/database/community_item_adjust.sql. */
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 1.5;
export const OFFSET_MAX = 30;

export function adjustTransform(
  scale?: number | null,
  offsetX?: number | null,
  offsetY?: number | null,
): string | undefined {
  const s = Math.min(SCALE_MAX, Math.max(SCALE_MIN, Number(scale) || 1));
  const x = Math.min(OFFSET_MAX, Math.max(-OFFSET_MAX, Number(offsetX) || 0));
  const y = Math.min(OFFSET_MAX, Math.max(-OFFSET_MAX, Number(offsetY) || 0));
  if (s === 1 && x === 0 && y === 0) return undefined;
  return `translate(${x}%, ${y}%) scale(${s})`;
}

// ---------- Store ----------
let items = new Map<string, CommunityCosmetic>();
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  listeners.forEach((l) => l());
}

/** Replaces the whole list of approved items. */
export function setCommunityCosmetics(list: CommunityCosmetic[]) {
  items = new Map(list.map((i) => [communityCosmeticId(i.id), i]));
  emit();
}

/** Adds or updates approved items without dropping the others. */
export function mergeCommunityCosmetics(list: CommunityCosmetic[]) {
  if (!list.length) return;
  for (const i of list) items.set(communityCosmeticId(i.id), i);
  emit();
}

/** The approved community item a profile value points at, or undefined. */
export function getCommunityCosmetic(value: string | null | undefined, kind: CommunityKind) {
  if (!isCommunityCosmeticId(value)) return undefined;
  const item = items.get(value);
  return item?.kind === kind ? item : undefined;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Re-renders when the list of approved community items changes. */
export function useCommunityCosmeticsVersion() {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
}

export function useCommunityCosmetic(value: string | null | undefined, kind: CommunityKind) {
  useCommunityCosmeticsVersion();
  return getCommunityCosmetic(value, kind);
}

// community_items isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Loads every approved community item. Quietly does nothing if Community isn't set up yet. */
export async function loadCommunityCosmetics() {
  try {
    const { data, error } = await db
      .from("community_items")
      .select("*")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error || !data) return;
    setCommunityCosmetics(data as CommunityCosmetic[]);
  } catch {
    // Community not switched on yet, or offline: worn community items just don't show.
  }
}
