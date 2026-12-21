// Admin decoration tools: give and take away cosmetics, reset what someone is wearing,
// and edit shop prices, rarity and whether an item is on sale.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, RotateCcw, Save, Search, Sparkles, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "./cosmetics";
import { ItemPreview } from "./items";
import { useHorizon } from "./app-context";
import { errMsg, PROFILE_SELECT, type HUser } from "@/lib/horizon/data";
import { loadShopRows, useShopVersion } from "@/lib/horizon/shop-rows";
import {
  catalog,
  isAdminOnly,
  ITEM_KINDS,
  canSeeItem,
  itemInfo,
  itemKey,
  KIND_LABEL,
  RARITY_CLASS,
  shopRow,
  type ItemKind,
  type Rarity,
} from "@/lib/cosmetics";

// The admin rpcs from docs/database/admin_decoration_tools.sql aren't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export const ADMIN_DECO_ALMOST_READY =
  "This tool is almost ready. It needs a quick database update first (admin_decoration_tools.sql).";

function isSetupMissing(e: { code?: string; message?: string } | null) {
  if (!e) return false;
  return (
    e.code === "PGRST202" ||
    e.code === "42883" ||
    e.code === "42703" ||
    /hidden|could not find the function/i.test(e.message ?? "")
  );
}

function rpcError(e: { code?: string; message?: string }) {
  return isSetupMissing(e) ? ADMIN_DECO_ALMOST_READY : errMsg(e);
}

const cleanName = (s: string) => s.trim().replace(/^@/, "").toLowerCase();

/** Items worth managing: anything sold, exclusive, or already in the shop table. */
/** Unreleased drops stay out of these tools for everyone but the true owner. */
function premiumItems(kind: ItemKind, isTrueOwner: boolean) {
  return catalog(kind).filter((it) => {
    if (isAdminOnly(kind, it.id) || !canSeeItem(kind, it.id, { isTrueOwner })) return false;
    const i = itemInfo(kind, it.id);
    return i.price > 0 || i.exclusive || !!shopRow(kind, it.id);
  });
}

function KindTabs({ kind, onChange }: { kind: ItemKind; onChange: (k: ItemKind) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ITEM_KINDS.map((k) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={cn(
            "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
            k === kind ? "border-primary bg-accent" : "border-border opacity-70 hover:opacity-100",
          )}
        >
          {KIND_LABEL[k]}s
        </button>
      ))}
    </div>
  );
}

// ---------- Give / take away / reset ----------
function MemberItems() {
  const { me, roles } = useHorizon();
  const qc = useQueryClient();
  useShopVersion();
  const [name, setName] = useState("");
  const [lookup, setLookup] = useState("");
  const [kind, setKind] = useState<ItemKind>("deco");
  const [busy, setBusy] = useState(false);

  const target = useQuery({
    queryKey: ["admin-deco-user", lookup],
    enabled: !!lookup,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("username", lookup)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as HUser | null) ?? null;
    },
  });

  const owned = useQuery({
    queryKey: ["admin-deco-owned", lookup],
    enabled: !!lookup && !!target.data,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db.rpc("admin_user_items", { _username: lookup });
      if (error) throw new Error(rpcError(error));
      return ((data ?? []) as { item_id: string }[]).map((r) => r.item_id);
    },
  });

  const u = target.data;
  const ownedSet = new Set(owned.data ?? []);
  const items = premiumItems(kind, roles.isTrueOwner);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["admin-deco-owned", lookup] });
    qc.invalidateQueries({ queryKey: ["admin-deco-user", lookup] });
    if (u) {
      qc.invalidateQueries({ queryKey: ["user", u.id] });
      qc.invalidateQueries({ queryKey: ["profile", u.id] });
      qc.invalidateQueries({ queryKey: ["items", u.id] });
    }
  }

  async function run(
    label: string,
    fn: () => PromiseLike<{ error: { code?: string; message?: string } | null }>,
  ) {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      toast.error(rpcError(error));
      return;
    }
    toast.success(label);
    refresh();
  }

  const give = (id: string, label: string) =>
    run(`Gave ${label} to @${lookup}`, () =>
      supabase.rpc("admin_give_item", { _username: lookup, _item: id }),
    );
  const take = (id: string, label: string) =>
    run(`Took ${label} from @${lookup}`, () =>
      db.rpc("admin_take_item", { _username: lookup, _item: id }),
    );
  const giveAll = () => {
    if (!confirm(`Give @${lookup} every shop item?`)) return;
    void run(`Gave every shop item to @${lookup}`, () =>
      supabase.rpc("admin_give_item", { _username: lookup, _item: "*" }),
    );
  };
  const reset = () => {
    if (!confirm(`Take off everything @${lookup} is wearing? They keep the items they own.`))
      return;
    void run(`Reset what @${lookup} is wearing`, () =>
      db.rpc("admin_clear_cosmetics", { _username: lookup }),
    );
  };

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setLookup(cleanName(name));
        }}
      >
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="username"
          className="w-56"
        />
        <Button type="submit" variant="panel" disabled={!name.trim()}>
          <Search className="h-4 w-4" /> Find member
        </Button>
      </form>

      {lookup && target.isFetched && !u && (
        <p className="text-sm text-muted-foreground">No member called @{lookup}.</p>
      )}

      {u && (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-3">
            <Avatar user={u} size={44} />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{u.display_name}</div>
              <div className="text-xs text-muted-foreground">
                @{u.username} ·{" "}
                {owned.isError
                  ? "owned items need the database update"
                  : `owns ${ownedSet.size} shop item${ownedSet.size === 1 ? "" : "s"}`}
              </div>
            </div>
            <Button size="sm" variant="panel" disabled={busy} onClick={giveAll}>
              <Gift className="h-4 w-4" /> Give everything
            </Button>
            <Button size="sm" variant="panel" disabled={busy} onClick={reset}>
              <RotateCcw className="h-4 w-4" /> Reset what they wear
            </Button>
          </div>
          {owned.isError && (
            <p className="text-xs text-muted-foreground">
              {ADMIN_DECO_ALMOST_READY} Giving still works.
            </p>
          )}

          <KindTabs kind={kind} onChange={setKind} />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
            {items.map((it) => {
              const key = itemKey(kind, it.id);
              const info = itemInfo(kind, it.id);
              const has = ownedSet.has(key);
              return (
                <div
                  key={it.id}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center",
                    has ? "border-primary" : "border-border",
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px] font-extrabold tracking-widest",
                      RARITY_CLASS[info.rarity],
                    )}
                  >
                    {info.rarity.toUpperCase()}
                  </span>
                  <div className="flex min-h-[64px] w-full items-center justify-center">
                    <ItemPreview kind={kind} id={it.id} user={u ?? me} />
                  </div>
                  <b className="text-xs leading-tight">{it.name}</b>
                  {has ? (
                    <Button
                      size="sm"
                      variant="panel"
                      disabled={busy}
                      onClick={() => take(key, it.name)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Take away
                    </Button>
                  ) : (
                    <Button size="sm" disabled={busy} onClick={() => give(key, it.name)}>
                      <Gift className="h-3.5 w-3.5" /> Give
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Shop editor ----------
type Draft = { price: string; rarity: Rarity; onSale: boolean; exclusive: boolean };

function draftFor(kind: ItemKind, id: string): Draft {
  const info = itemInfo(kind, id);
  const row = shopRow(kind, id);
  const rarity: Rarity =
    info.rarity === "Rare" || info.rarity === "Epic" || info.rarity === "Legendary"
      ? info.rarity
      : row && ["Rare", "Epic", "Legendary"].includes(row.rarity)
        ? (row.rarity as Rarity)
        : "Rare";
  return {
    price: String(info.exclusive ? (row?.price ?? 0) : info.price),
    rarity,
    onSale: !info.hidden,
    exclusive: info.exclusive,
  };
}

function ShopEditor() {
  const { me, isOwner, roles } = useHorizon();
  const version = useShopVersion();
  const [kind, setKind] = useState<ItemKind>("deco");
  const [show, setShow] = useState<"shop" | "free" | "all">("shop");
  const [q, setQ] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const rows = useMemo(() => {
    void version;
    const term = q.trim().toLowerCase();
    return catalog(kind).filter((it) => {
      if (isAdminOnly(kind, it.id) || !canSeeItem(kind, it.id, roles)) return false;
      const i = itemInfo(kind, it.id);
      const inShop = i.price > 0 || i.exclusive;
      if (show === "shop" && !inShop) return false;
      if (show === "free" && inShop) return false;
      return !term || it.name.toLowerCase().includes(term) || it.id.includes(term);
    });
  }, [kind, show, q, version, roles]);

  async function save(id: string, d: Draft) {
    const key = itemKey(kind, id);
    const price = Math.round(Number(d.price));
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      toast.error("Price must be between 0 and 100000");
      return;
    }
    setSaving(key);
    const { error } = await db.rpc("admin_set_shop_item", {
      _item: key,
      _price: price,
      _rarity: d.rarity,
      _hidden: !d.onSale,
      _exclusive: d.exclusive,
    });
    setSaving(null);
    if (error) {
      toast.error(rpcError(error));
      return;
    }
    await loadShopRows();
    setDrafts((all) => {
      const next = { ...all };
      delete next[key];
      return next;
    });
    toast.success(price === 0 && !d.exclusive ? "Saved. It's now free for everyone." : "Saved");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <KindTabs kind={kind} onChange={setKind} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["shop", "free", "all"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setShow(s)}
            className={cn(
              "rounded-lg px-2.5 py-1 text-xs font-semibold",
              s === show ? "bg-accent" : "opacity-70 hover:opacity-100",
            )}
          >
            {s === "shop" ? "In the shop" : s === "free" ? "Free items" : "Everything"}
          </button>
        ))}
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search items"
          className="ml-auto w-48"
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Price 0 makes an item free for everyone. Turning "On sale" off removes it from the shop, but
        people who own it keep it.
        {isOwner
          ? " Owner exclusive means only the owner and people you give it to can wear it."
          : ""}
      </p>
      <div className="space-y-1.5">
        {rows.map((it) => {
          const key = itemKey(kind, it.id);
          const d = drafts[key] ?? draftFor(kind, it.id);
          const dirty = !!drafts[key];
          const set = (patch: Partial<Draft>) =>
            setDrafts((all) => ({ ...all, [key]: { ...d, ...patch } }));
          const info = itemInfo(kind, it.id);
          return (
            <div key={it.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-card p-2">
              <div className="flex w-24 shrink-0 items-center justify-center">
                <ItemPreview kind={kind} id={it.id} user={me} />
              </div>
              <div className="min-w-[120px] flex-1">
                <div className="text-sm font-bold">{it.name}</div>
                <div
                  className={cn(
                    "text-[10px] font-extrabold tracking-widest",
                    RARITY_CLASS[info.rarity],
                  )}
                >
                  {info.rarity.toUpperCase()}
                  {info.hidden ? " · OFF SALE" : ""}
                </div>
              </div>
              <label className="flex items-center gap-1 text-xs">
                Price
                <Input
                  value={d.price}
                  onChange={(e) => set({ price: e.target.value })}
                  type="number"
                  min={0}
                  max={100000}
                  className="h-8 w-24"
                />
              </label>
              <select
                value={d.rarity}
                onChange={(e) => set({ rarity: e.target.value as Rarity })}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option>Rare</option>
                <option>Epic</option>
                <option>Legendary</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs">
                <Switch checked={d.onSale} onCheckedChange={(v) => set({ onSale: v })} /> On sale
              </label>
              {isOwner && (
                <label className="flex items-center gap-1.5 text-xs">
                  <Switch checked={d.exclusive} onCheckedChange={(v) => set({ exclusive: v })} />{" "}
                  Owner exclusive
                </label>
              )}
              <Button size="sm" disabled={!dirty || saving === key} onClick={() => save(it.id, d)}>
                <Save className="h-3.5 w-3.5" /> Save
              </Button>
            </div>
          );
        })}
        {!rows.length && <p className="text-sm text-muted-foreground">Nothing here.</p>}
      </div>
    </div>
  );
}

export function AdminDecorationTools() {
  const [tab, setTab] = useState<"members" | "shop">("members");
  return (
    <section className="max-w-4xl rounded-2xl bg-sunk p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="flex items-center gap-2 font-bold">
          <Sparkles className="h-4 w-4" /> Decorations
        </h3>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant={tab === "members" ? "default" : "panel"}
            onClick={() => setTab("members")}
          >
            <Gift className="h-4 w-4" /> Give &amp; take
          </Button>
          <Button
            size="sm"
            variant={tab === "shop" ? "default" : "panel"}
            onClick={() => setTab("shop")}
          >
            <Store className="h-4 w-4" /> Shop editor
          </Button>
        </div>
      </div>
      <div className="mt-3">{tab === "members" ? <MemberItems /> : <ShopEditor />}</div>
    </section>
  );
}
