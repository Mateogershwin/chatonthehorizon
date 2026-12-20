import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/horizon/data";
import {
  addSticker,
  cleanStickerName,
  deleteSticker,
  MAX_STICKER_NAME,
  MAX_STICKERS,
  useServerStickers,
} from "@/lib/horizon/stickers";

/** Server settings → Stickers: upload, name and remove the server's stickers. */
export function ServerStickersManager({
  serverId,
  uid,
  canManage,
}: {
  serverId: string;
  uid: string;
  canManage: boolean;
}) {
  const q = useServerStickers(serverId);
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  function choose(f?: File) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (f.size > 2 * 1024 * 1024) {
      toast.error("Stickers must be under 2 MB");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!name.trim()) setName(cleanStickerName(f.name));
  }

  function reset() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setName("");
  }

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["stickers", "server", serverId] }),
      qc.invalidateQueries({ queryKey: ["stickers", "mine"] }),
    ]);
  }

  async function save() {
    if (!file || busy) return;
    setBusy(true);
    try {
      await addSticker(uid, serverId, name, file);
      reset();
      await refresh();
      toast.success("Sticker added");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, label: string) {
    if (!confirm(`Remove the sticker "${label}"? Messages that already used it keep it.`)) return;
    try {
      await deleteSticker(id);
      await refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (q.isLoading)
    return <p className="py-6 text-center text-sm text-muted-foreground">Loading stickers…</p>;
  if (q.isError)
    return <p className="py-6 text-center text-sm text-muted-foreground">Couldn't load stickers</p>;
  if (!q.data?.ready)
    return (
      <p className="rounded-xl border border-border bg-sunk p-4 text-sm text-muted-foreground">
        Stickers are almost ready. They need a quick database update before they can be added.
      </p>
    );

  const stickers = q.data.stickers;
  const full = stickers.length >= MAX_STICKERS;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-bold">Stickers</h3>
        <p className="text-xs text-muted-foreground">
          Members can send these from the sticker button in the message box, here and in DMs.{" "}
          {stickers.length}/{MAX_STICKERS} used.
        </p>
      </div>

      {canManage && !full && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-sunk p-3">
          <label className="grid h-20 w-20 flex-none cursor-pointer place-items-center overflow-hidden rounded-lg border border-dashed border-border bg-panel text-muted-foreground hover:text-foreground">
            {preview ? (
              <img
                src={preview}
                alt="New sticker"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
            <input
              type="file"
              accept="image/png,image/gif,image/webp,image/jpeg"
              className="hidden"
              aria-label="Choose sticker image"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="min-w-[10rem] flex-1 space-y-1.5">
            <Label htmlFor="sticker-name">Name</Label>
            <Input
              id="sticker-name"
              value={name}
              maxLength={MAX_STICKER_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder="happy cat"
            />
          </div>
          <div className="flex gap-2">
            {file && (
              <Button variant="ghost" onClick={reset} disabled={busy}>
                Cancel
              </Button>
            )}
            <Button onClick={save} disabled={!file || !cleanStickerName(name) || busy}>
              {busy ? "Adding…" : "Add sticker"}
            </Button>
          </div>
          <p className="w-full text-xs text-muted-foreground">
            PNG, GIF, WebP or JPG under 2 MB. Transparent PNGs and animated GIFs look best.
          </p>
        </div>
      )}
      {canManage && full && (
        <p className="text-sm text-muted-foreground">
          This server has the most stickers it can have. Remove one to add another.
        </p>
      )}
      {!canManage && (
        <p className="text-sm text-muted-foreground">
          Only the owner and people with Manage Server can add stickers.
        </p>
      )}

      {stickers.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {stickers.map((s) => (
            <div key={s.id} className="group relative rounded-xl border border-border bg-sunk p-2">
              <div className="grid aspect-square place-items-center">
                <img
                  src={s.image_url}
                  alt={s.name}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <p className="mt-1 truncate text-center text-xs" title={s.name}>
                {s.name}
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => remove(s.id, s.name)}
                  aria-label={`Remove sticker ${s.name}`}
                  className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-lg bg-panel/90 text-muted-foreground opacity-100 transition hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No stickers yet.</p>
      )}
    </div>
  );
}
