import { ArrowDown, ArrowUp } from "lucide-react";
import type { LookId } from "@/lib/horizon/fps/skins";
import { changesOf } from "@/lib/horizon/fps/twists";

/** What a skin does to its weapon, better things first. Nothing for skins that are only paint. */
export function Changes({ look }: { look: LookId }) {
  const list = changesOf(look);
  if (!list.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-xs font-bold leading-snug" aria-label="How it handles">
      {list.map((c) => (
        <li
          key={c.text}
          className={c.good ? "flex gap-1 text-emerald-300" : "flex gap-1 text-orange-200"}
        >
          {c.good ? (
            <ArrowUp className="mt-px h-3.5 w-3.5 shrink-0" aria-label="Better" />
          ) : (
            <ArrowDown className="mt-px h-3.5 w-3.5 shrink-0" aria-label="Worse" />
          )}
          {c.text}
        </li>
      ))}
    </ul>
  );
}
