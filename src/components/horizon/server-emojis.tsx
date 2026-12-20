import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Rocket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { boostLevel, errMsg } from "@/lib/horizon/data";
import {
  addEmoji,
  cleanEmojiName,
  deleteEmoji,
  EMOJI_SLOTS,
  emojiSlotsForBoosts,
  isValidEmojiName,
  MAX_EMOJI_BYTES,
  MAX_EMOJI_LABEL,
  renameEmoji,
  useServerEmojis,
  type ServerEmoji,
} from "@/lib/horizon/emojis";
import { CustomEmoji } from "./emoji-picker";

/** Server settings → Emojis: upload, rename and remove the server's custom emojis. */
export function ServerEmojisManager({
  serverId,
  uid,
  canManage,
  boostCount,
  onOpenBoost,
}: {
  serverId: string;
  uid: string;
  canManage: boolean;
  boostCount: number;
  onOpenBoost?: () => void;
}) {
  const q = useServerEmojis(serverId);
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const level = boostLevel(boostCount);
  const slots = emojiSlotsForBoosts(boostCount);
  const nextSlots = EMOJI_SLOTS[level + 1];

  function choose(f?: File) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (f.size > MAX_EMOJI_BYTES) {
      toast.error(`Emojis must be under ${MAX_EMOJI_LABEL}`);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!name.trim()) setName(cleanEmojiName(f.name));
  }

  function reset() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setName("");
  }

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["emojis"] });
  }

  async function save() {
    if (!file || busy) return;
    setBusy(true);
    try {
      await addEmoji(uid, serverId, name, file);
      reset();
      await refresh();
      toast.success("Emoji added");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(e: ServerEmoji) {
    if (
      !confirm(
        `Remove :${e.name}:? Messages that used it will show its name instead, and its reactions go away.`,
      )
    )
      return;
    try {
      await deleteEmoji(e.id);
      await refresh();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function rename(e: ServerEmoji, next: string) {
    const clean = cleanEmojiName(next);
    if (clean === e.name) return;
    try {
      await renameEmoji(e.id, clean);
      await refresh();
    } catch (err) {
      toast.error(errMsg(err));
      await refresh();
    }
  }

  if (q.isLoading)
    return <p className="py-6 text-center text-sm text-muted-foreground">Loading emojis…</p>;
  if (q.isError)
    return <p className="py-6 text-center text-sm text-muted-foreground">Couldn't load emojis</p>;
  if (!q.data?.ready)
    return (
      <p className="rounded-xl border border-border bg-sunk p-4 text-sm text-muted-foreground">
        Custom emojis are almost ready. They need a quick database update before they can be added.
      </p>
    );

  const emojis = q.data.emojis;
  const full = emojis.length >= slots;
  const pct = Math.min(100, Math.round((emojis.length / slots) * 100));

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-bold">Custom emojis</h3>
        <p className="text-xs text-muted-foreground">
          Members can use these in messages and reactions, here and in DMs. Type <code>:name:</code>{" "}
          or pick one from the 😀 button.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-sunk p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold">
            {emojis.length} of {slots} emoji slots used
          </span>
          <span className="text-muted-foreground">
            {level > 0 ? `Boost Level ${level}` : "No Boost level"}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-panel">
          <div
            className="h-full rounded-full bg-gradient-to-r from-pink-500 to-purple-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        {nextSlots && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Boost to Level {level + 1} for {nextSlots} slots.
            {onOpenBoost && (
              <button
                type="button"
                onClick={onOpenBoost}
                className="inline-flex items-center gap-1 font-semibold text-pink-400 hover:underline"
              >
                <Rocket className="h-3 w-3" /> Boost
              </button>
            )}
          </p>
        )}
      </div>

      {canManage && !full && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-sunk p-3">
          <label className="grid h-16 w-16 flex-none cursor-pointer place-items-center overflow-hidden rounded-lg border border-dashed border-border bg-panel text-muted-foreground hover:text-foreground">
            {preview ? (
              <img src={preview} alt="New emoji" className="h-12 w-12 object-contain" />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
            <input
              type="file"
              accept="image/png,image/gif,image/webp,image/jpeg"
              className="hidden"
              aria-label="Choose emoji image"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="min-w-[10rem] flex-1 space-y-1.5">
            <Label htmlFor="emoji-name">Name</Label>
            <div className="flex items-center rounded-md border border-input bg-background pl-2 text-muted-foreground">
              :
              <Input
                id="emoji-name"
                value={name}
                maxLength={32}
                onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, "_"))}
                placeholder="party_cat"
                className="border-0 px-1 shadow-none focus-visible:ring-0"
              />
              <span className="pr-2">:</span>
            </div>
          </div>
          <div className="flex gap-2">
            {file && (
              <Button variant="ghost" onClick={reset} disabled={busy}>
                Cancel
              </Button>
            )}
            <Button
              onClick={save}
              disabled={!file || !isValidEmojiName(cleanEmojiName(name)) || busy}
            >
              {busy ? "Adding…" : "Add emoji"}
            </Button>
          </div>
          <p className="w-full text-xs text-muted-foreground">
            PNG, GIF or JPG under {MAX_EMOJI_LABEL}. Square pictures with see-through backgrounds
            look best. GIFs stay animated. Names use letters, numbers and _.
          </p>
        </div>
      )}
      {canManage && full && (
        <p className="text-sm text-muted-foreground">
          All {slots} emoji slots are used. Remove one, or boost the server for more.
        </p>
      )}
      {!canManage && (
        <p className="text-sm text-muted-foreground">
          Only the owner and people with Manage Server can add emojis.
        </p>
      )}

      {emojis.length ? (
        <div className="divide-y divide-border rounded-xl border border-border">
          {emojis.map((e) => (
            <EmojiRow
              key={e.id}
              emoji={e}
              canManage={canManage}
              onRename={(n) => rename(e, n)}
              onRemove={() => remove(e)}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No custom emojis yet.</p>
      )}
    </div>
  );
}

function EmojiRow({
  emoji,
  canManage,
  onRename,
  onRemove,
}: {
  emoji: ServerEmoji;
  canManage: boolean;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const [value, setValue] = useState(emoji.name);
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <CustomEmoji emoji={emoji} size={32} />
      {canManage ? (
        <Input
          value={value}
          maxLength={32}
          aria-label={`Name of :${emoji.name}:`}
          onChange={(e) => setValue(e.target.value.replace(/[^A-Za-z0-9_]/g, "_"))}
          onBlur={() => (isValidEmojiName(value) ? onRename(value) : setValue(emoji.name))}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setValue(emoji.name);
              requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
            }
          }}
          className="h-8 max-w-[14rem] text-sm"
        />
      ) : (
        <span className="text-sm">:{emoji.name}:</span>
      )}
      {emoji.animated && (
        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
          GIF
        </span>
      )}
      <span className="flex-1" />
      {canManage && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove :${emoji.name}:`}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
