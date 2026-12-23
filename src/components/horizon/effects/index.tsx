import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { paintEffect } from "./paint";
import { SCENES } from "./scenes";
import { max, min } from "./toolkit";

/** The soft buffer is this many times smaller than the card. */
const SOFT = 3;
const FRAME_MS = 1000 / 30;
/** The moment shown to people who have asked their device for less motion. */
const STILL = 0.55;

/** A profile effect, filling whatever it is placed in. `card` keeps it fainter lower down, where the text is. */
export function EffectLayer({ effect, card }: { effect?: string | null; card?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = effect ? SCENES[effect] : undefined;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !scene || typeof ResizeObserver === "undefined") return;
    const soft = document.createElement("canvas");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let clock = 0;
    let seen = false;
    let w = 0;
    let h = 0;

    const paint = () =>
      paintEffect(scene, canvas, soft, w, h, calm.matches ? scene.seconds * STILL : clock / 1000);
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const gap = now - last;
      if (gap < FRAME_MS - 2) return;
      // After a pause (another tab, scrolled away) carry on from the same moment.
      clock += min(gap, 100);
      last = now;
      paint();
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      if (calm.matches) paint();
      else if (seen) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    // Layout size, not the on-screen box, because profile cards tilt.
    const size = new ResizeObserver(() => {
      w = canvas.offsetWidth;
      h = canvas.offsetHeight;
      const sharp = min(window.devicePixelRatio || 1, 2);
      canvas.width = max(1, Math.round(w * sharp));
      canvas.height = max(1, Math.round(h * sharp));
      soft.width = max(1, Math.round(w / SOFT));
      soft.height = max(1, Math.round(h / SOFT));
      paint();
    });
    size.observe(canvas);
    const view = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1]!.isIntersecting;
      restart();
    });
    view.observe(canvas);
    calm.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      calm.removeEventListener("change", restart);
    };
  }, [scene]);

  if (!scene) return null;
  return <canvas ref={ref} aria-hidden="true" className={cn("hz-fx", card && "hz-fx-card")} />;
}
