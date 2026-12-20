import { useEffect, useState } from "react";
import { Search, Sticker as StickerIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { GIPHY_KEY, searchGifs, type GifResult } from "@/lib/horizon/gifs";
import { groupStickers, useMyStickers, type Sticker } from "@/lib/horizon/stickers";

/** The GIF & sticker button next to the message box. */
export function GifStickerPicker({
  onPickGif,
  onPickSticker,
  serverId,
  disabled,
}: {
  onPickGif: (gif: GifResult) => void;
  onPickSticker: (sticker: Sticker) => void;
  /** The server this chat is in, so its stickers are listed first. */
  serverId?: string | null | undefined;
  disabled?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"gifs" | "stickers">("gifs");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="grid h-10 w-10 place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40"
          aria-label="GIFs and stickers"
          title="GIFs and stickers"
        >
          <StickerIcon className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-[min(92vw,360px)] border-border bg-panel p-2"
      >
        <Tabs value={tab} onValueChange={(v) => setTab(v as "gifs" | "stickers")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="gifs">GIFs</TabsTrigger>
            <TabsTrigger value="stickers">Stickers</TabsTrigger>
          </TabsList>
          <TabsContent value="gifs" className="mt-2">
            <GifTab
              onPick={(g) => {
                setOpen(false);
                onPickGif(g);
              }}
            />
          </TabsContent>
          <TabsContent value="stickers" className="mt-2">
            <StickerTab
              serverId={serverId}
              onPick={(s) => {
                setOpen(false);
                onPickSticker(s);
              }}
            />
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}

function GifTab({ onPick }: { onPick: (gif: GifResult) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GifResult[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!GIPHY_KEY) return;
    const ctrl = new AbortController();
    setState("loading");
    // Wait for typing to pause before searching, so each keystroke isn't a request.
    const t = window.setTimeout(
      () => {
        searchGifs(query, ctrl.signal)
          .then((r) => {
            setResults(r);
            setState("ready");
          })
          .catch((e: unknown) => {
            if (ctrl.signal.aborted) return;
            setError(e instanceof Error ? e.message : "Couldn't load GIFs");
            setState("error");
          });
      },
      query ? 350 : 0,
    );
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  if (!GIPHY_KEY)
    return (
      <p className="px-2 py-6 text-center text-sm text-muted-foreground">
        GIF search is almost ready. It needs a free GIPHY key added to the site's settings.
      </p>
    );

  return (
    <div>
      <label className="flex items-center gap-2 rounded-xl border border-border bg-sunk px-2.5 focus-within:border-primary">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search GIPHY"
          maxLength={50}
          aria-label="Search GIFs"
          className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="mt-2 h-72 overflow-y-auto">
        {state === "error" ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{error}</p>
        ) : state === "ready" && !results.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No GIFs found</p>
        ) : (
          <div className={cn("columns-2 gap-1.5", state === "loading" && "opacity-60")}>
            {results.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onPick(g)}
                title={g.title}
                aria-label={`Send GIF: ${g.title}`}
                className="mb-1.5 block w-full overflow-hidden rounded-lg bg-sunk outline-none ring-primary focus-visible:ring-2"
                style={{ aspectRatio: `${g.width} / ${g.height}` }}
              >
                <img
                  src={g.preview}
                  alt={g.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1 text-right text-[10px] font-bold tracking-wider text-muted-foreground">
        POWERED BY GIPHY
      </p>
    </div>
  );
}

function StickerTab({
  serverId,
  onPick,
}: {
  serverId?: string | null | undefined;
  onPick: (s: Sticker) => void;
}) {
  const q = useMyStickers();
  if (q.isLoading)
    return <p className="py-6 text-center text-sm text-muted-foreground">Loading stickers…</p>;
  if (q.isError)
    return <p className="py-6 text-center text-sm text-muted-foreground">Couldn't load stickers</p>;
  if (!q.data?.ready)
    return (
      <p className="px-2 py-6 text-center text-sm text-muted-foreground">
        Stickers are almost ready. They need a quick database update.
      </p>
    );
  const groups = groupStickers(q.data.stickers, serverId);
  if (!groups.length)
    return (
      <p className="px-2 py-6 text-center text-sm text-muted-foreground">
        No stickers yet. Server owners can add them in Server settings → Stickers.
      </p>
    );
  return (
    <div className="h-80 space-y-3 overflow-y-auto pr-1">
      {groups.map((g) => (
        <section key={g.serverId}>
          <h4 className="mb-1 px-1 text-[11px] font-bold tracking-wider text-muted-foreground">
            {g.name.toUpperCase()}
          </h4>
          <div className="grid grid-cols-4 gap-1.5">
            {g.stickers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onPick(s)}
                title={s.name}
                aria-label={`Send sticker: ${s.name}`}
                className="grid aspect-square place-items-center rounded-lg p-1 outline-none ring-primary transition hover:bg-accent focus-visible:ring-2"
              >
                <img
                  src={s.image_url}
                  alt={s.name}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain"
                />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
