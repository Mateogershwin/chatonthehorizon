import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Gift, PartyPopper, Ticket, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  closeGiveaway,
  DEFAULT_GIVEAWAY_MINUTES,
  drawGiveawayOnce,
  enterGiveaway,
  GIVEAWAY_DURATIONS,
  giveawayTimeLeft,
  isGiveawayOpen,
  MAX_GIVEAWAY_TITLE,
  MAX_GIVEAWAY_WINNERS,
  needsDraw,
  validateGiveaway,
  winnerName,
  type GiveawayDraft,
  type GiveawayState,
} from "@/lib/horizon/giveaways";

/** The form for starting a giveaway. onStart posts it and throws if that fails. */
export function GiveawayCreateDialog({
  open,
  onOpenChange,
  onStart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: (draft: GiveawayDraft) => Promise<void>;
}) {
  const blank = (): GiveawayDraft => ({
    code: "",
    title: "",
    winners: 1,
    minutes: DEFAULT_GIVEAWAY_MINUTES,
  });
  const [draft, setDraft] = useState<GiveawayDraft>(blank);
  const [posting, setPosting] = useState(false);
  useEffect(() => {
    if (open) setDraft(blank());
  }, [open]);

  const problem = validateGiveaway(draft);

  async function start() {
    if (problem) {
      toast.error(problem);
      return;
    }
    setPosting(true);
    try {
      await onStart(draft);
      onOpenChange(false);
    } catch {
      // onStart already told the person what went wrong.
    } finally {
      setPosting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!posting) onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-primary" /> Start a Glome giveaway
          </DialogTitle>
          <DialogDescription>
            Type a Glome code. The Giveaway Bot posts it here, people enter, and the winners are
            paid the code's Glomes. Nobody sees the code.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="giveaway-code">Glome code</Label>
            <Input
              id="giveaway-code"
              autoFocus
              autoComplete="off"
              value={draft.code}
              maxLength={24}
              placeholder="ENTER-CODE"
              className="font-mono uppercase"
              onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value.toUpperCase() }))}
            />
            <p className="text-xs text-muted-foreground">
              Each winner gets what the code is worth. The code needs one use left for every winner.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="giveaway-title">Title (optional)</Label>
            <Input
              id="giveaway-title"
              value={draft.title}
              maxLength={MAX_GIVEAWAY_TITLE}
              placeholder="Christmas Glome drop"
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="giveaway-winners">Winners</Label>
              <Input
                id="giveaway-winners"
                type="number"
                min={1}
                max={MAX_GIVEAWAY_WINNERS}
                value={draft.winners}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, winners: Math.floor(Number(e.target.value)) }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="giveaway-duration">Runs for</Label>
              <select
                id="giveaway-duration"
                value={draft.minutes}
                onChange={(e) => setDraft((d) => ({ ...d, minutes: Number(e.target.value) }))}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {GIVEAWAY_DURATIONS.map((x) => (
                  <option key={x.minutes} value={x.minutes}>
                    {x.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={posting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!!problem || posting}>
              {posting ? "Starting…" : "Start giveaway"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A giveaway inside a chat message: the prize, time left, entries, and the Enter button or the winners. */
export function GiveawayCard({
  title,
  state,
  loading,
  uid,
}: {
  title: string;
  state: GiveawayState | undefined;
  loading: boolean;
  uid: string;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const endsAt = state ? new Date(state.ends_at).getTime() : 0;
  // Tick every second near the end, otherwise every 30 seconds.
  useEffect(() => {
    if (!state || state.drawn) return;
    const close = endsAt - Date.now() < 120_000;
    const t = window.setInterval(() => setNow(Date.now()), close ? 1000 : 30_000);
    return () => window.clearInterval(t);
  }, [state, endsAt]);
  // Once time is up, ask the database to draw the winners (it only ever draws once).
  useEffect(() => {
    if (!state || !needsDraw(state, now)) return;
    void drawGiveawayOnce(state.message_id).then((asked) => {
      if (!asked) return;
      qc.invalidateQueries({ queryKey: ["giveaways"] });
      qc.invalidateQueries({ queryKey: ["messages"] });
    });
  }, [state, now, qc]);

  if (!state)
    return (
      <div className="mt-1 w-full max-w-md rounded-2xl border border-border bg-panel p-3">
        <div className="font-bold">🎁 {title}</div>
        <div className="mt-1 text-sm text-muted-foreground">
          {loading ? "Loading giveaway…" : "This giveaway couldn't be loaded."}
        </div>
      </div>
    );

  const open = isGiveawayOpen(state, now);
  const won = state.winner_list.some((w) => w.id === uid);

  async function run(job: () => Promise<void>, ok?: string) {
    setBusy(true);
    try {
      await job();
      if (ok) toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That didn't work");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["giveaways"] });
      qc.invalidateQueries({ queryKey: ["messages"] });
    }
  }

  return (
    <div
      className={cn(
        "mt-1 w-full max-w-md overflow-hidden rounded-2xl border bg-panel",
        open ? "border-primary/50" : "border-border",
      )}
      role="group"
      aria-label={`Giveaway: ${state.title}`}
    >
      <div className="flex items-center gap-3 bg-gradient-to-r from-primary/25 via-primary/10 to-transparent px-3 py-2.5">
        <div
          className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-primary/20 text-xl"
          aria-hidden
        >
          🎁
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wide text-primary">
            Glome giveaway
          </div>
          <div className="break-words font-bold">{state.title}</div>
        </div>
      </div>
      <div className="space-y-2 p-3 text-sm">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Ticket className="h-3.5 w-3.5" />
            <b className="text-foreground">{state.amount.toLocaleString()} Glomes</b> each
          </span>
          <span className="flex items-center gap-1.5">
            <PartyPopper className="h-3.5 w-3.5" />
            {state.winners} {state.winners === 1 ? "winner" : "winners"}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {state.entries} {state.entries === 1 ? "entry" : "entries"}
          </span>
        </div>

        {open ? (
          <>
            <div className="text-xs text-muted-foreground">
              {giveawayTimeLeft(state.ends_at, now)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {state.host_id === uid ? (
                <span className="text-xs text-muted-foreground">
                  You're hosting this one, so you can't enter.
                </span>
              ) : state.entered ? (
                <>
                  <span className="text-sm font-semibold text-primary">
                    ✓ You're in! Good luck.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => enterGiveaway(state.message_id, false))}
                    className="text-xs font-semibold text-muted-foreground hover:text-destructive"
                  >
                    Leave
                  </button>
                </>
              ) : (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(() => enterGiveaway(state.message_id), "You're in the giveaway! 🎉")
                  }
                >
                  <Gift className="h-4 w-4" /> Enter
                </Button>
              )}
              {state.can_manage && (
                <span className="ml-auto flex gap-3 text-xs">
                  <button
                    type="button"
                    disabled={busy}
                    className="font-semibold hover:text-primary"
                    onClick={() => run(() => closeGiveaway(state.message_id, false))}
                  >
                    Draw now
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="font-semibold hover:text-destructive"
                    onClick={() =>
                      run(() => closeGiveaway(state.message_id, true), "Giveaway cancelled")
                    }
                  >
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </>
        ) : !state.drawn ? (
          <div className="text-xs text-muted-foreground">Drawing winners…</div>
        ) : state.cancelled ? (
          <div className="text-xs text-muted-foreground">
            This giveaway was cancelled. Nobody won.
          </div>
        ) : state.winner_list.length === 0 ? (
          <div className="text-xs text-muted-foreground">
            Ended. Nobody entered, so there was no winner.
          </div>
        ) : (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {state.winner_list.length === 1 ? "Winner" : "Winners"}
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {state.winner_list.map((w) => (
                <span
                  key={w.id}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    w.id === uid ? "bg-primary text-primary-foreground" : "bg-accent",
                  )}
                >
                  🏆 {winnerName(w)}
                </span>
              ))}
            </div>
            {won && (
              <div className="mt-2 text-sm font-semibold text-primary">
                You won {state.amount.toLocaleString()} Glomes! They're in your wallet.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
