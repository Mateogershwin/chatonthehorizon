import { lazy, Suspense, useState } from "react";
import { Crosshair, Flame, Play } from "lucide-react";
import { duskfireLeft, duskfirePhase } from "@/lib/horizon/fps/event";

// The game brings three.js with it, so it only loads when someone opens it.
const DuskfireGame = lazy(() => import("@/components/horizon/fps-game"));

/** The way into Duskfire. Disappears by itself when the event ends. */
export function DuskfireCard() {
  const [open, setOpen] = useState(false);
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
  if (duskfirePhase() !== "open") return null;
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
            <Flame className="h-3 w-3" /> LIMITED TIME · {duskfireLeft()}
          </span>
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">
          A 3D first-person shooter. Choose from 8 guns, 3 melee weapons and 5 kinds of equipment,
          then take on training robots with your team or on your own.
        </span>
      </span>
      <span className="inline-flex items-center justify-center gap-1 rounded-full bg-gradient-active px-6 py-2 text-sm font-bold">
        <Play className="h-4 w-4" /> Play
      </span>
    </button>
  );
}
