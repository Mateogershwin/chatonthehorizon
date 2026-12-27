import { lazy, Suspense, useState } from "react";
import { Crosshair, Gift, Play } from "lucide-react";
import { isChristmas } from "@/lib/horizon/fps/christmas";
import { GlomeIcon } from "@/components/horizon/cosmetics";

// The game brings three.js with it, so it only loads when someone opens it.
const DuskfireGame = lazy(() => import("@/components/horizon/fps-game"));

/** The way into Duskfire. */
export function DuskfireCard() {
  const [open, setOpen] = useState(false);
  const christmas = isChristmas();
  if (open)
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black text-white">
            Loading Duskfire…
          </div>
        }
      >
        <DuskfireGame onBack={() => setOpen(false)} />
      </Suspense>
    );
  return (
    <button
      onClick={() => setOpen(true)}
      className="relative flex w-full flex-col gap-3 overflow-hidden rounded-3xl border border-orange-400/40 bg-gradient-to-br from-orange-500/35 via-rose-500/25 to-violet-600/35 p-5 text-left transition hover:scale-[1.01] hover:border-orange-400 md:flex-row md:items-center"
    >
      <Crosshair className="h-12 w-12 shrink-0 text-orange-400" />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2 font-display text-xl font-extrabold">
          Duskfire{" "}
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/30 px-2 py-0.5 text-xs">
            <GlomeIcon className="h-3 w-3" /> Earn Glomes
          </span>
          {christmas && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-xs text-white">
              <Gift className="h-3 w-3" /> Christmas update
            </span>
          )}
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">
          {christmas
            ? "It's snowing in the lobby. Join the 4v4 Snowball Fight, and open a present under the tree every day until 6 January."
            : "A 3D first-person shooter. Fight training robots with guns, melee weapons and gadgets across 4 maps."}
        </span>
      </span>
      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-gradient-active px-6 py-2 text-sm font-bold">
        <Play className="h-4 w-4" /> Play
      </span>
    </button>
  );
}
