/** Duskfire's shop and locker: skins, wraps, elimination effects, emotes and boxes. */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { Changes } from "@/components/horizon/fps-changes";
import { GiftButton, GiftDialog, type Present } from "@/components/horizon/fps-gift";
import { Picture, duskfireKey, picked } from "@/components/horizon/fps-lobby";
import { errMsg, useWallet } from "@/lib/horizon/data";
import {
  BOXES,
  BOX_IDS,
  BUNDLES,
  BUNDLE_IDS,
  CATALOG,
  EFFECTS,
  EFFECT_IDS,
  RARITIES,
  RARITY,
  bundleDeal,
  itemInfo,
  mostBoxes,
  oddsFor,
  type BoxId,
  type Bundle,
  type EffectId,
  type Item,
} from "@/lib/horizon/fps/catalog";
import { EMOTES, EMOTE_IDS, emotePages, type EmoteId } from "@/lib/horizon/fps/emotes";
import {
  buyBundle,
  buyItem,
  isMissingDuskfire,
  openBoxes,
  todaysShop,
} from "@/lib/horizon/fps/rewards";
import { LOOKS } from "@/lib/horizon/fps/skins";
import type { Studio, Subject } from "@/lib/horizon/fps/thumbs";
import { gearName, type WeaponId } from "@/lib/horizon/fps/weapons";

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
    ? (LOOKS[item.look].weapon ?? LOOKS[item.look].gear ?? primary)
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
    ? `Skin for ${gearName(LOOKS[item.look!].weapon ?? LOOKS[item.look!].gear!)}`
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
  found,
  studio,
  primary,
  onWear,
}: {
  uid: string | null | undefined;
  /** What they can use. */
  owned: readonly string[];
  /** What they've bought or found, which boxes never repeat. */
  found: readonly string[];
  studio: Studio | null;
  primary: WeaponId;
  onWear: (item: Item, stay?: boolean) => void;
}) {
  const box = "rounded-2xl bg-white/5 p-5 text-sm text-white/80";
  if (!uid) return <p className={box}>Sign in to use the shop.</p>;
  return (
    <Shelves
      uid={uid}
      owned={owned}
      found={found}
      studio={studio}
      primary={primary}
      onWear={onWear}
    />
  );
}

function Shelves({
  uid,
  owned,
  found,
  studio,
  primary,
  onWear,
}: {
  uid: string;
  /** What they can use. */
  owned: readonly string[];
  /** What they've bought or found, which boxes never repeat. */
  found: readonly string[];
  studio: Studio | null;
  primary: WeaponId;
  onWear: (item: Item, stay?: boolean) => void;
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
  const [opening, setOpening] = useState<{ box: BoxId; count: number; items: Item[] } | null>(null);
  const [gift, setGift] = useState<Present | null>(null);
  const [counts, setCounts] = useState<Partial<Record<BoxId, number>>>({});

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
  const buyAll = async (b: Bundle, back: number) => {
    setBusy(true);
    try {
      await buyBundle(b.id);
      const first = itemInfo(b.items[0]!)!;
      toast.success(`${b.name} is yours, with ${back} Glomes back`, {
        action: { label: `Use ${first.name}`, onClick: () => onWear(first) },
      });
      await refresh();
    } catch (e) {
      toast.error(isMissingDuskfire(e) ? "Bundles are almost ready. Try again soon." : errMsg(e));
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };
  const open = async (id: BoxId, count: number) => {
    setBusy(true);
    setAsking(null);
    setOpening({ box: id, count, items: [] });
    const { items, error } = await openBoxes(id, count);
    const got = items.flatMap((x) => itemInfo(x) ?? []);
    setOpening(got.length ? { box: id, count, items: got } : null);
    if (error)
      toast.error(
        items.length
          ? `Opened ${items.length} of ${count}. You only paid for those. ${errMsg(error)}`
          : errMsg(error),
      );
    setCounts((c) => ({ ...c, [id]: 1 }));
    try {
      await refresh();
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
  const spend = (
    key: string,
    price: number,
    label: string,
    go: () => void,
    look = "mt-3 w-full px-4",
  ) => {
    const short = glomes < price;
    const sure = asking === key;
    return (
      <button
        disabled={busy || short}
        onClick={() => (sure ? go() : setAsking(key))}
        onBlur={() => sure && setAsking(null)}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold transition disabled:opacity-60",
          look,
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
                  {item.look && <Changes look={item.look} />}
                </span>
                <div className="mt-3 flex gap-2">
                  {mine ? (
                    <button
                      onClick={() => onWear(item)}
                      className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-500/25 px-3 py-2 text-sm font-bold hover:bg-emerald-500/40"
                    >
                      <Check className="h-4 w-4" /> Use it
                    </button>
                  ) : (
                    spend(item.item, price, "Buy", () => void buy(item), "min-w-0 flex-1 px-3")
                  )}
                  <GiftButton
                    name={item.name}
                    onClick={() => setGift({ item: item.item, price })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="font-display text-lg font-extrabold">Glome bundles</h2>
        <p className="mb-2 mt-1 text-xs text-white/70">
          Legendary Glome skins for less than one by one, with Glomes back. You only pay for the
          ones you don't have yet.
        </p>
        <ul className="grid gap-3 lg:grid-cols-3">
          {BUNDLE_IDS.map((id) => {
            const b = BUNDLES[id];
            const deal = bundleDeal(b, found);
            const mine = b.items.every((x) => owned.includes(x));
            const { color } = RARITY.legendary;
            return (
              <li
                key={id}
                className="flex flex-col rounded-2xl border-2 p-4"
                style={{
                  borderColor: `${color}88`,
                  backgroundImage: `radial-gradient(circle at 50% 0, ${color}40, ${color}0d 70%)`,
                }}
              >
                <span className="font-display text-lg font-extrabold leading-tight">{b.name}</span>
                <span className="text-xs text-white/75">{b.blurb}</span>
                <ul className="my-3 grid flex-1 grid-cols-2 content-center gap-2">
                  {b.items.flatMap((x) => {
                    const item = itemInfo(x);
                    if (!item) return [];
                    const inside = (
                      <>
                        <ItemPicture
                          item={item}
                          studio={studio}
                          primary={primary}
                          className={b.items.length > 2 ? "h-14" : "h-24"}
                        />
                        <span className="mt-1 flex items-center justify-center gap-1 text-xs font-bold">
                          {owned.includes(x) && <Check className="h-3.5 w-3.5 text-emerald-300" />}
                          {item.name}
                        </span>
                      </>
                    );
                    const cell = "block w-full rounded-xl bg-black/25 p-2 text-center";
                    return (
                      <li key={x} className="flex">
                        {owned.includes(x) ? (
                          <button
                            aria-label={`Use ${item.name}`}
                            onClick={() => onWear(item)}
                            className={cn(cell, "hover:bg-black/45")}
                          >
                            {inside}
                          </button>
                        ) : (
                          <div className={cell}>{inside}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {mine ? (
                  <p className="rounded-full bg-emerald-500/25 px-4 py-2 text-center text-sm font-bold">
                    All yours. Pick one to use it.
                  </p>
                ) : (
                  <>
                    <p className="flex flex-wrap items-center justify-center gap-x-3 text-xs font-bold">
                      <span>
                        {deal.price} Glomes{" "}
                        <s className="font-normal text-white/60">{deal.apart}</s>
                      </span>
                      <span style={{ color }}>and {deal.back} back</span>
                    </p>
                    {spend(`bundle:${id}`, deal.price, "Buy", () => void buyAll(b, deal.back))}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="font-display text-lg font-extrabold">Boxes</h2>
        <p className="mb-2 mt-1 text-xs text-white/70">
          One surprise in each, and never something you already own. The chances are for the next
          box you open.
          {owned.length > found.length &&
            " As the owner you can already use everything, so opening these is just for fun."}
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BOX_IDS.map((id) => {
            const b = BOXES[id];
            const odds = oddsFor(b, found);
            const most = Math.max(1, mostBoxes(b, found, glomes));
            const count = Math.min(counts[id] ?? 1, most);
            const choose = (n: number) => {
              setAsking(null);
              setCounts((c) => ({ ...c, [id]: Math.min(most, Math.max(1, n)) }));
            };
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
                    <HowMany
                      box={b.name}
                      count={count}
                      most={most}
                      disabled={busy}
                      onChange={choose}
                    />
                    {spend(
                      `box:${id}`,
                      b.price * count,
                      count > 1 ? `Open ${count}` : "Open",
                      () => void open(id, count),
                    )}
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

      <GiftDialog gift={gift} onClose={() => setGift(null)} />
      {opening && (
        <Opening
          box={opening.box}
          count={opening.count}
          items={opening.items}
          studio={studio}
          primary={primary}
          onUse={(item) => {
            onWear(item);
            setOpening(null);
          }}
          onKeep={(item) => onWear(item, true)}
          onClose={() => setOpening(null)}
        />
      )}
    </div>
  );
}

/** Picks how many boxes to open, up to what you can pay for. */
function HowMany({
  box,
  count,
  most,
  disabled,
  onChange,
}: {
  box: string;
  count: number;
  most: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  const round =
    "flex h-9 w-9 items-center justify-center rounded-full bg-white/10 enabled:hover:bg-white/20 disabled:opacity-40";
  return (
    <div role="group" aria-label={`How many of ${box}`} className="mt-3 flex items-center gap-2">
      <button
        aria-label="One fewer"
        disabled={disabled || count <= 1}
        onClick={() => onChange(count - 1)}
        className={round}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span
        aria-live="polite"
        className="flex-1 text-center font-display text-lg font-black tabular-nums"
      >
        {count}
      </span>
      <button
        aria-label="One more"
        disabled={disabled || count >= most}
        onClick={() => onChange(count + 1)}
        className={round}
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        aria-label={`The most you can open, ${most}`}
        disabled={disabled || count >= most}
        onClick={() => onChange(most)}
        className="h-9 rounded-full bg-white/10 px-3 text-xs font-bold enabled:hover:bg-white/20 disabled:opacity-40"
      >
        Max
      </button>
    </div>
  );
}

/** Everything that came out of several boxes. */
function Haul({
  items,
  studio,
  primary,
  onKeep,
  onClose,
}: {
  items: Item[];
  studio: Studio | null;
  primary: WeaponId;
  onKeep: (item: Item) => void;
  onClose: () => void;
}) {
  const [used, setUsed] = useState<string[]>([]);
  const back = useRef<HTMLButtonElement>(null);
  // keeps phones at the top of the list
  useEffect(() => back.current?.focus({ preventScroll: true }), []);
  return (
    <div className="relative m-auto w-full max-w-5xl">
      <h3 className="font-display text-3xl font-black md:text-4xl">You found {items.length}</h3>
      <ul className="mt-5 flex flex-wrap justify-center gap-3">
        {items.map((item, i) => {
          const { color, name } = RARITY[item.rarity];
          return (
            <li
              key={item.item}
              className="flex w-[calc(50%-0.375rem)] flex-col rounded-2xl border-2 bg-[#160e22] p-3 animate-in fade-in zoom-in-75 sm:w-44"
              style={{
                borderColor: color,
                backgroundImage: `linear-gradient(${color}40, transparent 65%)`,
                animationDelay: `${i * 110}ms`,
                animationFillMode: "backwards",
              }}
            >
              <ItemPicture item={item} studio={studio} primary={primary} className="h-20 md:h-24" />
              <span className="mt-2 font-display font-extrabold leading-tight">{item.name}</span>
              <span className="flex-1 text-xs font-bold" style={{ color }}>
                {name} {KIND[item.kind]}
              </span>
              <button
                disabled={used.includes(item.item)}
                onClick={() => {
                  onKeep(item);
                  setUsed((u) => [...u, item.item]);
                }}
                className="mt-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold enabled:hover:bg-white/20 disabled:bg-emerald-500/25"
              >
                {used.includes(item.item) ? "Ready to use" : "Use it"}
              </button>
            </li>
          );
        })}
      </ul>
      <button
        ref={back}
        onClick={onClose}
        className="mt-6 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-8 py-3 font-bold"
      >
        Back to the shop
      </button>
    </div>
  );
}

const RANK = (item: Item) => RARITIES.indexOf(item.rarity);

/** The box shakes, bursts open and shows what was inside. */
function Opening({
  box,
  count,
  items,
  studio,
  primary,
  onUse,
  onKeep,
  onClose,
}: {
  box: BoxId;
  count: number;
  items: Item[];
  studio: Studio | null;
  primary: WeaponId;
  onUse: (item: Item) => void;
  /** Puts it on and stays here. */
  onKeep: (item: Item) => void;
  onClose: () => void;
}) {
  const [ready, setReady] = useState(false);
  const done = items.length > 0;
  useEffect(() => {
    const calm =
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setReady(true), calm ? 150 : 1300);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && done && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [done, onClose]);
  // the best thing found lights up the screen
  const shown = ready ? ([...items].sort((a, b) => RANK(b) - RANK(a))[0] ?? null) : null;
  const many = items.length > 1;
  const title = count > 1 ? `Opening ${count} × ${BOXES[box].name}` : `Opening ${BOXES[box].name}`;
  const color = shown ? RARITY[shown.rarity].color : "#ffffff";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={shown ? `You found ${many ? `${items.length} items` : shown.name}` : title}
      className={cn(
        "fixed inset-0 z-[60] flex flex-col items-center gap-4 overflow-y-auto overflow-x-hidden bg-[#0b0614]/95 p-6 text-center",
        // a long list centres itself, so that its top can always be scrolled to
        !(shown && many) && "justify-center",
      )}
    >
      {shown && (
        <>
          <button
            aria-label="Close"
            onClick={onClose}
            className="fixed right-4 top-4 z-10 rounded-full bg-white/10 p-3 hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            aria-hidden
            className="df-rays pointer-events-none fixed left-1/2 top-[38%] h-[160vmax] w-[160vmax]"
            style={{ "--ray": color } as React.CSSProperties}
          />
        </>
      )}
      {shown && many && (
        <Haul items={items} studio={studio} primary={primary} onKeep={onKeep} onClose={onClose} />
      )}
      {!(shown && many) && (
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
      )}
      {shown && many ? null : shown ? (
        <div className="relative animate-in fade-in slide-in-from-bottom-4">
          <p className="font-bold" style={{ color }}>
            {RARITY[shown.rarity].name} {KIND[shown.kind]}
          </p>
          <h3 className="font-display text-4xl font-black">{shown.name}</h3>
          <p className="mt-1 text-sm text-white/80">
            {about(shown)}. {shown.blurb}
          </p>
          {shown.look && (
            <div className="mx-auto w-fit text-left">
              <Changes look={shown.look} />
            </div>
          )}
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
        <p className="font-display text-2xl font-black">{title}</p>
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
          Press B in a match or the lobby to use any of these. Pick the one you do when you win and
          on the podium.
        </p>
        {emotePages(emotes).map((page) => (
          <div key={page.name} className="mb-4">
            <h3 className="mb-2 text-sm font-bold text-white/85">{page.name}</h3>
            <div className={grid}>
              {page.ids.map((id) =>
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
          </div>
        ))}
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
