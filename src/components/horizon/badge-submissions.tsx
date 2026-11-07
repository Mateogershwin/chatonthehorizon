import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useHorizon } from "@/components/horizon/app-context";
import { activeBadges, errMsg, uploadImage } from "@/lib/horizon/data";
import { findBadge } from "@/lib/badges";

type Kind = "bug" | "art";
export interface Submission {
  id: string;
  user_id: string;
  badge: string;
  title: string;
  details: string;
  image_url: string | null;
  status: string;
  created_at: string;
}

const STATUS_CLASS: Record<string, string> = {
  pending: "text-muted-foreground",
  approved: "text-badge-art",
  rejected: "text-destructive",
};

export function useMySubmissions(uid: string) {
  return useQuery({
    queryKey: ["submissions", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("badge_submissions")
        .select("id, user_id, badge, title, details, image_url, status, created_at")
        .eq("user_id", uid)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Submission[];
    },
  });
}

/** "Earn badges" section on the Earn page. */
export function EarnBadges() {
  const { uid, me } = useHorizon();
  const mine = useMySubmissions(uid);
  const [open, setOpen] = useState<Kind | null>(null);
  const has = activeBadges(me);

  const card = (kind: Kind, how: string) => {
    const b = findBadge(kind)!;
    const owned = has.includes(kind);
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-sunk p-4">
        <span className={cn("grid h-10 w-10 place-items-center rounded-xl bg-panel", b.colorClass)}>{b.icon("h-5 w-5")}</span>
        <div className="flex-1">
          <b>{b.name}</b>
          <div className="text-sm text-muted-foreground">{how}</div>
        </div>
        {owned ? (
          <Button variant="panel" disabled>Earned ✓</Button>
        ) : (
          <Button onClick={() => setOpen(kind)}>{kind === "bug" ? "Report a bug" : "Submit artwork"}</Button>
        )}
      </div>
    );
  };

  return (
    <section className="max-w-3xl space-y-2">
      <h3 className="font-bold">Earn badges</h3>
      <p className="text-sm text-muted-foreground">Badges can't be bought. Send something in and the Horizon team will check it.</p>
      {card("bug", "Find a real bug and explain how to make it happen.")}
      {card("art", "Share original artwork you made for Horizon.")}
      {!!mine.data?.length && (
        <div className="space-y-1.5 pt-2">
          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Your submissions</div>
          {mine.data.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-xl bg-sunk px-3 py-2 text-sm">
              <span className={findBadge(s.badge)?.colorClass}>{findBadge(s.badge)?.icon("h-4 w-4")}</span>
              <span className="flex-1 truncate">{s.title}</span>
              <span className={cn("text-xs font-bold capitalize", STATUS_CLASS[s.status])}>
                {s.status === "pending" ? "Waiting for review" : s.status}
              </span>
            </div>
          ))}
        </div>
      )}
      <SubmitDialog kind={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function SubmitDialog({ kind, onClose }: { kind: Kind | null; onClose: () => void }) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => { setTitle(""); setDetails(""); setImage(null); };

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try { setImage(await uploadImage(uid, file, "art", 1600)); }
    catch (e) { toast.error(errMsg(e)); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (!kind) return;
    setBusy(true);
    const { error } = await supabase.rpc("submit_badge_request", { _badge: kind, _title: title, _details: details, _image_url: image ?? "" });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Sent! The team will review it soon.");
    qc.invalidateQueries({ queryKey: ["submissions", uid] });
    reset();
    onClose();
  }

  return (
    <Dialog open={!!kind} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>{kind === "bug" ? "Report a bug" : "Submit artwork"}</DialogTitle>
        </DialogHeader>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={kind === "bug" ? "Short summary of the bug" : "Name of your artwork"} />
        <Textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={4000}
          rows={5}
          placeholder={kind === "bug" ? "What happened, what you expected, and the steps to make it happen again" : "Tell us about it (optional)"}
        />
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        {image ? (
          <img src={image} alt="Your upload" className="max-h-48 rounded-xl object-contain" />
        ) : null}
        <div className="flex gap-2">
          <Button variant="panel" onClick={() => fileRef.current?.click()} disabled={busy}>
            <ImagePlus /> {image ? "Change image" : kind === "art" ? "Attach artwork" : "Add screenshot"}
          </Button>
          <Button className="ml-auto" onClick={submit} disabled={busy}>
            <Send /> Send
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Review queue on the Admin page. */
export function ReviewQueue() {
  const { openProfile } = useHorizon();
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ["review-queue"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("badge_submissions")
        .select("id, user_id, badge, title, details, image_url, status, created_at, author:profiles!badge_submissions_user_id_fkey(username, display_name)")
        .eq("status", "pending")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  async function review(id: string, approve: boolean) {
    const { error } = await supabase.rpc("review_badge_submission", { _id: id, _approve: approve });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(approve ? "Approved, badge given" : "Rejected");
    qc.invalidateQueries({ queryKey: ["review-queue"] });
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  }

  return (
    <section className="max-w-4xl">
      <h3 className="font-bold">Badge submissions</h3>
      <p className="mt-1 text-sm text-muted-foreground">Approve a bug report or artwork to give its badge.</p>
      <div className="mt-3 space-y-2">
        {!queue.data?.length && <p className="text-sm text-muted-foreground">Nothing waiting for review.</p>}
        {queue.data?.map((s) => {
          const b = findBadge(s.badge)!;
          const author = s.author as { username: string; display_name: string } | null;
          return (
            <div key={s.id} className="space-y-2 rounded-2xl bg-sunk p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={b.colorClass}>{b.icon("h-4 w-4")}</span>
                <b>{s.title}</b>
                <button onClick={() => openProfile(s.user_id)} className="text-muted-foreground hover:underline">
                  by {author?.display_name} (@{author?.username})
                </button>
                <span className="ml-auto text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</span>
              </div>
              {s.details && <p className="whitespace-pre-wrap text-sm">{s.details}</p>}
              {s.image_url && (
                <a href={s.image_url} target="_blank" rel="noreferrer">
                  <img src={s.image_url} alt={s.title} className="max-h-64 rounded-xl object-contain" />
                </a>
              )}
              <div className="flex gap-2">
                <Button size="sm" onClick={() => review(s.id, true)}>Approve</Button>
                <Button size="sm" variant="panel" onClick={() => review(s.id, false)}>Reject</Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
