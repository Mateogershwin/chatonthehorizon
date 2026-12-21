import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Brain,
  CalendarRange,
  Check,
  Gift,
  Lock,
  PackageOpen,
  Ticket,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { errMsg } from "@/lib/horizon/data";
import {
  isMissingSetup,
  progressOf,
  useEarnRefresh,
  type EarnProgress,
  type Metric,
} from "@/components/horizon/earn-more";

// The RPCs and tables here come from docs/database/even_more_glome_rewards.sql.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export interface EarnExtras {
  drop: { caught: boolean; next_in: number; today: number };
  trivia: {
    question: string;
    options: string[];
    answered: boolean;
    answer?: number;
    amount?: number;
  };
  weekly_claimed: string[];
  week_ends: string;
  invite: {
    inviter: string | null;
    can_set: boolean;
    me_qualified: boolean;
    me_paid: boolean;
    invites: { username: string; qualified: boolean; paid: boolean }[];
    paid_count: number;
  };
}

/** Rewards that the SQL pays. Kept here so the page shows the same numbers (a test checks them). */
export const DROP_PRIZES = [10, 15, 25, 40];
export const TRIVIA_RIGHT = 40;
export const TRIVIA_WRONG = 5;
export const INVITE_INVITER = 250;
export const INVITE_INVITEE = 100;
export const INVITE_MAX_PAID = 10;

export interface WeeklyQuest {
  id: string;
  title: string;
  reward: number;
  metric: Metric;
  goal: number;
}

/** Mirrors claim_weekly_quest() in docs/database/even_more_glome_rewards.sql. */
export const WEEKLY_QUESTS: WeeklyQuest[] = [
  { id: "wq:chat100", title: "Send 100 messages", reward: 150, metric: "messages_week", goal: 100 },
  { id: "wq:checkin5", title: "Check in on 5 days", reward: 200, metric: "checkins_week", goal: 5 },
  {
    id: "wq:servers3",
    title: "Chat in 3 different servers",
    reward: 120,
    metric: "servers_week",
    goal: 3,
  },
  {
    id: "wq:react10",
    title: "React to 10 messages",
    reward: 80,
    metric: "reactions_week",
    goal: 10,
  },
  {
    id: "wq:play10",
    title: "Finish 10 minigame runs",
    reward: 100,
    metric: "games_week",
    goal: 10,
  },
];
export const WEEKLY_BONUS = { id: "wq:all", title: "Finish every weekly quest", reward: 250 };

/** null = even_more_glome_rewards.sql hasn't been run yet. */
export function useEarnExtras(uid: string, enabled = true) {
  return useQuery({
    queryKey: ["earn-extras", uid],
    enabled,
    retry: (n, e) => !isMissingSetup(e) && n < 2,
    queryFn: async () => {
      const { data, error } = await db.rpc("my_earn_extras");
      if (error) {
        if (isMissingSetup(error)) return null;
        throw error;
      }
      return data as EarnExtras;
    },
  });
}

/** "3h 05m" style countdown. */
export function formatCountdown(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

/** Glomes waiting in the Invite section, worked out the same way as claim_invite_rewards(). */
export function inviteRewardsDue(inv: EarnExtras["invite"]) {
  let total = inv.inviter && inv.me_qualified && !inv.me_paid ? INVITE_INVITEE : 0;
  let paid = inv.paid_count;
  for (const i of inv.invites) {
    if (paid >= INVITE_MAX_PAID) break;
    if (i.qualified && !i.paid) {
      total += INVITE_INVITER;
      paid += 1;
    }
  }
  return total;
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-bold text-sun">
      {children} <GlomeIcon />
    </span>
  );
}

function Card({
  icon,
  title,
  note,
  children,
}: {
  icon: ReactNode;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-sunk p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-muted-foreground">{icon}</span>
        <b>{title}</b>
        {note && <span className="text-xs text-muted-foreground">· {note}</span>}
      </div>
      {children}
    </div>
  );
}

export function ExtrasSetupNotice() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-border bg-sunk p-4 text-sm">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div>
        <b>Even more ways to earn are on the way</b>
        <div className="text-muted-foreground">
          Glome drops, daily trivia, weekly quests, Glome codes and invite rewards unlock after a
          one-time database update.
        </div>
      </div>
    </div>
  );
}

/** A free Glome drop every 4 hours (UTC), 6 a day. */
export function GlomeDrop({ uid, drop }: { uid: string; drop: EarnExtras["drop"] }) {
  const refresh = useEarnRefresh(uid);
  const qc = useQueryClient();
  const [left, setLeft] = useState(drop.next_in);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLeft(drop.next_in);
    const started = Date.now();
    const iv = setInterval(() => {
      const l = drop.next_in - (Date.now() - started) / 1000;
      setLeft(l);
      if (l <= 0) {
        clearInterval(iv);
        qc.invalidateQueries({ queryKey: ["earn-extras", uid] });
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [drop.next_in, drop.caught, uid, qc]);

  async function catchDrop() {
    setBusy(true);
    const { data, error } = await db.rpc("claim_glome_drop");
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`📦 You caught a Glome drop! +${data} Glomes`);
    refresh();
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-sunk p-4">
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-panel text-sun",
          !drop.caught && "animate-bounce",
        )}
      >
        <PackageOpen className="h-5 w-5" />
      </span>
      <div className="flex-1">
        <b>Glome drop</b>
        <div className="text-sm text-muted-foreground">
          {drop.caught
            ? `Next drop lands in ${formatCountdown(left)}`
            : "A drop has landed! Catch it before the next one."}{" "}
          · {drop.today}/6 today
        </div>
      </div>
      <Pill>
        {DROP_PRIZES[0]}–{DROP_PRIZES[DROP_PRIZES.length - 1]}
      </Pill>
      <Button
        onClick={catchDrop}
        disabled={drop.caught || busy}
        variant={drop.caught ? "panel" : "default"}
      >
        {drop.caught ? "Caught ✓" : "Catch"}
      </Button>
    </div>
  );
}

/** One Horizon question a day. The answer is checked in the database. */
export function DailyTrivia({ uid, trivia }: { uid: string; trivia: EarnExtras["trivia"] }) {
  const refresh = useEarnRefresh(uid);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<{ answer: number; correct: boolean } | null>(null);
  const answered = trivia.answered || !!result;
  const answer = result?.answer ?? trivia.answer;

  async function choose(i: number) {
    setPicked(i);
    const { data, error } = await db.rpc("answer_trivia", { _choice: i });
    if (error) {
      setPicked(null);
      toast.error(errMsg(error));
      return;
    }
    const r = data as { answer: number; correct: boolean; amount: number };
    setResult(r);
    if (r.correct) toast.success(`🧠 Correct! +${r.amount} Glomes`);
    else toast(`Not quite. +${r.amount} Glomes for trying`);
    refresh();
  }

  return (
    <Card icon={<Brain className="h-4 w-4" />} title="Daily trivia" note="new question every day">
      <div className="mb-3 flex items-start gap-2">
        <div className="flex-1 text-sm font-semibold">{trivia.question}</div>
        <Pill>{TRIVIA_RIGHT}</Pill>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {trivia.options.map((o, i) => {
          const isAnswer = answered && answer === i;
          const isWrongPick = answered && picked === i && answer !== i;
          return (
            <Button
              key={o}
              variant={isAnswer ? "default" : "panel"}
              className={cn(
                "h-auto justify-start whitespace-normal py-2 text-left",
                isWrongPick && "border-destructive",
              )}
              disabled={answered || picked !== null}
              onClick={() => choose(i)}
            >
              {isAnswer ? <Check /> : isWrongPick ? <X /> : null}
              {o}
            </Button>
          );
        })}
      </div>
      {answered && (
        <p className="mt-2 text-xs text-muted-foreground">
          {result
            ? result.correct
              ? `Nice one! +${TRIVIA_RIGHT} Glomes.`
              : `The answer was "${trivia.options[result.answer]}". +${TRIVIA_WRONG} Glomes for trying.`
            : `You've answered today (+${trivia.amount ?? 0} Glomes). Come back tomorrow!`}
        </p>
      )}
    </Card>
  );
}

/** Bigger goals that reset every Monday (UTC). */
export function WeeklyQuests({
  uid,
  claimed,
  weekEnds,
  progress,
}: {
  uid: string;
  claimed: string[];
  weekEnds: string;
  progress?: EarnProgress | undefined;
}) {
  const refresh = useEarnRefresh(uid);
  const [busy, setBusy] = useState<string | null>(null);
  const allDone = WEEKLY_QUESTS.every((q) => claimed.includes(q.id));
  const daysLeft = Math.max(
    1,
    Math.ceil((Date.parse(`${weekEnds}T00:00:00Z`) - Date.now()) / 86_400_000),
  );

  async function claim(id: string, title: string, reward: number) {
    setBusy(id);
    const { error } = await db.rpc("claim_weekly_quest", { _quest: id });
    setBusy(null);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`+${reward} Glomes: ${title}`);
    refresh();
  }

  return (
    <Card
      icon={<CalendarRange className="h-4 w-4" />}
      title="Weekly quests"
      note={`reset in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
    >
      <div className="space-y-3">
        {WEEKLY_QUESTS.map((q) => {
          const done = claimed.includes(q.id);
          const have = progressOf(progress, q.metric, q.goal);
          const complete = have >= q.goal;
          return (
            <div key={q.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{q.title}</div>
                <div className="mt-1 flex items-center gap-2">
                  <Progress value={(have / q.goal) * 100} className="h-1.5" />
                  <span className="w-14 shrink-0 text-right text-xs text-muted-foreground">
                    {have}/{q.goal}
                  </span>
                </div>
              </div>
              <Pill>+{q.reward}</Pill>
              <Button
                size="sm"
                onClick={() => claim(q.id, q.title, q.reward)}
                disabled={done || !complete || busy === q.id}
                variant={done || !complete ? "panel" : "default"}
              >
                {done ? <Check /> : "Claim"}
              </Button>
            </div>
          );
        })}
        <div className="flex items-center gap-3 border-t border-border pt-3">
          <div className="flex-1 text-sm font-semibold">🏅 {WEEKLY_BONUS.title}</div>
          <Pill>+{WEEKLY_BONUS.reward}</Pill>
          <Button
            size="sm"
            onClick={() => claim(WEEKLY_BONUS.id, WEEKLY_BONUS.title, WEEKLY_BONUS.reward)}
            disabled={!allDone || claimed.includes(WEEKLY_BONUS.id) || busy === WEEKLY_BONUS.id}
            variant={allDone && !claimed.includes(WEEKLY_BONUS.id) ? "default" : "panel"}
          >
            {claimed.includes(WEEKLY_BONUS.id) ? <Check /> : "Claim"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Invite friends: rewards both people once the new member has stuck around. */
export function InviteFriends({ uid, invite }: { uid: string; invite: EarnExtras["invite"] }) {
  const refresh = useEarnRefresh(uid);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const due = inviteRewardsDue(invite);

  async function saveInviter() {
    setBusy(true);
    const { data, error } = await db.rpc("set_my_inviter", { _username: name });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`Thanks! @${data} invited you.`);
    setName("");
    refresh();
  }

  async function collect() {
    setBusy(true);
    const { data, error } = await db.rpc("claim_invite_rewards");
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`🎉 +${data} Glomes from invites!`);
    refresh();
  }

  return (
    <Card icon={<UserPlus className="h-4 w-4" />} title="Invite friends">
      <p className="mb-3 text-sm text-muted-foreground">
        Bring a friend to Horizon. When they've been here 3 days and sent 30 messages, you get{" "}
        <b className="text-sun">{INVITE_INVITER}</b> and they get{" "}
        <b className="text-sun">{INVITE_INVITEE}</b> Glomes. Up to {INVITE_MAX_PAID} paid invites.
        Tell them to type your username here.
      </p>
      {invite.can_set ? (
        <div className="mb-3 flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Who invited you? (username)"
            maxLength={40}
          />
          <Button onClick={saveInviter} disabled={busy || !name.trim()}>
            Save
          </Button>
        </div>
      ) : invite.inviter ? (
        <p className="mb-3 text-sm">
          Invited by <b>@{invite.inviter}</b>
          {invite.me_paid
            ? " · bonus collected ✓"
            : invite.me_qualified
              ? " · your bonus is ready!"
              : " · your bonus unlocks after 3 days and 30 messages"}
        </p>
      ) : null}
      {invite.invites.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {invite.invites.map((i) => (
            <span
              key={i.username}
              className={cn(
                "rounded-full border border-border px-2.5 py-0.5 text-xs",
                i.paid ? "text-muted-foreground" : i.qualified ? "text-sun" : "",
              )}
            >
              @{i.username} {i.paid ? "✓" : i.qualified ? "ready" : "…"}
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {invite.invites.length} invited · {invite.paid_count}/{INVITE_MAX_PAID} paid
        </span>
        <Button onClick={collect} disabled={busy || due === 0} variant={due ? "default" : "panel"}>
          <Gift /> {due ? `Collect ${due}` : "Nothing to collect"}
        </Button>
      </div>
    </Card>
  );
}

/** Redeem a Glome code from an event or giveaway. */
export function RedeemCode({ uid }: { uid: string }) {
  const refresh = useEarnRefresh(uid);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function redeem() {
    setBusy(true);
    const { data, error } = await db.rpc("redeem_glome_code", { _code: code });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    const r = data as { ok: boolean; amount?: number; error?: string };
    if (!r.ok) {
      toast.error(r.error ?? "That code didn't work");
      return;
    }
    toast.success(`🎟️ Code redeemed! +${r.amount} Glomes`);
    setCode("");
    refresh();
  }

  return (
    <Card icon={<Ticket className="h-4 w-4" />} title="Redeem a Glome code">
      <p className="mb-3 text-sm text-muted-foreground">
        Horizon hands out codes at events and giveaways. Each code works once per person.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) void redeem();
        }}
      >
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ENTER-CODE"
          maxLength={24}
          className="font-mono uppercase"
        />
        <Button type="submit" disabled={busy || !code.trim()}>
          Redeem
        </Button>
      </form>
    </Card>
  );
}

interface GlomeCodeRow {
  code: string;
  amount: number;
  max_uses: number;
  uses: number;
  expires_at: string | null;
}

/** Admins: make and remove Glome codes. */
export function AdminGlomeCodes() {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("100");
  const [uses, setUses] = useState("50");
  const [days, setDays] = useState("7");
  const [busy, setBusy] = useState(false);
  const codes = useQuery({
    queryKey: ["glome-codes"],
    queryFn: async () => {
      const { data, error } = await db
        .from("glome_codes")
        .select("code, amount, max_uses, uses, expires_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as GlomeCodeRow[];
    },
  });

  async function create() {
    setBusy(true);
    const { data, error } = await db.rpc("create_glome_code", {
      _code: code,
      _amount: Number(amount),
      _max_uses: Number(uses),
      _days: days.trim() ? Number(days) : null,
    });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`Code ${data} is live`);
    setCode("");
    qc.invalidateQueries({ queryKey: ["glome-codes"] });
  }

  async function remove(c: string) {
    const { error } = await db.rpc("delete_glome_code", { _code: c });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    qc.invalidateQueries({ queryKey: ["glome-codes"] });
  }

  return (
    <Card icon={<Ticket className="h-4 w-4" />} title="Make a Glome code" note="admins only">
      <form
        className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="CODE (4–24)"
          maxLength={24}
          className="font-mono"
          aria-label="Code"
        />
        <Input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Glomes"
          title="Glomes per person"
        />
        <Input
          type="number"
          value={uses}
          onChange={(e) => setUses(e.target.value)}
          aria-label="Uses"
          title="How many people can use it"
        />
        <Input
          type="number"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          aria-label="Days"
          title="Days until it expires (blank = never)"
        />
        <Button type="submit" disabled={busy || code.trim().length < 4}>
          Create
        </Button>
      </form>
      <p className="mt-1 text-xs text-muted-foreground">
        Glomes per person · how many people · days until it expires (blank = never)
      </p>
      {!!codes.data?.length && (
        <div className="mt-3 space-y-1.5">
          {codes.data.map((c) => (
            <div key={c.code} className="flex items-center gap-2 text-sm">
              <span className="font-mono font-bold">{c.code}</span>
              <span className="text-muted-foreground">
                {c.amount} Glomes · {c.uses}/{c.max_uses} used
                {c.expires_at
                  ? ` · ${new Date(c.expires_at) < new Date() ? "expired" : `ends ${new Date(c.expires_at).toLocaleDateString()}`}`
                  : ""}
              </span>
              <Button
                size="icon"
                variant="ghost"
                className="ml-auto h-7 w-7"
                onClick={() => remove(c.code)}
                aria-label={`Delete ${c.code}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
