// Birthdays: an optional day and month, a cake by your name on the day, and one gift a year.
// The database (docs/database/birthdays.sql) decides who gets a cake or a gift; this only asks it.
import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// The birthday functions aren't in the generated Supabase types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const BIRTHDAY_GLOMES = 250;
export const BIRTHDAY_DECO = "bd_cake";

export type GiftStatus = "none" | "ready" | "opened" | "too_new" | "too_soon";
export interface MyBirthday {
  month: number | null;
  day: number | null;
  show_cake: boolean;
  /** When the date can next be changed, if it was changed in the last 30 days. */
  locked_until: string | null;
  gift: GiftStatus;
}

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** Days in a month (1 to 12). February has 29, because someone's birthday may be then. */
export const daysIn = (month: number) => new Date(2000, month, 0).getDate();

export function isBirthdaySetupMissing(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  return (
    !!err &&
    (err.code === "PGRST202" ||
      err.code === "42883" ||
      /could not find the function/i.test(err.message ?? ""))
  );
}

/** My own birthday. null = birthdays.sql hasn't been run yet. */
export function useMyBirthday(uid: string) {
  return useQuery({
    queryKey: ["birthday", uid],
    retry: 1,
    // Picks up midnight for people who leave Horizon open.
    refetchInterval: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await db.rpc("my_birthday");
      if (error) {
        if (isBirthdaySetupMissing(error)) return null;
        throw error;
      }
      return data as MyBirthday;
    },
  });
}

export async function saveBirthday(month: number, day: number, show: boolean) {
  const { error } = await db.rpc("set_birthday", {
    _month: month,
    _day: day,
    _show: show,
    _tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  if (error) throw error;
}

export async function removeBirthday() {
  const { error } = await db.rpc("remove_birthday");
  if (error) throw error;
}

export async function openBirthdayGift() {
  const { data, error } = await db.rpc("open_birthday_gift");
  if (error) throw error;
  return data as { glomes: number; new_item: boolean };
}

// ---------- Whose birthday is it today? ----------
let today: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

/** Loads who has a cake by their name. Keeps the last list if it can't. */
export async function loadBirthdaysToday() {
  try {
    const { data, error } = await db.rpc("birthdays_today");
    if (error || !Array.isArray(data)) return;
    today = new Set(data as string[]);
    listeners.forEach((l) => l());
  } catch {
    // Offline: try again next time.
  }
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useIsBirthday = (id: string) =>
  useSyncExternalStore(
    subscribe,
    () => today.has(id),
    () => false,
  );
