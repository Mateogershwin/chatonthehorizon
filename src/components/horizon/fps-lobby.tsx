/** Parts of Duskfire's lobby: weapon pictures, maps, wraps and tasks. */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Crosshair, Gift, ListChecks, Lock, Shuffle } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { Changes } from "@/components/horizon/fps-changes";
import { MAPS, MAP_IDS, type MapId } from "@/lib/horizon/fps/maps";
import {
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
  itemOf,
  dress,
  fits,
  lookOf,
  ownedSkins,
  putOn,
  skinOf,
  wrapOf,
  type LookId,
  type Skins,
  type Worn,
} from "@/lib/horizon/fps/skins";
import { isChristmas, presentText, presentWith } from "@/lib/horizon/fps/christmas";
import { EARNED, needText } from "@/lib/horizon/fps/progress";
import { RARITY } from "@/lib/horizon/fps/catalog";
import { passWith } from "@/lib/horizon/fps/passes";
import type { Studio, Subject } from "@/lib/horizon/fps/thumbs";
import {
  EQUIP_IDS,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  carries,
  carry,
  gearName,
  isEquip,
  type GearId,
  type Loadout,
  type WeaponId,
} from "@/lib/horizon/fps/weapons";
import depot from "@/assets/duskfire/depot.webp";
import rooftops from "@/assets/duskfire/rooftops.webp";
import frostline from "@/assets/duskfire/frostline.webp";
import ruins from "@/assets/duskfire/ruins.webp";

const MAP_ART: Record<MapId, string> = { depot, rooftops, frostline, ruins };
export const ALL_WEAPONS: WeaponId[] = [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS];
/** Everything that can wear a skin. */
export const ALL_GEAR: GearId[] = [...ALL_WEAPONS, ...EQUIP_IDS];

/** Where a locked skin comes from. */
const howToGet = (l: LookId) => {
  const pass = passWith(l);
  if (pass) return `Comes with the ${pass.name}`;
  const gift = presentText(l);
  if (gift) return gift;
  const by = EARNED.find((e) => e.look === l);
  return by ? needText(by) : "Find it in the shop or in a box";
};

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
  look?: Worn;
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
  const christmas = isChristmas();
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

/** Swaps the skin or the wrap. "Standard" takes that one off and leaves the other. */
export const change = (now: Worn, kind: "skin" | "wrap", look: LookId): Worn =>
  kind === "skin" ? dress(look, wrapOf(now)) : dress(skinOf(now), look);
export const layerName = (kind: "skin" | "wrap", look: LookId) =>
  kind === "wrap" && look === STANDARD ? "No wrap" : LOOKS[look].name;

/** Every weapon, with the skins made for it and the wraps it can wear. */
export function LookPicker({
  loadout,
  skins,
  owned,
  studio,
  start = loadout.primary,
  onChange,
  onLoadout,
}: {
  loadout: Loadout;
  skins: Skins;
  owned: readonly string[];
  studio: Studio | null;
  /** What to show first. */
  start?: GearId;
  onChange: (s: Skins) => void;
  onLoadout: (l: Loadout) => void;
}) {
  const [id, setId] = useState<GearId>(start);
  const has = (l: LookId) => l === STANDARD || owned.includes(itemOf(l));
  const wearing = ownedSkins(skins, owned, ALL_GEAR);
  const christmas = isChristmas();
  const now = lookOf(wearing, id);
  const wrap = wrapOf(now);
  const layers = [
    {
      kind: "skin" as const,
      name: "Skin",
      on: skinOf(now),
      looks: [
        STANDARD,
        // the owner's come first, and nobody else is teased with them
        ...LOOK_IDS.filter(
          (l) => LOOKS[l].kind === "skin" && fits(l, id) && LOOKS[l].owner && has(l),
        ),
        ...LOOK_IDS.filter(
          (l) =>
            l !== STANDARD &&
            LOOKS[l].kind === "skin" &&
            fits(l, id) &&
            !LOOKS[l].owner &&
            !LOOKS[l].loan &&
            // after Christmas only the people who have them still see these
            (christmas || !presentWith(l) || has(l)),
        ),
      ],
    },
    {
      kind: "wrap" as const,
      name: "Wrapping paper",
      on: wrap,
      looks: LOOK_IDS.filter(
        (l) => LOOKS[l].kind === "wrap" && (has(l) || (christmas && CHRISTMAS_LOOKS.includes(l))),
      ),
    },
  ];
  return (
    <section>
      <h2 className="font-display text-lg font-extrabold">Skins and wraps</h2>
      <p className="mb-2 mt-1 text-xs text-white/70">
        Pick any weapon, then a skin, a wrap or both together. Equipment has skins too. Choosing one
        also puts it in your loadout.
      </p>
      {(
        [
          ["Weapons", ALL_WEAPONS],
          ["Equipment", EQUIP_IDS],
        ] as [string, GearId[]][]
      ).map(([name, gear]) => (
        <div key={name} className="mb-2">
          <h3 className="mb-1.5 text-sm font-bold text-white/80">{name}</h3>
          <div
            role="group"
            aria-label={name}
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-8 md:overflow-visible md:px-0 lg:grid-cols-11"
          >
            {gear.map((w) => (
              <button
                key={w}
                onClick={() => setId(w)}
                aria-pressed={w === id}
                className={cn(
                  "relative w-24 shrink-0 rounded-xl border-2 px-1.5 py-2 text-center transition md:w-auto",
                  picked(w === id),
                )}
              >
                <Picture studio={studio} id={w} look={lookOf(wearing, w)} className="h-10" />
                <span className="mt-1 block truncate text-[11px] font-bold">{gearName(w)}</span>
                {carries(loadout, w) && (
                  <Check
                    className="absolute right-1 top-1 h-3.5 w-3.5 text-emerald-300"
                    aria-label="In your loadout"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="mb-2 mt-3 flex min-h-9 flex-wrap items-center gap-2">
        <h3 className="font-display font-extrabold">{gearName(id)}</h3>
        {carries(loadout, id) && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
            <Check className="h-3.5 w-3.5" /> In your loadout
          </span>
        )}
        {wrap !== STANDARD && (
          <button
            onClick={() =>
              onChange({
                ...skins,
                ...Object.fromEntries(ALL_WEAPONS.map((w) => [w, putOn(lookOf(wearing, w), wrap)])),
              })
            }
            className="ml-auto rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20"
          >
            Wrap every weapon in {LOOKS[wrap].name}
          </button>
        )}
      </div>
      {layers
        .filter(({ kind }) => kind === "skin" || !isEquip(id))
        .map(({ kind, name, on, looks }) => (
          <div key={kind} role="group" aria-label={name} className="mb-5">
            <h4 className="mb-2 text-sm font-bold text-white/80">{name}</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
              {looks.map((l) => (
                <button
                  key={l}
                  disabled={!has(l)}
                  aria-pressed={on === l}
                  onClick={() => {
                    onChange({ ...skins, [id]: change(now, kind, l) });
                    if (!carries(loadout, id)) onLoadout(carry(loadout, id));
                  }}
                  className={cn(
                    "relative flex flex-col rounded-2xl border-2 p-3 text-left transition disabled:cursor-default",
                    has(l) ? picked(on === l) : "border-white/10 bg-white/5",
                  )}
                >
                  <Picture
                    studio={studio}
                    id={id}
                    look={kind === "wrap" ? change(now, kind, l) : l}
                    className={cn("h-16 md:h-20", !has(l) && "opacity-60")}
                  />
                  <span className="mt-2 block font-display font-extrabold leading-tight">
                    {layerName(kind, l)}
                  </span>
                  {LOOKS[l].owner && (
                    <span className="text-xs font-bold text-amber-300">Owner weapon</span>
                  )}
                  {passWith(l) && (
                    <span className="text-xs font-bold text-amber-300">
                      {passWith(l)!.name} skin
                    </span>
                  )}
                  {LOOKS[l].rarity && (
                    <span
                      className="text-xs font-bold"
                      style={{ color: RARITY[LOOKS[l].rarity].color }}
                    >
                      {RARITY[LOOKS[l].rarity].name} {LOOKS[l].kind}
                    </span>
                  )}
                  <span className="mt-1 block text-xs leading-snug text-white/70">
                    {!has(l)
                      ? LOOKS[l].kind === "skin"
                        ? `${howToGet(l)}.`
                        : "Unlock it with a Christmas task."
                      : kind === "wrap" && l === STANDARD
                        ? "Nothing over it."
                        : LOOKS[l].blurb}
                  </span>
                  <Changes look={l} />
                  {!has(l) && (
                    <Lock
                      className="absolute right-3 top-3 h-4 w-4 text-white/70"
                      aria-label="Locked"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
    </section>
  );
}
