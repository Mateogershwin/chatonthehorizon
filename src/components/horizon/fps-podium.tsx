/** The podium at the end of a match, with the best three on it. */
import { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmoteMenu } from "@/components/horizon/fps-hub";
import { PlayerName } from "@/components/horizon/fps-ranks";
import type { EmoteId } from "@/lib/horizon/fps/emotes";
import type { Finalist } from "@/lib/horizon/fps/game";
import type { PassId } from "@/lib/horizon/fps/passes";
import { PodiumStage } from "@/lib/horizon/fps/podium";
import type { Studio } from "@/lib/horizon/fps/thumbs";

const PLACES = [
  { name: "1st", look: "text-amber-300" },
  { name: "2nd", look: "text-slate-200" },
  { name: "3rd", look: "text-orange-300" },
];

export function Podium({
  who,
  pass,
  emotes,
  studio,
  children,
}: {
  who: Finalist[];
  /** Yours. Bots don't have one. */
  pass: PassId | null;
  emotes: EmoteId[];
  studio: Studio | null;
  /** What goes above it. */
  children: React.ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const stage = useRef<PodiumStage | null>(null);
  const [flat, setFlat] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const mine = who.findIndex((f) => f.me);

  useEffect(() => {
    try {
      const s = new PodiumStage(canvas.current!, who, (i, x, y, show) => {
        const el = names.current[i];
        if (!el) return;
        el.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
        el.style.opacity = String(show);
      });
      stage.current = s;
      return () => {
        stage.current = null;
        s.dispose();
      };
    } catch {
      // no room for more 3D on this device, so it's only the names
      setFlat(true);
      return undefined;
    }
  }, [who]);

  return (
    <div
      className={cn(
        "relative w-full shrink-0 overflow-hidden bg-[linear-gradient(#1c1236,#5a2a5e_65%,#c4583f)]",
        flat ? "flex flex-col items-center gap-2 pt-24" : "h-[66dvh] min-h-80",
      )}
    >
      {!flat && <canvas ref={canvas} className="block h-full w-full" aria-hidden />}
      <div className="pointer-events-none absolute inset-x-0 top-4 text-center">{children}</div>
      {who.map((f, i) => (
        <p
          key={f.id}
          ref={(el) => {
            names.current[i] = el;
          }}
          className={cn(
            "max-w-[32%] text-center font-display text-sm font-extrabold leading-tight md:text-xl",
            !flat && "absolute left-0 top-0 opacity-0",
          )}
        >
          <span className={cn("block text-base font-black md:text-2xl", PLACES[i]!.look)}>
            {PLACES[i]!.name}
          </span>
          <span className="block truncate">
            {f.me ? <PlayerName name={f.name} pass={pass} /> : f.name}
          </span>
        </p>
      ))}
      {mine >= 0 && !flat && (
        <button
          onClick={() => setMenu(0)}
          className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-bold hover:bg-white/25"
        >
          <Smile className="h-5 w-5" /> Emotes
        </button>
      )}
      {menu !== null && (
        <EmoteMenu
          emotes={emotes}
          studio={studio}
          touch
          keys={false}
          page={menu}
          onPage={setMenu}
          onPick={(id) => {
            stage.current?.emote(mine, id);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
