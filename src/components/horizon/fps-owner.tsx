/** Duskfire's switches, weapons and bans that only Horizon's owner gets. */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, ShieldBan } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Picture, picked } from "@/components/horizon/fps-lobby";
import { POWERS, type Powers } from "@/lib/horizon/fps/powers";
import { duskfireBan, duskfireBans } from "@/lib/horizon/fps/progress";
import { isMissingDuskfire } from "@/lib/horizon/fps/rewards";
import {
  LOOKS,
  OWNER_LOOKS,
  STANDARD,
  dress,
  itemOf,
  lookOf,
  skinOf,
  wrapOf,
  type LookId,
  type Skins,
} from "@/lib/horizon/fps/skins";
import type { Studio } from "@/lib/horizon/fps/thumbs";
import { carries, carry, type Loadout } from "@/lib/horizon/fps/weapons";

/** The owner's weapons and switches. Someone who was given weapons only sees those. */
export function OwnerPanel({
  owned,
  boss,
  loadout,
  skins,
  powers,
  studio,
  onChange,
}: {
  owned: readonly string[];
  boss: boolean;
  loadout: Loadout;
  skins: Skins;
  powers: Powers;
  studio: Studio | null;
  onChange: (p: { loadout?: Loadout; skins?: Skins; powers?: Powers }) => void;
}) {
  const holds = (l: LookId) => {
    const weapon = LOOKS[l].weapon!;
    if (l === "banhammer" && powers.hammer) return true;
    return carries(loadout, weapon) && skinOf(lookOf(skins, weapon)) === l;
  };
  /** Takes it in your hands, or puts it away again. */
  const take = (l: LookId) => {
    const weapon = LOOKS[l].weapon!;
    const wrap = wrapOf(lookOf(skins, weapon));
    if (!holds(l))
      return onChange({
        loadout: carry(loadout, weapon),
        skins: { ...skins, [weapon]: dress(l, wrap) },
      });
    const { hammer, ...rest } = powers;
    onChange({
      ...(skinOf(lookOf(skins, weapon)) === l
        ? { skins: { ...skins, [weapon]: dress(STANDARD, wrap) } }
        : {}),
      ...(l === "banhammer" && hammer ? { powers: rest } : {}),
    });
  };
  const looks = OWNER_LOOKS.filter((l) => owned.includes(itemOf(l)));
  if (!looks.length) return null;
  return (
    <section className="rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-amber-400/20 to-rose-500/15 p-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <Crown className="h-5 w-5 text-amber-300" /> {boss ? "Owner powers" : "Owner weapons"}
      </h2>
      <p className="mb-3 mt-0.5 text-xs text-white/80">
        {boss
          ? "They work in every mode, ranked too, and your matches still count."
          : "Horizon's owner gave you these. They work in every mode, ranked too."}
      </p>
      <div
        role="group"
        aria-label="Owner weapons"
        className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6"
      >
        {looks.map((l) => (
          <button
            key={l}
            onClick={() => take(l)}
            aria-pressed={holds(l)}
            className={cn("rounded-2xl border-2 p-2.5 text-left transition", picked(holds(l)))}
          >
            <Picture studio={studio} id={LOOKS[l].weapon!} look={l} className="h-14 md:h-16" />
            <span className="mt-1 block font-display text-sm font-extrabold">{LOOKS[l].name}</span>
            <span className="block text-xs leading-snug text-white/75">{LOOKS[l].blurb}</span>
          </button>
        ))}
      </div>
      {boss && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {POWERS.map(({ id, name, blurb }) => {
            const on = !!powers[id];
            return (
              <button
                key={id}
                role="switch"
                aria-checked={on}
                onClick={() => {
                  const { [id]: _, ...rest } = powers;
                  onChange({ powers: on ? rest : { ...powers, [id]: true } });
                }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition",
                  picked(on),
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-extrabold">{name}</span>
                  <span className="block text-xs leading-snug text-white/75">{blurb}</span>
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "h-7 w-12 shrink-0 rounded-full p-1 transition",
                    on ? "bg-amber-400" : "bg-white/20",
                  )}
                >
                  <span
                    className={cn(
                      "block h-5 w-5 rounded-full bg-white transition-transform",
                      on && "translate-x-5",
                    )}
                  />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** What someone sees instead of the game. */
export function BannedScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#120b1c] p-6 text-center text-white">
      <ShieldBan className="h-16 w-16 text-rose-500" />
      <h1 className="font-display text-4xl font-black">You're banned from Duskfire</h1>
      <p className="max-w-sm text-white/80">
        Horizon's owner took you out of the game. The rest of Horizon still works for you.
      </p>
      <button onClick={onBack} className="rounded-full bg-white/15 px-6 py-3 font-bold">
        Back to Community
      </button>
    </div>
  );
}

export interface Target {
  id: string;
  name: string;
}
const BANS = ["duskfire-bans"];

/** Asks first, swings the hammer, and lists who's out so they can be let back in. */
export function Bans({
  target,
  studio,
  onDone,
}: {
  target: Target | null;
  studio: Studio | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [hit, setHit] = useState<string | null>(null);
  const q = useQuery({
    queryKey: BANS,
    queryFn: duskfireBans,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  useEffect(() => {
    if (!hit) return;
    const t = setTimeout(() => setHit(null), 1900);
    return () => clearTimeout(t);
  }, [hit]);
  const set = async (user: string, name: string, on: boolean) => {
    try {
      await duskfireBan(user, on);
      if (on) setHit(name);
      else toast.success(`${name} can play Duskfire again`);
      void qc.invalidateQueries({ queryKey: BANS });
      void qc.invalidateQueries({ queryKey: ["duskfire-leaders"] });
    } catch (e) {
      toast.error(
        isMissingDuskfire(e)
          ? "Run duskfire_progress.sql again first. The Ban Hammer needs its new part."
          : `That didn't work, so nothing has changed for ${name}. Try again in a moment.`,
      );
    }
  };
  return (
    <>
      {!!q.data?.length && (
        <section className="mt-6 rounded-2xl bg-rose-500/15 p-4">
          <h3 className="font-display text-lg font-extrabold">Banned from Duskfire</h3>
          <ul className="mt-2 space-y-2">
            {q.data.map((b) => (
              <li key={b.user_id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate font-bold">
                  {b.display_name || b.username}
                  <span className="ml-2 text-xs font-normal text-white/70">
                    since {new Date(b.banned_at).toLocaleDateString()}
                  </span>
                </span>
                <button
                  onClick={() => void set(b.user_id, b.display_name || b.username || "They", false)}
                  className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold hover:bg-white/25"
                >
                  Let back in
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <AlertDialog open={!!target} onOpenChange={(open) => !open && onDone()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Use the Ban Hammer on {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They can't play Duskfire anymore and leave the leaderboard. The rest of Horizon still
              works for them, and you can let them back in from this page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 text-white hover:bg-rose-500"
              onClick={() => target && void set(target.id, target.name, true)}
            >
              Ban from Duskfire
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {hit && (
        <div
          role="status"
          className="pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/60"
        >
          <div className="h-56 w-56 origin-bottom-right animate-[df-smash_0.5s_ease-in_both] motion-reduce:animate-none">
            <Picture studio={studio} id="sledge" look="banhammer" className="h-full" />
          </div>
          <p className="-mt-10 -rotate-6 animate-[df-stamp_0.25s_0.45s_ease-in_both] rounded-2xl border-8 border-rose-500 px-6 py-1 text-center font-display text-6xl font-black text-rose-500 motion-reduce:animate-none">
            BANNED
          </p>
          <p className="mt-4 text-xl font-bold">{hit}</p>
        </div>
      )}
    </>
  );
}
