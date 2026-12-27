/** The lobby you walk around in, with the buttons on top of it. */
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Backpack,
  Bot,
  ChevronsUp,
  Crown,
  Gift,
  Play,
  ShoppingBag,
  Smile,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Picture } from "@/components/horizon/fps-lobby";
import { LevelChip, RankBadge, StreakChip } from "@/components/horizon/fps-ranks";
import { EMOTES, emotePages, type EmoteId } from "@/lib/horizon/fps/emotes";
import { FESTIVE, QUEUE_TIME, SPOTS, type PageId, type QueueId } from "@/lib/horizon/fps/hub";
import { HubGame } from "@/lib/horizon/fps/hub-game";
import type { Card } from "@/lib/horizon/fps/hub-net";
import type { Champion, Progress } from "@/lib/horizon/fps/progress";
import type { Studio } from "@/lib/horizon/fps/thumbs";
import { useHub } from "@/lib/horizon/fps/use-hub";
import { MODES } from "@/lib/horizon/fps/sim";
import type { Quality } from "@/lib/horizon/fps/view";

const queueName = (id: QueueId) => (id === "ranked" ? "Ranked" : MODES[id].name);
const PAGES: { id: PageId; name: string; short?: string; Icon: typeof Play }[] = [
  { id: "play", name: "Play", Icon: Play },
  { id: "weapons", name: "Weapons", Icon: Swords },
  { id: "shop", name: "Shop", Icon: ShoppingBag },
  { id: "backpack", name: "Backpack", Icon: Backpack },
  { id: "avatar", name: "Avatar", Icon: Bot },
  { id: "passes", name: "Game Pass", short: "Pass", Icon: Crown },
  { id: "leaders", name: "Leaderboard", short: "Ranks", Icon: Trophy },
  ...(FESTIVE ? [{ id: "presents" as const, name: "Presents", short: "Gifts", Icon: Gift }] : []),
];
const colorOf = (id: QueueId) =>
  `#${SPOTS.find((s) => "queue" in s.does && s.does.queue === id)!
    .color.toString(16)
    .padStart(6, "0")}`;

export function HubScreen({
  uid,
  card,
  best,
  progress,
  emotes,
  studio,
  settings,
  paused,
  onBack,
  onQueue,
  onOpen,
  onBroken,
}: {
  uid: string | null | undefined;
  card: Card;
  /** Who is on the podium. */
  best: Champion[];
  progress: Progress | null | undefined;
  emotes: EmoteId[];
  studio: Studio | null;
  settings: { sensitivity: number; volume: number; quality: Quality | "auto" };
  paused: boolean;
  onBack: () => void;
  onQueue: (id: QueueId) => void;
  onOpen: (page: PageId) => void;
  onBroken: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const game = useRef<HubGame | null>(null);
  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<{ id: QueueId; left: number } | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [hint, setHint] = useState(true);
  const [touch] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches,
  );
  const { sensitivity, volume, quality } = settings;
  const now = { card, sensitivity, volume, quality, paused, onQueue, onOpen, onBroken };
  const live = useRef(now);
  live.current = now;

  useEffect(() => {
    // let the screen appear before the heavy work
    const t = setTimeout(() => {
      if (!canvas.current || !root.current || !tags.current) return;
      const l = live.current;
      try {
        game.current = new HubGame(
          canvas.current,
          root.current,
          tags.current,
          l.card,
          { sensitivity: l.sensitivity, volume: l.volume, quality: l.quality, touch },
          {
            queue: (id, left) => setQueue(id ? { id, left: Math.ceil(left * 10) / 10 } : null),
            go: (id) => live.current.onQueue(id),
            open: (page) => live.current.onOpen(page),
          },
        );
        game.current.pause(l.paused);
        setReady(true);
      } catch {
        l.onBroken();
      }
    }, 30);
    return () => {
      clearTimeout(t);
      setReady(false);
      game.current?.dispose();
      game.current = null;
    };
  }, [touch]);
  const here = useHub(uid, game, ready, card);

  useEffect(() => game.current?.wear(card), [card]);
  useEffect(() => {
    if (ready) game.current?.champions(best);
  }, [ready, best]);
  useEffect(
    () => game.current?.tune({ sensitivity, volume, quality }),
    [sensitivity, volume, quality],
  );
  useEffect(() => {
    game.current?.pause(paused);
    if (paused) setMenu(null);
  }, [paused]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setHint(false), 14000);
    return () => clearTimeout(t);
  }, [ready]);
  useEffect(() => {
    if (paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      // through the pages, then away
      const pages = emotePages(emotes);
      if (e.code === "KeyT") setMenu((m) => (m === null ? 0 : m + 1 < pages.length ? m + 1 : null));
      if (menu === null) return;
      if (e.code === "Escape") setMenu(null);
      const n = /^Digit(\d)$/.exec(e.code)?.[1];
      const id = n && pages[menu]?.ids[(Number(n) + 9) % 10];
      if (!id) return;
      // the numbers pick an emote here, not a weapon
      e.stopImmediatePropagation();
      game.current?.emote(id);
      setMenu(null);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [paused, menu, emotes]);

  return (
    <div ref={root} className="absolute inset-0 touch-none" inert={paused}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-grab touch-none" />
      <div
        ref={tags}
        aria-hidden
        className="pointer-events-none absolute inset-0 isolate overflow-hidden"
      />
      {!ready && (
        <p className="absolute inset-0 flex items-center justify-center font-display text-xl font-extrabold">
          Opening the lobby
        </p>
      )}
      {touch && ready && <Stick game={game} />}

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          onClick={onBack}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-[#120b1c]/75 px-4 py-2 text-sm font-bold hover:bg-[#120b1c]"
        >
          <ArrowLeft className="h-4 w-4" /> Community
        </button>
        <div className="flex items-center gap-2 rounded-full bg-[#120b1c]/75 px-3 py-1.5 text-sm font-bold">
          {progress && (
            <>
              <LevelChip xp={progress.xp} />
              <RankBadge rp={progress.rp} className="h-6 w-8" />
              <StreakChip streak={progress.streak} />
            </>
          )}
          {here > 0 && (
            <span className="inline-flex items-center gap-1" title="People in this lobby">
              <Users className="h-4 w-4" />
              {here}
              <span className="sr-only"> in this lobby</span>
            </span>
          )}
        </div>
      </div>

      {queue && (
        <div
          role="status"
          className={cn(
            "pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-full bg-[#120b1c]/85 py-2 pl-2 pr-6",
            touch ? "top-[calc(8rem+env(safe-area-inset-top))]" : "top-[22%]",
          )}
        >
          <span
            className="flex h-14 w-14 items-center justify-center rounded-full p-1.5"
            style={{
              background: `conic-gradient(${colorOf(queue.id)} ${(1 - queue.left / QUEUE_TIME) * 360}deg, #ffffff22 0)`,
            }}
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#120b1c] font-display text-xl font-black tabular-nums">
              {Math.ceil(queue.left)}
            </span>
          </span>
          <span>
            <span className="block whitespace-nowrap font-display text-lg font-extrabold leading-tight">
              {queueName(queue.id)}
            </span>
            <span className="block whitespace-nowrap text-sm text-white/75">
              Step off to cancel
            </span>
          </span>
        </div>
      )}

      {ready && (
        <nav
          aria-label="Duskfire"
          className={cn(
            "pointer-events-none absolute inset-x-0 flex flex-col items-center gap-2 px-3",
            touch
              ? "top-[calc(3.75rem+env(safe-area-inset-top))]"
              : "bottom-[max(1rem,env(safe-area-inset-bottom))]",
          )}
        >
          {hint && !touch && (
            <p className="rounded-full bg-[#120b1c]/75 px-4 py-1.5 text-sm">
              WASD to walk, drag to look around, T for emotes. Stand on a pad to play.
            </p>
          )}
          <div className="pointer-events-auto flex max-w-full gap-1.5 md:gap-2">
            {PAGES.map(({ id, name, short, Icon }) => (
              <button
                key={id}
                onClick={() => onOpen(id)}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-0.5 rounded-2xl px-1.5 py-2 font-display text-[0.65rem] font-extrabold transition md:min-w-28 md:px-4 md:text-sm",
                  id === "play"
                    ? "bg-gradient-to-r from-orange-500 to-rose-500 hover:brightness-110"
                    : "bg-[#120b1c]/80 hover:bg-[#2c1d42]",
                  id === "passes" && "text-amber-300",
                  id === "presents" && "bg-rose-700/85 hover:bg-rose-600",
                )}
              >
                <Icon className="h-5 w-5 md:h-6 md:w-6" />
                <span className={cn(short && "max-md:hidden")}>{name}</span>
                {short && <span className="md:hidden">{short}</span>}
              </button>
            ))}
          </div>
          {hint && touch && !queue && (
            <p className="rounded-2xl bg-[#120b1c]/75 px-4 py-1.5 text-center text-xs">
              Left thumb walks, drag the right side to look. Stand on a pad to play.
            </p>
          )}
        </nav>
      )}

      {ready && (
        <div className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 flex flex-col items-center gap-3">
          <button
            aria-label="Emotes"
            aria-expanded={menu !== null}
            onClick={() => setMenu(menu === null ? 0 : null)}
            className="flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-[#120b1c]/70 hover:bg-[#2c1d42]"
          >
            <Smile className="h-7 w-7" />
          </button>
          {touch && (
            <button
              aria-label="Jump"
              onPointerDown={() => game.current?.hop()}
              className="flex h-20 w-20 touch-none items-center justify-center rounded-full border border-white/25 bg-[#120b1c]/70 active:bg-white/30"
            >
              <ChevronsUp className="h-9 w-9" />
            </button>
          )}
        </div>
      )}
      {menu !== null && (
        <EmoteMenu
          emotes={emotes}
          studio={studio}
          touch
          keys={!touch}
          page={menu}
          onPage={setMenu}
          onPick={(id) => {
            game.current?.emote(id);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

/** Walking with your left thumb. */
function Stick({ game }: { game: React.RefObject<HubGame | null> }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const base = useRef({ x: 0, y: 0 });
  const set = (k: { x: number; y: number } | null) => {
    setKnob(k);
    if (game.current) game.current.stick = k ?? { x: 0, y: 0 };
  };
  const end = () => set(null);
  return (
    <div
      className="absolute bottom-0 left-0 h-[65%] w-[42%] touch-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        base.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.style.setProperty("--sx", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--sy", `${e.clientY - r.top}px`);
        set({ x: 0, y: 0 });
      }}
      onPointerMove={(e) => {
        if (!knob) return;
        const dx = (e.clientX - base.current.x) / 52;
        const dy = (e.clientY - base.current.y) / 52;
        const l = Math.max(1, Math.hypot(dx, dy));
        set({ x: dx / l, y: dy / l });
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className="absolute h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/25 bg-black/25"
        style={
          knob
            ? { left: "var(--sx)", top: "var(--sy)" }
            : { left: "5.5rem", top: "calc(100% - 5.5rem)" }
        }
      >
        <div
          className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/50"
          style={{
            transform: `translate(calc(-50% + ${(knob?.x ?? 0) * 52}px), calc(-50% + ${(knob?.y ?? 0) * 52}px))`,
          }}
        />
      </div>
    </div>
  );
}

/** Every emote you have, a page for each kind. */
export function EmoteMenu({
  emotes,
  studio,
  touch,
  keys = !touch,
  page,
  onPage,
  onPick,
  onClose,
}: {
  emotes: EmoteId[];
  studio: Studio | null;
  /** Pressed or clicked, instead of picked with the number keys only. */
  touch: boolean;
  keys?: boolean;
  page: number;
  onPage: (page: number) => void;
  onPick: (id: EmoteId) => void;
  onClose: () => void;
}) {
  const pages = emotePages(emotes);
  return (
    <div
      className={cn(
        "absolute inset-0 z-10 flex items-center justify-center p-4",
        touch ? "touch-auto bg-black/45" : "pointer-events-none",
      )}
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-[#1a1026]/90 p-3"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
          {pages.map((p, i) => (
            <button
              key={p.name}
              aria-pressed={i === page}
              onPointerDown={() => onPage(i)}
              className={cn(
                "rounded-full px-4 py-1.5",
                i === page ? "bg-white text-[#1a1026]" : "bg-white/10",
              )}
            >
              {p.name}
            </button>
          ))}
          {keys && (
            <span className="ml-auto pr-1 text-xs text-white/75">
              <kbd className="rounded bg-white/20 px-1.5 font-sans">T</kbd> next page
            </span>
          )}
        </div>
        <div className="grid grid-cols-5 gap-2">
          {pages[page]?.ids.map((id, i) => (
            <button
              key={id}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPick(id);
              }}
              className="flex w-full min-w-0 flex-col items-center rounded-2xl bg-white/5 p-2 text-center text-xs font-bold leading-tight"
            >
              <Picture
                studio={studio}
                id={`emote:${id}`}
                className="h-20 w-full overflow-hidden md:h-24 [&_img]:h-full [&_img]:max-w-none"
              />
              <span className="mt-1">
                {keys && i < 10 && (
                  <kbd className="mr-1 rounded bg-white/20 px-1.5 font-sans">{(i + 1) % 10}</kbd>
                )}
                {EMOTES[id].name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
