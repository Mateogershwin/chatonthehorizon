// Live shop prices: loads the shop_items table so admin price/rarity/on-sale changes show everywhere.
import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  getShopVersion,
  missingShopRows,
  setReleasedDrops,
  setShopRows,
  subscribeShopRows,
  type ShopRow,
} from "@/lib/cosmetics";

/** Loads every shop_items row. Quietly keeps the built-in prices if it can't. Returns true if the rows loaded. */
export async function loadShopRows() {
  let ok = false;
  try {
    const { data, error } = await supabase.from("shop_items").select("*");
    if (!error && data) {
      setShopRows(data as unknown as ShopRow[]);
      ok = true;
    }
  } catch {
    // Offline: the built-in prices in cosmetics.ts are used.
  }
  await loadReleases();
  return ok;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- admin rpc isn't in the generated types
const db = supabase as unknown as SupabaseClient<any>;
let syncing = false;
/**
 * New priced items added in code have no shop_items row yet, so nobody could buy them.
 * When an admin opens the app, their browser adds the missing rows through the admin-only
 * admin_set_shop_item rpc, so new shop items never need an SQL file. Only rows that don't
 * exist are added, so prices an admin changed are never touched. Returns how many it added.
 */
export async function syncMissingShopRows() {
  if (syncing) return 0;
  syncing = true;
  try {
    // Only trust a fresh, complete list: otherwise every item would look missing.
    if (!(await loadShopRows())) return 0;
    const missing = missingShopRows();
    let added = 0;
    for (const m of missing) {
      const { error } = await db.rpc("admin_set_shop_item", {
        _item: m.key,
        _price: m.price,
        _rarity: m.rarity,
        _hidden: false,
        _exclusive: false,
      });
      // The admin tools aren't set up, or this person isn't an admin: stop quietly.
      if (error) break;
      added++;
    }
    if (added) await loadShopRows();
    return added;
  } catch {
    return 0;
  } finally {
    syncing = false;
  }
}

/** Loads which owner-released drops (like the New Year collection) are out. Until the table exists, nothing is out. */
export async function loadReleases() {
  try {
    const { data, error } = await supabase
      .from("shop_releases" as never)
      .select("id")
      .eq("released", true);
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
