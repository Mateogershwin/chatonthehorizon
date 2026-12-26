/** The Game Pass page: what each pass gives you, and the buttons that buy one with Glomes. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { GiftButton, GiftDialog, type Present } from "@/components/horizon/fps-gift";
import { Picture, duskfireKey } from "@/components/horizon/fps-lobby";
import { PlayerName } from "@/components/horizon/fps-ranks";
import { errMsg, useWallet } from "@/lib/horizon/data";
import {
  PASSES,
  PASS_IDS,
  passItem,
  passPrice,
  type Pass,
  type PassId,
} from "@/lib/horizon/fps/passes";
import { buyPass, isMissingDuskfire } from "@/lib/horizon/fps/rewards";
import { LOOKS, itemOf, type LookId } from "@/lib/horizon/fps/skins";
import type { Studio } from "@/lib/horizon/fps/thumbs";
import { gearName } from "@/lib/horizon/fps/weapons";

const STYLE: Record<PassId, { card: string; buy: string }> = {
  prime: {
    card: "border-sky-200/50 from-sky-300/20",
    buy: "bg-gradient-to-b from-white to-sky-300 text-slate-900",
  },
  aurum: {
    card: "border-amber-300/60 from-amber-400/25",
    buy: "bg-gradient-to-b from-amber-200 to-amber-500 text-amber-950",
  },
};

export function PassPage({
  uid,
  name,
  owned,
  found,
  studio,
  onWear,
}: {
  uid: string | null | undefined;
  name: string;
  /** What they can use. */
  owned: readonly string[];
  /** What they've bought, which decides the price. */
  found: readonly string[];
  studio: Studio | null;
  onWear: (look: LookId) => void;
}) {
  const qc = useQueryClient();
  const { data: wallet } = useWallet(uid ?? "");
  const glomes = wallet?.glomes ?? 0;
  const [asking, setAsking] = useState<PassId | null>(null);
  const [gift, setGift] = useState<Present | null>(null);
  const [busy, setBusy] = useState(false);

  const buy = async (p: Pass) => {
    if (asking !== p.id) return setAsking(p.id);
    setBusy(true);
    try {
      await buyPass(p.id);
      toast.success(`The ${p.name} is yours`, {
        action: { label: `Use ${LOOKS[p.looks[0]!].name}`, onClick: () => onWear(p.looks[0]!) },
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: duskfireKey(uid) }),
        qc.invalidateQueries({ queryKey: ["wallet", uid] }),
        qc.invalidateQueries({ queryKey: ["glome-leaderboard"] }),
        qc.invalidateQueries({ queryKey: ["duskfire-leaders"] }),
      ]);
    } catch (e) {
      toast.error(isMissingDuskfire(e) ? "Passes are almost ready. Try again soon." : errMsg(e));
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="font-display text-2xl font-extrabold">Game Pass</h2>
        {uid && (
          <span className="ml-auto inline-flex items-center gap-1 text-sm font-bold tabular-nums">
            You have <GlomeIcon className="h-4 w-4" /> {glomes}
          </span>
        )}
      </div>
      <p className="mb-4 text-sm text-white/75">
        Pay once with Glomes and keep it forever. Everyone sees your name tag in the lobby and on
        the leaderboard. The skins hit just as hard as any other weapon.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {PASS_IDS.map((id) => {
          const p = PASSES[id];
          const mine = owned.includes(passItem(id));
          const price = passPrice(id, found);
          const looks = id === "aurum" ? [...p.looks, ...PASSES.prime.looks] : p.looks;
          return (
            <article
              key={id}
              aria-label={p.name}
              className={cn(
                "rounded-3xl border-2 bg-white/5 bg-gradient-to-b to-transparent p-4 md:p-5",
                STYLE[id].card,
              )}
            >
              <h3 className="font-display text-3xl font-black">{p.name}</h3>
              <p className="mt-1 text-sm text-white/80">{p.blurb}</p>
              <div className="my-4 flex min-h-20 items-center justify-center rounded-2xl bg-[#120b1c]/70 p-4 text-2xl md:text-3xl">
                <PlayerName name={name} pass={id} />
              </div>
              <ul
                className={cn(
                  "grid grid-cols-2 gap-2",
                  looks.length === 3
                    ? "sm:grid-cols-3"
                    : "sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4",
                )}
              >
                {looks.map((l) => {
                  const has = owned.includes(itemOf(l));
                  const on = LOOKS[l].weapon ?? LOOKS[l].gear!;
                  return (
                    <li key={l} className="flex flex-col rounded-2xl bg-white/5 p-2.5 text-center">
                      <Picture studio={studio} id={on} look={l} className="h-20" />
                      <span className="mt-1 font-display text-sm font-extrabold leading-tight">
                        {LOOKS[l].name}
                      </span>
                      <span className="flex-1 text-xs text-white/70">{gearName(on)}</span>
                      {has && (
                        <button
                          onClick={() => onWear(l)}
                          className="mt-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
                        >
                          Use it
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex gap-2">
                {mine ? (
                  <p className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-500/25 px-4 py-3 font-bold">
                    <Check className="h-5 w-5" /> It's yours
                  </p>
                ) : !uid ? (
                  <p className="flex-1 rounded-full bg-white/10 px-4 py-3 text-center font-bold">
                    Sign in to get a pass
                  </p>
                ) : (
                  <button
                    disabled={busy || glomes < price}
                    onClick={() => void buy(p)}
                    onBlur={() => asking === id && !busy && setAsking(null)}
                    className={cn(
                      "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-3 font-display text-lg font-extrabold tabular-nums transition disabled:opacity-80",
                      asking === id
                        ? "bg-gradient-to-r from-orange-500 to-rose-500"
                        : glomes < price
                          ? "bg-white/15"
                          : cn("hover:brightness-110", STYLE[id].buy),
                    )}
                  >
                    {glomes < price ? (
                      <>
                        <GlomeIcon className="h-5 w-5" /> {price - glomes} more to get it
                      </>
                    ) : (
                      <>
                        {asking === id ? "Confirm" : "Buy"} <GlomeIcon className="h-5 w-5" />{" "}
                        {price}
                      </>
                    )}
                  </button>
                )}
                {uid && (
                  <GiftButton
                    name={`the ${p.name}`}
                    className="px-4"
                    onClick={() => setGift({ item: passItem(id), price: p.price })}
                  />
                )}
              </div>
              {!mine && price < p.price && (
                <p className="mt-2 text-center text-xs text-white/75">
                  {p.price - price} off because you have the Prime Pass.
                </p>
              )}
            </article>
          );
        })}
      </div>
      <GiftDialog gift={gift} onClose={() => setGift(null)} />
    </section>
  );
}
