import { cn } from "@/lib/utils";
import { itemKey, type Collection, type shopCollections } from "@/lib/cosmetics";
import type { HUser } from "@/lib/horizon/data";
import { Avatar } from "./cosmetics";

/** Tiles for browsing avatar decorations by collection. Pressing the open collection again goes back to all of them. */
export function CollectionPicker({
  collections,
  selected,
  onSelect,
  user,
  owned,
  ownsAll,
}: {
  collections: ReturnType<typeof shopCollections>;
  selected: Collection | null;
  onSelect: (c: Collection | null) => void;
  user: HUser;
  owned: string[];
  ownsAll: boolean;
}) {
  return (
    <section className="mb-6" aria-label="Collections">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="font-display text-lg font-extrabold">Collections</h2>
        {selected && (
          <button onClick={() => onSelect(null)} className="text-sm font-bold text-primary underline underline-offset-2">
            Show all
          </button>
        )}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:overflow-visible sm:pb-0">
        {collections.map((c) => {
          const have = ownsAll ? c.items.length : c.items.filter((it) => owned.includes(itemKey("deco", it.id))).length;
          return (
            <button
              key={c.id}
              aria-pressed={selected === c.id}
              onClick={() => onSelect(selected === c.id ? null : c.id)}
              className={cn(
                "flex w-52 shrink-0 flex-col gap-1 overflow-hidden rounded-2xl border-2 bg-sunk p-4 text-left transition sm:w-auto",
                selected === c.id ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <span aria-hidden className="mb-2 flex h-20 w-full items-center justify-center gap-6">
                {c.items.slice(0, 3).map((it) => (
                  <Avatar key={it.id} user={user} decoration={it.id} size={38} />
                ))}
              </span>
              <b className="text-sm leading-tight">{c.name}</b>
              <span className="text-xs text-muted-foreground">
                {have} of {c.items.length} owned
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
