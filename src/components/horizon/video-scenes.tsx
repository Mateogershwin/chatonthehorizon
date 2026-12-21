import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Ban, Flag, Hash, ShieldCheck, Volume2 } from "lucide-react";
import {
  Avatar,
  GlomeIcon,
  NameplateChip,
  PlusTag,
  ProfileCard,
  SunLogo,
} from "@/components/horizon/cosmetics";
import { checkinAmount, SPIN_PRIZES } from "@/components/horizon/earn-more";
import { THEMES } from "@/lib/themes";
import { makeDemoProfiles, todayUtc } from "@/lib/horizon/spotlight";
import { cn } from "@/lib/utils";
import { PROFILE_SELECT, type HUser } from "@/lib/horizon/data";

/**
 * What a Watch & earn video shows while one caption is on screen.
 * Each video mixes several scenes, so they are not all profile spotlights.
 */
export type VideoScene =
  | "logo"
  | "profile"
  | "chat"
  | "themes"
  | "plus"
  | "plates"
  | "decos"
  | "tags"
  | "checkin"
  | "spin"
  | "games"
  | "shop"
  | "servers"
  | "channels"
  | "bot"
  | "invite"
  | "mean"
  | "reporting"
  | "review"
  | "ban";

const DECOS = [
  "prime",
  "phoenix",
  "crystal",
  "disco",
  "unicorn",
  "blackhole",
  "sakura",
  "neon",
  "galaxy",
  "aurora",
  "koi",
  "synth",
];
const PLATES = ["founder", "rainbow", "aurora", "gilded", "cyber"];
const SERVERS = [
  { e: "☀️", n: "Horizon HQ" },
  { e: "🎨", n: "Pixel Artists" },
  { e: "🎮", n: "Game Night" },
  { e: "🎧", n: "Lo-fi Lounge" },
  { e: "🐉", n: "Dragon Den" },
  { e: "📚", n: "Study Club" },
];
const GAMES = [
  { e: "☀️", n: "Skyglide", c: "from-orange-400/40 to-fuchsia-500/30" },
  { e: "💎", n: "Prism Drop", c: "from-cyan-400/40 to-violet-500/30" },
  { e: "🪙", n: "Glome Runner", c: "from-amber-400/40 to-purple-600/30" },
];

/** The safety story: a made-up rule breaker, a made-up reporter, and the real owner, Cookieknight. */
const demoUser = (over: Partial<HUser>): HUser =>
  ({
    id: `story-${over.username}`,
    status: "",
    bio: "",
    avatar_url: null,
    banner_url: null,
    decoration: null,
    effect: null,
    nameplate: null,
    frame: null,
    presence: "online",
    server_tag_id: null,
    created_at: "2026-01-01T00:00:00Z",
    user_badges: [],
    tag_server: null,
    ...over,
  }) as HUser;
const GRUMBLE = demoUser({ username: "grumble", display_name: "Grumble", decoration: "toxic" });
const MIRA = demoUser({ username: "mira", display_name: "Mira", decoration: "sakura" });
/** Stand-in for Cookieknight, only used if his real profile can't be loaded. */
const COOKIE_FALLBACK = demoUser({
  username: "cookieknight",
  display_name: "Cookieknight",
  decoration: "crown",
  user_badges: [{ badge: "owner", expires_at: null }],
});
/** Username of James (@palisitejvkmes), the trusted moderator the safety video shows next to Cookieknight. */
export const TRUSTED_MOD_USERNAME = "palisitejvkmes";

/** The real Cookieknight (owner) and James (moderator) profiles for the safety video. */
function useSafetyTeam(enabled: boolean) {
  return useQuery({
    queryKey: ["video-safety-team"],
    enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data: row } = await supabase
        .from("user_badges")
        .select("user_id")
        .eq("badge", "owner")
        .limit(1)
        .maybeSingle();
      const owner = row?.user_id
        ? ((
            await supabase
              .from("profiles")
              .select(PROFILE_SELECT)
              .eq("id", row.user_id)
              .maybeSingle()
          ).data as unknown as HUser | null)
        : null;
      const mod = (
        await supabase
          .from("profiles")
          .select(PROFILE_SELECT)
          .ilike("username", TRUSTED_MOD_USERNAME)
          .limit(1)
          .maybeSingle()
      ).data as unknown as HUser | null;
      return { owner, mod };
    },
  });
}

function Line({
  user,
  text,
  delay = 0,
  bad,
}: {
  user: HUser;
  text: React.ReactNode;
  delay?: number;
  bad?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-xl p-1.5 animate-in fade-in slide-in-from-bottom-2 fill-mode-both",
        bad && "bg-red-500/15 ring-1 ring-red-400/40",
      )}
      style={{ animationDelay: `${delay}ms`, animationDuration: "400ms" }}
    >
      <Avatar user={user} size={34} />
      <div>
        <b className="text-sm">{user.display_name}</b>
        <div className="text-sm text-white/85">{text}</div>
      </div>
    </div>
  );
}

function Pop({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("animate-in fade-in zoom-in-95 duration-500", className)}>{children}</div>
  );
}

/** One scene of a Watch & earn video. `seed` keeps the made-up people the same for the whole video. */
export function VideoSceneView({
  scene,
  seed,
  step,
}: {
  scene: VideoScene;
  seed: string;
  step: number;
}) {
  // Made-up people only (like Nova on the landing page), never real members. New faces every day.
  const people = useMemo(() => makeDemoProfiles(`${todayUtc()}:${seed}`, 6), [seed]);
  const person = people[step % people.length]!;
  const team = useSafetyTeam(scene === "reporting" || scene === "review" || scene === "ban");
  const COOKIE = team.data?.owner ?? COOKIE_FALLBACK;
  const JAMES = team.data?.mod ?? null;

  switch (scene) {
    case "logo":
      return (
        <Pop className="grid place-items-center py-8">
          <SunLogo className="h-24 w-24" />
          <div className="mt-2 font-display text-3xl font-extrabold text-sun-glow">Horizon</div>
        </Pop>
      );
    case "profile":
      return (
        <Pop key={person.id} className="pointer-events-none mx-auto max-w-[22rem]">
          <ProfileCard user={person} compact />
        </Pop>
      );
    case "chat":
      return (
        <div className="space-y-3 rounded-2xl bg-black/25 p-3">
          {people.slice(0, 3).map((p, i) => (
            <div
              key={p.id}
              className="flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2 fill-mode-both"
              style={{ animationDelay: `${i * 450}ms`, animationDuration: "400ms" }}
            >
              <Avatar user={p} size={34} />
              <div>
                <b className="text-sm">{p.display_name}</b>
                <div className="text-sm text-white/85">
                  {
                    [
                      "Anyone up for Game Night? 🎮",
                      "Just got a new decoration ✨",
                      "Count me in! 🙌",
                    ][i]
                  }
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    case "themes":
      return (
        <div className="grid grid-cols-3 gap-2">
          {THEMES.slice(0, 6).map((th, i) => (
            <div
              key={th.id}
              className="overflow-hidden rounded-xl ring-1 ring-white/15 animate-in fade-in zoom-in-90 fill-mode-both"
              style={{ background: th.colors.bg, animationDelay: `${i * 150}ms` }}
            >
              <div
                className="h-8"
                style={{
                  background: `linear-gradient(120deg, ${th.colors.accent}, ${th.colors.glow})`,
                }}
              />
              <div className="truncate px-2 py-1.5 text-[11px] font-semibold text-white">
                {th.name}
              </div>
            </div>
          ))}
        </div>
      );
    case "plus":
      return (
        <Pop className="flex flex-col items-center gap-3 py-6">
          <div className="flex items-center gap-2 text-2xl font-bold">
            {person.display_name} <PlusTag />
          </div>
          <Avatar user={person} decoration="prime" size={80} />
        </Pop>
      );
    case "plates":
      return (
        <div className="flex flex-col items-center gap-2 py-2">
          {PLATES.map((p, i) => (
            <div
              key={p}
              className="animate-in fade-in slide-in-from-left-4 fill-mode-both"
              style={{ animationDelay: `${i * 150}ms` }}
            >
              <NameplateChip plate={p}>{people[i % people.length]!.display_name}</NameplateChip>
            </div>
          ))}
        </div>
      );
    case "decos":
    case "shop":
      return (
        <div className="grid grid-cols-4 gap-3 py-2">
          {DECOS.slice(scene === "shop" ? 4 : 0, scene === "shop" ? 12 : 8).map((d, i) => (
            <div
              key={d}
              className="flex flex-col items-center gap-1 animate-in fade-in zoom-in-75 fill-mode-both"
              style={{ animationDelay: `${i * 120}ms` }}
            >
              <Avatar user={people[i % people.length]!} decoration={d} size={48} />
              {scene === "shop" && (
                <span className="flex items-center gap-1 text-xs font-bold">
                  <GlomeIcon className="h-3 w-3" /> {(i + 2) * 150}
                </span>
              )}
            </div>
          ))}
        </div>
      );
    case "tags":
      return (
        <div className="space-y-2 py-2">
          {people.slice(0, 3).map((p, i) => (
            <div
              key={p.id}
              className="flex items-center gap-2 rounded-xl bg-black/25 p-2 animate-in fade-in slide-in-from-right-4 fill-mode-both"
              style={{ animationDelay: `${i * 200}ms` }}
            >
              <Avatar user={p} size={32} />
              <b>{p.display_name}</b>
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-xs font-bold">
                {SERVERS[i]!.e} {["HRZN", "ART", "GG"][i]}
              </span>
            </div>
          ))}
        </div>
      );
    case "checkin":
      return (
        <div className="grid grid-cols-7 gap-1.5 py-4">
          {Array.from({ length: 7 }, (_, i) => (
            <div
              key={i}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-bold animate-in fade-in zoom-in-75 fill-mode-both",
                i < 4 ? "bg-sun/80 text-black" : "bg-white/10",
              )}
              style={{ animationDelay: `${i * 120}ms` }}
            >
              Day {i + 1}
              <GlomeIcon className="h-4 w-4" />
              {checkinAmount(i + 1)}
            </div>
          ))}
        </div>
      );
    case "spin":
      return (
        <Pop className="grid place-items-center py-3">
          <div
            className="relative grid h-36 w-36 place-items-center rounded-full ring-4 ring-white/20 animate-spin [animation-duration:3s]"
            style={{
              background: "conic-gradient(#f59e0b,#ec4899,#8b5cf6,#06b6d4,#22c55e,#f59e0b)",
            }}
          >
            {SPIN_PRIZES.map((p, i) => (
              <span
                key={p}
                className="absolute text-xs font-extrabold text-white drop-shadow"
                style={{
                  transform: `rotate(${(i * 360) / SPIN_PRIZES.length}deg) translateY(-50px)`,
                }}
              >
                {p}
              </span>
            ))}
            <GlomeIcon className="h-8 w-8" />
          </div>
        </Pop>
      );
    case "games":
      return (
        <div className="grid grid-cols-3 gap-2 py-2">
          {GAMES.map((g, i) => (
            <div
              key={g.n}
              className={cn(
                "flex flex-col items-center gap-2 rounded-2xl bg-gradient-to-br p-3 animate-in fade-in slide-in-from-bottom-3 fill-mode-both",
                g.c,
              )}
              style={{ animationDelay: `${i * 200}ms` }}
            >
              <span className="text-4xl">{g.e}</span>
              <b className="text-center text-xs">{g.n}</b>
            </div>
          ))}
        </div>
      );
    case "servers":
      return (
        <div className="grid grid-cols-3 gap-3 py-2">
          {SERVERS.map((s, i) => (
            <div
              key={s.n}
              className="flex flex-col items-center gap-1 animate-in fade-in zoom-in-75 fill-mode-both"
              style={{ animationDelay: `${i * 120}ms` }}
            >
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15 text-3xl">
                {s.e}
              </div>
              <span className="text-center text-xs font-semibold">{s.n}</span>
            </div>
          ))}
        </div>
      );
    case "channels":
      return (
        <div className="space-y-1 rounded-2xl bg-black/25 p-3">
          {[
            [Hash, "general"],
            [Hash, "art-showcase"],
            [Hash, "memes"],
            [Volume2, "Lounge"],
          ].map(([Icon, n], i) => {
            const I = Icon as typeof Hash;
            return (
              <div
                key={n as string}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm animate-in fade-in slide-in-from-left-3 fill-mode-both",
                  i === 0 && "bg-white/15 font-bold",
                )}
                style={{ animationDelay: `${i * 150}ms` }}
              >
                <I className="h-4 w-4 opacity-70" /> {n as string}
              </div>
            );
          })}
        </div>
      );
    case "bot":
      return (
        <div className="space-y-3 rounded-2xl bg-black/25 p-3">
          <div className="flex items-start gap-2 animate-in fade-in">
            <Avatar user={person} size={34} />
            <div>
              <b className="text-sm">{person.display_name}</b>
              <div className="font-mono text-sm text-white/85">!glomes</div>
            </div>
          </div>
          <div className="flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2 fill-mode-both [animation-delay:600ms]">
            <div className="grid h-[34px] w-[34px] place-items-center rounded-full bg-primary text-lg">
              🤖
            </div>
            <div>
              <b className="text-sm">
                GlomeBot <span className="ml-1 rounded bg-primary px-1 text-[10px]">BOT</span>
              </b>
              <div className="flex items-center gap-1 text-sm text-white/85">
                You have <GlomeIcon className="h-3.5 w-3.5" /> 1,250 Glomes!
              </div>
            </div>
          </div>
        </div>
      );
    case "invite":
      return (
        <Pop className="flex flex-col items-center gap-3 py-6">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/15 text-4xl">
            ☀️
          </div>
          <div className="rounded-xl bg-black/30 px-4 py-2 font-mono text-sm">
            horizon-chat-im.vercel.app/hq
          </div>
          <div className="flex -space-x-2">
            {people.map((p) => (
              <Avatar key={p.id} user={p} size={30} decoration={null} />
            ))}
          </div>
        </Pop>
      );
    case "mean":
      return (
        <div className="space-y-2 rounded-2xl bg-black/25 p-3">
          <Line user={MIRA} text="Look at the castle I built! 🏰" />
          <Line
            user={GRUMBLE}
            text="That's so ugly. Nobody likes you, just leave. 😠"
            delay={700}
            bad
          />
        </div>
      );
    case "reporting":
      return (
        <div className="space-y-2 rounded-2xl bg-black/25 p-3">
          <Line user={GRUMBLE} text="That's so ugly. Nobody likes you, just leave. 😠" bad />
          <div className="ml-10 w-44 space-y-1 rounded-xl bg-panel p-1.5 text-sm shadow-lg animate-in fade-in zoom-in-95 fill-mode-both [animation-delay:400ms]">
            <div className="rounded-md px-2 py-1 text-white/60">Reply</div>
            <div className="rounded-md px-2 py-1 text-white/60">Copy text</div>
            <div className="flex items-center gap-2 rounded-md bg-red-500/80 px-2 py-1 font-bold text-white animate-pulse [animation-delay:1200ms]">
              <Flag className="h-4 w-4" /> Report
            </div>
          </div>
          <div className="text-center text-xs font-semibold text-white/70 animate-in fade-in fill-mode-both [animation-delay:1600ms]">
            ✅ Mira reported it to a trusted mod
          </div>
        </div>
      );
    case "review":
      return (
        <div className="space-y-2 rounded-2xl bg-black/25 p-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-sun" /> Reports · 1 new
          </div>
          <div className="rounded-xl bg-white/10 p-2 animate-in fade-in slide-in-from-right-4">
            <div className="text-xs text-white/60">Reported by Mira · Bullying</div>
            <Line user={GRUMBLE} text="That's so ugly. Nobody likes you, just leave. 😠" bad />
          </div>
          <div
            className={cn(
              "pointer-events-none mx-auto grid gap-2",
              JAMES ? "grid-cols-2" : "max-w-[18rem]",
            )}
          >
            {[COOKIE, ...(JAMES ? [JAMES] : [])].map((m, i) => (
              <div
                key={m.id}
                className="animate-in fade-in zoom-in-95 fill-mode-both"
                style={{ animationDelay: `${700 + i * 300}ms` }}
              >
                <ProfileCard user={m} compact />
              </div>
            ))}
          </div>
          <div className="text-center text-sm animate-in fade-in fill-mode-both [animation-delay:1400ms]">
            <b>
              {JAMES ? `${COOKIE.display_name} and ${JAMES.display_name}` : COOKIE.display_name}
            </b>{" "}
            {JAMES ? "are" : "is"} looking at it… 👀
          </div>
        </div>
      );
    case "ban":
      return (
        <div className="space-y-3 rounded-2xl bg-black/25 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/10 p-2">
            <Avatar
              user={GRUMBLE}
              size={40}
              className="animate-out fade-out fill-mode-forwards [animation-delay:1800ms] [animation-duration:600ms]"
            />
            <div className="flex-1">
              <b>Grumble</b>
              <div className="text-xs text-white/60">Broke the rules: bullying</div>
            </div>
            <span className="flex items-center gap-1 rounded-lg bg-red-500 px-3 py-1.5 text-sm font-bold animate-in zoom-in-50 fill-mode-both [animation-delay:600ms]">
              <Ban className="h-4 w-4" /> Ban
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl p-1.5 animate-in fade-in slide-in-from-bottom-2 fill-mode-both [animation-delay:1400ms]">
            <Avatar user={COOKIE} size={34} />
            <div className="text-sm">
              <b>{COOKIE.display_name}</b>
              <div className="text-white/85">
                🔨 Grumble has been banned. Thanks for reporting, Mira!
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl p-1.5 animate-in fade-in slide-in-from-bottom-2 fill-mode-both [animation-delay:2400ms]">
            <Avatar user={MIRA} size={34} />
            <div className="text-sm">
              <b>Mira</b>
              <div className="text-white/85">Thank you! 💜</div>
            </div>
          </div>
        </div>
      );
  }
}
