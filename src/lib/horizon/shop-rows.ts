// Live shop prices: loads the shop_items table so admin price/rarity/on-sale changes show everywhere.
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getShopVersion, setReleasedDrops, setShopRows, subscribeShopRows, type ShopRow } from "@/lib/cosmetics";

/** Loads every shop_items row. Quietly keeps the built-in prices if it can't. */
export async function loadShopRows() {
  try {
    const { data, error } = await supabase.from("shop_items").select("*");
    if (error || !data) return;
    setShopRows(data as unknown as ShopRow[]);
  } catch {
    // Offline: the built-in prices in cosmetics.ts are used.
  }
  await loadReleases();
}

/** Loads which owner-released drops (like the New Year collection) are out. Until the table exists, nothing is out. */
export async function loadReleases() {
  try {
    const { data, error } = await supabase.from("shop_releases" as never).select("id").eq("released", true);
    if (error || !data) return;
    setReleasedDrops((data as { id: string }[]).map((r) => r.id));
  } catch {
    // Offline: drops stay hidden.
  }
}

/** Re-renders when the live shop rows change. */
export function useShopVersion() {
  return useSyncExternalStore(subscribeShopRows, getShopVersion, getShopVersion);
}
