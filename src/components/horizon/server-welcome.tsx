import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, LogOut, Plus, ScrollText, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ServerIcon } from "@/components/horizon/cosmetics";
import { errMsg, serverHasPermission, type ServerData } from "@/lib/horizon/data";
import {
  acceptWelcome,
  isWelcomeSetupMissing,
  MAX_RULE_LENGTH,
  MAX_RULES,
  MAX_WELCOME_MESSAGE,
  needsAccept,
  saveWelcome,
  shouldShowWelcome,
  useServerWelcome,
  validateWelcome,
  type ServerWelcome,
} from "@/lib/horizon/welcome";

/**
 * Welcome screen for a server. Pops up by itself for members who haven't accepted it yet, and the
 * "Welcome & rules" row in the sidebar opens it again any time.
 */
export function ServerWelcomeGate({
  serverId,
  uid,
  data,
  onLeave,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
  onLeave: () => void;
}) {
  const welcome = useServerWelcome(serverId, uid);
  const canManage = serverHasPermission(data, uid, "manage_server");
  const auto = shouldShowWelcome(welcome.data, canManage);
  const [dismissed, setDismissed] = useState(false);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    setDismissed(false);
    setManual(false);
  }, [serverId]);

  const w = welcome.data?.welcome;
  if (!w?.enabled || (!w.message.trim() && w.rules.length === 0)) return null;
  const accepted = !!welcome.data?.accepted;
  const mustAccept = needsAccept(w) && !accepted && !canManage;

  return (
    <>
      <button
        onClick={() => setManual(true)}
        className={cn(
          "mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium transition",
          mustAccept
            ? "bg-sun/15 text-foreground hover:bg-sun/25"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <ScrollText className="h-4 w-4 opacity-70" />
        <span className="min-w-0 flex-1 truncate text-left">
          {w.rules.length > 0 ? "Welcome & rules" : "Welcome"}
        </span>
        {mustAccept && (
          <span className="rounded-md bg-sun px-1.5 text-[10px] font-bold text-black">ACCEPT</span>
        )}
      </button>
      <WelcomeDialog
        open={manual || (auto && !dismissed)}
        onOpenChange={(o) => {
          if (!o) {
            setManual(false);
            setDismissed(true);
          }
        }}
        data={data}
        welcome={w}
        accepted={accepted || canManage}
        onAccept={async () => {
          await acceptWelcome(serverId, uid);
          await welcome.refetch();
          setManual(false);
          setDismissed(true);
        }}
        onLeave={onLeave}
      />
    </>
  );
}

function WelcomeDialog({
  open,
  onOpenChange,
  data,
  welcome,
  accepted,
  onAccept,
  onLeave,
  preview,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: Pick<ServerData, "server">;
  welcome: Pick<ServerWelcome, "message" | "rules" | "require_accept">;
  accepted: boolean;
  onAccept: () => Promise<void>;
  onLeave?: () => void;
  preview?: boolean;
}) {
  const s = data.server;
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const mustTick = needsAccept(welcome) && !accepted;
  useEffect(() => {
    if (open) setAgreed(false);
  }, [open]);

  async function go() {
    if (accepted || preview) {
      onOpenChange(false);
      return;
    }
    setBusy(true);
    try {
      await onAccept();
      toast.success(`Welcome to ${s.name}!`);
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto border-border bg-panel p-0 sm:max-w-lg">
        <div
          className="relative h-28 bg-gradient-to-br from-sun/40 via-purple-500/30 to-sky-500/30 bg-cover bg-center"
          style={s.banner_url ? { backgroundImage: `url(${s.banner_url})` } : undefined}
        >
          <div className="absolute -bottom-8 left-6 grid h-16 w-16 place-items-center overflow-hidden rounded-2xl border-4 border-panel bg-sunk [&_span]:text-3xl [&_svg]:h-10 [&_svg]:w-10">
            <ServerIcon server={s} />
          </div>
        </div>
        <div className="space-y-4 px-6 pb-6 pt-11">
          <div>
            <DialogTitle className="flex items-center gap-2 font-display text-xl font-bold">
              Welcome to {s.name} <Sparkles className="h-5 w-5 text-sun" />
            </DialogTitle>
            <DialogDescription className="sr-only">
              This server's welcome message and rules
            </DialogDescription>
            {welcome.message.trim() && (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {welcome.message.trim()}
              </p>
            )}
          </div>
          {welcome.rules.length > 0 && (
            <section className="rounded-xl border border-border bg-sunk/60 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <ScrollText className="h-4 w-4" /> Server rules
              </h3>
              <ol className="space-y-2.5">
                {welcome.rules.map((rule, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-sun/20 text-xs font-bold text-sun">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 break-words pt-0.5">{rule}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {mustTick && (
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} />
              I've read and agree to the rules
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={go}
              disabled={busy || (mustTick && !agreed && !preview)}
              className="flex-1"
            >
              {busy ? "Saving…" : accepted ? "Close" : mustTick ? "Accept rules" : "Let's go"}
            </Button>
            {onLeave && !accepted && !s.is_official && (
              <Button variant="ghost" onClick={onLeave} disabled={busy}>
                <LogOut /> Leave server
              </Button>
            )}
          </div>
          {mustTick && !preview && (
            <p className="text-xs text-muted-foreground">
              You can look around first, but you can't chat here until you accept.
            </p>
          )}
          {preview && (
            <p className="text-xs text-muted-foreground">
              This is a preview. New members see this when they join.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Server settings > Welcome. The owner and anyone with Manage Server can edit; everyone else sees a note. */
export function ServerWelcomeSettings({
  serverId,
  uid,
  data,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
}) {
  const qc = useQueryClient();
  const welcome = useServerWelcome(serverId, uid);
  const canManage = serverHasPermission(data, uid, "manage_server");
  const [draft, setDraft] = useState<Pick<
    ServerWelcome,
    "enabled" | "message" | "rules" | "require_accept"
  > | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (draft || !welcome.isSuccess) return;
    const w = welcome.data.welcome;
    setDraft({
      enabled: w?.enabled ?? false,
      message: w?.message ?? "",
      rules: w?.rules.length ? w.rules : [""],
      require_accept: w?.require_accept ?? true,
    });
  }, [welcome.isSuccess, welcome.data, draft]);

  if (isWelcomeSetupMissing(welcome.error)) {
    return (
      <p className="rounded-xl border border-border bg-sunk p-4 text-sm text-muted-foreground">
        The welcome screen is almost ready. It switches on once the server_welcome.sql database
        update has been run.
      </p>
    );
  }
  if (welcome.isError) return <p className="text-sm text-destructive">{errMsg(welcome.error)}</p>;
  if (!draft) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!canManage) {
    return (
      <p className="text-sm text-muted-foreground">
        Only the owner and people with Manage Server can change the welcome screen.
        {welcome.data?.welcome?.enabled
          ? ' Open it from "Welcome & rules" in the channel list.'
          : ""}
      </p>
    );
  }

  const setRule = (i: number, value: string) =>
    setDraft({ ...draft, rules: draft.rules.map((r, j) => (j === i ? value : r)) });
  const moveRule = (i: number, by: number) => {
    const rules = [...draft.rules];
    const j = i + by;
    if (j < 0 || j >= rules.length) return;
    const a = rules[i] ?? "";
    rules[i] = rules[j] ?? "";
    rules[j] = a;
    setDraft({ ...draft, rules });
  };

  async function save() {
    if (!draft || busy) return;
    const problem = validateWelcome(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(true);
    try {
      await saveWelcome(serverId, draft);
      await qc.invalidateQueries({ queryKey: ["server-welcome", serverId] });
      toast.success(draft.enabled ? "Welcome screen saved" : "Welcome screen saved (switched off)");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  const filledRules = draft.rules.map((r) => r.trim()).filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <Label htmlFor="welcome-on" className="text-sm font-bold">
          Show a welcome screen
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Members see it once when they open the server. It stays in the channel list as "Welcome
            & rules".
          </span>
        </Label>
        <Switch
          id="welcome-on"
          checked={draft.enabled}
          onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="welcome-message">Welcome message</Label>
        <Textarea
          id="welcome-message"
          value={draft.message}
          maxLength={MAX_WELCOME_MESSAGE}
          placeholder="Hey, welcome! Say hi in #general and grab a role."
          onChange={(e) => setDraft({ ...draft, message: e.target.value })}
        />
        <p className="text-right text-[11px] text-muted-foreground">
          {draft.message.length}/{MAX_WELCOME_MESSAGE}
        </p>
      </div>
      <div className="space-y-2">
        <Label>Rules</Label>
        {draft.rules.map((rule, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="w-5 flex-none text-right text-xs font-bold text-muted-foreground">
              {i + 1}
            </span>
            <Input
              value={rule}
              maxLength={MAX_RULE_LENGTH}
              placeholder={i === 0 ? "Be kind to everyone" : "Another rule"}
              onChange={(e) => setRule(i, e.target.value)}
              aria-label={`Rule ${i + 1}`}
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Move rule ${i + 1} up`}
              disabled={i === 0}
              onClick={() => moveRule(i, -1)}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Move rule ${i + 1} down`}
              disabled={i === draft.rules.length - 1}
              onClick={() => moveRule(i, 1)}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Delete rule ${i + 1}`}
              onClick={() =>
                setDraft({
                  ...draft,
                  rules: draft.rules.length > 1 ? draft.rules.filter((_, j) => j !== i) : [""],
                })
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="panel"
          disabled={draft.rules.length >= MAX_RULES}
          onClick={() => setDraft({ ...draft, rules: [...draft.rules, ""] })}
        >
          <Plus /> Add rule
        </Button>
        <span className="ml-2 text-xs text-muted-foreground">Up to {MAX_RULES}</span>
      </div>
      <div className="flex items-center justify-between gap-4 border-y border-border py-4">
        <Label htmlFor="welcome-accept" className="text-sm font-bold">
          Members must accept the rules
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            They can look around, but can't send messages until they tick "I agree". You and people
            with Manage Server are never blocked.
          </span>
        </Label>
        <Switch
          id="welcome-accept"
          checked={draft.require_accept}
          onCheckedChange={(require_accept) => setDraft({ ...draft, require_accept })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save welcome screen"}
        </Button>
        <Button
          variant="panel"
          disabled={!draft.message.trim() && filledRules.length === 0}
          onClick={() => setPreviewOpen(true)}
        >
          Preview
        </Button>
      </div>
      <WelcomeDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        data={data}
        welcome={{
          message: draft.message,
          rules: filledRules,
          require_accept: draft.require_accept,
        }}
        accepted={false}
        onAccept={async () => {}}
        preview
      />
    </div>
  );
}
