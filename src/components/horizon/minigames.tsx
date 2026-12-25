import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Gamepad2,
  Pause,
  Play,
  RotateCw,
  Archive,
  ChevronsDown,
  Building2,
  Globe2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { DuskfireCard } from "@/components/horizon/fps-event";
import { errMsg } from "@/lib/horizon/data";
import { Skyglide } from "@/lib/horizon/minigames/skyglide";
import { PrismDrop } from "@/lib/horizon/minigames/prism";
import { GlomeRunner } from "@/lib/horizon/minigames/runner";
import {
  GLOME_RULES,
  glomesForScore,
  type Dir,
  type GameEngine,
  type GameId,
} from "@/lib/horizon/minigames/types";

// The minigame rpcs come from docs/database/minigames.sql, which isn't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

// Horizon City pulls in three.js, so it only loads when someone opens it.
const CityGame = lazy(() => import("@/components/horizon/city-game"));

export const GAMES: {
  id: GameId;
  name: string;
  blurb: string;
  how: string;
  make: () => GameEngine;
  accent: string;
}[] = [
  {
    id: "skyglide",
    name: "Skyglide",
    blurb: "Glide a little sun through crystal spires over the Horizon sunset.",
    how: "Tap, click or press Space to lift. Sun sparks give you a one-hit shield.",
    make: () => new Skyglide(),
    accent: "from-orange-400/30 to-fuchsia-500/20",
  },
  {
    id: "prism",
    name: "Prism Drop",
    blurb: "Stack falling gems and shatter full rows. Watch for Prism Shards.",
    how: "Arrows move, Up turns, Space slams, C holds. On a phone: swipe or use the buttons.",
    make: () => new PrismDrop(),
    accent: "from-cyan-400/30 to-violet-500/20",
  },
  {
    id: "runner",
    name: "Glome Runner",
    blurb: "Collect Glome motes in the maze and outrun four Shades. Grab power-ups!",
    how: "Arrows or WASD to steer, or swipe. Sunbursts let you catch Shades. Dash, Shield, Freeze and Magnet pop up too.",
    make: () => new GlomeRunner(),
    accent: "from-amber-400/30 to-purple-600/20",
  },
];

interface Stat {
  game: GameId;
  earned_today: number;
  best: number;
}

/** True when minigames.sql hasn't been run yet. */
export function isMissingMinigames(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883" || err.code === "42P01") return true;
  return (
    /minigame/.test(err.message ?? "") && /could not find|does not exist/i.test(err.message ?? "")
  );
}

export function MinigamesPage() {
  const { uid } = useHorizon();
  const [playing, setPlaying] = useState<GameId | null>(null);
  const [city, setCity] = useState<"city" | "world" | null>(null);
  const stats = useQuery({
    queryKey: ["minigame-stats", uid],
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await db.rpc("my_minigame_stats");
      if (error) throw error;
      return (data ?? []) as Stat[];
    },
  });
  const rewardsReady = !isMissingMinigames(stats.error);
  const statFor = (id: GameId) => stats.data?.find((s) => s.game === id);

  if (city) {
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black text-white">
            Loading {city === "world" ? "Horizon World" : "Horizon City"}…
          </div>
        }
      >
        <CityGame key={city} variant={city} onBack={() => setCity(null)} />
      </Suspense>
    );
  }

  if (playing) {
    const game = GAMES.find((g) => g.id === playing)!;
    return (
      <GamePlayer
        key={game.id}
        game={game}
        stat={statFor(game.id)}
        rewardsReady={rewardsReady}
        onBack={() => setPlaying(null)}
      />
    );
  }

  return (
    <section className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
      <div className="rounded-3xl border border-border bg-gradient-dusk p-6">
        <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold md:text-3xl">
          <Gamepad2 className="h-7 w-7 text-sun" /> Horizon minigames
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Play for Glomes! Each run pays up to {GLOME_RULES.skyglide.runCap} Glomes, and each game
          pays up to {GLOME_RULES.skyglide.dayCap} Glomes a day.
        </p>
      </div>
      {!rewardsReady && (
        <p className="rounded-2xl bg-sunk p-4 text-center text-sm text-muted-foreground">
          You can play now. Glome rewards are almost ready: they switch on once minigames.sql has
          been run.
        </p>
      )}
      <DuskfireCard />
      <button
        onClick={() => setCity("world")}
        className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-gradient-to-br from-emerald-400/25 via-sky-500/20 to-amber-400/30 p-5 text-left transition hover:scale-[1.01] hover:border-sun/60 md:flex-row md:items-center"
      >
        <Globe2 className="h-12 w-12 shrink-0 text-sun" />
        <span className="flex-1">
          <span className="flex items-center gap-2 font-display text-xl font-extrabold">
            Horizon World{" "}
            <span className="rounded-full bg-sun/25 px-2 py-0.5 text-xs">NEW · HUGE 3D</span>
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            A massive ready-made city. Do jobs for cash, fly planes from the airport, carry luggage,
            ride every skyscraper lift, shop at the shopping centres and swap cash for Glomes at the
            Exchange.
          </span>
        </span>
        <span className="inline-flex items-center justify-center gap-1 rounded-full bg-gradient-active px-6 py-2 text-sm font-bold">
          <Play className="h-4 w-4" /> Explore
        </span>
      </button>
      <button
        onClick={() => setCity("city")}
        className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-gradient-to-br from-sky-400/25 via-violet-500/20 to-orange-400/30 p-5 text-left transition hover:scale-[1.01] hover:border-sun/60 md:flex-row md:items-center"
      >
        <Building2 className="h-12 w-12 shrink-0 text-sun" />
        <span className="flex-1">
          <span className="flex items-center gap-2 font-display text-xl font-extrabold">
            Horizon City{" "}
            <span className="rounded-full bg-sun/25 px-2 py-0.5 text-xs">NEW · 3D</span>
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            Build your own city with roads, homes, shops, skyscrapers and parks, then walk its
            streets in 3D as day turns to a Horizon sunset. Your city saves on this device.
          </span>
        </span>
        <span className="inline-flex items-center justify-center gap-1 rounded-full bg-gradient-active px-6 py-2 text-sm font-bold">
          <Play className="h-4 w-4" /> Build
        </span>
      </button>
      <div className="grid gap-3 md:grid-cols-3">
        {GAMES.map((g) => {
          const s = statFor(g.id);
          const cap = GLOME_RULES[g.id].dayCap;
          return (
            <button
              key={g.id}
              onClick={() => setPlaying(g.id)}
              className={cn(
                "flex flex-col rounded-3xl border border-border bg-gradient-to-br p-5 text-left transition hover:scale-[1.02] hover:border-sun/60",
                g.accent,
              )}
            >
              <span className="font-display text-xl font-extrabold">{g.name}</span>
              <span className="mt-1 flex-1 text-sm text-muted-foreground">{g.blurb}</span>
              <span className="mt-3 flex items-center justify-between text-xs font-bold">
                <span>Best: {s?.best ?? 0}</span>
                {rewardsReady && (
                  <span className="flex items-center gap-1">
                    <GlomeIcon /> {s?.earned_today ?? 0}/{cap} today
                  </span>
                )}
              </span>
              <span className="mt-3 inline-flex items-center justify-center gap-1 rounded-full bg-gradient-active py-2 text-sm font-bold">
                <Play className="h-4 w-4" /> Play
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

type Phase = "ready" | "starting" | "playing" | "over";

function GamePlayer({
  game,
  stat,
  rewardsReady,
  onBack,
}: {
  game: (typeof GAMES)[number];
  stat?: Stat | undefined;
  rewardsReady: boolean;
  onBack: () => void;
}) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine>(game.make());
  const runRef = useRef<string | null>(null);
  const pausedRef = useRef(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    glomes: number | null;
    note?: string | undefined;
  }>();
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const finish = useCallback(
    async (score: number) => {
      phaseRef.current = "over"; // stop the loop from finishing twice before React re-renders
      setPhase("over");
      const run = runRef.current;
      runRef.current = null;
      if (!run) {
        setResult({ score, glomes: null });
        return;
      }
      const { data, error } = await db.rpc("minigame_finish", { _run: run, _score: score });
      if (error) {
        setResult({ score, glomes: null, note: errMsg(error) });
        return;
      }
      const res = data as { glomes: number; earned_today: number; day_cap: number };
      let note: string | undefined;
      if (res.glomes < glomesForScore(game.id, score)) {
        note =
          res.earned_today >= res.day_cap
            ? `You've hit today's ${res.day_cap} Glome limit for ${game.name}. Come back tomorrow!`
            : undefined;
      }
      setResult({ score, glomes: res.glomes, note });
      if (res.glomes > 0) toast.success(`+${res.glomes} Glomes from ${game.name}!`);
      qc.invalidateQueries({ queryKey: ["wallet", uid] });
      qc.invalidateQueries({ queryKey: ["minigame-stats", uid] });
      qc.invalidateQueries({ queryKey: ["glome-leaderboard"] });
    },
    [game.id, game.name, qc, uid],
  );

  // draw + game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const eng = engineRef.current;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== eng.width * dpr) {
        canvas.width = eng.width * dpr;
        canvas.height = eng.height * dpr;
      }
      if (phaseRef.current === "playing" && !pausedRef.current) {
        eng.update(dt);
        if (eng.over) void finish(eng.score);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      eng.draw(ctx);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [finish]);

  const start = useCallback(async () => {
    engineRef.current = game.make();
    setResult(undefined);
    setPhase("starting");
    runRef.current = null;
    if (rewardsReady) {
      const { data, error } = await db.rpc("minigame_start", { _game: game.id });
      if (error && !isMissingMinigames(error)) toast.error(errMsg(error));
      else if (data) runRef.current = data as string;
    }
    pausedRef.current = false;
    setPaused(false);
    setPhase("playing");
  }, [game, rewardsReady]);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (phaseRef.current !== "playing") {
        if ((e.code === "Space" || e.code === "Enter") && phaseRef.current !== "starting") {
          e.preventDefault();
          void start();
        }
        return;
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        togglePause();
        return;
      }
      if (pausedRef.current) return;
      if (engineRef.current.keyDown(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => engineRef.current.keyUp?.(e.code);
    const hide = () => {
      if (document.hidden && phaseRef.current === "playing" && !pausedRef.current) togglePause();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [start, togglePause]);

  // touch and mouse
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const toGame = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const eng = engineRef.current;
    return {
      x: ((e.clientX - rect.left) / rect.width) * eng.width,
      y: ((e.clientY - rect.top) / rect.height) * eng.height,
    };
  };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== "playing" || pausedRef.current) return;
    touchStart.current = { x: e.clientX, y: e.clientY };
    if (game.id === "skyglide") {
      const p = toGame(e);
      engineRef.current.tap?.(p.x, p.y);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = touchStart.current;
    touchStart.current = null;
    if (!s || game.id === "skyglide" || phaseRef.current !== "playing") return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) {
      const p = toGame(e);
      engineRef.current.tap?.(p.x, p.y);
      return;
    }
    const dir: Dir =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    engineRef.current.swipe?.(dir);
  };

  const act = (name: string) => () => {
    if (phaseRef.current === "playing" && !pausedRef.current) engineRef.current.action?.(name);
  };
  const eng = engineRef.current;

  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center gap-3 p-3 md:p-6">
      <div className="flex w-full items-center gap-2">
        <button
          onClick={onBack}
          className="rounded-full px-3 py-1 text-sm font-bold text-muted-foreground hover:text-foreground"
        >
          ← All games
        </button>
        <span className="font-display text-lg font-extrabold">{game.name}</span>
        <span className="ml-auto text-xs text-muted-foreground">Best: {stat?.best ?? 0}</span>
        {phase === "playing" && (
          <button
            onClick={togglePause}
            aria-label={paused ? "Resume" : "Pause"}
            className="rounded-full bg-sunk p-2 hover:bg-panel"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        )}
      </div>

      <div
        className="relative w-full overflow-hidden rounded-2xl border border-border shadow-lg"
        style={{
          maxWidth: Math.round(eng.width * 1.35),
          aspectRatio: `${eng.width} / ${eng.height}`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          aria-label={`${game.name} game`}
        />
        {phase !== "playing" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 p-6 text-center">
            {phase === "over" && result ? (
              <>
                <p className="font-display text-3xl font-extrabold">Score {result.score}</p>
                {result.glomes !== null ? (
                  <p className="flex items-center gap-1 text-lg font-bold text-sun">
                    <GlomeIcon /> +{result.glomes} Glomes
                  </p>
                ) : (
                  !result.note && (
                    <p className="text-sm text-muted-foreground">
                      {rewardsReady ? "Saving…" : "Glome rewards switch on soon."}
                    </p>
                  )
                )}
                {result.note && (
                  <p className="max-w-xs text-sm text-muted-foreground">{result.note}</p>
                )}
              </>
            ) : (
              <>
                <p className="font-display text-2xl font-extrabold">{game.name}</p>
                <p className="max-w-xs text-sm text-white/80">{game.how}</p>
                {rewardsReady && (
                  <p className="text-xs text-white/70">
                    {GLOME_RULES[game.id].perGlome === 2
                      ? "1 Glome for every 2 spires."
                      : `1 Glome for every ${GLOME_RULES[game.id].perGlome} points.`}{" "}
                    Today: {stat?.earned_today ?? 0}/{GLOME_RULES[game.id].dayCap}
                  </p>
                )}
              </>
            )}
            <button
              onClick={() => void start()}
              disabled={phase === "starting"}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-active px-6 py-2 font-bold disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {phase === "starting" ? "Starting…" : phase === "over" ? "Play again" : "Play"}
            </button>
          </div>
        )}
        {phase === "playing" && paused && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <button
              onClick={togglePause}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-active px-6 py-2 font-bold"
            >
              <Play className="h-4 w-4" /> Resume
            </button>
          </div>
        )}
      </div>

      {game.id === "prism" && (
        <div className="flex gap-2 md:hidden">
          <PadButton label="Left" onPress={act("left")} icon={<ArrowLeft />} />
          <PadButton label="Turn" onPress={act("turn")} icon={<RotateCw />} />
          <PadButton label="Right" onPress={act("right")} icon={<ArrowRight />} />
          <PadButton label="Slam" onPress={act("down")} icon={<ChevronsDown />} />
          <PadButton label="Hold" onPress={act("hold")} icon={<Archive />} />
        </div>
      )}
      {game.id === "runner" && (
        <div className="grid grid-cols-3 gap-2 md:hidden">
          <span />
          <PadButton label="Up" onPress={act("up")} icon={<ArrowUp />} />
          <span />
          <PadButton label="Left" onPress={act("left")} icon={<ArrowLeft />} />
          <PadButton label="Down" onPress={act("down")} icon={<ArrowDown />} />
          <PadButton label="Right" onPress={act("right")} icon={<ArrowRight />} />
        </div>
      )}
      <p className="hidden text-center text-xs text-muted-foreground md:block">
        {game.how} Press P to pause.
      </p>
    </section>
  );
}

function PadButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className="flex h-12 w-12 touch-none select-none items-center justify-center rounded-2xl bg-sunk active:bg-panel [&_svg]:h-5 [&_svg]:w-5"
    >
      {icon}
    </button>
  );
}
