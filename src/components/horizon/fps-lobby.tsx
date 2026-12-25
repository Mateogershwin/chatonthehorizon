/** Parts of Duskfire's lobby: weapon pictures, maps, wraps and tasks. */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Crosshair, Gift, ListChecks, Lock, Shuffle } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { MAPS, MAP_IDS, type MapId } from "@/lib/horizon/fps/maps";
import {
  CHRISTMAS_ENDS,
  KO_DAY_CAP,
  KO_GLOMES,
  TASK_GLOMES,
  duskfireState,
  isMissingDuskfire,
  taskText,
  type Task,
} from "@/lib/horizon/fps/rewards";
import {
  CHRISTMAS_LOOKS,
  LOOKS,
  LOOK_IDS,
  STANDARD,
  fits,
  itemOf,
  lookOf,
  type LookId,
  type Skins,
} from "@/lib/horizon/fps/skins";
import { RARITY } from "@/lib/horizon/fps/catalog";
import type { Studio, Subject } from "@/lib/horizon/fps/thumbs";
import {
  GUNS,
  MELEES,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  isMelee,
  type Loadout,
  type WeaponId,
} from "@/lib/horizon/fps/weapons";
import depot from "@/assets/duskfire/depot.webp";
import rooftops from "@/assets/duskfire/rooftops.webp";
import frostline from "@/assets/duskfire/frostline.webp";
import ruins from "@/assets/duskfire/ruins.webp";

const MAP_ART: Record<MapId, string> = { depot, rooftops, frostline, ruins };
export const ALL_WEAPONS: WeaponId[] = [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS];
const nameOfWeapon = (id: WeaponId) => (isMelee(id) ? MELEES[id].name : GUNS[id].name);

export const duskfireKey = (uid: string | null | undefined) => ["duskfire", uid];

/** What this person owns and how far their tasks are. */
export function useDuskfire(uid: string | null | undefined) {
  const q = useQuery({
    queryKey: duskfireKey(uid),
    queryFn: duskfireState,
    enabled: !!uid,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  return { state: q.data, missing: isMissingDuskfire(q.error), failed: q.isError };
}

/** A weapon or gadget, photographed from the real model. */
export function Picture({
  studio,
  id,
  look = STANDARD,
  className,
}: {
  studio: Studio | null;
  id: Subject;
  look?: LookId;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => studio?.later(id, look, setSrc), [studio, id, look]);
  return (
    <span className={cn("flex items-center justify-center", className)}>
      {src ? (
        <img src={src} alt="" draggable={false} className="max-h-full max-w-full" />
      ) : (
        <Crosshair className="h-6 w-6 text-white/20" />
      )}
    </span>
  );
}

export const picked = (on: boolean) =>
  on ? "border-orange-400 bg-orange-500/15" : "border-white/10 bg-white/5 hover:border-white/30";

export function MapPicker({
  value,
  onChange,
}: {
  value: MapId | "random";
  onChange: (m: MapId | "random") => void;
}) {
  return (
    <section>
      <h2 className="mb-2 font-display text-lg font-extrabold">Map</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {MAP_IDS.map((id) => (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-pressed={value === id}
            className={cn(
              "flex flex-col overflow-hidden rounded-2xl border-2 text-left transition",
              picked(value === id),
            )}
          >
            <img
              src={MAP_ART[id]}
              alt=""
              draggable={false}
              className="aspect-video w-full object-cover"
            />
            <span className="block p-3">
              <span className="font-display font-extrabold leading-tight">{MAPS[id].name}</span>
              <span className="mt-1 block text-xs leading-snug text-white/70">
                {MAPS[id].blurb}
              </span>
            </span>
          </button>
        ))}
        <button
          onClick={() => onChange("random")}
          aria-pressed={value === "random"}
          className={cn(
            "col-span-2 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 p-4 text-center transition md:col-span-1",
            picked(value === "random"),
          )}
        >
          <Shuffle className="h-8 w-8 text-orange-300" />
          <span className="font-display font-extrabold">Surprise me</span>
          <span className="text-xs text-white/70">A different map each match.</span>
        </button>
      </div>
    </section>
  );
}

function TaskRow({
  task,
  done,
  children,
}: {
  task: Task;
  done: boolean;
  children: React.ReactNode;
}) {
  const count = Math.min(task.goal, task.count);
  return (
    <li className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-bold", done && "text-white/60")}>{taskText(task)}</p>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className={cn("h-full rounded-full", done ? "bg-emerald-400" : "bg-orange-400")}
              style={{ width: `${(count / task.goal) * 100}%` }}
            />
          </div>
          <span className="text-xs tabular-nums text-white/70">
            {count}/{task.goal}
          </span>
        </div>
      </div>
      {children}
    </li>
  );
}

export function Tasks({ uid, studio }: { uid: string | null | undefined; studio: Studio | null }) {
  const { state, missing, failed } = useDuskfire(uid);
  const christmas = Date.now() < CHRISTMAS_ENDS.getTime();
  const box = "rounded-2xl bg-white/5 p-4";
  if (!uid || missing || failed)
    return (
      <p className={cn(box, "text-sm text-white/80")}>
        {!uid
          ? "Sign in to earn Glomes and unlock Christmas wraps while you play."
          : missing
            ? "Glomes, daily tasks and Christmas wraps are almost ready. You can already play every map and weapon."
            : "Your tasks couldn't load. Check your connection and come back in a moment."}
      </p>
    );
  return (
    <div className={cn("grid gap-3", christmas && "lg:grid-cols-2")}>
      <section className={box}>
        <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-extrabold">
          <ListChecks className="h-5 w-5 text-orange-300" /> Daily tasks
          <span className="ml-auto inline-flex items-center gap-1 text-sm tabular-nums">
            <GlomeIcon className="h-4 w-4" /> {state?.earned_today ?? 0}/{KO_DAY_CAP} from
            eliminations today
          </span>
        </h2>
        <p className="mb-3 mt-1 text-xs text-white/70">
          Every elimination pays {KO_GLOMES} Glome. New tasks every day at midnight UTC.
        </p>
        <ul className="space-y-3">
          {state?.daily.map((t) => (
            <TaskRow key={t.task} task={t} done={t.done}>
              <span className="inline-flex w-14 items-center justify-end gap-1 text-sm font-bold">
                {t.done ? (
                  <Check className="h-5 w-5 text-emerald-400" aria-label="Done" />
                ) : (
                  <>
                    <GlomeIcon className="h-4 w-4" /> {TASK_GLOMES}
                  </>
                )}
              </span>
            </TaskRow>
          ))}
        </ul>
      </section>
      {christmas && (
        <section className={cn(box, "bg-gradient-to-br from-emerald-600/25 to-rose-600/25")}>
          <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-extrabold">
            <Gift className="h-5 w-5 text-rose-300" /> Christmas tasks
            <span className="ml-auto text-sm font-bold">Until 6 January</span>
          </h2>
          <p className="mb-3 mt-1 text-xs text-white/70">
            Each one unlocks a Christmas wrap for all your weapons. Yours to keep.
          </p>
          <ul className="space-y-3">
            {state?.christmas.map((t) => {
              const look = t.item.slice(5) as LookId;
              return (
                <TaskRow key={t.item} task={t} done={state.owned.includes(t.item)}>
                  <span className="w-24 text-center text-[11px] font-bold leading-tight">
                    <Picture studio={studio} id="rifle" look={look} className="h-9" />
                    {LOOKS[look].name}
                  </span>
                </TaskRow>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Wraps and skins for the weapons you carry. */
export function LookPicker({
  loadout,
  skins,
  owned,
  studio,
  onChange,
}: {
  loadout: Loadout;
  skins: Skins;
  owned: readonly string[];
  studio: Studio | null;
  onChange: (s: Skins) => void;
}) {
  const [slot, setSlot] = useState<"primary" | "secondary" | "melee">("primary");
  const id = loadout[slot];
  const has = (l: LookId) => l === STANDARD || owned.includes(itemOf(l));
  const christmas = Date.now() < CHRISTMAS_ENDS.getTime();
  const shown = LOOK_IDS.filter(
    (l) => fits(l, id) && (has(l) || (christmas && CHRISTMAS_LOOKS.includes(l))),
  );
  const now = has(lookOf(skins, id)) ? lookOf(skins, id) : STANDARD;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="font-display text-lg font-extrabold">Skins and wraps</h2>
        <div className="flex rounded-full bg-white/10 p-1 text-sm" role="group" aria-label="Weapon">
          {(["primary", "secondary", "melee"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSlot(s)}
              aria-pressed={s === slot}
              className={cn(
                "rounded-full px-3 py-1.5 font-bold transition",
                s === slot ? "bg-white text-[#1a1026]" : "text-white/80 hover:text-white",
              )}
            >
              {nameOfWeapon(loadout[s])}
            </button>
          ))}
        </div>
        {LOOKS[now].kind === "wrap" && (
          <button
            onClick={() => onChange(Object.fromEntries(ALL_WEAPONS.map((w) => [w, now])) as Skins)}
            className="ml-auto rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20"
          >
            Use {LOOKS[now].name} on every weapon
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {shown.map((l) => (
          <button
            key={l}
            disabled={!has(l)}
            aria-pressed={now === l}
            onClick={() => onChange({ ...skins, [id]: l })}
            className={cn(
              "relative rounded-2xl border-2 p-3 text-left transition disabled:cursor-default",
              has(l) ? picked(now === l) : "border-white/10 bg-white/5",
            )}
          >
            <Picture
              studio={studio}
              id={id}
              look={l}
              className={cn("h-16 md:h-20", !has(l) && "opacity-60")}
            />
            <span className="mt-2 block font-display font-extrabold leading-tight">
              {LOOKS[l].name}
            </span>
            {LOOKS[l].rarity && (
              <span className="text-xs font-bold" style={{ color: RARITY[LOOKS[l].rarity].color }}>
                {RARITY[LOOKS[l].rarity].name} {LOOKS[l].kind}
              </span>
            )}
            <span className="mt-1 block text-xs leading-snug text-white/70">
              {has(l) ? LOOKS[l].blurb : "Unlock it with a Christmas task."}
            </span>
            {!has(l) && (
              <Lock className="absolute right-3 top-3 h-4 w-4 text-white/70" aria-label="Locked" />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
