import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errMsg, type ServerData } from "@/lib/horizon/data";
import {
  BOT_PLACEHOLDERS,
  customBotsKey,
  deleteCustomBot,
  deleteCustomBotCommand,
  fillBotReply,
  MAX_BOT_COMMANDS,
  MAX_BOT_NAME,
  MAX_BOT_REPLY,
  MAX_CUSTOM_BOTS,
  MAX_TRIGGER,
  normalizeTrigger,
  saveCustomBot,
  saveCustomBotCommand,
  triggerProblem,
  useCustomBots,
  type CustomBot,
  type CustomBotCommand,
} from "@/lib/custom-bots";
import { useHorizon } from "./app-context";

type Draft = { id: string | null; name: string; emoji: string; welcome: string };
type CommandDraft = { botId: string; id: string | null; trigger: string; response: string };

/** "Your own bots": server owners build bots from !commands and reply templates. */
export function CustomBotsManager({
  serverId,
  data,
  canManage,
}: {
  serverId: string;
  data: ServerData;
  canManage: boolean;
}) {
  const { me } = useHorizon();
  const qc = useQueryClient();
  const query = useCustomBots(serverId);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [command, setCommand] = useState<CommandDraft | null>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const state = query.data;
  const bots = state?.bots ?? [];
  const allTriggers = bots.flatMap((b) => b.commands);

  const previewCtx = {
    user: me.display_name,
    username: me.username,
    server: data.server.name,
    channel: data.channels[0]?.name ?? "general",
    members: data.members.length,
    args: "something",
  };

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      await qc.invalidateQueries({ queryKey: customBotsKey(serverId) });
      toast.success(done);
      return true;
    } catch (error) {
      toast.error(errMsg(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveBot() {
    if (!draft) return;
    const ok = await run(
      () =>
        saveCustomBot({
          serverId,
          botId: draft.id,
          name: draft.name,
          emoji: draft.emoji,
          welcome: draft.welcome,
          enabled: true,
        }),
      draft.id ? "Bot saved" : "Bot made! Now give it a command",
    );
    if (ok) setDraft(null);
  }

  async function toggleBot(bot: CustomBot, enabled: boolean) {
    await run(
      () =>
        saveCustomBot({
          serverId,
          botId: bot.id,
          name: bot.name,
          emoji: bot.emoji,
          welcome: bot.welcome_message ?? "",
          enabled,
        }),
      enabled ? `${bot.name} is on` : `${bot.name} is off`,
    );
  }

  async function removeBot(bot: CustomBot) {
    if (!window.confirm(`Delete ${bot.name} and all its commands?`)) return;
    await run(() => deleteCustomBot(bot.id), "Bot deleted");
  }

  async function saveCommand() {
    if (!command) return;
    const ok = await run(
      () => saveCustomBotCommand(command.botId, command.id, command.trigger, command.response),
      `!${normalizeTrigger(command.trigger)} saved. Try it in a channel!`,
    );
    if (ok) setCommand(null);
  }

  async function removeCommand(c: CustomBotCommand) {
    await run(() => deleteCustomBotCommand(c.id), `!${c.trigger} deleted`);
  }

  function insertPlaceholder(code: string) {
    if (!command) return;
    const el = replyRef.current;
    const start = el?.selectionStart ?? command.response.length;
    const end = el?.selectionEnd ?? command.response.length;
    const next = (command.response.slice(0, start) + code + command.response.slice(end)).slice(
      0,
      MAX_BOT_REPLY,
    );
    setCommand({ ...command, response: next });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + code.length, start + code.length);
    });
  }

  const commandProblem = command
    ? triggerProblem(
        command.trigger,
        allTriggers.filter((c) => c.id !== command.id).map((c) => c.trigger),
      )
    : null;

  return (
    <section className="mt-2 border-t border-border pt-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">Your own bots</h3>
          <p className="text-sm text-muted-foreground">
            Make a bot for this server. Give it commands like{" "}
            <code className="text-sun">!hello</code> and write what it says back. Anyone can type{" "}
            <code className="text-sun">!commands</code> to see them all.
          </p>
        </div>
        {canManage && state?.ready && !draft && bots.length < MAX_CUSTOM_BOTS && (
          <Button
            size="sm"
            onClick={() => setDraft({ id: null, name: "", emoji: "🤖", welcome: "" })}
            disabled={busy}
          >
            <Plus /> New bot
          </Button>
        )}
      </div>

      {query.isLoading && <p className="mt-4 text-sm text-muted-foreground">Loading bots…</p>}
      {state && !state.ready && (
        <p className="mt-4 rounded-xl border border-border bg-sunk p-3 text-sm text-muted-foreground">
          🛠️ Custom bots are almost ready. They switch on once Horizon's database update is run.
        </p>
      )}
      {state?.ready && !bots.length && !draft && (
        <p className="mt-4 text-sm text-muted-foreground">
          No custom bots yet.{canManage ? " Press New bot to make one." : ""}
        </p>
      )}

      {draft && (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-sunk p-3">
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bot-emoji">Emoji</Label>
              <Input
                id="bot-emoji"
                value={draft.emoji}
                maxLength={16}
                className="text-center text-xl"
                onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bot-name">Bot name</Label>
              <Input
                id="bot-name"
                value={draft.name}
                maxLength={MAX_BOT_NAME}
                placeholder="Helper Bot"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bot-welcome">Welcome message (optional)</Label>
            <Textarea
              id="bot-welcome"
              value={draft.welcome}
              maxLength={MAX_BOT_REPLY}
              placeholder="Welcome to {server}, {user}! 🎉"
              onChange={(e) => setDraft({ ...draft, welcome: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Posted in the first channel when someone joins.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={saveBot} disabled={busy || !draft.name.trim()}>
              {busy ? "Saving…" : draft.id ? "Save bot" : "Make bot"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="divide-y divide-border">
        {bots.map((bot) => (
          <div key={bot.id} className="py-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-sunk text-2xl">
                {bot.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold">
                  {bot.name}
                  <span className="ml-1.5 rounded-md bg-primary px-1.5 py-0.5 align-middle text-[9px] font-bold text-primary-foreground">
                    BOT
                  </span>
                </h4>
                <p className="text-sm text-muted-foreground">
                  {bot.commands.length
                    ? `${bot.commands.length} command${bot.commands.length === 1 ? "" : "s"}`
                    : "No commands yet"}
                  {bot.welcome_message ? " · welcomes new members" : ""}
                </p>
              </div>
              {canManage && (
                <>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${bot.name}`}
                    disabled={busy}
                    onClick={() =>
                      setDraft({
                        id: bot.id,
                        name: bot.name,
                        emoji: bot.emoji,
                        welcome: bot.welcome_message ?? "",
                      })
                    }
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${bot.name}`}
                    disabled={busy}
                    onClick={() => removeBot(bot)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
              <Switch
                aria-label={`Turn ${bot.name} on`}
                checked={bot.enabled}
                disabled={busy || !canManage}
                onCheckedChange={(on) => toggleBot(bot, on)}
              />
            </div>

            <ul className="mt-3 space-y-2 pl-[52px]">
              {bot.commands.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-sm">
                  <code className="flex-none font-bold text-sun">!{c.trigger}</code>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-muted-foreground">
                    {c.response}
                  </span>
                  {canManage && (
                    <>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label={`Edit !${c.trigger}`}
                        disabled={busy}
                        onClick={() =>
                          setCommand({
                            botId: bot.id,
                            id: c.id,
                            trigger: c.trigger,
                            response: c.response,
                          })
                        }
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label={`Delete !${c.trigger}`}
                        disabled={busy}
                        onClick={() => removeCommand(c)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {canManage && command?.botId === bot.id && (
              <div className="mt-3 space-y-3 rounded-xl border border-border bg-sunk p-3 sm:ml-[52px]">
                <div className="space-y-1.5">
                  <Label htmlFor="cmd-trigger">Command</Label>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-bold text-sun">!</span>
                    <Input
                      id="cmd-trigger"
                      value={command.trigger}
                      maxLength={MAX_TRIGGER + 2}
                      placeholder="hello"
                      className="font-mono"
                      onChange={(e) => setCommand({ ...command, trigger: e.target.value })}
                    />
                  </div>
                  {command.trigger && commandProblem && (
                    <p className="text-xs text-destructive">{commandProblem}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cmd-reply">The bot replies</Label>
                  <Textarea
                    id="cmd-reply"
                    ref={replyRef}
                    value={command.response}
                    maxLength={MAX_BOT_REPLY}
                    placeholder="Hey {user}! 👋"
                    onChange={(e) => setCommand({ ...command, response: e.target.value })}
                  />
                  <div className="flex flex-wrap gap-1">
                    {BOT_PLACEHOLDERS.map((p) => (
                      <button
                        key={p.code}
                        type="button"
                        title={p.meaning}
                        onClick={() => insertPlaceholder(p.code)}
                        className="rounded-md border border-border bg-panel px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-primary/60 hover:text-foreground"
                      >
                        {p.code}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tap one to add it. Hover to see what it does.
                  </p>
                </div>
                {command.response.trim() && (
                  <div className="rounded-lg border border-border bg-panel p-2 text-sm">
                    <span className="text-xs font-bold text-muted-foreground">Preview</span>
                    <p className="whitespace-pre-wrap break-words">
                      {fillBotReply(command.response, previewCtx)}
                    </p>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={saveCommand}
                    disabled={busy || !!commandProblem || !command.response.trim()}
                  >
                    {busy ? "Saving…" : "Save command"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setCommand(null)}
                    disabled={busy}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            {canManage && command?.botId !== bot.id && bot.commands.length < MAX_BOT_COMMANDS && (
              <Button
                size="sm"
                variant="panel"
                className="mt-3 sm:ml-[52px]"
                disabled={busy}
                onClick={() => setCommand({ botId: bot.id, id: null, trigger: "", response: "" })}
              >
                <Plus /> Add command
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
