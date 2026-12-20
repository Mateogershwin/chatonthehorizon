import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Ban, Check, ImagePlus, Palette, Send, ShieldAlert, Shirt, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, uploadImage, type HUser } from "@/lib/horizon/data";
import { useEquip } from "@/components/horizon/items";
import {
  OFFSET_MAX,
  SCALE_MAX,
  SCALE_MIN,
  adjustTransform,
  communityCosmeticId,
  loadCommunityCosmetics,
  mergeCommunityCosmetics,
  type CommunityKind,
} from "@/lib/community-cosmetics";

// community_items is set up by docs/database/community_decorations.sql. Until Lovable regenerates
// the Supabase types for it, this module talks to it through an untyped client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export type { CommunityKind };
export const COMMUNITY_KINDS: { id: CommunityKind; label: string; plural: string }[] = [
  { id: "deco", label: "Avatar decoration", plural: "Avatar decorations" },
  { id: "plate", label: "Nameplate", plural: "Nameplates" },
];

export const ORIGINAL_ART_RULE =
  "Original art only. No AI-generated or AI-looking art, and no copies or traces of someone else's work or existing Horizon items. Submissions that look AI-made or copied will be rejected.";

export const REJECT_REASONS = [
  "Looks AI-generated",
  "Copy of someone else's art",
  "Copy of an existing Horizon item",
  "Doesn't work as a decoration or nameplate",
  "Not appropriate for Horizon",
];

interface Author {
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface CommunityItem {
  id: string;
  user_id: string;
  kind: CommunityKind;
  name: string;
  description: string;
  image_url: string;
  status: "pending" | "approved" | "rejected";
  review_note: string;
  /** Size the submitter picked (1 = normal). Missing until docs/database/community_item_adjust.sql runs. */
  scale?: number | null | undefined;
  /** Left/right nudge the submitter picked, as a percent of the width. */
  offset_x?: number | null | undefined;
  /** Up/down nudge the submitter picked, as a percent of the height (negative is up). */
  offset_y?: number | null | undefined;
  created_at: string;
  author?: Author | null;
}

// "*" so the page keeps working whether or not the scale/offset_x/offset_y columns exist yet.
const SELECT =
  "*, author:profiles!community_items_user_id_fkey(username, display_name, avatar_url)";

/** True when the error means the community_items table hasn't been created yet. */
export function isMissingTable(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === "42P01" || err.code === "PGRST205" || err.code === "PGRST202") return true;
  const msg = err.message ?? "";
  return /community_items|community_item/.test(msg) && /could not find|does not exist/i.test(msg);
}

/** Only admins review community art. Mirrors is_horizon_artist() in SQL. */
export function canReviewCommunity(_me: Pick<HUser, "user_badges">, isAdmin: boolean) {
  return isAdmin;
}

function useCommunityItems(
  key: string,
  build: () => PromiseLike<{ data: unknown; error: unknown }>,
) {
  return useQuery({
    queryKey: ["community", key],
    retry: (n, e) => !isMissingTable(e) && n < 2,
    queryFn: async () => {
      const { data, error } = await build();
      if (error) throw error;
      return (data ?? []) as CommunityItem[];
    },
  });
}

// Size and position helpers live with the worn-item store so the Avatar can use them too.
export { SCALE_MIN, SCALE_MAX, OFFSET_MAX, adjustTransform };

// ---------- Previews ----------
export function DecorationPreview({
  image,
  size = 72,
  user,
  scale,
  offsetX,
  offsetY,
}: {
  image: string;
  size?: number;
  user: Pick<HUser, "display_name" | "avatar_url">;
  scale?: number | null | undefined;
  offsetX?: number | null | undefined;
  offsetY?: number | null | undefined;
}) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <Avatar user={{ ...user, decoration: null }} size={size} decoration={null} />
      <img
        src={image}
        alt=""
        draggable={false}
        className="pointer-events-none absolute -inset-[18%] h-[136%] w-[136%] max-w-none object-contain"
        style={{ transform: adjustTransform(scale, offsetX, offsetY) }}
      />
    </div>
  );
}

export function NameplatePreview({
  image,
  name,
  className,
  scale,
  offsetX,
  offsetY,
}: {
  image: string;
  name: string;
  className?: string;
  scale?: number | null | undefined;
  offsetX?: number | null | undefined;
  offsetY?: number | null | undefined;
}) {
  return (
    <span
      className={cn(
        "hz-plate relative inline-flex min-w-40 items-center overflow-hidden font-bold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]",
        className,
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage: `url(${image})`,
          transform: adjustTransform(scale, offsetX, offsetY),
        }}
      />
      <span className="relative">{name}</span>
    </span>
  );
}

function ItemPreview({
  item,
  me,
}: {
  item: Pick<CommunityItem, "kind" | "image_url" | "scale" | "offset_x" | "offset_y">;
  me: HUser;
}) {
  return item.kind === "deco" ? (
    <DecorationPreview
      image={item.image_url}
      user={me}
      scale={item.scale}
      offsetX={item.offset_x}
      offsetY={item.offset_y}
    />
  ) : (
    <NameplatePreview
      image={item.image_url}
      name={me.display_name}
      scale={item.scale}
      offsetX={item.offset_x}
      offsetY={item.offset_y}
    />
  );
}

// ---------- Setup notice ----------
function SetupNotice() {
  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-sun/30 bg-sun/10 p-6 text-center">
      <Palette className="mx-auto h-8 w-8 text-sun" />
      <h2 className="mt-3 font-display text-xl font-bold">Community is almost ready</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        The database part of Community hasn't been switched on yet. Once the Horizon team runs the
        setup, you'll be able to browse and submit community avatar decorations and nameplates here.
      </p>
    </div>
  );
}

// ---------- Page body ----------
export function CommunityPage() {
  const { uid, me, isAdmin, openProfile } = useHorizon();
  const [kind, setKind] = useState<CommunityKind>("deco");
  const [submitOpen, setSubmitOpen] = useState(false);
  const reviewer = canReviewCommunity(me, isAdmin);

  const approved = useCommunityItems(`approved-${kind}`, () =>
    db
      .from("community_items")
      .select(SELECT)
      .eq("status", "approved")
      .eq("kind", kind)
      .order("created_at", { ascending: false })
      .limit(200),
  );
  const mine = useCommunityItems(`mine-${uid}`, () =>
    db
      .from("community_items")
      .select(SELECT)
      .eq("user_id", uid)
      .order("created_at", { ascending: false }),
  );

  const equip = useEquip();
  const [wearing, setWearing] = useState<string | null>(null);

  // Make sure everything shown here can be drawn on avatars and nameplates straight away.
  useEffect(() => {
    if (approved.data) mergeCommunityCosmetics(approved.data);
  }, [approved.data]);

  async function toggleWear(item: CommunityItem) {
    const value = communityCosmeticId(item.id);
    const current = item.kind === "deco" ? me.decoration : me.nameplate;
    const on = current !== value;
    setWearing(item.id);
    const ok = await equip(item.kind, on ? value : null);
    setWearing(null);
    if (ok) toast.success(on ? `You're wearing ${item.name}` : `Took off ${item.name}`);
  }

  if (isMissingTable(approved.error) || isMissingTable(mine.error)) return <SetupNotice />;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <section className="rounded-3xl border border-border bg-gradient-dusk p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-extrabold md:text-3xl">
              Community creations
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Avatar decorations and nameplates drawn by the Horizon community and checked by the
              Horizon team.
            </p>
          </div>
          <Button variant="sun" onClick={() => setSubmitOpen(true)}>
            <ImagePlus /> Submit your art
          </Button>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-panel/70 p-3 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 flex-none text-sun" />
          <span>
            <b>No AI-looking copies.</b> {ORIGINAL_ART_RULE}
          </span>
        </p>
      </section>

      {reviewer && <ReviewQueue />}

      <section>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {COMMUNITY_KINDS.map((k) => (
            <button
              key={k.id}
              onClick={() => setKind(k.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-bold transition",
                kind === k.id
                  ? "bg-gradient-active text-foreground"
                  : "bg-sunk text-muted-foreground hover:text-foreground",
              )}
            >
              {k.plural}
            </button>
          ))}
          <span className="ml-auto text-xs text-muted-foreground">
            {approved.data?.length ?? 0} approved
          </span>
        </div>
        {approved.isLoading && (
          <p className="py-12 text-center text-muted-foreground">Loading community art…</p>
        )}
        {approved.error && !isMissingTable(approved.error) && (
          <p className="py-12 text-center text-destructive">{errMsg(approved.error)}</p>
        )}
        {approved.data && !approved.data.length && (
          <p className="py-12 text-center text-muted-foreground">
            Nothing here yet. Be the first to submit one!
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {approved.data?.map((item) => (
            <article
              key={item.id}
              className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-sunk p-5 text-center"
            >
              <div className="grid h-28 place-items-center">
                <ItemPreview item={item} me={me} />
              </div>
              <div className="w-full">
                <h3 className="truncate font-display font-bold">{item.name}</h3>
                {item.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                )}
                <button
                  onClick={() => openProfile(item.user_id)}
                  className="mt-2 text-xs text-muted-foreground hover:underline"
                >
                  by {item.author?.display_name ?? "a Horizon member"}
                  {item.author?.username ? ` (@${item.author.username})` : ""}
                </button>
              </div>
              {(() => {
                const worn =
                  (item.kind === "deco" ? me.decoration : me.nameplate) ===
                  communityCosmeticId(item.id);
                return (
                  <Button
                    className="w-full"
                    variant={worn ? "panel" : "default"}
                    disabled={wearing === item.id}
                    onClick={() => toggleWear(item)}
                  >
                    {worn ? (
                      <>
                        <X /> Take off
                      </>
                    ) : (
                      <>
                        <Shirt /> Wear
                      </>
                    )}
                  </Button>
                );
              })()}
            </article>
          ))}
        </div>
      </section>

      {!!mine.data?.length && (
        <section className="max-w-3xl space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Your submissions
          </div>
          {mine.data.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-3 rounded-xl bg-sunk px-3 py-2 text-sm"
            >
              <img src={s.image_url} alt="" className="h-8 w-8 rounded-md object-contain" />
              <span className="min-w-0 flex-1 truncate">
                {s.name}{" "}
                <span className="text-muted-foreground">
                  · {s.kind === "deco" ? "Decoration" : "Nameplate"}
                </span>
              </span>
              <span
                className={cn(
                  "text-xs font-bold",
                  s.status === "approved" && "text-badge-art",
                  s.status === "rejected" && "text-destructive",
                  s.status === "pending" && "text-muted-foreground",
                )}
                title={s.review_note || undefined}
              >
                {s.status === "pending"
                  ? "Waiting for review"
                  : s.status === "approved"
                    ? "Approved"
                    : `Not approved${s.review_note ? `: ${s.review_note}` : ""}`}
              </span>
            </div>
          ))}
        </section>
      )}

      <SubmitDialog open={submitOpen} initialKind={kind} onClose={() => setSubmitOpen(false)} />
    </div>
  );
}

// ---------- Submit ----------
function SubmitDialog({
  open,
  initialKind,
  onClose,
}: {
  open: boolean;
  initialKind: CommunityKind;
  onClose: () => void;
}) {
  const { uid, me } = useHorizon();
  const qc = useQueryClient();
  const [kind, setKind] = useState<CommunityKind>(initialKind);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [original, setOriginal] = useState(false);
  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setName("");
    setDescription("");
    setImage(null);
    setOriginal(false);
    setScale(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      setImage(await uploadImage(uid, file, "community", 1024));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!image) {
      toast.error("Attach your artwork first");
      return;
    }
    if (!original) {
      toast.error("Please confirm this is your own original art");
      return;
    }
    setBusy(true);
    const base = {
      _kind: kind,
      _name: name,
      _description: description,
      _image_url: image,
      _original: original,
    };
    const adjusted = { ...base, _scale: scale, _offset_x: offsetX };
    let { error } = await db.rpc("submit_community_item", { ...adjusted, _offset_y: offsetY });
    // Older databases only know older versions of the function. Fall back step by step.
    let lost = false;
    if (error?.code === "PGRST202") {
      lost = offsetY !== 0;
      ({ error } = await db.rpc("submit_community_item", adjusted));
    }
    if (error?.code === "PGRST202") {
      lost = scale !== 1 || offsetX !== 0 || offsetY !== 0;
      ({ error } = await db.rpc("submit_community_item", base));
    }
    if (!error && lost)
      toast(
        "Sent, but the size and position weren't fully saved yet. The Horizon team needs to switch that on.",
      );
    setBusy(false);
    if (error) {
      toast.error(isMissingTable(error) ? "Community isn't switched on yet" : errMsg(error));
      return;
    }
    toast.success("Sent! The Horizon team will review it soon.");
    qc.invalidateQueries({ queryKey: ["community"] });
    reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setKind(initialKind);
        else onClose();
      }}
    >
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>Submit community art</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2">
          {COMMUNITY_KINDS.map((k) => (
            <Button
              key={k.id}
              size="sm"
              variant={kind === k.id ? "default" : "panel"}
              onClick={() => setKind(k.id)}
            >
              {k.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {kind === "deco"
            ? "Use a square transparent PNG. The middle stays clear for the avatar, your art goes around it."
            : "Use a wide image (about 4:1). The member's name is shown on top of it."}
        </p>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Name of your creation"
        />
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Tell people about it (optional)"
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/gif,image/webp,image/jpeg"
          className="hidden"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {image && (
          <div className="space-y-4 rounded-2xl bg-sunk p-4">
            <div className="grid min-h-28 place-items-center overflow-hidden p-2">
              <ItemPreview
                item={{ kind, image_url: image, scale, offset_x: offsetX, offset_y: offsetY }}
                me={me}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Smaller</span>
                <span className="font-semibold text-foreground">
                  Size {Math.round(scale * 100)}%
                </span>
                <span>Bigger</span>
              </div>
              <Slider
                aria-label="Size"
                min={SCALE_MIN}
                max={SCALE_MAX}
                step={0.05}
                value={[scale]}
                onValueChange={([v]) => setScale(Math.round((v ?? 1) * 100) / 100)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Left</span>
                <span className="font-semibold text-foreground">
                  {offsetX === 0
                    ? "Centre"
                    : `${Math.abs(offsetX)}% ${offsetX < 0 ? "left" : "right"}`}
                </span>
                <span>Right</span>
              </div>
              <Slider
                aria-label="Move left or right"
                min={-OFFSET_MAX}
                max={OFFSET_MAX}
                step={1}
                value={[offsetX]}
                onValueChange={([v]) => setOffsetX(v ?? 0)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Up</span>
                <span className="font-semibold text-foreground">
                  {offsetY === 0
                    ? "Middle"
                    : `${Math.abs(offsetY)}% ${offsetY < 0 ? "up" : "down"}`}
                </span>
                <span>Down</span>
              </div>
              <Slider
                aria-label="Move up or down"
                min={-OFFSET_MAX}
                max={OFFSET_MAX}
                step={1}
                value={[offsetY]}
                onValueChange={([v]) => setOffsetY(v ?? 0)}
              />
            </div>
            {(scale !== 1 || offsetX !== 0 || offsetY !== 0) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setScale(1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
              >
                Reset size and position
              </Button>
            )}
          </div>
        )}
        <div className="rounded-2xl border border-sun/30 bg-sun/10 p-3 text-sm">
          <b className="flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-sun" /> No AI-looking copies
          </b>
          <p className="mt-1 text-muted-foreground">{ORIGINAL_ART_RULE}</p>
          <label className="mt-2 flex cursor-pointer items-center gap-2 font-medium">
            <Checkbox checked={original} onCheckedChange={(v) => setOriginal(v === true)} />I made
            this myself. It isn't AI-generated or copied.
          </label>
        </div>
        <div className="flex gap-2">
          <Button variant="panel" onClick={() => fileRef.current?.click()} disabled={busy}>
            <ImagePlus /> {image ? "Change image" : "Attach artwork"}
          </Button>
          <Button className="ml-auto" onClick={submit} disabled={busy || !original || !image}>
            <Send /> Send for review
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Review (admins) ----------
function ReviewQueue() {
  const { me, openProfile } = useHorizon();
  const qc = useQueryClient();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const queue = useCommunityItems("review-queue", () =>
    db
      .from("community_items")
      .select(SELECT)
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
  );

  async function review(id: string, approve: boolean) {
    const note = approve ? "" : reasons[id] || REJECT_REASONS[0];
    const { error } = await db.rpc("review_community_item", {
      _id: id,
      _approve: approve,
      _note: note,
    });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(approve ? "Approved, it's now in the community gallery" : "Not approved");
    qc.invalidateQueries({ queryKey: ["community"] });
    void loadCommunityCosmetics();
  }

  return (
    <section className="rounded-3xl border border-badge-art/40 bg-sunk p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <Palette className="h-5 w-5 text-badge-art" /> Art review
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        As an admin you decide what goes in the gallery. Turn down anything that looks AI-made or
        copied.
      </p>
      <div className="mt-4 space-y-3">
        {queue.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {queue.data && !queue.data.length && (
          <p className="text-sm text-muted-foreground">Nothing waiting for review.</p>
        )}
        {queue.data?.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-4 rounded-2xl bg-panel p-4">
            <a
              href={s.image_url}
              target="_blank"
              rel="noreferrer"
              className="grid h-24 w-44 flex-none place-items-center"
              title="Open full image"
            >
              <ItemPreview item={s} me={me} />
            </a>
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <b>{s.name}</b>
                <span className="rounded bg-sunk px-1.5 py-0.5 text-[10px] font-bold uppercase">
                  {s.kind === "deco" ? "Decoration" : "Nameplate"}
                </span>
              </div>
              <button
                onClick={() => openProfile(s.user_id)}
                className="text-muted-foreground hover:underline"
              >
                by {s.author?.display_name} (@{s.author?.username})
              </button>
              {s.description && <p className="whitespace-pre-wrap">{s.description}</p>}
              <div className="text-xs text-muted-foreground">
                {new Date(s.created_at).toLocaleString()}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Button size="sm" onClick={() => review(s.id, true)}>
                <Check /> Approve
              </Button>
              <select
                value={reasons[s.id] ?? REJECT_REASONS[0]}
                onChange={(e) => setReasons((r) => ({ ...r, [s.id]: e.target.value }))}
                className="h-8 rounded-md border border-border bg-sunk px-2 text-xs"
                aria-label="Reason for not approving"
              >
                {REJECT_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <Button size="sm" variant="panel" onClick={() => review(s.id, false)}>
                <X /> Disapprove
              </Button>
            </div>
          </div>
        ))}
      </div>
      <ApprovedManager />
    </section>
  );
}

/** Lets admins take an already approved item back out of the gallery. */
function ApprovedManager() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const approved = useCommunityItems("approved-all", () =>
    db
      .from("community_items")
      .select(SELECT)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(200),
  );

  async function remove(id: string) {
    const { error } = await db.rpc("review_community_item", {
      _id: id,
      _approve: false,
      _note: "Removed from the gallery by the Horizon team",
    });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success("Removed from the gallery");
    qc.invalidateQueries({ queryKey: ["community"] });
    qc.invalidateQueries({ queryKey: ["profile"] });
    void loadCommunityCosmetics();
  }

  if (!approved.data?.length) return null;
  return (
    <div className="mt-4">
      <button
        onClick={() => setOpen((v) => !v)}
        className="text-xs font-bold text-muted-foreground hover:text-foreground"
      >
        {open ? "Hide" : "Manage"} approved items ({approved.data.length})
      </button>
      {open && (
        <div className="mt-2 space-y-1.5">
          {approved.data.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-3 rounded-xl bg-panel px-3 py-2 text-sm"
            >
              <img src={s.image_url} alt="" className="h-8 w-8 rounded-md object-contain" />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              <Button size="sm" variant="panel" onClick={() => remove(s.id)}>
                <Ban /> Take down
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
