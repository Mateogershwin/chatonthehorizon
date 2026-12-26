/** Duskfire's levels, ranked badges, win streaks and leaderboard. */
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Flame, Hammer, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { Picture } from "@/components/horizon/fps-lobby";
import { Bans, type Target } from "@/components/horizon/fps-owner";
import {
  EARNED,
  TIERS,
  TIER_POINTS,
  duskfireLeaders,
  duskfireProgress,
  levelOf,
  needDone,
  needText,
  rankOf,
  type BoardBy,
  type Progress,
} from "@/lib/horizon/fps/progress";
import { isMissingDuskfire } from "@/lib/horizon/fps/rewards";
import { PASSES, readPass, type PassId } from "@/lib/horizon/fps/passes";
import { LOOKS, itemOf } from "@/lib/horizon/fps/skins";
import type { Studio } from "@/lib/horizon/fps/thumbs";

export const progressKey = (uid: string | null | undefined) => ["duskfire-progress", uid];
export function useProgress(uid: string | null | undefined) {
  const q = useQuery({
    queryKey: progressKey(uid),
    queryFn: duskfireProgress,
    enabled: !!uid,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  return { progress: q.data, missing: isMissingDuskfire(q.error), failed: q.isError };
}

/** The badge of a rank. It grows wings, then a crown, on the way up. */
export function RankBadge({ rp, className }: { rp: number; className?: string }) {
  const id = useId();
  const { tier, at, division, name } = rankOf(rp);
  const [light, mid, dark] = tier.colors;
  const feathers = Math.max(0, at - 1);
  return (
    <svg viewBox="0 0 120 100" className={className} role="img" aria-label={name}>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={dark} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
      </defs>
      {[1, -1].map((s) => (
        <g key={s} transform={s < 0 ? "translate(120 0) scale(-1 1)" : undefined}>
          {Array.from({ length: feathers }, (_, i) => (
            <path
              key={i}
              transform={`translate(80 ${62 - i * 9}) rotate(${-14 - i * 11})`}
              d="M0 0L30 -5L36 -13L4 -11z"
              fill={`url(#${id}a)`}
              stroke={dark}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          ))}
        </g>
      ))}
      {at >= 5 && (
        <path
          d="M42 20L38 3L50 11L60 0L70 11L82 3L78 20z"
          fill={`url(#${id}a)`}
          stroke={dark}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      <path
        d="M60 12L90 24V56C90 74 76 86 60 94C44 86 30 74 30 56V24z"
        fill={dark}
        stroke={dark}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M60 15L87 26V56C87 72 75 83 60 90.5C45 83 33 72 33 56V26z" fill={`url(#${id}a)`} />
      <path d="M60 23L80 31V56C80 67 71 76 60 82C49 76 40 67 40 56V31z" fill={`url(#${id}b)`} />
      <path d="M60 23L80 31V56C80 67 71 76 60 82z" fill={dark} opacity="0.28" />
      {/* a flame, and a smaller one inside it */}
      <path
        d="M61 32C64 41 74 45 72 57C71 66 66 70 60 70C53 70 48 65 48 57C48 51 52 49 53 43C56 45 57 47 57 50C61 46 62 39 61 32z"
        fill={light}
      />
      <path
        d="M61 50C62 55 66 56 65 61C64.5 65 62.5 67 60 67C57 67 54.5 65 54.5 61.5C54.5 58 57 57.5 58 54.5C59.5 55 60 55.5 60 57C61 55 61.5 53 61 50z"
        fill={mid}
      />
      {Array.from({ length: division }, (_, i) => (
        <path
          key={i}
          transform={`translate(${60 + (i - (division - 1) / 2) * 13} 90)`}
          d="M0 -7L5 0L0 7L-5 0z"
          fill={light}
          stroke={dark}
          strokeWidth="2"
        />
      ))}
    </svg>
  );
}

export function LevelChip({ xp, className }: { xp: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-gradient-to-b from-orange-400 to-rose-500 px-1.5 font-display text-sm font-black tabular-nums text-white",
        className,
      )}
      aria-label={`Level ${levelOf(xp).level}`}
    >
      {levelOf(xp).level}
    </span>
  );
}
export function StreakChip({ streak }: { streak: number }) {
  if (streak < 2) return null;
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/25 px-2 py-0.5 text-xs font-extrabold tabular-nums text-orange-200"
      title={`${streak} wins in a row`}
    >
      <Flame className="h-3.5 w-3.5" /> {streak}
    </span>
  );
}

function Bar({ share, className }: { share: number; className: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-white/10">
      <span
        className={cn("block h-full rounded-full transition-[width] duration-700", className)}
        style={{ width: `${Math.min(1, share) * 100}%` }}
      />
    </span>
  );
}

/** Your level, rank and streak at the top of the lobby. */
export function Standing({ progress }: { progress: Progress }) {
  const level = levelOf(progress.xp);
  const rank = rankOf(progress.rp);
  const box = "flex min-w-0 items-center gap-3 rounded-2xl bg-white/5 p-3";
  return (
    <section aria-label="Your progress" className="grid gap-3 sm:grid-cols-3">
      <div className={box}>
        <LevelChip xp={progress.xp} className="h-12 min-w-12 rounded-xl text-2xl" />
        <div className="min-w-0 flex-1">
          <p className="font-display font-extrabold">Level {level.level}</p>
          <Bar
            share={level.into / level.need}
            className="bg-gradient-to-r from-orange-400 to-rose-500"
          />
          <p className="mt-1 text-xs tabular-nums text-white/70">
            {level.into}/{level.need} XP
          </p>
        </div>
      </div>
      <div className={box}>
        <RankBadge rp={progress.rp} className="h-12 w-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-display font-extrabold">{rank.name}</p>
          <Bar share={rank.into / 100} className="bg-sky-300" />
          <p className="mt-1 text-xs tabular-nums text-white/70">
            {progress.rp} points · {progress.ranked_wins} won, {progress.ranked_losses} lost
          </p>
        </div>
      </div>
      <div className={box}>
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
            progress.streak > 0 ? "bg-orange-500/30 text-orange-300" : "bg-white/10 text-white/50",
          )}
        >
          <Flame className="h-7 w-7" />
        </span>
        <div>
          <p className="font-display font-extrabold">
            {progress.streak === 1 ? "1 win" : `${progress.streak} wins`} in a row
          </p>
          <p className="text-xs text-white/70">Your best is {progress.best_streak}.</p>
        </div>
      </div>
    </section>
  );
}

/** Skins you can only earn, with how far you are. */
export function EarnedTrack({
  progress,
  owned,
  studio,
}: {
  progress: Progress | undefined;
  owned: readonly string[];
  studio: Studio | null;
}) {
  return (
    <section>
      <h2 className="font-display text-lg font-extrabold">Skins you earn by playing</h2>
      <p className="mb-3 mt-1 text-xs text-white/70">
        No shop, no boxes and no gifts. The only way to get these is to play.
      </p>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {EARNED.map((e) => {
          const look = LOOKS[e.look];
          const has = owned.includes(itemOf(e.look));
          return (
            <li
              key={e.look}
              className={cn(
                "relative flex flex-col rounded-2xl border-2 p-3",
                has ? "border-amber-300/70 bg-amber-400/10" : "border-white/10 bg-white/5",
              )}
            >
              <Picture
                studio={studio}
                id={look.weapon!}
                look={e.look}
                className={cn("h-16 md:h-20", !has && "opacity-70")}
              />
              <span className="mt-2 font-display font-extrabold leading-tight">{look.name}</span>
              <span className="mt-0.5 text-xs leading-snug text-white/70">{look.blurb}</span>
              <span className="mb-1.5 mt-auto pt-2 text-xs font-bold text-amber-200">
                {needText(e)}
              </span>
              <Bar
                share={has ? 1 : progress ? needDone(progress, e) : 0}
                className="bg-amber-300"
              />
              {has ? (
                <Check
                  className="absolute right-3 top-3 h-4 w-4 text-emerald-300"
                  aria-label="Yours"
                />
              ) : (
                <Lock
                  className="absolute right-3 top-3 h-4 w-4 text-white/70"
                  aria-label="Locked"
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What the match did for your level, rank and streak. `before` is how things were. */
export function MatchProgress({ now, before }: { now: Progress; before: Progress | null }) {
  const level = levelOf(now.xp);
  const rank = rankOf(now.rp);
  const last = now.last;
  if (!last) return null;
  const levelled = before && level.level > levelOf(before.xp).level;
  const climbed = before && rankOf(now.rp).name !== rankOf(before.rp).name;
  return (
    <div className="grid w-full max-w-xl gap-3 rounded-2xl bg-white/10 p-4 sm:grid-cols-2">
      <div className="flex items-center gap-3">
        <LevelChip xp={now.xp} className="h-12 min-w-12 rounded-xl text-2xl" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{levelled ? "Level up!" : `+${last.xp} XP`}</p>
          <Bar
            share={level.into / level.need}
            className="bg-gradient-to-r from-orange-400 to-rose-500"
          />
          <p className="mt-1 text-xs tabular-nums text-white/70">
            {level.into}/{level.need} XP
          </p>
        </div>
      </div>
      {last.ranked ? (
        <div className="flex items-center gap-3">
          <RankBadge rp={now.rp} className="h-12 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              {climbed && last.won ? `You're ${rank.name} now!` : rank.name}
            </p>
            <Bar share={rank.into / 100} className="bg-sky-300" />
            <p className="mt-1 text-xs tabular-nums text-white/70">
              {last.rp >= 0 ? `+${last.rp}` : last.rp} points
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <Flame
            className={cn("h-9 w-9", now.streak > 0 ? "text-orange-400" : "text-white/40")}
            aria-hidden
          />
          <p className="text-sm">
            <b>
              {now.streak} {now.streak === 1 ? "win" : "wins"} in a row
            </b>
            <br />
            <span className="text-white/70">
              Your best is {now.best_streak}. Only Ranked gives rank points.
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

/** Someone's name, on a plate of silver or gold if they have a pass. */
export function PlayerName({ name, pass }: { name: string; pass: PassId | null }) {
  if (!pass) return <span className="truncate font-bold">{name}</span>;
  return (
    <span className={`df-pass df-pass-${pass} max-w-full`} title={PASSES[pass].name}>
      <span className="truncate">{name}</span>
      <span className="sr-only"> ({PASSES[pass].name})</span>
    </span>
  );
}

const BOARDS: { id: BoardBy; name: string }[] = [
  { id: "rank", name: "Ranked" },
  { id: "level", name: "Level" },
  { id: "streak", name: "Win streak" },
];
const PLACES = ["text-amber-300", "text-slate-200", "text-orange-400"];

export function Leaders({
  uid,
  studio,
}: {
  uid: string | null | undefined;
  studio: Studio | null;
}) {
  const { openProfile, roles } = useHorizon();
  const [by, setBy] = useState<BoardBy>("rank");
  const [smash, setSmash] = useState<Target | null>(null);
  const q = useQuery({
    queryKey: ["duskfire-leaders", by],
    queryFn: () => duskfireLeaders(by),
    enabled: !!uid,
    staleTime: 30_000,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  const note = "rounded-2xl bg-white/5 p-6 text-center text-white/80";
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-2xl font-extrabold">Leaderboard</h2>
        <div className="flex rounded-full bg-white/10 p-1" role="group" aria-label="Order by">
          {BOARDS.map((b) => (
            <button
              key={b.id}
              onClick={() => setBy(b.id)}
              aria-pressed={by === b.id}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-bold transition",
                by === b.id ? "bg-white text-[#1a1026]" : "text-white/80 hover:text-white",
              )}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>
      {!uid ? (
        <p className={note}>Sign in to see the leaderboard.</p>
      ) : isMissingDuskfire(q.error) ? (
        <p className={note}>The leaderboard is almost ready.</p>
      ) : q.isError ? (
        <p className={note}>The leaderboard couldn't load. Check your connection and try again.</p>
      ) : q.isLoading ? (
        <p className={note}>Loading the leaderboard…</p>
      ) : !q.data?.length ? (
        <p className={note}>
          {by === "rank" ? "Nobody has played ranked yet. Be the first!" : "Nobody is here yet."}
        </p>
      ) : (
        <ol className="space-y-1.5">
          {q.data.map((r) => (
            <li key={r.user_id} className="flex items-center gap-2">
              <button
                onClick={() => openProfile(r.user_id)}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white/5 px-3 py-2 text-left transition hover:bg-white/10",
                  r.user_id === uid && "ring-2 ring-orange-400",
                )}
              >
                <span
                  className={cn(
                    "w-8 shrink-0 text-center font-display text-lg font-black tabular-nums",
                    PLACES[r.place - 1] ?? "text-white/60",
                  )}
                >
                  {r.place}
                </span>
                <Avatar user={r} size={36} />
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <PlayerName name={r.display_name || r.username || ""} pass={readPass(r.pass)} />
                  <LevelChip xp={r.xp} className="h-5 min-w-5 rounded-md text-xs" />
                  <StreakChip streak={r.streak} />
                </span>
                {by === "rank" ? (
                  <span className="flex shrink-0 items-center gap-2 text-right text-sm">
                    <span>
                      <b className="block font-display">{rankOf(r.rp).name}</b>
                      <span className="text-xs tabular-nums text-white/70">{r.rp} points</span>
                    </span>
                    <RankBadge rp={r.rp} className="h-9 w-11" />
                  </span>
                ) : (
                  <span className="shrink-0 text-right text-sm">
                    <b className="block font-display tabular-nums">
                      {by === "level"
                        ? `Level ${levelOf(r.xp).level}`
                        : `${r.best_streak} in a row`}
                    </b>
                    <span className="text-xs tabular-nums text-white/70">
                      {by === "level" ? `${r.xp.toLocaleString()} XP` : `${r.wins} wins`}
                    </span>
                  </span>
                )}
              </button>
              {roles.isTrueOwner && r.user_id !== uid && (
                <button
                  onClick={() =>
                    setSmash({ id: r.user_id, name: r.display_name || r.username || "" })
                  }
                  className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-rose-600/80 px-3 py-3 text-sm font-extrabold hover:bg-rose-500"
                >
                  <Hammer className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">Ban</span>
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {roles.isTrueOwner && <Bans studio={studio} target={smash} onDone={() => setSmash(null)} />}
      <h3 className="mb-2 mt-6 font-display text-lg font-extrabold">The ranks</h3>
      <ul className="grid grid-cols-4 gap-2 md:grid-cols-7">
        {TIERS.map((t, i) => (
          <li key={t.id} className="rounded-2xl bg-white/5 p-2 text-center">
            <RankBadge
              rp={i * TIER_POINTS + (i === TIERS.length - 1 ? 0 : 200)}
              className="mx-auto h-14 w-full"
            />
            <span className="mt-1 block text-sm font-bold">{t.name}</span>
            <span className="text-xs tabular-nums text-white/70">{i * TIER_POINTS}+</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-white/70">
        A ranked win gives 25 to 45 points: more eliminations and a longer streak give more. Losing
        takes points away, and leaving early counts as losing. The bots get better as you climb.
      </p>
    </section>
  );
}
