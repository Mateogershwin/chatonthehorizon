import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_POLL_HOURS,
  endPoll,
  isPollOpen,
  MAX_POLL_OPTION,
  MAX_POLL_OPTIONS,
  MAX_POLL_QUESTION,
  POLL_DURATIONS,
  pollTimeLeft,
  tallyPoll,
  validatePoll,
  votePoll,
  type Poll,
  type PollDraft,
} from "@/lib/horizon/polls";

/** The form for making a poll. onPost sends it and throws if that fails. */
export function PollCreateDialog({
  open,
  onOpenChange,
  onPost,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPost: (draft: PollDraft) => Promise<void>;
}) {
  const blank = (): PollDraft => ({
    question: "",
    options: ["", ""],
    allowMultiple: false,
    hours: DEFAULT_POLL_HOURS,
  });
  const [draft, setDraft] = useState<PollDraft>(blank);
  const [posting, setPosting] = useState(false);
  useEffect(() => {
    if (open) setDraft(blank());
  }, [open]);

  const problem = validatePoll(draft);
  const setOption = (i: number, value: string) =>
    setDraft((d) => ({ ...d, options: d.options.map((o, j) => (j === i ? value : o)) }));

  async function post() {
    if (problem) {
      toast.error(problem);
      return;
    }
    setPosting(true);
    try {
      await onPost(draft);
      onOpenChange(false);
    } catch {
      // onPost already told the person what went wrong.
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
            <BarChart3 className="h-5 w-5 text-primary" /> Create a poll
          </DialogTitle>
          <DialogDescription>Ask a question and let everyone here vote.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void post();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="poll-question">Question</Label>
            <Input
              id="poll-question"
              autoFocus
              value={draft.question}
              maxLength={MAX_POLL_QUESTION}
              placeholder="What should we play tonight?"
              onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Answers</Label>
            {draft.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  aria-label={`Answer ${i + 1}`}
                  value={o}
                  maxLength={MAX_POLL_OPTION}
                  placeholder={`Answer ${i + 1}`}
                  onChange={(e) => setOption(i, e.target.value)}
                />
                {draft.options.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove answer ${i + 1}`}
                    title="Remove answer"
                    onClick={() =>
                      setDraft((d) => ({ ...d, options: d.options.filter((_, j) => j !== i) }))
                    }
                    className="grid h-9 w-9 flex-none place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-destructive"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {draft.options.length < MAX_POLL_OPTIONS && (
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, options: [...d.options, ""] }))}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-accent"
              >
                <Plus className="h-4 w-4" /> Add another answer
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="poll-duration">Runs for</Label>
            <select
              id="poll-duration"
              value={draft.hours}
              onChange={(e) => setDraft((d) => ({ ...d, hours: Number(e.target.value) }))}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {POLL_DURATIONS.map((x) => (
                <option key={x.hours} value={x.hours}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="poll-multiple">Let people pick more than one answer</Label>
            <Switch
              id="poll-multiple"
              checked={draft.allowMultiple}
              onCheckedChange={(v) => setDraft((d) => ({ ...d, allowMultiple: v }))}
            />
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
              {posting ? "Posting…" : "Post poll"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A poll inside a chat message: the question, each answer with its votes, and voting. */
export function PollCard({
  question,
  poll,
  loading,
  uid,
}: {
  question: string;
  poll: Poll | undefined;
  loading: boolean;
  uid: string;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [peek, setPeek] = useState(false);
  const [, tick] = useState(0);
  // Keep the "time left" line fresh while the chat is open.
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  if (!poll)
    return (
      <div className="mt-1 w-full max-w-md rounded-2xl border border-border bg-panel p-3">
        <div className="font-bold">{question}</div>
        <div className="mt-1 text-sm text-muted-foreground">
          {loading ? "Loading poll…" : "This poll couldn't be loaded."}
        </div>
      </div>
    );

  const open = isPollOpen(poll);
  const { counts, voters, mine, top } = tallyPoll(poll, uid);
  const voted = mine.size > 0;
  const showResults = voted || !open || peek;
  const total = counts.reduce((a, b) => a + b, 0);

  async function pick(i: number) {
    if (!open || busy || !poll) return;
    let next: number[];
    if (poll.allow_multiple) next = mine.has(i) ? [...mine].filter((x) => x !== i) : [...mine, i];
    else next = mine.has(i) ? [] : [i];
    // Show the vote straight away, then save it.
    const votes = [
      ...poll.votes.filter((v) => v.user_id !== uid),
      ...next.map((option_index) => ({ user_id: uid, option_index })),
    ];
    qc.setQueriesData<Poll[]>({ queryKey: ["polls"] }, (old) =>
      old?.map((p) => (p.message_id === poll.message_id ? { ...p, votes } : p)),
    );
    setBusy(true);
    try {
      await votePoll(poll.message_id, next);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Your vote couldn't be saved");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["polls"] });
    }
  }

  async function end() {
    if (!poll) return;
    try {
      await endPoll(poll.message_id);
      qc.invalidateQueries({ queryKey: ["polls"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The poll couldn't be ended");
    }
  }

  return (
    <div
      className="mt-1 w-full max-w-md rounded-2xl border border-border bg-panel p-3"
      role="group"
      aria-label={`Poll: ${question}`}
    >
      <div className="flex items-start gap-2">
        <BarChart3 className="mt-0.5 h-4 w-4 flex-none text-primary" />
        <div className="min-w-0 break-words font-bold">{question}</div>
      </div>
      <div className="mt-0.5 pl-6 text-xs text-muted-foreground">
        {poll.allow_multiple ? "Pick one or more answers" : "Pick one answer"}
      </div>
      <div className="mt-2.5 space-y-1.5">
        {poll.options.map((label, i) => {
          const n = counts[i] ?? 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          const chosen = mine.has(i);
          const winner = !open && n > 0 && n === top;
          return (
            <button
              key={i}
              type="button"
              disabled={!open || busy}
              aria-pressed={chosen}
              onClick={() => pick(i)}
              className={cn(
                "relative flex w-full items-center gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left text-sm transition",
                chosen ? "border-primary" : "border-border",
                open ? "hover:border-primary/60" : "cursor-default",
              )}
            >
              {showResults && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-0 left-0 transition-all",
                    chosen || winner ? "bg-primary/25" : "bg-accent",
                  )}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative grid h-4 w-4 flex-none place-items-center border",
                  poll.allow_multiple ? "rounded" : "rounded-full",
                  chosen
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-muted-foreground/60",
                )}
              >
                {chosen && <Check className="h-3 w-3" />}
              </span>
              <span className="relative min-w-0 flex-1 break-words font-medium">{label}</span>
              {winner && (
                <span className="relative text-xs" title="Most votes">
                  🏆
                </span>
              )}
              {showResults && (
                <span className="relative flex-none text-xs font-semibold tabular-nums text-muted-foreground">
                  {n} · {pct}%
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>
          {voters} {voters === 1 ? "vote" : "votes"}
        </span>
        <span>·</span>
        <span>{pollTimeLeft(poll.ends_at)}</span>
        {open && !voted && (
          <button
            type="button"
            className="font-semibold text-primary hover:underline"
            onClick={() => setPeek((v) => !v)}
          >
            {peek ? "Hide results" : "Show results"}
          </button>
        )}
        {open && poll.created_by === uid && (
          <button
            type="button"
            className="ml-auto font-semibold hover:text-destructive"
            onClick={end}
          >
            End poll now
          </button>
        )}
      </div>
    </div>
  );
}
