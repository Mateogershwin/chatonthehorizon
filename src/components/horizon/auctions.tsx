// The Horizon Auction House (Community > Auction House): one-of-a-kind relic decorations
// auctioned for Glomes. All the money rules run in the database (docs/database/glome_auctions.sql).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Clock, Crown, Gavel, History, Lock, Plus, Sparkles, Trophy, User, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, GlomeIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, useWallet, type HUser } from "@/lib/horizon/data";
import { RELIC_LORE, RELICS, type Decoration } from "@/lib/cosmetics";
import {
  AUCTION_DURATIONS,
  auctioneerCall,
  auctionPhase,
  bidCost,
  bidProblem,
  countdownParts,
  isAuctionsMissing,
  minNextBid,
  msLeft,
  quickBids,
  relicIdOf,
  sortAuctions,
  type Auction,
  type AuctionBid,
} from "@/lib/horizon/auctions";

// The auction tables come from glome_auctions.sql, which isn't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

type Person = Pick<HUser, "id" | "username" | "display_name" | "avatar_url" | "decoration">;

const relicOf = (itemId: string): Decoration | undefined =>
  RELICS.find((r) => r.id === relicIdOf(itemId));

/** Ticks every second so countdowns stay live. */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Loads a few profiles by id for avatars and names. */
function usePeople(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => !!x))].sort();
  return useQuery({
    queryKey: ["auction-people", list],
    enabled: list.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, decoration")
        .in("id", list);
      if (error) throw error;
      return new Map(((data ?? []) as Person[]).map((p) => [p.id, p]));
    },
  });
}

export function AuctionHouse() {
  const { uid, isAdmin, isOwner } = useHorizon();
  const qc = useQueryClient();
  const now = useNow();
  const [openId, setOpenId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const canRun = isAdmin || isOwner;

  const auctions = useQuery({
    queryKey: ["auctions"],
    queryFn: async () => {
      const { data, error } = await db
        .from("auctions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Auction[];
    },
  });
  const owners = useQuery({
    queryKey: ["relic-owners"],
    queryFn: async () => {
      const { data, error } = await db.rpc("relic_owners");
      if (error) throw error;
      return new Map(
        ((data ?? []) as { item_id: string; user_id: string }[]).map((r) => [r.item_id, r.user_id]),
      );
    },
  });
  const missing = isAuctionsMissing(auctions.error) || isAuctionsMissing(owners.error);

  // Live: new bids and changes show for everyone watching.
  useEffect(() => {
    const ch = supabase
      .channel("auction-house")
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "auctions" }, () => {
        void qc.invalidateQueries({ queryKey: ["auctions"] });
        void qc.invalidateQueries({ queryKey: ["relic-owners"] });
      })
      .on(
        "postgres_changes" as never,
        { event: "INSERT", schema: "public", table: "auction_bids" },
        (p: { new?: AuctionBid }) => {
          if (p.new?.auction_id)
            void qc.invalidateQueries({ queryKey: ["auction-bids", p.new.auction_id] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [qc]);

  // Tell me when someone outbids me.
  const lastTop = useRef(new Map<string, string | null>());
  useEffect(() => {
    for (const a of auctions.data ?? []) {
      const before = lastTop.current.get(a.id);
      if (before === uid && a.top_bidder !== uid && a.status === "live") {
        toast(`You've been outbid on ${relicOf(a.item_id)?.name ?? "a relic"}`, {
          description: "Your Glomes are back in your wallet.",
          action: { label: "Bid again", onClick: () => setOpenId(a.id) },
        });
        void qc.invalidateQueries({ queryKey: ["wallet", uid] });
      }
      if (before === uid && a.status === "sold" && a.top_bidder === uid) {
        toast.success(`You won ${relicOf(a.item_id)?.name ?? "the relic"}!`, {
          description: "Wear it from Settings > Decorations.",
        });
        void qc.invalidateQueries({ queryKey: ["items", uid] });
      }
      lastTop.current.set(a.id, a.top_bidder);
    }
  }, [auctions.data, uid, qc]);

  // Close finished auctions. Any open app can do it, so no timer is needed in the database.
  const settling = useRef(false);
  const due = (auctions.data ?? []).some((a) => auctionPhase(a, now) === "closing");
  useEffect(() => {
    if (!due || settling.current) return;
    settling.current = true;
    void (async () => {
      try {
        await db.rpc("settle_auctions");
        await qc.invalidateQueries({ queryKey: ["auctions"] });
        await qc.invalidateQueries({ queryKey: ["relic-owners"] });
        await qc.invalidateQueries({ queryKey: ["items", uid] });
      } finally {
        setTimeout(() => (settling.current = false), 3000);
      }
    })();
  }, [due, qc, uid]);

  const sorted = useMemo(() => sortAuctions(auctions.data ?? [], now), [auctions.data, now]);
  const live = sorted.filter((a) => ["live", "closing"].includes(auctionPhase(a, now)));
  const upcoming = sorted.filter((a) => auctionPhase(a, now) === "upcoming");
  const sold = sorted.filter((a) => a.status === "sold");
  const featured = live[0];
  const people = usePeople([
    ...sorted.map((a) => a.top_bidder),
    ...[...(owners.data?.values() ?? [])],
  ]);
  const held = live.filter((a) => a.top_bidder === uid).reduce((n, a) => n + (a.top_bid ?? 0), 0);
  const openAuction = sorted.find((a) => a.id === openId) ?? null;
  const vaultLeft = RELICS.filter((r) => !owners.data?.has(`deco:${r.id}`)).length;

  return (
    <section className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header className="hz-auction-hero relative overflow-hidden rounded-3xl border border-[#ffd36e]/30 p-6 md:p-8">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.3em] text-[#ffd36e]">
              <Gavel className="h-4 w-4" /> Est. 2026
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-white md:text-4xl">
              The Horizon Auction House
            </h1>
            <p className="mt-1 max-w-xl text-sm text-white/70">
              One-of-a-kind relics, bid for with Glomes. Only one of each will ever exist. Outbid?
              Your Glomes come straight back.
            </p>
          </div>
          {canRun && !missing && (
            <Button variant="sun" onClick={() => setStarting(true)}>
              <Plus className="h-4 w-4" /> Start an auction
            </Button>
          )}
        </div>
        <div className="relative z-10 mt-5 flex flex-wrap gap-2 text-sm">
          <Stat label="Live now" value={live.length} />
          <Stat label="Relics in the vault" value={`${vaultLeft} of ${RELICS.length}`} />
          {held > 0 && (
            <Stat
              label="Your Glomes on bids"
              value={
                <span className="inline-flex items-center gap-1">
                  <GlomeIcon /> {held.toLocaleString()}
                </span>
              }
            />
          )}
        </div>
      </header>

      {missing && (
        <p className="rounded-2xl border border-[#ffd36e]/30 bg-sunk p-5 text-center text-muted-foreground">
          The Auction House is almost ready. Bidding switches on once glome_auctions.sql has been
          run. You can already preview the relics below.
        </p>
      )}
      {auctions.error && !missing && (
        <p className="text-center text-destructive">{errMsg(auctions.error)}</p>
      )}

      {featured && <AuctionStage auction={featured} now={now} people={people.data} featured />}

      {!missing && auctions.isSuccess && !featured && (
        <div className="rounded-3xl border border-dashed border-border bg-sunk/60 p-8 text-center">
          <Gavel className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-display text-lg font-bold">The gavel is resting</p>
          <p className="text-sm text-muted-foreground">
            {upcoming.length
              ? "The next auction is coming up soon. Keep your Glomes ready."
              : "No auctions are running right now. Check back soon."}
          </p>
        </div>
      )}

      {(live.length > 1 || upcoming.length > 0) && (
        <div>
          <SectionTitle icon={<Clock className="h-4 w-4" />}>
            {live.length > 1 ? "More on the block" : "Coming up"}
          </SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...live.slice(1), ...upcoming].map((a) => (
              <AuctionCard
                key={a.id}
                auction={a}
                now={now}
                people={people.data}
                onOpen={() => setOpenId(a.id)}
              />
            ))}
          </div>
        </div>
      )}

      <div>
        <SectionTitle icon={<Sparkles className="h-4 w-4" />}>The relic vault</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {RELICS.map((r) => {
            const ownerId = owners.data?.get(`deco:${r.id}`);
            const owner = ownerId ? people.data?.get(ownerId) : undefined;
            const onBlock =
              live.find((a) => relicIdOf(a.item_id) === r.id) ??
              upcoming.find((a) => relicIdOf(a.item_id) === r.id);
            return (
              <button
                key={r.id}
                onClick={() => (onBlock ? setOpenId(onBlock.id) : undefined)}
                className={cn(
                  "hz-relic-tile group relative flex flex-col items-center gap-2 overflow-hidden rounded-2xl border border-border p-4 text-center transition",
                  onBlock && "hover:-translate-y-0.5 hover:border-[#ffd36e]/60",
                )}
              >
                <div className="hz-relic-glow" />
                <div className="relative grid h-24 place-items-center">
                  <Avatar
                    user={{ display_name: "✦", avatar_url: null, decoration: r.id }}
                    size={64}
                  />
                </div>
                <span className="relative font-display text-sm font-bold">{r.name}</span>
                <span className="relative text-[10px] font-extrabold tracking-widest text-[#ff6bd5]">
                  MYTHIC · 1 OF 1
                </span>
                <span className="relative text-xs text-muted-foreground">
                  {owner ? (
                    <span className="inline-flex items-center gap-1">
                      <Crown className="h-3 w-3 text-sun" /> Won by {owner.display_name}
                    </span>
                  ) : ownerId ? (
                    "Has an owner"
                  ) : onBlock ? (
                    <span className="font-bold text-[#ffd36e]">
                      {auctionPhase(onBlock, now) === "upcoming"
                        ? "Auction coming up"
                        : "On the block now"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" /> Sealed in the vault
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {sold.length > 0 && (
        <div>
          <SectionTitle icon={<Trophy className="h-4 w-4" />}>Hall of winners</SectionTitle>
          <ol className="space-y-2">
            {sold.slice(0, 20).map((a) => (
              <WinnerRow
                key={a.id}
                auction={a}
                winner={a.top_bidder ? people.data?.get(a.top_bidder) : undefined}
              />
            ))}
          </ol>
        </div>
      )}

      <Dialog open={!!openAuction} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[100dvh] max-w-3xl overflow-y-auto border-[#ffd36e]/30 p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>
              {openAuction ? relicOf(openAuction.item_id)?.name : "Auction"}
            </DialogTitle>
            <DialogDescription>Bid on this relic with Glomes.</DialogDescription>
          </DialogHeader>
          {openAuction && <AuctionStage auction={openAuction} now={now} people={people.data} />}
        </DialogContent>
      </Dialog>

      {canRun && (
        <StartAuctionDialog
          open={starting}
          onOpenChange={setStarting}
          taken={
            new Set([
              ...(owners.data?.keys() ?? []),
              ...live.map((a) => a.item_id),
              ...upcoming.map((a) => a.item_id),
            ])
          }
        />
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-white/80 backdrop-blur">
      {label}: <b className="text-white">{value}</b>
    </span>
  );
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-[0.2em] text-[#ffd36e]">
      {icon} {children}
    </h2>
  );
}

function Countdown({ ms, urgent, compact }: { ms: number; urgent?: boolean; compact?: boolean }) {
  const p = countdownParts(ms);
  const cells =
    p.d > 0
      ? [
          ["d", p.d],
          ["h", p.h],
          ["m", p.m],
        ]
      : [
          ["h", p.h],
          ["m", p.m],
          ["s", p.s],
        ];
  return (
    <div className={cn("flex gap-1.5", urgent && "hz-auction-urgent")}>
      {cells.map(([u, v]) => (
        <div
          key={u as string}
          className={cn(
            "rounded-lg border text-center",
            compact ? "min-w-9 px-1.5 py-0.5" : "min-w-14 px-2 py-1.5",
            urgent ? "border-red-400/60 bg-red-500/15" : "border-white/15 bg-black/35",
          )}
        >
          <div
            className={cn(
              "font-mono font-extrabold tabular-nums",
              compact ? "text-sm" : "text-2xl",
              urgent ? "text-red-300" : "text-white",
            )}
          >
            {String(v).padStart(2, "0")}
            {compact && <span className="text-[10px] font-bold text-white/50">{u}</span>}
          </div>
          {!compact && (
            <div className="text-[10px] font-bold uppercase tracking-widest text-white/50">{u}</div>
          )}
        </div>
      ))}
    </div>
  );
}

/** The big bidding view: relic on a lit pedestal, countdown, bids and history. */
function AuctionStage({
  auction: a,
  now,
  people,
  featured,
}: {
  auction: Auction;
  now: number;
  people?: Map<string, Person> | undefined;
  featured?: boolean | undefined;
}) {
  const { uid, me, isAdmin, isOwner, openProfile } = useHorizon();
  const qc = useQueryClient();
  const wallet = useWallet(uid);
  const relic = relicOf(a.item_id);
  const phase = auctionPhase(a, now);
  const left = msLeft(a, now);
  const call = phase === "live" || phase === "closing" ? auctioneerCall(left) : null;
  const urgent = (phase === "live" || phase === "closing") && left <= 2 * 60 * 1000;
  const [onMe, setOnMe] = useState(false);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const top = a.top_bidder ? people?.get(a.top_bidder) : undefined;
  const winning = a.top_bidder === uid;
  const glomes = wallet.data?.glomes ?? 0;
  const open = phase === "live";

  const bids = useQuery({
    queryKey: ["auction-bids", a.id],
    queryFn: async () => {
      const { data, error } = await db
        .from("auction_bids")
        .select("*")
        .eq("auction_id", a.id)
        .order("created_at", { ascending: false })
        .limit(12);
      if (error) throw error;
      return (data ?? []) as AuctionBid[];
    },
  });
  const bidders = usePeople((bids.data ?? []).map((b) => b.user_id));

  async function bid(amount: number) {
    if (isOwner) {
      toast("The owner has unlimited Glomes, so the owner can't bid");
      return;
    }
    const problem = bidProblem(amount, a, { uid, wallet: glomes });
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(true);
    const { error } = await db.rpc("place_bid", { _auction: a.id, _amount: amount });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    setCustom("");
    toast.success(`You're the top bidder at ${amount.toLocaleString()} Glomes`);
    void qc.invalidateQueries({ queryKey: ["auctions"] });
    void qc.invalidateQueries({ queryKey: ["auction-bids", a.id] });
    void qc.invalidateQueries({ queryKey: ["wallet", uid] });
  }

  async function cancel() {
    if (!confirmCancel()) return;
    const { error } = await db.rpc("admin_cancel_auction", { _auction: a.id });
    if (error) toast.error(errMsg(error));
    else {
      toast.success("Auction cancelled. The top bidder got their Glomes back.");
      void qc.invalidateQueries({ queryKey: ["auctions"] });
    }
  }
  const [confirming, setConfirming] = useState(false);
  function confirmCancel() {
    if (confirming) return true;
    setConfirming(true);
    toast("Tap Cancel auction again to confirm");
    setTimeout(() => setConfirming(false), 4000);
    return false;
  }

  const customNum = Number(custom.replace(/[,\s]/g, ""));
  const customCost = custom ? bidCost(customNum, a, uid) : 0;

  return (
    <div
      className={cn(
        "hz-auction-stage relative overflow-hidden",
        featured ? "rounded-3xl border border-[#ffd36e]/30" : "",
      )}
    >
      <div className="relative grid gap-6 p-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:p-7">
        {/* Showcase */}
        <div className="flex flex-col items-center">
          <div className="hz-showcase relative grid h-64 w-full place-items-center">
            <div className="hz-showcase-rays" />
            <div className="hz-showcase-beam" />
            <div className="relative z-10 -mt-6">
              {relic && (
                <Avatar
                  user={onMe ? me : { display_name: "✦", avatar_url: null, decoration: relic.id }}
                  decoration={relic.id}
                  size={132}
                />
              )}
            </div>
            <div className="hz-pedestal" />
          </div>
          <div className="mt-2 flex rounded-full border border-white/15 bg-black/30 p-0.5 text-xs font-bold">
            <button
              onClick={() => setOnMe(false)}
              className={cn(
                "rounded-full px-3 py-1 transition",
                !onMe ? "bg-[#ffd36e] text-black" : "text-white/70",
              )}
            >
              On display
            </button>
            <button
              onClick={() => setOnMe(true)}
              className={cn(
                "flex items-center gap-1 rounded-full px-3 py-1 transition",
                onMe ? "bg-[#ffd36e] text-black" : "text-white/70",
              )}
            >
              <User className="h-3 w-3" /> Try it on
            </button>
          </div>
        </div>

        {/* Bidding */}
        <div className="min-w-0 space-y-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="hz-mythic-chip rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.2em]">
                MYTHIC · 1 OF 1
              </span>
              {phase === "upcoming" && (
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-extrabold tracking-widest">
                  COMING UP
                </span>
              )}
              {phase === "sold" && (
                <span className="rounded-full bg-[#ffd36e] px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-black">
                  SOLD
                </span>
              )}
              {(phase === "unsold" || phase === "cancelled") && (
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-extrabold tracking-widest">
                  {phase.toUpperCase()}
                </span>
              )}
            </div>
            <h2 className="hz-relic-name mt-2 font-display text-3xl font-extrabold leading-tight md:text-4xl">
              {relic?.name ?? "Unknown relic"}
            </h2>
            {relic && <p className="mt-1 text-sm italic text-white/65">“{RELIC_LORE[relic.id]}”</p>}
          </div>

          {(phase === "live" || phase === "closing" || phase === "upcoming") && (
            <div>
              <div className="mb-1 text-xs font-bold uppercase tracking-widest text-white/50">
                {phase === "upcoming" ? "Opens in" : "Ends in"}
              </div>
              <Countdown ms={left} urgent={urgent} />
              {call && (
                <div
                  className={cn(
                    "mt-1.5 text-sm font-extrabold",
                    left <= 30_000 ? "text-red-300" : "text-[#ffd36e]",
                  )}
                >
                  {call}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-black/35 p-4">
            <div className="text-xs font-bold uppercase tracking-widest text-white/50">
              {a.top_bid ? (phase === "sold" ? "Winning bid" : "Current bid") : "Starting bid"}
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-display text-4xl font-extrabold text-[#ffd36e]">
              <GlomeIcon className="h-7 w-7" /> {(a.top_bid ?? a.start_bid).toLocaleString()}
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm text-white/70">
              {top ? (
                <>
                  <button
                    onClick={() => openProfile(top.id)}
                    className="flex items-center gap-2 hover:text-white"
                  >
                    <Avatar user={top} size={26} />
                    <b>{winning ? "You" : top.display_name}</b>
                  </button>
                  {winning && phase === "live" && (
                    <span className="rounded-full bg-online/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-online">
                      You're winning
                    </span>
                  )}
                  <span className="text-white/40">
                    · {a.bid_count} {a.bid_count === 1 ? "bid" : "bids"}
                  </span>
                </>
              ) : (
                <span>No bids yet. Be the first.</span>
              )}
            </div>
          </div>

          {open && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {quickBids(a).map((n) => (
                  <Button
                    key={n}
                    variant={n === minNextBid(a) ? "sun" : "panel"}
                    disabled={busy}
                    onClick={() => bid(n)}
                    className="gap-1"
                  >
                    <Gavel className="h-4 w-4" /> {n.toLocaleString()}
                  </Button>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void bid(customNum);
                }}
              >
                <Input
                  inputMode="numeric"
                  placeholder={`${minNextBid(a).toLocaleString()} or more`}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  className="border-white/15 bg-black/30 text-white"
                />
                <Button type="submit" variant="panel" disabled={busy || !custom}>
                  Bid
                </Button>
              </form>
              <p className="text-xs text-white/50">
                You have <GlomeIcon className="inline h-3 w-3" /> {glomes.toLocaleString()}.{" "}
                {custom && customNum > 0
                  ? `This bid takes ${customCost.toLocaleString()} now. `
                  : ""}
                Your bid is held, and comes straight back if someone outbids you. Bids in the last 2
                minutes add time.
              </p>
            </div>
          )}
          {phase === "sold" && top && (
            <p className="flex items-center gap-2 text-sm text-white/75">
              <Trophy className="h-4 w-4 text-[#ffd36e]" />{" "}
              {winning
                ? "You won this relic! Wear it from Settings."
                : `${top.display_name} won this relic.`}
            </p>
          )}

          {(bids.data?.length ?? 0) > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-white/50">
                <History className="h-3.5 w-3.5" /> Bid history
              </div>
              <ol className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {bids.data!.map((b, i) => {
                  const p = b.user_id ? bidders.data?.get(b.user_id) : undefined;
                  return (
                    <li
                      key={b.id}
                      className={cn(
                        "flex items-center gap-2 rounded-xl px-2 py-1 text-sm",
                        i === 0 ? "bg-[#ffd36e]/10" : "bg-black/20",
                      )}
                    >
                      {p ? (
                        <Avatar user={p} size={22} />
                      ) : (
                        <span className="h-[22px] w-[22px] rounded-full bg-white/10" />
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {b.user_id === uid ? "You" : (p?.display_name ?? "Someone")}
                      </span>
                      <span className="flex items-center gap-1 font-bold tabular-nums text-[#ffd36e]">
                        <GlomeIcon className="h-3.5 w-3.5" /> {b.amount.toLocaleString()}
                      </span>
                      <span className="w-14 text-right text-[11px] text-white/40">
                        {ago(b.created_at, now)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {(isAdmin || isOwner) && (phase === "live" || phase === "upcoming") && (
            <button
              onClick={cancel}
              className="flex items-center gap-1 text-xs font-bold text-red-300/80 hover:text-red-300"
            >
              <X className="h-3.5 w-3.5" /> Cancel auction{confirming ? " (tap again)" : ""}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function AuctionCard({
  auction: a,
  now,
  people,
  onOpen,
}: {
  auction: Auction;
  now: number;
  people?: Map<string, Person> | undefined;
  onOpen: () => void;
}) {
  const { uid } = useHorizon();
  const relic = relicOf(a.item_id);
  const phase = auctionPhase(a, now);
  const left = msLeft(a, now);
  const top = a.top_bidder ? people?.get(a.top_bidder) : undefined;
  return (
    <button
      onClick={onOpen}
      className="hz-auction-card group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#ffd36e]/20 p-4 text-left text-white transition hover:-translate-y-0.5 hover:border-[#ffd36e]/60"
    >
      <div className="grid h-20 w-20 shrink-0 place-items-center">
        {relic && (
          <Avatar user={{ display_name: "✦", avatar_url: null, decoration: relic.id }} size={56} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-display font-bold">{relic?.name}</div>
        <div className="mt-0.5 flex items-center gap-1 font-bold text-[#ffd36e]">
          <GlomeIcon className="h-4 w-4" /> {(a.top_bid ?? a.start_bid).toLocaleString()}
          <span className="ml-1 truncate text-xs font-normal text-white/50">
            {top
              ? a.top_bidder === uid
                ? "you lead"
                : top.display_name
              : phase === "upcoming"
                ? "starting bid"
                : "no bids yet"}
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-white/60">
          {phase === "upcoming" ? "Opens in" : "Ends in"}{" "}
          <Countdown ms={left} compact urgent={phase === "live" && left <= 120_000} />
        </div>
      </div>
    </button>
  );
}

function WinnerRow({ auction: a, winner }: { auction: Auction; winner?: Person | undefined }) {
  const { openProfile } = useHorizon();
  const relic = relicOf(a.item_id);
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-[#ffd36e]/15 bg-sunk px-3 py-2">
      <button onClick={() => winner && openProfile(winner.id)} className="shrink-0">
        {winner ? (
          <Avatar user={winner} decoration={relic?.id ?? null} size={40} />
        ) : (
          <span className="block h-10 w-10 rounded-full bg-panel" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">{winner?.display_name ?? "Someone"}</div>
        <div className="truncate text-xs text-muted-foreground">
          won {relic?.name ?? "a relic"} ·{" "}
          {new Date(a.settled_at ?? a.ends_at).toLocaleDateString()}
        </div>
      </div>
      <span className="flex items-center gap-1 font-display font-bold text-[#ffd36e]">
        <GlomeIcon /> {(a.top_bid ?? 0).toLocaleString()}
      </span>
    </li>
  );
}

/** Owner/admin form: choose a relic from the vault, a starting bid and how long it runs. */
function StartAuctionDialog({
  open,
  onOpenChange,
  taken,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  taken: Set<string>;
}) {
  const qc = useQueryClient();
  const free = RELICS.filter((r) => !taken.has(`deco:${r.id}`));
  const [relic, setRelic] = useState<string | null>(null);
  const [startBid, setStartBid] = useState("1000");
  const [minutes, setMinutes] = useState<number>(60 * 24);
  const [later, setLater] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setRelic(free[0]?.id ?? null);
      setLater("");
    }
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function start() {
    const bid = Number(startBid);
    if (!relic) {
      toast.error("Pick a relic");
      return;
    }
    if (!Number.isInteger(bid) || bid < 1) {
      toast.error("Enter a starting bid in whole Glomes");
      return;
    }
    setBusy(true);
    const { error } = await db.rpc("admin_start_auction", {
      _item: `deco:${relic}`,
      _start_bid: bid,
      _minutes: minutes,
      _starts_at: later ? new Date(later).toISOString() : null,
    });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(later ? "Auction scheduled" : "The auction is live!");
    void qc.invalidateQueries({ queryKey: ["auctions"] });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[100dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gavel className="h-5 w-5 text-sun" /> Start an auction
          </DialogTitle>
          <DialogDescription>
            Each relic can only be won once. The winner keeps it for good.
          </DialogDescription>
        </DialogHeader>
        {free.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Every relic has been won or is already up for auction.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {free.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRelic(r.id)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border-2 bg-sunk p-2 text-[11px] font-semibold",
                    relic === r.id ? "border-primary" : "border-transparent",
                  )}
                >
                  <span className="grid h-14 place-items-center">
                    <Avatar
                      user={{ display_name: "✦", avatar_url: null, decoration: r.id }}
                      size={38}
                    />
                  </span>
                  {r.name}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="au-start">Starting bid (Glomes)</Label>
              <Input
                id="au-start"
                inputMode="numeric"
                value={startBid}
                onChange={(e) => setStartBid(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Runs for</Label>
              <div className="flex flex-wrap gap-1.5">
                {AUCTION_DURATIONS.map((d) => (
                  <button
                    key={d.minutes}
                    onClick={() => setMinutes(d.minutes)}
                    className={cn(
                      "rounded-full px-3 py-1 text-sm font-bold",
                      minutes === d.minutes
                        ? "bg-gradient-active"
                        : "bg-sunk text-muted-foreground",
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="au-later">Start later (optional)</Label>
              <Input
                id="au-later"
                type="datetime-local"
                value={later}
                onChange={(e) => setLater(e.target.value)}
              />
            </div>
            <Button variant="sun" className="w-full" disabled={busy || !relic} onClick={start}>
              <Gavel className="h-4 w-4" /> {later ? "Schedule auction" : "Start auction now"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
