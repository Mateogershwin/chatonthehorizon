import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Crown, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Avatar, GlomeIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg } from "@/lib/horizon/data";

// glome_leaderboard comes from docs/database/glome_leaderboard.sql, which isn't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const LEADERBOARD_SIZE = 50;

export interface LeaderboardRow {
  user_id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  decoration: string | null;
  glomes: number;
  is_owner: boolean;
}

/** True when the leaderboard SQL hasn't been run yet. */
export function isMissingLeaderboard(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883") return true;
  return (
    /glome_leaderboard/.test(err.message ?? "") &&
    /could not find|does not exist/i.test(err.message ?? "")
  );
}

/** The owner always comes first (unlimited Glomes), then everyone else by Glomes, most first. */
export function rankLeaderboard(rows: LeaderboardRow[]) {
  return [...rows]
    .sort((a, b) => Number(b.is_owner) - Number(a.is_owner) || Number(b.glomes) - Number(a.glomes))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

const MEDALS = ["text-sun", "text-slate-300", "text-amber-600"];

export function GlomeLeaderboard() {
  const { uid, openProfile } = useHorizon();
  const board = useQuery({
    queryKey: ["glome-leaderboard"],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await db.rpc("glome_leaderboard", { _limit: LEADERBOARD_SIZE });
      if (error) throw error;
      return rankLeaderboard((data ?? []) as LeaderboardRow[]);
    },
  });

  return (
    <section className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div className="rounded-3xl border border-border bg-gradient-dusk p-6">
        <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold md:text-3xl">
          <Trophy className="h-7 w-7 text-sun" /> Horizon Glome leaderboard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The top {LEADERBOARD_SIZE} Glome holders on Horizon. Earn more on the Earn page.
        </p>
      </div>

      {board.isLoading && (
        <p className="py-12 text-center text-muted-foreground">Loading leaderboard…</p>
      )}
      {isMissingLeaderboard(board.error) && (
        <p className="rounded-2xl bg-sunk p-6 text-center text-muted-foreground">
          The leaderboard is almost ready. It switches on once glome_leaderboard.sql has been run.
        </p>
      )}
      {board.error && !isMissingLeaderboard(board.error) && (
        <p className="py-12 text-center text-destructive">{errMsg(board.error)}</p>
      )}
      {board.data && !board.data.length && (
        <p className="py-12 text-center text-muted-foreground">Nobody has any Glomes yet.</p>
      )}

      <ol className="space-y-1.5">
        {board.data?.map((r) => (
          <li key={r.user_id}>
            <button
              onClick={() => openProfile(r.user_id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl bg-sunk px-3 py-2 text-left transition hover:bg-panel",
                r.is_owner && "border border-sun/60 bg-sun/10",
                r.user_id === uid && !r.is_owner && "ring-1 ring-primary",
              )}
            >
              <span
                className={cn(
                  "w-8 text-center font-display text-lg font-extrabold",
                  MEDALS[r.rank - 1] ?? "text-muted-foreground",
                )}
              >
                {r.rank}
              </span>
              <Avatar user={r} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate font-bold">
                  {r.display_name}
                  {r.is_owner && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-sun/20 px-1.5 text-[10px] font-extrabold uppercase text-sun">
                      <Crown className="h-3 w-3" /> Owner
                    </span>
                  )}
                  {r.user_id === uid && (
                    <span className="text-xs font-normal text-muted-foreground">(you)</span>
                  )}
                </span>
                {r.username && (
                  <span className="block truncate text-xs text-muted-foreground">
                    @{r.username}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1 font-display font-bold">
                <GlomeIcon /> {r.is_owner ? "∞" : Number(r.glomes).toLocaleString()}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
