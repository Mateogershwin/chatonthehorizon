import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Check, Gift, Lock, Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { errMsg } from "@/lib/horizon/data";

// daily_rewards and the earn RPCs come from docs/database/more_glome_rewards.sql. Until the generated
// Supabase types include them, this module talks to them through an untyped client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export interface EarnProgress {
  messages_total: number;
  messages_today: number;
  dm_today: number;
  server_today: number;
  friends: number;
  servers_joined: number;
  servers_owned: number;
  has_avatar: boolean;
  has_banner: boolean;
  has_bio: boolean;
  has_deco: boolean;
  account_days: number;
  streak: number;
  // Added by docs/database/even_more_glome_rewards.sql.
  reactions?: number;
  polls?: number;
  forum_posts?: number;
  art_approved?: number;
  gifts_sent?: number;
  games_played?: number;
  invites?: number;
  trivia_right?: number;
  messages_week?: number;
  checkins_week?: number;
  servers_week?: number;
  reactions_week?: number;
  games_week?: number;
}

export type Metric = keyof EarnProgress;

export interface Achievement {
  id: string;
  title: string;
  how: string;
  reward: number;
  metric: Metric;
  goal: number;
}

/** Mirrors claim_achievement() in docs/database/more_glome_rewards.sql. */
export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "ach:avatar",
    title: "Say cheese",
    how: "Upload a profile picture",
    reward: 50,
    metric: "has_avatar",
    goal: 1,
  },
  {
    id: "ach:banner",
    title: "Big picture",
    how: "Add a profile banner",
    reward: 50,
    metric: "has_banner",
    goal: 1,
  },
  { id: "ach:bio", title: "About me", how: "Write a bio", reward: 30, metric: "has_bio", goal: 1 },
  {
    id: "ach:deco",
    title: "Dressed up",
    how: "Equip an avatar decoration",
    reward: 50,
    metric: "has_deco",
    goal: 1,
  },
  {
    id: "ach:msg1",
    title: "Hello, Horizon",
    how: "Send your first message",
    reward: 25,
    metric: "messages_total",
    goal: 1,
  },
  {
    id: "ach:msg100",
    title: "Chatterbox",
    how: "Send 100 messages",
    reward: 150,
    metric: "messages_total",
    goal: 100,
  },
  {
    id: "ach:msg500",
    title: "Conversationalist",
    how: "Send 500 messages",
    reward: 400,
    metric: "messages_total",
    goal: 500,
  },
  {
    id: "ach:msg2000",
    title: "Legendary yapper",
    how: "Send 2,000 messages",
    reward: 1000,
    metric: "messages_total",
    goal: 2000,
  },
  {
    id: "ach:friend1",
    title: "First friend",
    how: "Make a friend",
    reward: 75,
    metric: "friends",
    goal: 1,
  },
  {
    id: "ach:friend5",
    title: "Squad",
    how: "Have 5 friends",
    reward: 200,
    metric: "friends",
    goal: 5,
  },
  {
    id: "ach:friend15",
    title: "Popular",
    how: "Have 15 friends",
    reward: 500,
    metric: "friends",
    goal: 15,
  },
  {
    id: "ach:join1",
    title: "Explorer",
    how: "Join someone else's server",
    reward: 50,
    metric: "servers_joined",
    goal: 1,
  },
  {
    id: "ach:join5",
    title: "Globetrotter",
    how: "Join 5 servers",
    reward: 150,
    metric: "servers_joined",
    goal: 5,
  },
  {
    id: "ach:own1",
    title: "Founder",
    how: "Create your own server",
    reward: 100,
    metric: "servers_owned",
    goal: 1,
  },
  {
    id: "ach:streak7",
    title: "Week streak",
    how: "Check in 7 days in a row",
    reward: 300,
    metric: "streak",
    goal: 7,
  },
  {
    id: "ach:streak30",
    title: "Month streak",
    how: "Check in 30 days in a row",
    reward: 1500,
    metric: "streak",
    goal: 30,
  },
  {
    id: "ach:age30",
    title: "Regular",
    how: "Be on Horizon for 30 days",
    reward: 250,
    metric: "account_days",
    goal: 30,
  },
];

/** Mirrors claim_achievement() in docs/database/even_more_glome_rewards.sql. */
export const MORE_ACHIEVEMENTS: Achievement[] = [
  {
    id: "ach:react1",
    title: "Reactor",
    how: "React to a message",
    reward: 25,
    metric: "reactions",
    goal: 1,
  },
  {
    id: "ach:react100",
    title: "Hype machine",
    how: "React to 100 messages",
    reward: 200,
    metric: "reactions",
    goal: 100,
  },
  { id: "ach:poll1", title: "Pollster", how: "Start a poll", reward: 50, metric: "polls", goal: 1 },
  {
    id: "ach:forum1",
    title: "Storyteller",
    how: "Start a forum post",
    reward: 50,
    metric: "forum_posts",
    goal: 1,
  },
  {
    id: "ach:art1",
    title: "Featured artist",
    how: "Get a Community design approved",
    reward: 300,
    metric: "art_approved",
    goal: 1,
  },
  {
    id: "ach:gift1",
    title: "Generous",
    how: "Send someone a gift",
    reward: 75,
    metric: "gifts_sent",
    goal: 1,
  },
  {
    id: "ach:play10",
    title: "Gamer",
    how: "Finish 10 minigame runs",
    reward: 75,
    metric: "games_played",
    goal: 10,
  },
  {
    id: "ach:play100",
    title: "Arcade legend",
    how: "Finish 100 minigame runs",
    reward: 300,
    metric: "games_played",
    goal: 100,
  },
  {
    id: "ach:trivia10",
    title: "Know-it-all",
    how: "Get 10 daily trivia questions right",
    reward: 200,
    metric: "trivia_right",
    goal: 10,
  },
  {
    id: "ach:invite1",
    title: "Recruiter",
    how: "Invite a friend who sticks around",
    reward: 150,
    metric: "invites",
    goal: 1,
  },
  {
    id: "ach:invite5",
    title: "Ambassador",
    how: "Invite 5 friends who stick around",
    reward: 750,
    metric: "invites",
    goal: 5,
  },
  {
    id: "ach:friend30",
    title: "Celebrity",
    how: "Have 30 friends",
    reward: 1000,
    metric: "friends",
    goal: 30,
  },
  {
    id: "ach:msg10000",
    title: "Never stops talking",
    how: "Send 10,000 messages",
    reward: 3000,
    metric: "messages_total",
    goal: 10000,
  },
  {
    id: "ach:age100",
    title: "Old friend",
    how: "Be on Horizon for 100 days",
    reward: 600,
    metric: "account_days",
    goal: 100,
  },
  {
    id: "ach:age365",
    title: "One year on Horizon",
    how: "Be on Horizon for a whole year",
    reward: 2500,
    metric: "account_days",
    goal: 365,
  },
  {
    id: "ach:streak100",
    title: "Unstoppable",
    how: "Check in 100 days in a row",
    reward: 5000,
    metric: "streak",
    goal: 100,
  },
];

export interface Quest {
  id: string;
  title: string;
  reward: number;
  metric: Metric;
  goal: number;
}

/** Mirrors claim_daily_quest() in docs/database/more_glome_rewards.sql. */
export const DAILY_QUESTS: Quest[] = [
  { id: "q:chat3", title: "Send 3 messages", reward: 25, metric: "messages_today", goal: 3 },
  { id: "q:server", title: "Chat in a server", reward: 20, metric: "server_today", goal: 1 },
  { id: "q:dm", title: "Message a friend or group", reward: 20, metric: "dm_today", goal: 1 },
  { id: "q:chat15", title: "Send 15 messages", reward: 60, metric: "messages_today", goal: 15 },
];

/** Daily check-in amount for a given streak day. Mirrors claim_daily(). */
export function checkinAmount(streakDay: number) {
  return 50 + Math.min(Math.max(streakDay, 1) - 1, 6) * 10;
}

export const SPIN_PRIZES = [15, 30, 60, 120, 300];

/** How far along a goal is, from 0 to goal. */
export function progressOf(p: EarnProgress | undefined, metric: Metric, goal: number) {
  if (!p) return 0;
  const v = p[metric];
  const n = typeof v === "boolean" ? (v ? 1 : 0) : Number(v) || 0;
  return Math.min(n, goal);
}

/** True when the error means the SQL in more_glome_rewards.sql hasn't been run yet. */
export function isMissingSetup(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    err.code === "PGRST202" ||
    err.code === "42883"
  )
    return true;
  const msg = err.message ?? "";
  return (
    /daily_rewards|my_earn_progress|my_earn_extras|claim_daily_spin|claim_daily_quest|claim_achievement/.test(
      msg,
    ) && /could not find|does not exist/i.test(msg)
  );
}

export function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/** Which daily rewards the user has already taken today. null = the extra rewards aren't set up yet. */
export function useDailyClaims(uid: string) {
  return useQuery({
    queryKey: ["daily-rewards", uid, todayUtc()],
    retry: (n, e) => !isMissingSetup(e) && n < 2,
    queryFn: async () => {
      const { data, error } = await db
        .from("daily_rewards")
        .select("kind, amount")
        .eq("user_id", uid)
        .eq("day", todayUtc());
      if (error) {
        if (isMissingSetup(error)) return null;
        throw error;
      }
      return (data ?? []) as { kind: string; amount: number }[];
    },
  });
}

export function useEarnProgress(uid: string, enabled: boolean) {
  return useQuery({
    queryKey: ["earn-progress", uid],
    enabled,
    queryFn: async () => {
      const { data, error } = await db.rpc("my_earn_progress");
      if (error) throw error;
      return data as EarnProgress;
    },
  });
}

/** Reward ids that exist in the database, so new surveys and videos only show as claimable once added. */
export function useRewardIds() {
  return useQuery({
    queryKey: ["reward-ids"],
    queryFn: async () => {
      const { data, error } = await supabase.from("rewards").select("id");
      if (error) throw error;
      return (data ?? []).map((r) => r.id);
    },
  });
}

export function useEarnRefresh(uid: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["wallet", uid] });
    qc.invalidateQueries({ queryKey: ["claims", uid] });
    qc.invalidateQueries({ queryKey: ["daily-rewards", uid] });
    qc.invalidateQueries({ queryKey: ["earn-progress", uid] });
    qc.invalidateQueries({ queryKey: ["earn-extras", uid] });
  };
}

function RewardPill({ reward, prefix = "+" }: { reward: ReactNode; prefix?: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-bold text-sun">
      {prefix}
      {reward} <GlomeIcon />
    </span>
  );
}

export function SetupNotice() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-border bg-sunk p-4 text-sm">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div>
        <b>More ways to earn are almost ready</b>
        <div className="text-muted-foreground">
          Daily spins, daily quests, streak bonuses and achievements unlock after a one-time
          database update. Everything else on this page already works.
        </div>
      </div>
    </div>
  );
}

/** Daily Glome spin + daily quests. */
export function DailyExtras({
  uid,
  ready,
  claimed,
  progress,
}: {
  uid: string;
  ready: boolean;
  claimed: { kind: string; amount: number }[];
  progress?: EarnProgress | undefined;
}) {
  const refresh = useEarnRefresh(uid);
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const spin = claimed.find((c) => c.kind === "spin");

  async function doSpin() {
    setSpinning(true);
    let i = 0;
    const iv = setInterval(() => setShown(SPIN_PRIZES[i++ % SPIN_PRIZES.length] ?? null), 90);
    const { data, error } = await db.rpc("claim_daily_spin");
    await new Promise((r) => setTimeout(r, 1200));
    clearInterval(iv);
    setSpinning(false);
    if (error) {
      setShown(null);
      toast.error(errMsg(error));
      return;
    }
    const amt = Number(data);
    setShown(amt);
    toast.success(amt >= 120 ? `🎉 Jackpot! +${amt} Glomes!` : `+${amt} Glomes from your spin!`);
    refresh();
  }

  async function claimQuest(q: Quest) {
    const { error } = await db.rpc("claim_daily_quest", { _quest: q.id });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`+${q.reward} Glomes: ${q.title}`);
    refresh();
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-sunk p-4">
        <span
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-panel text-sun",
            spinning && "animate-spin",
          )}
        >
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <b>Daily Glome spin</b>
          <div className="text-sm text-muted-foreground">
            One free spin a day. Win 15 to 300 Glomes.
          </div>
        </div>
        <RewardPill
          reward={spin ? spin.amount : (shown ?? "15–300")}
          prefix={spin || shown !== null ? "+" : ""}
        />
        <Button
          onClick={doSpin}
          disabled={!ready || !!spin || spinning}
          variant={spin ? "panel" : "default"}
        >
          {spin ? "Spun ✓" : spinning ? "Spinning…" : "Spin"}
        </Button>
      </div>
      <div className="rounded-2xl bg-sunk p-4">
        <div className="mb-3 flex items-center gap-2">
          <Gift className="h-4 w-4 text-muted-foreground" />
          <b>Daily quests</b>
          <span className="text-xs text-muted-foreground">· reset at midnight UTC</span>
        </div>
        <div className="space-y-3">
          {DAILY_QUESTS.map((q) => {
            const done = claimed.some((c) => c.kind === q.id);
            const have = progressOf(progress, q.metric, q.goal);
            const complete = have >= q.goal;
            return (
              <div key={q.id} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{q.title}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <Progress value={(have / q.goal) * 100} className="h-1.5" />
                    <span className="w-12 shrink-0 text-right text-xs text-muted-foreground">
                      {have}/{q.goal}
                    </span>
                  </div>
                </div>
                <RewardPill reward={q.reward} />
                <Button
                  size="sm"
                  onClick={() => claimQuest(q)}
                  disabled={!ready || done || !complete}
                  variant={done || !complete ? "panel" : "default"}
                >
                  {done ? <Check /> : "Claim"}
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** One-time achievements with progress bars. */
export function Achievements({
  uid,
  ready,
  claims,
  progress,
  rewardIds,
}: {
  uid: string;
  ready: boolean;
  claims: string[];
  progress?: EarnProgress | undefined;
  /** Reward rows in the database. The newer achievements only show once theirs exist. */
  rewardIds?: string[] | undefined;
}) {
  const refresh = useEarnRefresh(uid);
  const [busy, setBusy] = useState<string | null>(null);
  const list = [...ACHIEVEMENTS, ...MORE_ACHIEVEMENTS.filter((a) => rewardIds?.includes(a.id))];
  const earned = list.filter((a) => claims.includes(a.id)).length;

  async function claim(a: Achievement) {
    setBusy(a.id);
    const { error } = await db.rpc("claim_achievement", { _id: a.id });
    setBusy(null);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`🏆 ${a.title}! +${a.reward} Glomes`);
    refresh();
  }

  return (
    <section className="max-w-3xl space-y-2">
      <h3 className="flex items-center gap-2 font-bold">
        <Trophy className="h-4 w-4 text-muted-foreground" /> Achievements
        <span className="text-sm font-normal text-muted-foreground">
          {earned}/{list.length} earned
        </span>
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {list.map((a) => {
          const done = claims.includes(a.id);
          const have = progressOf(progress, a.metric, a.goal);
          const unlocked = have >= a.goal;
          return (
            <div
              key={a.id}
              className={cn("flex flex-col gap-2 rounded-2xl bg-sunk p-4", done && "opacity-70")}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <b>{a.title}</b>
                  <div className="text-sm text-muted-foreground">{a.how}</div>
                </div>
                <RewardPill reward={a.reward} />
              </div>
              <div className="flex items-center gap-2">
                {a.goal > 1 && (
                  <>
                    <Progress value={(have / a.goal) * 100} className="h-1.5" />
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {have.toLocaleString()}/{a.goal.toLocaleString()}
                    </span>
                  </>
                )}
                <Button
                  size="sm"
                  className="ml-auto"
                  onClick={() => claim(a)}
                  disabled={!ready || done || !unlocked || busy === a.id}
                  variant={done || !unlocked ? "panel" : "default"}
                >
                  {done ? "Earned ✓" : unlocked ? "Claim" : <Lock />}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
