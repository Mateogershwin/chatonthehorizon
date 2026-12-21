import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Brain, Check, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { serverHasPermission, type ServerData } from "@/lib/horizon/data";
import {
  answerTrivia,
  isTriviaOpen,
  isTriviaSetupMissing,
  postTodaysTrivia,
  saveTriviaSettings,
  triviaChannels,
  triviaRevealed,
  triviaSummary,
  TRIVIA_REWARD,
  useTriviaSettings,
  type TriviaState,
} from "@/lib/horizon/daily-trivia";

const LETTERS = ["A", "B", "C", "D"];

/** Server settings > Trivia: turn the daily question on and pick its channel. */
export function DailyTriviaSettings({
  serverId,
  uid,
  data,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
}) {
  const qc = useQueryClient();
  const settings = useTriviaSettings(serverId);
  const canManage = serverHasPermission(data, uid, "manage_server");
  const channels = triviaChannels(data.channels);
  const [enabled, setEnabled] = useState(false);
  const [channelId, setChannelId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loaded || !settings.isSuccess) return;
    setEnabled(settings.data?.enabled ?? false);
    setChannelId(settings.data?.channel_id ?? channels[0]?.id ?? "");
    setLoaded(true);
  }, [loaded, settings.isSuccess, settings.data, channels]);

  if (isTriviaSetupMissing(settings.error)) {
    return (
      <p className="rounded-xl border border-border bg-sunk p-4 text-sm text-muted-foreground">
        Daily trivia is almost ready. It switches on once the daily_trivia.sql database update has
        been run.
      </p>
    );
  }

  async function save() {
    if (!channelId) {
      toast.error("Pick a text channel first");
      return;
    }
    setBusy(true);
    try {
      await saveTriviaSettings(serverId, channelId, enabled);
      await qc.invalidateQueries({ queryKey: ["daily-trivia-settings", serverId] });
      if (enabled) {
        // Post today's question straight away so people can see it working.
        await postTodaysTrivia(serverId).catch(() => null);
        qc.invalidateQueries({ queryKey: ["messages"] });
      }
      toast.success(enabled ? "Daily trivia is on" : "Daily trivia is off");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  const changed =
    loaded &&
    (enabled !== (settings.data?.enabled ?? false) ||
      channelId !== (settings.data?.channel_id ?? channelId));

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-primary/15 text-2xl">
          🧠
        </span>
        <div>
          <h3 className="font-bold">Daily trivia</h3>
          <p className="text-sm text-muted-foreground">
            A new multiple-choice question every day, posted by the Daily Trivia bot. Everyone gets
            one guess, and the answer shows once they've picked. The first right answer each day
            pays {TRIVIA_REWARD} Glomes.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-y border-border py-4">
        <Label htmlFor="trivia-on" className="text-sm font-bold">
          Post a question every day
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            New questions arrive each day at midnight UTC, as soon as someone opens the server.
          </span>
        </Label>
        <Switch
          id="trivia-on"
          checked={enabled}
          disabled={!canManage || !loaded}
          onCheckedChange={setEnabled}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="trivia-channel">Channel</Label>
        <select
          id="trivia-channel"
          value={channelId}
          disabled={!canManage || !loaded}
          onChange={(e) => setChannelId(e.target.value)}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.name}
            </option>
          ))}
        </select>
      </div>
      {canManage ? (
        <Button onClick={save} disabled={busy || !loaded || !changed}>
          {busy ? "Saving…" : "Save"}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only people with Manage Server can change this.
        </p>
      )}
    </div>
  );
}

/** A trivia question inside a chat message: four answers, one guess, then the results. */
export function TriviaCard({
  question,
  state,
  loading,
}: {
  question: string;
  state: TriviaState | undefined;
  loading: boolean;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  if (!state)
    return (
      <div className="mt-1 w-full max-w-md rounded-2xl border border-border bg-panel p-3">
        <div className="font-bold">{question}</div>
        <div className="mt-1 text-sm text-muted-foreground">
          {loading ? "Loading question…" : "This question couldn't be loaded."}
        </div>
      </div>
    );

  const open = isTriviaOpen(state);
  const revealed = triviaRevealed(state);
  const guessed = state.my_choice !== null && state.my_choice !== undefined;
  const total = state.answered;

  async function pick(i: number) {
    if (!state || !open || guessed || busy) return;
    setBusy(true);
    try {
      const r = await answerTrivia(state.message_id, i);
      if (r.correct)
        toast.success(r.glomes > 0 ? `Right! +${r.glomes} Glomes` : "Right answer! 🎉");
      else toast(`Not quite. It was ${state.options[r.answer] ?? "another answer"}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Your answer couldn't be saved");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["daily-trivia"] });
    }
  }

  return (
    <div
      className="mt-1 w-full max-w-md rounded-2xl border border-border bg-panel p-3"
      role="group"
      aria-label={`Trivia question: ${question}`}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary">
        <Brain className="h-3.5 w-3.5" /> Daily trivia
      </div>
      <div className="mt-1 break-words font-bold">{question}</div>
      <div className="mt-2.5 space-y-1.5">
        {state.options.map((label, i) => {
          const n = state.counts?.[i] ?? 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          const mine = state.my_choice === i;
          const right = revealed && state.answer === i;
          const wrongPick = mine && revealed && !right;
          return (
            <button
              key={i}
              type="button"
              disabled={!open || guessed || busy}
              aria-pressed={mine}
              onClick={() => pick(i)}
              className={cn(
                "relative flex w-full items-center gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left text-sm transition",
                right ? "border-emerald-500" : wrongPick ? "border-destructive" : "border-border",
                open && !guessed ? "hover:border-primary/60" : "cursor-default",
              )}
            >
              {revealed && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-0 left-0 transition-all",
                    right ? "bg-emerald-500/20" : wrongPick ? "bg-destructive/20" : "bg-accent",
                  )}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative grid h-5 w-5 flex-none place-items-center rounded-md border text-[11px] font-bold",
                  right
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : wrongPick
                      ? "border-destructive bg-destructive text-white"
                      : "border-muted-foreground/60",
                )}
              >
                {right ? (
                  <Check className="h-3 w-3" />
                ) : wrongPick ? (
                  <X className="h-3 w-3" />
                ) : (
                  LETTERS[i]
                )}
              </span>
              <span className="relative min-w-0 flex-1 break-words font-medium">{label}</span>
              {mine && (
                <span className="relative text-[10px] font-bold text-muted-foreground">YOU</span>
              )}
              {revealed && (
                <span className="relative flex-none text-xs font-semibold tabular-nums text-muted-foreground">
                  {n} · {pct}%
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 text-xs text-muted-foreground">
        {triviaSummary(state)}
        {" · "}
        {open
          ? guessed
            ? "Come back tomorrow for a new one"
            : "Pick an answer, you get one guess"
          : "Closed"}
      </div>
    </div>
  );
}
