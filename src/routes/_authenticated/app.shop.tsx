import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Store } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { GlomeIcon, PlusTag } from "@/components/horizon/cosmetics";
import { ItemPreview, useBadgeWear, useEquip, KIND_COLUMN } from "@/components/horizon/items";
import { useHorizon } from "@/components/horizon/app-context";
import { activeBadges, errMsg, hasPlus, useFriends, useOwnedItems, useWallet } from "@/lib/horizon/data";
import { useShopVersion } from "@/lib/horizon/shop-rows";
import { ANNIV_ENDS, ANNIV_STARTS, anniversaryPhase, canSeeItem, catalog, COLLECTIONS, collectionOf, ITEM_KINDS, isDropReleased, isLimited, itemInfo, limitedOnSale, XMAS_ENDS, itemKey, KIND_LABEL, PLUS_DAYS, PLUS_GBP_MONTHLY, PLUS_PRICE, RARITY_CLASS, shopCollections, type Collection, type ItemKind } from "@/lib/cosmetics";
import { findBadge, PlusBadgeIcon, plusTierFor, SHOP_BADGES, shopBadgeOnSale, type ShopBadgeShelf } from "@/lib/badges";
import { PlusMembershipBadges } from "@/components/horizon/plus-membership-badges";
import { CollectionPicker } from "@/components/horizon/collection-picker";
import { GiftGlomesDialog, glomeGiftAmount } from "@/components/horizon/gift-glomes";

export const Route = createFileRoute("/_authenticated/app/shop")({
  head: () => ({ meta: [
    { title: "Glome Shop · Horizon" },
    { name: "description", content: "Explore Horizon decorations, profile effects, materials, and name styles." },
    { property: "og:title", content: "Glome Shop · Horizon" },
    { property: "og:description", content: "Explore Horizon decorations, profile effects, materials, and name styles." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ShopPage,
});

type Tab = ItemKind | "badges" | "plus" | "gifts";
const TABS: [Tab, string][] = [
  ["deco", "Decorations"],
  ["fx", "Effects"],
  ["plate", "Nameplates"],
  ["frame", "Frames"],
  ["mat", "Materials"],
  ["name", "Name Styles"],
  ["badges", "Badges"],
  ["plus", "HorizonPLUS"],
  ["gifts", "Gifts"],
];


function ShopPage() {
  const { uid, me, isOwner, roles } = useHorizon();
  const wallet = useWallet(uid);
  const owned = useOwnedItems(uid);
  useShopVersion();
  const qc = useQueryClient();
  const equip = useEquip();
  const [tab, setTab] = useState<Tab>("deco");
  const [collection, setCollection] = useState<Collection | null>(null);
  const [gift, setGift] = useState<{ item: string; label: string; price: number } | null>(null);
  const balance = isOwner ? "∞" : (wallet.data?.glomes ?? 0);

  async function buy(kind: ItemKind, id: string) {
    const { error } = await supabase.rpc("buy_item", { _item: itemKey(kind, id) });
    if (error) { toast.error(errMsg(error)); return; }
    await Promise.all([qc.invalidateQueries({ queryKey: ["wallet", uid] }), qc.invalidateQueries({ queryKey: ["items", uid] })]);
    if (await equip(kind, id)) toast.success("Unlocked and equipped!");
  }

  /** HorizonPLUS members get the anniversary items free. The database checks the membership and the dates. */
  async function claim(kind: ItemKind, id: string) {
    const { error } = await supabase.rpc("claim_anniversary_item" as never, { _item: itemKey(kind, id) } as never);
    if (error) {
      toast.error(error.code === "PGRST202" ? "Free PLUS claims aren't switched on yet. Check back soon!" : errMsg(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["items", uid] });
    if (await equip(kind, id)) toast.success("Claimed free with PLUS and equipped!");
  }

  const collections = shopCollections(roles);
  // If the chosen collection has left the shop, fall back to showing everything.
  const chosen = tab === "deco" && collections.some((c) => c.id === collection) ? collection : null;
  const shows = (c: Collection) => !chosen || chosen === c;

  /** Year-round items for the tabs that don't have collection tiles. The Aquatic ones get their own heading. */
  const onSale = ITEM_KINDS.filter((k) => k === tab).flatMap((kind) =>
    catalog(kind).filter((it) => {
      const i = itemInfo(kind, it.id);
      return i.price > 0 && !i.hidden && !isLimited(kind, it.id) && !["ny", "anniv"].includes(collectionOf(kind, it.id));
    }),
  );
  const aquatic = COLLECTIONS.find((c) => c.id === "aqua");
  const aquaticItems = onSale.filter((it) => it.id.startsWith("aq_"));

  const itemGrid = (kind: ItemKind, items: { id: string; name: string }[]) => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
      {items.map((it) => {
        const info = itemInfo(kind, it.id);
        const has = isOwner || owned.data?.includes(itemKey(kind, it.id));
        const equipped = me[KIND_COLUMN[kind]] === it.id;
        return (
          <div key={it.id} className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-sunk p-4 text-center">
            <span className={cn("text-[10px] font-extrabold tracking-widest", RARITY_CLASS[info.rarity])}>{info.rarity.toUpperCase()}</span>
            <div className="flex min-h-[72px] w-full items-center justify-center">
              <ItemPreview kind={kind} id={it.id} user={me} />
            </div>
            <b className="text-sm">{it.name}</b>
            <span className="flex items-center gap-1 text-sm font-bold text-sun">
              {isOwner ? (
                <>
                  <s className="text-muted-foreground">
                    <GlomeIcon /> {info.price}
                  </s>{" "}
                  FREE
                </>
              ) : (
                <>
                  <GlomeIcon /> {info.price}
                </>
              )}
            </span>
            <div className="flex gap-1.5">
              {equipped ? (
                <Button size="sm" variant="panel" onClick={() => equip(kind, null)}>
                  Unequip
                </Button>
              ) : has ? (
                <Button size="sm" onClick={() => equip(kind, it.id)}>
                  Equip
                </Button>
              ) : (
                <Button size="sm" variant="sun" onClick={() => buy(kind, it.id)}>
                  Buy
                </Button>
              )}
              <Button
                size="sm"
                variant="panel"
                title="Gift to a friend"
                onClick={() => setGift({ item: itemKey(kind, it.id), label: it.name, price: info.price })}
              >
                <Gift />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="mr-2 flex items-center gap-2 font-display font-bold">
            <Store className="h-5 w-5 text-muted-foreground" /> Glome Shop
          </span>
          <div className="flex flex-wrap gap-1">
            {TABS.map(([t, l]) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  "rounded-lg px-3 py-1 text-sm font-semibold transition",
                  tab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l}
              </button>
            ))}
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-sunk px-3 py-1 text-sm font-extrabold text-sun-glow">
            <GlomeIcon /> {balance}
          </span>
        </TopBar>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {isOwner && tab !== "gifts" && (
            <div className="mb-5 rounded-2xl border border-badge-owner/40 bg-sunk p-3 text-sm">
              Every item in the shop is free for you — just hit Equip.
            </div>
          )}
          {(tab === "deco" || tab === "fx" || tab === "plate" || tab === "frame" || tab === "mat" || tab === "name") && (

            <>
              {tab === "deco" && (
                <CollectionPicker collections={collections} selected={chosen} onSelect={setCollection} user={me} owned={owned.data ?? []} ownsAll={isOwner} />
              )}
              {shows("anniv") && <AnniversaryShelf kind={tab} onBuy={buy} onClaim={claim} onGetPlus={() => setTab("plus")} />}
              {shows("ny") && <NewYearShelf kind={tab} onBuy={buy} onGift={(item, label, price) => setGift({ item, label, price })} />}
              {shows("xmas") && <ChristmasShelf kind={tab} onBuy={buy} />}
              {!chosen && <p className="mb-4 text-sm text-muted-foreground">Premium {KIND_LABEL[tab].toLowerCase()}s. Free ones live in Settings.</p>}
              {tab === "deco"
                ? collections
                    .filter((c) => !["anniv", "ny", "xmas"].includes(c.id) && shows(c.id))
                    .map((c) => (
                      <section key={c.id} className="mb-6">
                        <h2 className="font-display text-lg font-extrabold">{c.name}</h2>
                        <p className="mb-3 text-sm text-muted-foreground">{c.blurb}</p>
                        {itemGrid(tab, c.items)}
                      </section>
                    ))
                : (
                    <>
                      {aquatic && aquaticItems.length > 0 && (
                        <section className="mb-6">
                          <h2 className="font-display text-lg font-extrabold">{aquatic.name}</h2>
                          <p className="mb-3 text-sm text-muted-foreground">{aquatic.blurb}</p>
                          {itemGrid(tab, aquaticItems)}
                        </section>
                      )}
                      {itemGrid(tab, onSale.filter((it) => collectionOf(tab, it.id) !== "aqua"))}
                    </>
                  )}
            </>
          )}
          {tab === "badges" && <BadgesTab onGift={(id, name, price) => setGift({ item: `badge:${id}`, label: `${name} badge`, price })} />}
          {tab === "plus" && <PlusTab onGift={() => setGift({ item: "plus", label: "HorizonPLUS", price: PLUS_PRICE })} />}
          {tab === "gifts" && <GiftsTab />}
        </div>
      </MainPanel>
      <GiftDialog gift={gift} onClose={() => setGift(null)} />
    </>
  );
}

/**
 * Horizon's 50-day anniversary: free with HorizonPLUS, or bought with Glomes, for one week only.
 * Shown as a teaser before it opens and gone from the shop afterwards.
 */
function AnniversaryShelf({
  kind,
  onBuy,
  onClaim,
  onGetPlus,
}: {
  kind: ItemKind;
  onBuy: (kind: ItemKind, id: string) => void;
  onClaim: (kind: ItemKind, id: string) => void;
  onGetPlus: () => void;
}) {
  const { uid, me, isOwner } = useHorizon();
  const owned = useOwnedItems(uid);
  const equip = useEquip();
  useShopVersion();
  const phase = anniversaryPhase();
  const items = catalog(kind).filter((it) => collectionOf(kind, it.id) === "anniv");
  if (!items.length || phase === "over") return null;
  const plus = hasPlus(me);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
  const opens = day(ANNIV_STARTS);
  const lastDay = day(new Date(ANNIV_ENDS.getTime() - 1));
  return (
    <section className="hz-an-shelf mb-6 rounded-2xl border border-[#ffb347]/50 p-4 text-white">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="font-display text-lg font-extrabold">Horizon 50th Anniversary</h2>
        <span className="rounded-full bg-[#ffd23b] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-[#3a1a00]">ANNIVERSARY EXCLUSIVE</span>
        <span className="text-sm text-white/80">
          {phase === "soon" ? `Opens ${opens}, our 50th day. Here until ${lastDay}` : `Here until ${lastDay}`}, then gone for good. Anything you get is yours to keep.
        </span>
        {!plus && !isOwner && (
          <button onClick={onGetPlus} className="text-sm font-bold text-[#ffd23b] underline underline-offset-2">
            Free with HorizonPLUS
          </button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        {items.map((it) => {
          const info = itemInfo(kind, it.id);
          const has = isOwner || owned.data?.includes(itemKey(kind, it.id));
          const equipped = me[KIND_COLUMN[kind]] === it.id;
          return (
            <div key={it.id} className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-black/35 p-4 text-center">
              <span className={cn("text-[10px] font-extrabold tracking-widest", RARITY_CLASS[info.rarity])}>{info.rarity.toUpperCase()} · DAY 50</span>
              <div className="flex min-h-[96px] w-full items-center justify-center">
                <ItemPreview kind={kind} id={it.id} user={me} />
              </div>
              <b className="text-sm">{it.name}</b>
              <span className="flex items-center gap-1 text-sm font-bold text-sun">
                {isOwner || plus ? (
                  <>
                    <s className="text-white/50">
                      <GlomeIcon /> {info.price}
                    </s>{" "}
                    {isOwner ? "FREE" : "FREE WITH PLUS"}
                  </>
                ) : (
                  <>
                    <GlomeIcon /> {info.price}
                  </>
                )}
              </span>
              {equipped ? (
                <Button size="sm" variant="panel" onClick={() => equip(kind, null)}>
                  Unequip
                </Button>
              ) : has ? (
                <Button size="sm" onClick={() => equip(kind, it.id)}>
                  Equip
                </Button>
              ) : phase === "soon" ? (
                <Button size="sm" variant="panel" disabled>
                  Opens {opens}
                </Button>
              ) : info.hidden ? (
                <Button size="sm" variant="panel" disabled>
                  Off sale
                </Button>
              ) : (
                <Button size="sm" variant="sun" onClick={() => (plus ? onClaim(kind, it.id) : onBuy(kind, it.id))}>
                  {plus ? "Claim free" : "Buy"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * The New Year collection. Until the owner presses Release in Admin, only the owner can see this
 * shelf (co-owners, dev mode and admins can't). After that it's on sale to everyone.
 */
function NewYearShelf({
  kind,
  onBuy,
  onGift,
}: {
  kind: ItemKind;
  onBuy: (kind: ItemKind, id: string) => void;
  onGift: (item: string, label: string, price: number) => void;
}) {
  const { uid, me, isOwner, roles } = useHorizon();
  const owned = useOwnedItems(uid);
  const equip = useEquip();
  useShopVersion();
  const released = isDropReleased("newyear");
  const items = catalog(kind).filter((it) => collectionOf(kind, it.id) === "ny" && canSeeItem(kind, it.id, roles));
  if (!items.length) return null;
  return (
    <section className="hz-ny-shelf mb-6 rounded-2xl border border-[#ffd36e]/40 p-4 text-white">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display text-lg font-extrabold">New Year</h2>
        {released ? (
          <span className="rounded-full bg-[#ffd36e] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-[#15131c]">NEW</span>
        ) : (
          <span className="rounded-full border border-badge-owner/60 bg-[#15131c] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-badge-owner">
            👑 ONLY YOU CAN SEE THIS
          </span>
        )}
        <span className="text-sm text-white/70">
          {released
            ? "Ring in 2027 with fireworks, confetti and a stroke of midnight."
            : "Not released yet. Nobody else can see or buy these. Release them from Admin when you're ready."}
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        {items.map((it) => {
          const info = itemInfo(kind, it.id);
          const has = isOwner || owned.data?.includes(itemKey(kind, it.id));
          const equipped = me[KIND_COLUMN[kind]] === it.id;
          return (
            <div key={it.id} className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-black/30 p-4 text-center">
              <span className={cn("text-[10px] font-extrabold tracking-widest", RARITY_CLASS[info.rarity])}>{info.rarity.toUpperCase()}</span>
              <div className="flex min-h-[72px] w-full items-center justify-center">
                <ItemPreview kind={kind} id={it.id} user={me} />
              </div>
              <b className="text-sm">{it.name}</b>
              <span className="flex items-center gap-1 text-sm font-bold text-sun">
                {isOwner ? (
                  <>
                    <s className="text-white/50">
                      <GlomeIcon /> {info.price}
                    </s>{" "}
                    FREE
                  </>
                ) : (
                  <>
                    <GlomeIcon /> {info.price}
                  </>
                )}
              </span>
              <div className="flex gap-1.5">
                {equipped ? (
                  <Button size="sm" variant="panel" onClick={() => equip(kind, null)}>
                    Unequip
                  </Button>
                ) : has ? (
                  <Button size="sm" onClick={() => equip(kind, it.id)}>
                    Equip
                  </Button>
                ) : (
                  <Button size="sm" variant="sun" disabled={info.hidden} onClick={() => onBuy(kind, it.id)}>
                    {info.hidden ? "Off sale" : "Buy"}
                  </Button>
                )}
                {released && !info.hidden && (
                  <Button size="sm" variant="panel" title="Gift to a friend" onClick={() => onGift(itemKey(kind, it.id), it.name, info.price)}>
                    <Gift />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Limited Christmas items: sold until XMAS_ENDS, then only owners keep them. */
function ChristmasShelf({ kind, onBuy }: { kind: ItemKind; onBuy: (kind: ItemKind, id: string) => void }) {
  const { uid, me, isOwner } = useHorizon();
  const owned = useOwnedItems(uid);
  const equip = useEquip();
  useShopVersion();
  const items = catalog(kind).filter((it) => collectionOf(kind, it.id) === "xmas");
  if (!items.length) return null;
  const onSale = limitedOnSale();
  const daysLeft = Math.max(0, Math.ceil((XMAS_ENDS.getTime() - Date.now()) / 86_400_000));
  const endLabel = new Date(XMAS_ENDS.getTime() - 1).toLocaleDateString(undefined, { day: "numeric", month: "long" });
  return (
    <section className="hz-xmas-shelf mb-6 rounded-2xl border border-[#d0142c]/40 p-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display text-lg font-extrabold">First Christmas with Horizon</h2>
        <span className="rounded-full bg-[#d0142c] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-white">LIMITED</span>
        <span className="text-sm text-muted-foreground">
          {onSale
            ? `Leaves the shop after ${endLabel}${daysLeft <= 14 ? ` · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : ""}. Anything you buy is yours to keep.`
            : "Sold out for this year. If you got one, it's yours to keep."}
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        {items.map((it) => {
          const info = itemInfo(kind, it.id);
          const has = isOwner || owned.data?.includes(itemKey(kind, it.id));
          const equipped = me[KIND_COLUMN[kind]] === it.id;
          return (
            <div key={it.id} className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-sunk p-4 text-center">
              <span className={cn("text-[10px] font-extrabold tracking-widest", RARITY_CLASS[info.rarity])}>
                {info.rarity.toUpperCase()} · LIMITED
              </span>
              <div className="flex min-h-[72px] w-full items-center justify-center">
                <ItemPreview kind={kind} id={it.id} user={me} />
              </div>
              <b className="text-sm">{it.name}</b>
              <span className="flex items-center gap-1 text-sm font-bold text-sun">
                {isOwner ? (
                  <>
                    <s className="text-muted-foreground">
                      <GlomeIcon /> {info.price}
                    </s>{" "}
                    FREE
                  </>
                ) : (
                  <>
                    <GlomeIcon /> {info.price}
                  </>
                )}
              </span>
              {equipped ? (
                <Button size="sm" variant="panel" onClick={() => equip(kind, null)}>
                  Unequip
                </Button>
              ) : has ? (
                <Button size="sm" onClick={() => equip(kind, it.id)}>
                  Equip
                </Button>
              ) : onSale && !info.hidden ? (
                <Button size="sm" variant="sun" onClick={() => onBuy(kind, it.id)}>
                  Buy
                </Button>
              ) : (
                <Button size="sm" variant="panel" disabled>
                  Sold out
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Badges anyone can buy with Glomes, for themselves or as a gift. They show next to your name like earned badges. */
function BadgesTab({ onGift }: { onGift: (id: string, name: string, price: number) => void }) {
  const { uid, me, isOwner } = useHorizon();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const mine = activeBadges(me);
  const badgeWear = useBadgeWear();
  const shelf = (s: ShopBadgeShelf) => SHOP_BADGES.filter((b) => b.shop.shelf === s);
  const xmasOnSale = limitedOnSale();
  const endLabel = new Date(XMAS_ENDS.getTime() - 1).toLocaleDateString(undefined, { day: "numeric", month: "long" });

  async function buyBadge(id: string, name: string) {
    setBusy(id);
    const { error } = await supabase.rpc("buy_badge" as never, { _badge: id } as never);
    setBusy(null);
    if (error) {
      toast.error(/buy_badge|schema cache|PGRST202|isn't for sale/i.test(`${error.message} ${error.code}`) ? "Badges are almost ready. Check back soon!" : errMsg(error));
      return;
    }
    toast.success(`${name} badge unlocked! It now shows on your profile.`);
    await Promise.all([qc.invalidateQueries({ queryKey: ["wallet", uid] }), qc.invalidateQueries({ queryKey: ["profile", uid] })]);
  }

  const card = (b: (typeof SHOP_BADGES)[number]) => {
    const has = mine.includes(b.id);
    const onSale = shopBadgeOnSale(b);
    return (
      <div key={b.id} className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-sunk p-4 text-center">
        <span className={cn("text-[10px] font-extrabold tracking-widest", RARITY_CLASS[b.shop.rarity])}>
          {b.shop.rarity.toUpperCase()}
          {b.shop.until ? " · LIMITED" : ""}
        </span>
        <div className={cn("hz-neon-tile grid h-[84px] w-[84px] place-items-center rounded-2xl", b.colorClass)}>{b.icon("h-11 w-11")}</div>
        <b className="text-sm">{b.name}</b>
        <span className="text-xs text-muted-foreground">{b.description.replace(" Bought in the Glome Shop.", "")}</span>
        <span className="flex items-center gap-1 text-sm font-bold text-sun">
          {isOwner ? (
            <>
              <s className="text-muted-foreground">
                <GlomeIcon /> {b.shop.price}
              </s>{" "}
              FREE
            </>
          ) : (
            <>
              <GlomeIcon /> {b.shop.price}
            </>
          )}
        </span>
        <div className="flex items-center gap-2">
          {has ? (
            <Button size="sm" variant={badgeWear.wearing(b.id) ? "panel" : "default"} onClick={() => badgeWear.setWearing(b.id, !badgeWear.wearing(b.id))}>
              {badgeWear.wearing(b.id) ? "Take off" : "Put on"}
            </Button>
          ) : onSale ? (
            <Button size="sm" variant="sun" disabled={busy === b.id} onClick={() => buyBadge(b.id, b.name)}>
              Buy
            </Button>
          ) : (
            <Button size="sm" variant="panel" disabled>
              Sold out
            </Button>
          )}
          {onSale && (
            <Button size="sm" variant="panel" title="Gift to a friend" aria-label={`Gift ${b.name} to a friend`} onClick={() => onGift(b.id, b.name, b.shop.price)}>
              <Gift />
            </Button>
          )}
        </div>
      </div>
    );
  };
  const grid = "grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3";

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-1 font-display text-lg font-extrabold">Glome ranks</h2>
        <p className="mb-3 text-sm text-muted-foreground">Climb from Glome Recruit all the way to Glome Master. Buy once, keep forever. Ranks show next to your name and on your profile.</p>
        <div className={grid}>{shelf("rank").map(card)}</div>
      </section>
      <section className="hz-xmas-shelf rounded-2xl border border-[#d0142c]/40 p-4">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-display text-lg font-extrabold">🎄 Christmas badges</h2>
          <span className="rounded-full bg-[#d0142c] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-white">LIMITED</span>
          <span className="text-sm text-muted-foreground">
            {xmasOnSale ? `Leaves the shop after ${endLabel}. Yours to keep forever.` : "Sold out for this year. If you got one, it's yours to keep."}
          </span>
        </div>
        <div className={grid}>{shelf("xmas").map(card)}</div>
      </section>
    </div>
  );
}

function PlusTab({ onGift }: { onGift: () => void }) {
  const { uid, me, isOwner } = useHorizon();
  const qc = useQueryClient();
  const plus = me.user_badges.find((b) => b.badge === "plus");
  const active = activeBadges(me).includes("plus");

  async function buyPlus() {
    const { error } = await supabase.rpc("buy_plus");
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`HorizonPLUS active for ${PLUS_DAYS} more days!`);
    qc.invalidateQueries({ queryKey: ["wallet", uid] });
    qc.invalidateQueries({ queryKey: ["profile", uid] });
  }

  return (
    <div className="max-w-3xl space-y-6">
    <section className="border-b border-border pb-6">
      <div className="flex items-center gap-4">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-plus">
          <PlusBadgeIcon className="h-10 w-10" tier={plusTierFor(plus?.granted_at)} />
        </div>
        <div>
          <h2 className="flex items-center text-2xl font-extrabold">
            HorizonPLUS <PlusTag />
          </h2>
          <p className="text-muted-foreground">£{PLUS_GBP_MONTHLY} a month, or {PLUS_PRICE} Glomes for {PLUS_DAYS} days.</p>
        </div>
      </div>
      <ul className="mt-5 space-y-2 text-sm">
        <li>✦ Glowing HorizonPLUS badge on your profile</li>
        <li>✦ Gradient PLUS tag next to your name everywhere</li>
        <li>✦ Early access to new decorations, effects and frames</li>
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        {isOwner || (active && !plus?.expires_at) ? (
          <Button variant="panel" disabled>
            You have HorizonPLUS forever
          </Button>
        ) : (
          <>
            <Button variant="plus" disabled title="Card payments are coming soon">
              £{PLUS_GBP_MONTHLY} / month · coming soon
            </Button>
            <Button variant="panel" onClick={buyPlus}>
              {active ? "Extend" : "Get"} {PLUS_DAYS} days · <GlomeIcon /> {PLUS_PRICE}
            </Button>
          </>
        )}
        <Button variant="panel" onClick={onGift}>
          <Gift /> Gift PLUS
        </Button>
      </div>
      {active && plus?.expires_at && !isOwner && (
        <p className="mt-3 text-sm text-muted-foreground">Active until {new Date(plus.expires_at).toLocaleDateString()}</p>
      )}
    </section>
    <PlusMembershipBadges />
    </div>
  );
}

function GiftDialog({ gift, onClose }: { gift: { item: string; label: string; price: number } | null; onClose: () => void }) {
  const { uid, isOwner } = useHorizon();
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const [to, setTo] = useState("");
  const list = (friends.data ?? []).filter((f) => f.status === "accepted");

  async function send() {
    if (!gift || !to.trim()) { toast.error("Choose who to gift"); return; }
    const username = to.trim().replace(/^@/, "");
    const badge = gift.item.startsWith("badge:") ? gift.item.slice("badge:".length) : null;
    const { error } = badge
      ? await supabase.rpc("gift_badge" as never, { _username: username, _badge: badge } as never)
      : await supabase.rpc("send_gift", { _username: username, _item: gift.item });
    if (error) {
      const notReady = badge && /gift_badge|schema cache|PGRST202/i.test(`${error.message} ${error.code}`);
      toast.error(notReady ? "Badge gifting is almost ready. Check back soon!" : errMsg(error));
      return;
    }
    toast.success(`Gift sent to @${to.trim().replace(/^@/, "")}!`);
    qc.invalidateQueries({ queryKey: ["wallet", uid] });
    qc.invalidateQueries({ queryKey: ["gifts", uid] });
    setTo("");
    onClose();
  }

  return (
    <Dialog open={!!gift} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5" /> Gift {gift?.label}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Cost: <GlomeIcon /> {gift?.price} {isOwner && "(free for you)"}
        </p>
        {list.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {list.map((f) => (
              <button
                key={f.other.id}
                onClick={() => setTo(f.other.username)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  to === f.other.username ? "border-primary bg-accent" : "border-border bg-sunk hover:border-primary/50",
                )}
              >
                {f.other.display_name}
              </button>
            ))}
          </div>
        )}
        <Input value={to} onChange={(e) => setTo(e.target.value)} placeholder="or type a username" />
        <Button onClick={send}>Send gift</Button>
      </DialogContent>
    </Dialog>
  );
}

function GiftsTab() {
  const { uid } = useHorizon();
  const gifts = useQuery({
    queryKey: ["gifts", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gifts")
        .select("id, item_id, created_at, from_user, to_user, sender:profiles!gifts_from_user_fkey(username, display_name), receiver:profiles!gifts_to_user_fkey(username, display_name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const [giftGlomes, setGiftGlomes] = useState(false);
  // Duskfire's names come with its 3D code, so they only load for people who have such a gift
  const duskfire = useQuery({
    queryKey: ["duskfire-names"],
    queryFn: async () => (await import("@/lib/horizon/fps/catalog")).itemName,
    enabled: !!gifts.data?.some((g) => g.item_id.startsWith("duskfire:")),
    staleTime: Infinity,
  });
  const label = (item: string) => {
    if (item === "plus") return "HorizonPLUS (10 days)";
    if (item.startsWith("duskfire:")) return `${duskfire.data?.(item.slice("duskfire:".length)) ?? "An item"} in Duskfire`;
    const glomes = glomeGiftAmount(item);
    if (glomes !== null) return `${glomes.toLocaleString()} Glomes`;
    if (item.startsWith("badge:")) return `${findBadge(item.slice("badge:".length))?.name ?? "Shop"} badge`;
    const [kind, id] = item.split(":") as [ItemKind, string];
    const it = catalog(kind)?.find((x) => x.id === id);
    return `${it?.name ?? id} ${KIND_LABEL[kind]?.toLowerCase() ?? ""}`;
  };
  return (
    <div className="max-w-2xl space-y-2">
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-sunk p-4">
        <GlomeIcon className="h-8 w-8" />
        <div className="flex-1">
          <b>Gift Glomes</b>
          <p className="text-sm text-muted-foreground">Send some of your Glomes to a friend.</p>
        </div>
        <Button variant="sun" onClick={() => setGiftGlomes(true)}>
          <Gift /> Gift Glomes
        </Button>
      </div>
      <GiftGlomesDialog open={giftGlomes} onClose={() => setGiftGlomes(false)} />
      {!gifts.data?.length && (
        <p className="text-muted-foreground">No gifts yet. Send Glomes above, or use the gift button on a premium item, a shop badge or HorizonPLUS.</p>
      )}
      {(gifts.data ?? []).map((g) => {
        const sent = g.from_user === uid;
        const other = (sent ? g.receiver : g.sender) as { username: string; display_name: string } | null;
        return (
          <div key={g.id} className="flex items-center gap-3 rounded-2xl bg-sunk p-3">
            <Gift className={cn("h-5 w-5", sent ? "text-muted-foreground" : "text-sun")} />
            <div className="flex-1">
              <b>{label(g.item_id)}</b>
              <div className="text-sm text-muted-foreground">
                {sent ? "To" : "From"} {other?.display_name} (@{other?.username}) · {new Date(g.created_at).toLocaleString()}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
