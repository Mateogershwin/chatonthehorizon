/** Picks what you carry into a match: a tab for each slot, with the looks you own underneath. */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Changes } from "@/components/horizon/fps-changes";
import { ALL_GEAR, Picture, change, layerName, picked } from "@/components/horizon/fps-lobby";
import {
  LOOKS,
  LOOK_IDS,
  STANDARD,
  fits,
  isGadget,
  itemOf,
  lookOf,
  ownedSkins,
  skinOf,
  wrapOf,
  type Skins,
} from "@/lib/horizon/fps/skins";
import type { Studio } from "@/lib/horizon/fps/thumbs";
import { gunOf } from "@/lib/horizon/fps/twists";
import {
  EQUIPS,
  EQUIP_IDS,
  GUNS,
  MELEES,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  carry,
  gunBars,
  isMelee,
  type Loadout,
  type WeaponId,
} from "@/lib/horizon/fps/weapons";

type Slot = "primary" | "secondary" | "melee" | "equips";
const SLOTS: { id: Slot; name: string }[] = [
  { id: "primary", name: "Primary" },
  { id: "secondary", name: "Secondary" },
  { id: "melee", name: "Melee" },
  { id: "equips", name: "Equipment" },
];
const CHOICES: Record<Exclude<Slot, "equips">, WeaponId[]> = {
  primary: PRIMARIES,
  secondary: SECONDARIES,
  melee: MELEE_IDS,
};
const infoOf = (id: WeaponId) => (isMelee(id) ? MELEES[id] : GUNS[id]);

export function LoadoutPanel({
  loadout,
  skins,
  owned,
  studio,
  onLoadout,
  onSkins,
}: {
  loadout: Loadout;
  skins: Skins;
  owned: readonly string[];
  studio: Studio | null;
  onLoadout: (l: Loadout) => void;
  onSkins: (s: Skins) => void;
}) {
  const [slot, setSlot] = useState<Slot>("primary");
  const worn = ownedSkins(skins, owned, ALL_GEAR);
  const weapon = slot === "equips" ? null : loadout[slot];
  const now = weapon ? lookOf(worn, weapon) : STANDARD;
  const layers = (["skin", "wrap"] as const).map((kind) => ({
    kind,
    on: kind === "skin" ? skinOf(now) : wrapOf(now),
    looks: [
      STANDARD,
      ...LOOK_IDS.filter(
        (l) =>
          l !== STANDARD &&
          LOOKS[l].kind === kind &&
          owned.includes(itemOf(l)) &&
          !!weapon &&
          fits(l, weapon),
      ),
    ],
  }));
  const dressed = loadout.equips.map((id) => ({
    id,
    on: skinOf(lookOf(worn, id)),
    looks: LOOK_IDS.filter((l) => owned.includes(itemOf(l)) && isGadget(l) && fits(l, id)),
  }));
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Slot" className="grid grid-cols-4 gap-2 md:gap-3">
        {SLOTS.map(({ id, name }) => {
          const has = id === "equips" ? null : loadout[id];
          return (
            <button
              key={id}
              onClick={() => setSlot(id)}
              aria-pressed={slot === id}
              className={cn(
                "min-w-0 rounded-2xl border-2 p-2 text-center transition md:p-3",
                picked(slot === id),
              )}
            >
              <span className="block truncate text-[11px] text-white/70 md:text-xs">{name}</span>
              {has ? (
                <Picture
                  studio={studio}
                  id={has}
                  look={lookOf(worn, has)}
                  className="h-9 md:h-16"
                />
              ) : (
                <span className="flex h-9 justify-center gap-1 md:h-16 md:gap-3">
                  {loadout.equips.map((e) => (
                    <Picture
                      key={e}
                      studio={studio}
                      id={e}
                      look={lookOf(worn, e)}
                      className="min-w-0 flex-1"
                    />
                  ))}
                </span>
              )}
              <span className="mt-1 hidden truncate font-display font-extrabold sm:block">
                {has ? infoOf(has).name : loadout.equips.map((e) => EQUIPS[e].name).join(" + ")}
              </span>
            </button>
          );
        })}
      </div>

      {slot === "equips" ? (
        <section>
          <p className="mb-2 text-xs text-white/70">
            Pick two. Choosing a third swaps out the older one.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 md:gap-3">
            {EQUIP_IDS.map((id) => (
              <button
                key={id}
                onClick={() => onLoadout(carry(loadout, id))}
                aria-pressed={loadout.equips.includes(id)}
                className={cn(
                  "rounded-2xl border-2 p-2.5 text-left transition",
                  picked(loadout.equips.includes(id)),
                )}
              >
                <Picture studio={studio} id={id} look={lookOf(worn, id)} className="h-12 md:h-16" />
                <span className="mt-1 block font-display text-sm font-extrabold leading-tight">
                  {EQUIPS[id].name} ×{EQUIPS[id].count}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-white/70">
                  {EQUIPS[id].blurb}
                </span>
              </button>
            ))}
          </div>
          {dressed.map(
            ({ id, on, looks }) =>
              looks.length > 0 && (
                <div key={id} className="mt-3">
                  <h3 className="mb-1.5 text-xs text-white/70">{EQUIPS[id].name} skin</h3>
                  <div
                    role="group"
                    aria-label={`Skin of ${EQUIPS[id].name}`}
                    className="-mx-1 flex touch-pan-x gap-2 overflow-x-auto px-1 pb-2"
                  >
                    {[STANDARD, ...looks].map((l) => (
                      <button
                        key={l}
                        onClick={() => onSkins({ ...skins, [id]: l })}
                        aria-pressed={on === l}
                        className={cn(
                          "w-28 shrink-0 rounded-xl border-2 p-2 text-center transition",
                          picked(on === l),
                        )}
                      >
                        <Picture studio={studio} id={id} look={l} className="h-10" />
                        <span className="mt-1 block truncate text-xs font-bold">
                          {LOOKS[l].name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ),
          )}
        </section>
      ) : (
        <>
          <div
            role="group"
            aria-label="Weapon"
            className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 md:gap-3"
          >
            {CHOICES[slot].map((id) => (
              <button
                key={id}
                onClick={() => onLoadout(carry(loadout, id))}
                aria-pressed={weapon === id}
                className={cn(
                  "min-w-0 rounded-2xl border-2 p-2 text-center transition",
                  picked(weapon === id),
                )}
              >
                <Picture studio={studio} id={id} look={lookOf(worn, id)} className="h-10 md:h-14" />
                <span className="mt-1 block truncate font-display text-xs font-extrabold md:text-sm">
                  {infoOf(id).name}
                </span>
                <span className="block truncate text-[11px] text-orange-200/90">
                  {infoOf(id).kind}
                </span>
              </button>
            ))}
          </div>
          {weapon && (
            <section className="rounded-2xl bg-white/5 p-3 md:p-4">
              <p className="text-sm text-white/80">
                <b className="font-display text-white">{infoOf(weapon).name}.</b>{" "}
                {infoOf(weapon).blurb}
              </p>
              {!isMelee(weapon) && (
                <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-5">
                  {Object.entries(gunBars(gunOf(worn, weapon))).map(([k, v]) => (
                    <div key={k} className="text-xs">
                      <dt className="text-white/70">{k}</dt>
                      <dd className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-orange-400 transition-all"
                          style={{ width: `${v * 100}%` }}
                        />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {layers.map(
                ({ kind, on, looks }) =>
                  looks.length > 1 && (
                    <div key={kind} className="mt-3">
                      <h3 className="mb-1.5 text-xs text-white/70">
                        {kind === "skin" ? "Skin" : "Wrapping paper"}
                      </h3>
                      <div
                        role="group"
                        aria-label={`${kind === "skin" ? "Skin" : "Wrapping paper"} of ${infoOf(weapon).name}`}
                        className="-mx-1 flex touch-pan-x gap-2 overflow-x-auto px-1 pb-2"
                      >
                        {looks.map((l) => (
                          <button
                            key={l}
                            onClick={() => onSkins({ ...skins, [weapon]: change(now, kind, l) })}
                            aria-pressed={on === l}
                            className={cn(
                              "w-28 shrink-0 rounded-xl border-2 p-2 text-center transition",
                              picked(on === l),
                            )}
                          >
                            <Picture
                              studio={studio}
                              id={weapon}
                              look={kind === "wrap" ? change(now, kind, l) : l}
                              className="h-10"
                            />
                            <span className="mt-1 block truncate text-xs font-bold">
                              {layerName(kind, l)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ),
              )}
              <Changes look={skinOf(now)} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
