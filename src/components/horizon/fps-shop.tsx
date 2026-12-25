/** Duskfire's shop and locker: skins, wraps, elimination effects, emotes and boxes. */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { Picture, duskfireKey, picked } from "@/components/horizon/fps-lobby";
import { errMsg, useWallet } from "@/lib/horizon/data";
import {
  BOXES,
  BOX_IDS,
  CATALOG,
  EFFECTS,
  EFFECT_IDS,
  RARITIES,
  RARITY,
  itemInfo,
  oddsFor,
  type BoxId,
  type EffectId,
  type Item,
} from "@/lib/horizon/fps/catalog";
import { EMOTES, EMOTE_IDS, type EmoteId } from "@/lib/horizon/fps/emotes";
import { buyItem, isMissingDuskfire, openBox, todaysShop } from "@/lib/horizon/fps/rewards";
import { LOOKS } from "@/lib/horizon/fps/skins";
import type { Studio, Subject } from "@/lib/horizon/fps/thumbs";
import { GUNS, MELEES, isMelee, type WeaponId } from "@/lib/horizon/fps/weapons";

const nameOfWeapon = (id: WeaponId) => (isMelee(id) ? MELEES[id].name : GUNS[id].name);
const KIND = { wrap: "wrap", skin: "skin", effect: "effect", emote: "emote" } as const;

/** What an item looks like, on a weapon it fits. */
function ItemPicture({
  item,
  studio,
  primary,
  className,
}: {
  item: Item;
  studio: Studio | null;
  primary: WeaponId;
  className?: string;
}) {
  const id: Subject = item.look
    ? (LOOKS[item.look].weapon ?? primary)
    : item.effect
      ? `effect:${item.effect}`
      : `emote:${item.emote!}`;
  return (
    <Picture
      studio={studio}
      id={id}
      {...(item.look ? { look: item.look } : {})}
      {...(className ? { className } : {})}
    />
  );
}
const about = (item: Item) =>
  item.kind === "skin"
    ? `Skin for ${nameOfWeapon(LOOKS[item.look!].weapon!)}`
    : item.kind === "wrap"
      ? "Wrap for any weapon"
      : item.kind === "effect"
        ? "Elimination effect"
        : "Emote";

function Price({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <GlomeIcon className="h-4 w-4" /> {n}
    </span>
  );
}

function useCountdown(ends: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  if (!ends) return null;
  const m = Math.max(0, Math.ceil((new Date(ends).getTime() - now) / 60_000));
  return { text: m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`, over: m === 0 };
}

export function ShopTab({
  uid,
  owned,
  studio,
  primary,
  onWear,
}: {
  uid: string | null | undefined;
  owned: readonly string[];
  studio: Studio | null;
  primary: WeaponId;
  onWear: (item: Item) => void;
}) {
  const box = "rounded-2xl bg-white/5 p-5 text-sm text-white/80";
  if (!uid) return <p className={box}>Sign in to use the shop.</p>;
  return <Shelves uid={uid} owned={owned} studio={studio} primary={primary} onWear={onWear} />;
}

function Shelves({
  uid,
  owned,
  studio,
  primary,
  onWear,
}: {
  uid: string;
  owned: readonly string[];
  studio: Studio | null;
  primary: WeaponId;
  onWear: (item: Item) => void;
}) {
  const qc = useQueryClient();
  const { data: wallet } = useWallet(uid);
  const glomes = wallet?.glomes ?? 0;
  const shop = useQuery({
    queryKey: ["duskfire-shop"],
    queryFn: todaysShop,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  const left = useCountdown(shop.data?.ends);
  const over = left?.over ?? false;
  const { refetch } = shop;
  useEffect(() => {
    if (over) void refetch();
  }, [over, refetch]);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<{ box: BoxId; item: Item | null } | null>(null);

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: duskfireKey(uid) }),
      qc.invalidateQueries({ queryKey: ["wallet", uid] }),
      qc.invalidateQueries({ queryKey: ["glome-leaderboard"] }),
    ]);
  const buy = async (item: Item) => {
    setBusy(true);
    try {
      await buyItem(item.item);
      toast.success(`${item.name} is yours`, {
        action: { label: "Use it", onClick: () => onWear(item) },
      });
      await refresh();
    } catch (e) {
      toast.error(errMsg(e));
      void refetch();
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };
  const open = async (id: BoxId) => {
    setBusy(true);
    setAsking(null);
    setOpening({ box: id, item: null });
    try {
      const got = itemInfo((await openBox(id)).item);
      if (got) setOpening({ box: id, item: got });
      else setOpening(null);
      await refresh();
    } catch (e) {
      setOpening(null);
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (shop.isError)
    return (
      <p className="rounded-2xl bg-white/5 p-5 text-sm text-white/80">
        {isMissingDuskfire(shop.error)
          ? "The daily shop and boxes are almost ready. Your Glomes will be waiting."
          : "The shop couldn't load. Check your connection and try again in a moment."}
      </p>
    );

  /** Buttons that spend Glomes ask once more before they do. */
  const spend = (key: string, price: number, label: string, go: () => void) => {
    const short = glomes < price;
    const sure = asking === key;
    return (
      <button
        disabled={busy || short}
        onClick={() => (sure ? go() : setAsking(key))}
        onBlur={() => sure && setAsking(null)}
        className={cn(
          "mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition disabled:opacity-60",
          sure
            ? "bg-gradient-to-r from-orange-500 to-rose-500"
            : "bg-white/10 enabled:hover:bg-white/20",
        )}
      >
        {short ? (
          <>
            <GlomeIcon className="h-4 w-4" /> {price - glomes} more
          </>
        ) : (
          <>
            {sure ? "Confirm" : label} <Price n={price} />
          </>
        )}
      </button>
    );
  };

  const items = (shop.data?.items ?? []).flatMap((x) => itemInfo(x) ?? []);
  return (
    <div className="space-y-6">
      <section>
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="font-display text-lg font-extrabold">Today's shop</h2>
          {left && (
            <span className="inline-flex items-center gap-1 text-sm text-white/75">
              <Clock className="h-4 w-4" /> New items in {left.text}
            </span>
          )}
          <span className="ml-auto text-sm font-bold">
            You have <Price n={glomes} />
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {items.map((item) => {
            const { color, name, price } = RARITY[item.rarity];
            const mine = owned.includes(item.item);
            return (
              <li
                key={item.item}
                className="flex flex-col rounded-2xl border-2 bg-white/5 p-3"
                style={{
                  borderColor: `${color}66`,
                  backgroundImage: `linear-gradient(${color}26, transparent 60%)`,
                }}
              >
                <ItemPicture
                  item={item}
                  studio={studio}
                  primary={primary}
                  className="h-20 md:h-28"
                />
                <span className="mt-2 font-display font-extrabold leading-tight">{item.name}</span>
                <span className="text-xs font-bold" style={{ color }}>
                  {name}
                </span>
                <span className="mt-1 flex-1 text-xs leading-snug text-white/70">
                  {about(item)}. {item.blurb}
                </span>
                {mine ? (
                  <button
                    onClick={() => onWear(item)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-emerald-500/25 px-4 py-2 text-sm font-bold hover:bg-emerald-500/40"
                  >
                    <Check className="h-4 w-4" /> Use it
                  </button>
                ) : (
                  spend(item.item, price, "Buy", () => void buy(item))
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="font-display text-lg font-extrabold">Boxes</h2>
        <p className="mb-2 mt-1 text-xs text-white/70">
          One surprise in each, and never something you already own. The chances below are yours
          right now.
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BOX_IDS.map((id) => {
            const b = BOXES[id];
            const odds = oddsFor(b, owned);
            return (
              <li
                key={id}
                className="flex flex-col rounded-2xl border-2 border-white/10 bg-white/5 p-4"
              >
                <Picture studio={studio} id={`box:${id}`} className="h-28" />
                <span className="mt-2 font-display text-lg font-extrabold leading-tight">
                  {b.name}
                </span>
                <span className="text-xs text-white/70">{b.blurb}</span>
                {odds ? (
                  <>
                    <dl className="mt-3 flex-1 space-y-1 text-xs">
                      {RARITIES.filter((r) => odds[r] > 0).map((r) => (
                        <div key={r} className="flex items-center gap-2">
                          <dt className="w-20 font-bold" style={{ color: RARITY[r].color }}>
                            {RARITY[r].name}
                          </dt>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${odds[r]}%`, background: RARITY[r].color }}
                            />
                          </div>
                          <dd className="w-11 text-right tabular-nums">
                            {Number(odds[r].toFixed(1))}%
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {spend(`box:${id}`, b.price, "Open", () => void open(id))}
                  </>
                ) : (
                  <p className="mt-3 rounded-full bg-emerald-500/25 px-4 py-2 text-center text-sm font-bold">
                    You own everything in it
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {opening && (
        <Opening
          box={opening.box}
          item={opening.item}
          studio={studio}
          primary={primary}
          onUse={(item) => {
            onWear(item);
            setOpening(null);
          }}
          onClose={() => setOpening(null)}
        />
      )}
    </div>
  );
}

/** The box shakes, bursts open and shows what was inside. */
function Opening({
  box,
  item,
  studio,
  primary,
  onUse,
  onClose,
}: {
  box: BoxId;
  item: Item | null;
  studio: Studio | null;
  primary: WeaponId;
  onUse: (item: Item) => void;
  onClose: () => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const calm =
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setReady(true), calm ? 150 : 1300);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && item && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [item, onClose]);
  const shown = ready ? item : null;
  const color = shown ? RARITY[shown.rarity].color : "#ffffff";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={shown ? `You found ${shown.name}` : `Opening ${BOXES[box].name}`}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 overflow-hidden bg-[#0b0614]/95 p-6 text-center"
    >
      {shown && (
        <>
          <button
            aria-label="Close"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-3 hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            aria-hidden
            className="df-rays pointer-events-none absolute left-1/2 top-[38%] h-[160vmax] w-[160vmax]"
            style={{ "--ray": color } as React.CSSProperties}
          />
        </>
      )}
      <div className="relative flex h-64 w-full max-w-lg items-end justify-center md:h-80">
        <Picture
          key={shown ? "open" : "shut"}
          studio={studio}
          id={shown ? `open:${box}` : `box:${box}`}
          className={cn(
            "absolute bottom-0 h-36 md:h-44",
            shown ? "opacity-90" : "df-shake motion-reduce:animate-none",
          )}
        />
        {shown && (
          <ItemPicture
            item={shown}
            studio={studio}
            primary={primary}
            className="df-rise absolute top-0 h-40 md:h-52"
          />
        )}
      </div>
      {shown ? (
        <div className="relative animate-in fade-in slide-in-from-bottom-4">
          <p className="font-bold" style={{ color }}>
            {RARITY[shown.rarity].name} {KIND[shown.kind]}
          </p>
          <h3 className="font-display text-4xl font-black">{shown.name}</h3>
          <p className="mt-1 text-sm text-white/80">
            {about(shown)}. {shown.blurb}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              onClick={onClose}
              className="rounded-full bg-white/10 px-6 py-3 font-bold hover:bg-white/20"
            >
              Back to the shop
            </button>
            <button
              autoFocus
              onClick={() => onUse(shown)}
              className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-8 py-3 font-bold"
            >
              Use it now
            </button>
          </div>
        </div>
      ) : (
        <p className="font-display text-2xl font-black">Opening {BOXES[box].name}</p>
      )}
    </div>
  );
}

/** Elimination effects and emotes. */
export function ExtrasPicker({
  owned,
  studio,
  effect,
  victory,
  onEffect,
  onVictory,
}: {
  owned: readonly string[];
  studio: Studio | null;
  effect: EffectId | null;
  victory: EmoteId;
  onEffect: (e: EffectId | null) => void;
  onVictory: (e: EmoteId) => void;
}) {
  const effects = EFFECT_IDS.filter((id) => owned.includes(`effect:${id}`));
  const emotes = EMOTE_IDS.filter((id) => !EMOTES[id].rarity || owned.includes(`emote:${id}`));
  const card = (
    key: string,
    on: boolean,
    pick: () => void,
    name: string,
    blurb: string,
    picture: React.ReactNode,
  ) => (
    <button
      key={key}
      onClick={pick}
      aria-pressed={on}
      className={cn("flex flex-col rounded-2xl border-2 p-3 text-left transition", picked(on))}
    >
      {picture}
      <span className="mt-2 font-display font-extrabold leading-tight">{name}</span>
      <span className="mt-1 text-xs leading-snug text-white/70">{blurb}</span>
    </button>
  );
  const grid = "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5";
  return (
    <>
      <section>
        <h2 className="font-display text-lg font-extrabold">Emotes</h2>
        <p className="mb-2 mt-1 text-xs text-white/70">
          Press B in a match to use any of these. Pick the one you do when you win.
        </p>
        <div className={grid}>
          {emotes.map((id) =>
            card(
              id,
              victory === id,
              () => onVictory(id),
              EMOTES[id].name,
              EMOTES[id].blurb,
              <Picture studio={studio} id={`emote:${id}`} className="h-24" />,
            ),
          )}
        </div>
      </section>
      <section>
        <h2 className="font-display text-lg font-extrabold">Elimination effect</h2>
        <p className="mb-2 mt-1 text-xs text-white/70">
          Plays wherever you eliminate someone.
          {effects.length === 0 && " You'll find these in the shop and in Loot Boxes."}
        </p>
        <div className={grid}>
          {card(
            "none",
            !effect || !effects.includes(effect),
            () => onEffect(null),
            "Standard",
            "Sparks and spare parts.",
            <span className="flex h-20 items-center justify-center">
              <X className="h-8 w-8 text-white/40" />
            </span>,
          )}
          {effects.map((id) =>
            card(
              id,
              effect === id,
              () => onEffect(id),
              EFFECTS[id].name,
              EFFECTS[id].blurb,
              <Picture studio={studio} id={`effect:${id}`} className="h-20" />,
            ),
          )}
        </div>
      </section>
      <p className="text-sm text-white/70">
        You have {CATALOG.filter((x) => owned.includes(x.item)).length} of {CATALOG.length} shop
        items.
      </p>
    </>
  );
}
