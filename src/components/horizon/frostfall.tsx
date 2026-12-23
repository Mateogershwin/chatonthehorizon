// The Frostfall Festival page: daily quests, the 30-step reward track and server goals.
// Everything is decided by the database (docs/database/frostfall_festival.sql); this only shows it.
import { useEffect, useState, type ReactNode } from "react";
import { Check, Lock, Snowflake } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { GlomeIcon, ServerIcon } from "./cosmetics";
import { FrostfallEmblem, SnowflakeIcon } from "./frostfall-art";
import { ItemPreview, useEquip } from "./items";
import { chooseTheme } from "./theme-picker";
import { setSnowOn, useSnowOn } from "./christmas-snow";
import { useHorizon } from "./app-context";
import { errMsg, useMyServers } from "@/lib/horizon/data";
import { KIND_LABEL, RARITY_CLASS } from "@/lib/cosmetics";
import {
  db,
  FROST_COLLECT_ENDS,
  FROST_DAILY_MAX,
  FROST_ENDS,
  FROST_QUESTS,
  FROST_SERVER_GOALS,
  FROST_STARTS,
  FROST_STEP,
  FROST_TRACK,
  frostPhase,
  frostReward,
  stepsReached,
  timeLeft,
  useFrostRefresh,
  useFrostState,
  type FrostPhase,
  type FrostQuest,
  type FrostServerGoal,
  type FrostState,
} from "@/lib/horizon/frostfall";

/** Keeps the time fresh, so countdowns move and the festival opens without a reload. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function SnowflakeCount({ className }: { className?: string }) {
  const { uid } = useHorizon();
  const state = useFrostState(uid);
  return (
    <span
      className={cn(
        "flex items-center gap-1.5 rounded-full border border-border bg-sunk px-3 py-1 text-sm font-extrabold",
        className,
      )}
      title="Your Snowflakes"
    >
      <SnowflakeIcon /> {state.data?.snowflakes ?? 0}
    </span>
  );
}

const Section = ({
  title,
  sub,
  children,
}: {
  title: string;
  sub: ReactNode;
  children: ReactNode;
}) => (
  <section className="space-y-3">
    <div>
      <h2 className="font-display text-lg font-extrabold">{title}</h2>
      <p className="text-sm text-muted-foreground">{sub}</p>
    </div>
    {children}
  </section>
);

const HEADLINE: Record<FrostPhase, (now: number) => string> = {
  soon: (now) => `Starts 1 January. ${timeLeft(FROST_STARTS, now)} to go`,
  open: (now) => `Ends 31 January. ${timeLeft(FROST_ENDS, now)} left`,
  collect: (now) =>
    `The quests are over. ${timeLeft(FROST_COLLECT_ENDS, now)} left to collect your rewards`,
  over: () => "The festival has ended. Thanks for playing!",
};

export function FrostfallFestival() {
  const { uid } = useHorizon();
  const now = useNow();
  const phase = frostPhase(now);
  const state = useFrostState(uid);
  const s = state.data;
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="relative overflow-hidden rounded-3xl border border-border bg-[#27406b]">
        <img
          src="/frostfall/banner.png"
          alt=""
          className="h-56 w-full object-cover object-bottom sm:h-72"
          draggable={false}
        />
        <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-[#14233f] via-[#14233fcc] to-transparent p-5 pb-12 text-white">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Frostfall Festival</h1>
          <p className="mt-1 text-sm font-semibold text-sky-100">{HEADLINE[phase](now)}</p>
        </div>
      </header>

      {s === null && (
        <div className="flex items-start gap-3 rounded-2xl border border-dashed border-border bg-sunk p-4 text-sm">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div>
            <b>The festival is almost ready</b>
            <div className="text-muted-foreground">
              Quests and rewards unlock after a one-time database update.
            </div>
          </div>
        </div>
      )}
      {state.isError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-sunk p-4 text-sm">
          The festival couldn't load.
          <Button size="sm" onClick={() => state.refetch()}>
            Try again
          </Button>
        </div>
      )}

      <Quests uid={uid} state={s} phase={phase} />
      <Track uid={uid} state={s} phase={phase} />
      <ServerGoals uid={uid} state={s} phase={phase} />
      <FrostyLook uid={uid} />
    </div>
  );
}

interface PartProps {
  uid: string;
  state: FrostState | null | undefined;
  phase: FrostPhase;
}

function Quests({ uid, state, phase }: PartProps) {
  const refresh = useFrostRefresh(uid);
  const [busy, setBusy] = useState(false);
  if (phase === "collect" || phase === "over") return null;

  async function collect(q: FrostQuest) {
    setBusy(true);
    const { error } = await db.rpc("frostfall_claim_quest", { _quest: q.id });
    if (error) toast.error(errMsg(error));
    else toast.success(`+${q.snowflakes} Snowflakes`);
    await refresh();
    setBusy(false);
  }

  return (
    <Section
      title="Daily quests"
      sub={`Up to ${FROST_DAILY_MAX} Snowflakes a day. New quests every day at midnight, UK time.`}
    >
      <div className="grid gap-2.5 md:grid-cols-2">
        {FROST_QUESTS.map((q) => {
          const done = !!state?.done_today.includes(q.id);
          const have = phase === "open" ? Math.min(state?.progress[q.id] ?? 0, q.goal) : 0;
          const ready = have >= q.goal && !done;
          return (
            <div key={q.id} className="flex items-center gap-3 rounded-2xl bg-sunk p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm">{q.title}</b>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-bold">
                    +{q.snowflakes} <SnowflakeIcon />
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {q.id === "social" &&
                  phase === "open" &&
                  !ready &&
                  !done &&
                  state?.progress.voice_minutes
                    ? `${state.progress.voice_minutes} of 3 minutes in voice so far.`
                    : q.hint}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Progress value={(have / q.goal) * 100} className="h-1.5" aria-label={q.title} />
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {have}/{q.goal}
                  </span>
                </div>
              </div>
              <Button
                size="sm"
                variant={ready ? "default" : "panel"}
                disabled={!ready || busy}
                onClick={() => collect(q)}
                className="w-20"
              >
                {done ? <Check aria-label="Collected" /> : "Collect"}
              </Button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Track({ uid, state, phase }: PartProps) {
  const { me } = useHorizon();
  const refresh = useFrostRefresh(uid);
  const equip = useEquip();
  const [busy, setBusy] = useState(false);
  const snowflakes = state?.snowflakes ?? 0;
  const reached = stepsReached(snowflakes);
  const claimed = state?.claimed ?? [];
  const live = phase === "open" || phase === "collect";
  const waiting = live
    ? FROST_TRACK.map((_, i) => i + 1).filter((n) => n <= reached && !claimed.includes(n))
    : [];

  async function collect(steps: number[]) {
    setBusy(true);
    let glomes = 0;
    for (const step of steps) {
      const { error } = await db.rpc("frostfall_claim_step", { _step: step });
      if (error) {
        toast.error(errMsg(error));
        break;
      }
      const r = frostReward(FROST_TRACK[step - 1]!);
      if (r.type === "glomes") glomes += r.amount;
      else if (r.type === "badge") toast.success(`${r.name} unlocked! It's on your profile.`);
      else
        toast.success(`${r.name} unlocked!`, {
          action: { label: "Put it on", onClick: () => void equip(r.kind, r.id) },
        });
    }
    if (glomes) toast.success(`+${glomes} Glomes`);
    await refresh();
    setBusy(false);
  }

  const next = reached < FROST_TRACK.length ? (reached + 1) * FROST_STEP - snowflakes : 0;
  return (
    <Section
      title="Reward track"
      sub={`30 rewards, one every ${FROST_STEP} Snowflakes. 18 full days gets you everything, so you can miss a few. The items are never sold.`}
    >
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sunk p-4">
        <div className="min-w-48 flex-1">
          <div className="mb-1.5 flex justify-between text-sm">
            <b>
              Step {reached} of {FROST_TRACK.length}
            </b>
            <span className="text-muted-foreground">
              {next ? `${next} more Snowflakes to step ${reached + 1}` : "You finished the track!"}
            </span>
          </div>
          <Progress
            value={(snowflakes / (FROST_STEP * FROST_TRACK.length)) * 100}
            className="h-2"
            aria-label="Reward track"
          />
        </div>
        {waiting.length > 0 && (
          <Button disabled={busy} onClick={() => collect(waiting)}>
            Collect {waiting.length === 1 ? "reward" : `all ${waiting.length}`}
          </Button>
        )}
      </div>
      <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
        {FROST_TRACK.map((key, i) => {
          const step = i + 1;
          const r = frostReward(key);
          const has = claimed.includes(step);
          const ready = waiting.includes(step);
          const special = r.type !== "glomes";
          return (
            <li
              key={step}
              className={cn(
                "flex min-w-0 flex-col items-center gap-2 rounded-2xl border-2 bg-sunk p-3 text-center",
                ready ? "border-sky-400" : special ? "border-sky-400/35" : "border-transparent",
                has && "opacity-60",
              )}
            >
              <div className="flex w-full items-center justify-between text-[11px] font-bold text-muted-foreground">
                <span>STEP {step}</span>
                {has ? (
                  <Check className="h-3.5 w-3.5 text-online" aria-label="Collected" />
                ) : (
                  <span>{step * FROST_STEP}</span>
                )}
              </div>
              <div className="flex min-h-[92px] w-full items-center justify-center">
                {r.type === "glomes" ? (
                  <span className="flex items-center gap-1.5 text-2xl font-extrabold text-sun">
                    {r.amount} <GlomeIcon />
                  </span>
                ) : r.type === "badge" ? (
                  <FrostfallEmblem className="h-16 w-16" />
                ) : (
                  <ItemPreview kind={r.kind} id={r.id} user={me} />
                )}
              </div>
              <div className="leading-tight">
                <b className="text-sm">{r.type === "glomes" ? "Glomes" : r.name}</b>
                {r.type === "item" && (
                  <div className="text-[11px] text-muted-foreground">
                    <span className={cn("font-bold", RARITY_CLASS[r.rarity])}>{r.rarity}</span> ·{" "}
                    {KIND_LABEL[r.kind]}
                  </div>
                )}
              </div>
              {ready && (
                <Button
                  size="sm"
                  className="mt-auto w-full"
                  disabled={busy}
                  onClick={() => collect([step])}
                >
                  Collect
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function ServerGoals({ uid, state, phase }: PartProps) {
  const servers = useMyServers(uid);
  const refresh = useFrostRefresh(uid);
  const [busy, setBusy] = useState(false);
  if (phase === "over") return null;
  const mine = state?.server ?? null;
  const live = phase === "open" || phase === "collect";
  const have = mine?.snowflakes ?? 0;

  async function pick(id: string) {
    setBusy(true);
    const { error } = await db.rpc("frostfall_set_server", { _server: id });
    if (error) toast.error(errMsg(error));
    await refresh();
    setBusy(false);
  }
  async function claim(goal: FrostServerGoal) {
    setBusy(true);
    const { error } = await db.rpc("frostfall_server_reward", { _server: mine?.id, _reward: goal });
    if (error) toast.error(errMsg(error));
    else
      toast.success(
        goal === "emojis" ? "Frosty emojis added to your server!" : "Frosty banner is up!",
      );
    await refresh();
    setBusy(false);
  }

  return (
    <Section
      title="Server goals"
      sub="Pick the server you play for. Every Snowflake you earn also goes into its bar, so fill it together."
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="The server you play for">
        {servers.data?.map((sv) => (
          <button
            key={sv.id}
            type="button"
            disabled={busy || !state}
            aria-pressed={mine?.id === sv.id}
            onClick={() => mine?.id !== sv.id && pick(sv.id)}
            className={cn(
              "flex max-w-full items-center gap-2 rounded-xl border-2 bg-sunk py-1.5 pl-1.5 pr-3 text-sm font-semibold transition disabled:opacity-60",
              mine?.id === sv.id ? "border-sky-400" : "border-transparent hover:border-sky-400/40",
            )}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-panel [&_span]:text-base">
              <ServerIcon server={sv} />
            </span>
            <span className="truncate">{sv.name}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-2.5 md:grid-cols-2">
        {FROST_SERVER_GOALS.map((g) => {
          const reached = have >= g.need;
          return (
            <div key={g.id} className="space-y-3 rounded-2xl bg-sunk p-4">
              <div className="flex h-24 items-center justify-center gap-3 overflow-hidden rounded-xl bg-[#27406b]">
                {g.id === "banner" ? (
                  <img
                    src="/frostfall/banner.png"
                    alt=""
                    className="h-full w-full object-cover object-bottom"
                  />
                ) : (
                  ["fox", "penguin", "snowman", "mitten"].map((e) => (
                    <img key={e} src={`/frostfall/${e}.png`} alt="" className="h-12 w-12" />
                  ))
                )}
              </div>
              <div>
                <b>{g.title}</b>
                <div className="text-sm text-muted-foreground">{g.blurb}</div>
              </div>
              <div className="flex items-center gap-2">
                <Progress
                  value={Math.min(100, (have / g.need) * 100)}
                  className="h-2"
                  aria-label={g.title}
                />
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold">
                  {Math.min(have, g.need)}/{g.need} <SnowflakeIcon />
                </span>
              </div>
              {live && reached && mine?.can_manage && (
                <Button size="sm" disabled={busy} onClick={() => claim(g.id)}>
                  {g.id === "emojis" ? "Add the emojis" : "Use this banner"}
                </Button>
              )}
              {live && reached && !mine?.can_manage && (
                <p className="text-sm text-muted-foreground">
                  Unlocked! The server's owner can switch it on from this page.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function FrostyLook({ uid }: { uid: string }) {
  const snow = useSnowOn();
  return (
    <Section title="Frosty look" sub="Dress Horizon up for the festival. Only you see this.">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="panel"
          onClick={async () => {
            await chooseTheme(uid, { id: "frost" });
            toast.success("Frost theme is on. Change it any time in Settings, under Theme.");
          }}
        >
          Use the Frost theme
        </Button>
        <Button variant="panel" aria-pressed={snow} onClick={() => setSnowOn(!snow)}>
          <Snowflake /> {snow ? "Turn the snow off" : "Turn the snow on"}
        </Button>
      </div>
    </Section>
  );
}
