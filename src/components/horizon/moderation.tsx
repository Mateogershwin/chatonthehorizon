import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Check, Clock, Flag, Gavel, ScrollText, ShieldAlert, Trash2, UserX, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { errMsg, serverHasPermission, type ServerData } from "@/lib/horizon/data";
import {
  banMember,
  describeModAction,
  handleReport,
  isActive,
  MODERATION_ALMOST_READY,
  parseWordList,
  REPORT_REASONS,
  reportMessage,
  saveAutomod,
  timeoutMember,
  TIMEOUT_OPTIONS,
  unbanMember,
  suspendUser,
  SUSPEND_OPTIONS,
  unsuspendUser,
  useAllReports,
  useAutomod,
  useModLog,
  useServerBans,
  useServerReports,
  useServerTimeouts,
  useSuspensions,
  type Automod,
  type MessageReport,
  type ModPerson,
} from "@/lib/horizon/moderation";
import { Avatar } from "./cosmetics";
import { useHorizon } from "./app-context";

function fmt(iso: string) {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function Person({ person, fallback = "Deleted user" }: { person: ModPerson | null; fallback?: string }) {
  const { openProfile } = useHorizon();
  if (!person) return <span className="text-sm text-muted-foreground">{fallback}</span>;
  return (
    <button onClick={() => openProfile(person.id)} className="inline-flex min-w-0 items-center gap-1.5 text-left hover:underline">
      <Avatar user={{ ...person, decoration: null }} decoration={null} size={20} />
      <span className="truncate text-sm font-semibold">{person.display_name}</span>
      <span className="truncate text-xs text-muted-foreground">@{person.username}</span>
    </button>
  );
}

function AlmostReady() {
  return (
    <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{MODERATION_ALMOST_READY}</p>
  );
}

// ---------- Reporting a message ----------

export function ReportDialog({ messageId, authorName, open, onOpenChange }: {
  messageId: string | null;
  authorName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!messageId || busy) return;
    setBusy(true);
    try {
      await reportMessage(messageId, reason, details.trim());
      toast.success("Thanks. The moderators will take a look.");
      setDetails("");
      onOpenChange(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-panel sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Flag className="h-5 w-5 text-destructive" /> Report message</DialogTitle>
          <DialogDescription>Tell the moderators what's wrong with {authorName}'s message. Only moderators see reports.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5" role="radiogroup" aria-label="Reason">
          {REPORT_REASONS.map((r) => (
            <button
              key={r}
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={cn("rounded-xl border px-3 py-2 text-left text-sm font-semibold transition", reason === r ? "border-primary bg-accent" : "border-border hover:bg-accent/50")}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-details">Anything else? (optional)</Label>
          <Textarea id="report-details" value={details} maxLength={500} onChange={(e) => setDetails(e.target.value)} />
        </div>
        <Button variant="destructive" onClick={submit} disabled={busy}><Flag /> {busy ? "Sending…" : "Send report"}</Button>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Timeout and ban dialogs ----------

export type ModTarget = { kind: "timeout" | "ban"; userId: string; name: string };

export function ModActionDialog({ serverId, target, onClose }: { serverId: string; target: ModTarget | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [minutes, setMinutes] = useState<number>(TIMEOUT_OPTIONS[1].minutes);
  const [reason, setReason] = useState("");
  const [deleteRecent, setDeleteRecent] = useState(false);
  const [busy, setBusy] = useState(false);

  function close() {
    setReason("");
    setDeleteRecent(false);
    onClose();
  }

  async function submit() {
    if (!target || busy) return;
    setBusy(true);
    try {
      if (target.kind === "timeout") {
        await timeoutMember(serverId, target.userId, minutes, reason.trim());
        toast.success(`${target.name} is timed out`);
      } else {
        await banMember(serverId, target.userId, reason.trim(), deleteRecent ? 24 : 0);
        toast.success(`${target.name} was banned`);
        qc.invalidateQueries({ queryKey: ["server", serverId] });
        qc.invalidateQueries({ queryKey: ["messages"] });
      }
      qc.invalidateQueries({ queryKey: ["mod-timeouts", serverId] });
      qc.invalidateQueries({ queryKey: ["mod-bans", serverId] });
      qc.invalidateQueries({ queryKey: ["mod-log", serverId] });
      close();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const isBan = target?.kind === "ban";
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="border-border bg-panel sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isBan ? <Ban className="h-5 w-5 text-destructive" /> : <Clock className="h-5 w-5 text-sun" />}
            {isBan ? "Ban" : "Time out"} {target?.name}
          </DialogTitle>
          <DialogDescription>
            {isBan
              ? "They'll be removed from the server and can't rejoin until they're unbanned."
              : "They stay in the server but can't send messages until the timeout ends."}
          </DialogDescription>
        </DialogHeader>
        {!isBan && (
          <div className="grid grid-cols-2 gap-1.5">
            {TIMEOUT_OPTIONS.map((o) => (
              <button
                key={o.minutes}
                onClick={() => setMinutes(o.minutes)}
                className={cn("rounded-xl border px-3 py-2 text-sm font-semibold transition", minutes === o.minutes ? "border-primary bg-accent" : "border-border hover:bg-accent/50")}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="mod-reason">Reason (optional)</Label>
          <Input id="mod-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Shown in the moderation log" />
        </div>
        {isBan && (
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Also delete their messages from the last 24 hours</span>
            <Switch checked={deleteRecent} onCheckedChange={setDeleteRecent} />
          </label>
        )}
        <Button variant={isBan ? "destructive" : "default"} onClick={submit} disabled={busy}>
          {isBan ? <Ban /> : <Clock />} {busy ? "Working…" : isBan ? "Ban" : "Time out"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Report list (shared by server settings and the Admin page) ----------

export function ReportList({ reports, onTimeout, onBan, banLabel = "Ban", showWhere }: {
  reports: MessageReport[];
  banLabel?: string;
  onTimeout?: ((r: MessageReport) => void) | undefined;
  onBan?: ((r: MessageReport) => void) | undefined;
  showWhere?: boolean;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const open = reports.filter((r) => r.status === "open");
  const done = reports.filter((r) => r.status !== "open");

  async function act(r: MessageReport, action: "dismiss" | "delete" | "resolve") {
    setBusy(r.id);
    try {
      await handleReport(r.id, action);
      toast.success(action === "delete" ? "Message deleted" : action === "dismiss" ? "Report dismissed" : "Marked as handled");
      qc.invalidateQueries({ queryKey: ["mod-reports"] });
      qc.invalidateQueries({ queryKey: ["mod-log"] });
      if (action === "delete") qc.invalidateQueries({ queryKey: ["messages"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  }

  const card = (r: MessageReport) => (
    <div key={r.id} className={cn("rounded-2xl border border-border bg-sunk p-3", r.status !== "open" && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="rounded-md bg-destructive/15 px-1.5 py-0.5 font-bold text-destructive">{r.reason}</span>
        {showWhere && <span>{r.server ? `${r.server.name}${r.channel ? ` · #${r.channel.name}` : ""}` : r.conversation_id ? "Direct message" : ""}</span>}
        <span>{fmt(r.created_at)}</span>
        {r.status !== "open" && <span className="font-semibold">· {r.action || r.status}</span>}
      </div>
      <div className="mt-2"><Person person={r.author} /></div>
      <blockquote className="mt-1.5 whitespace-pre-wrap break-words rounded-xl border-l-[3px] border-destructive/60 bg-background/40 px-3 py-2 text-sm">
        {r.content || <span className="text-muted-foreground">(attachment only)</span>}
      </blockquote>
      {r.details && <p className="mt-1.5 text-xs text-muted-foreground">“{r.details}”</p>}
      <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">Reported by <Person person={r.reporter} /></div>
      {r.status === "open" && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Button size="sm" variant="destructive" disabled={busy === r.id || !r.message_id} onClick={() => act(r, "delete")} title={r.message_id ? undefined : "The message is already gone"}>
            <Trash2 /> Delete message
          </Button>
          {onTimeout && r.author && <Button size="sm" variant="panel" onClick={() => onTimeout(r)}><Clock /> Time out</Button>}
          {onBan && r.author && <Button size="sm" variant="panel" onClick={() => onBan(r)}><Ban /> {banLabel}</Button>}
          <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => act(r, "resolve")}><Check /> Handled</Button>
          <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => act(r, "dismiss")}><X /> Dismiss</Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-2">
      {open.map(card)}
      {!open.length && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No open reports. 🎉</p>}
      {!!done.length && (
        <button onClick={() => setShowDone((v) => !v)} className="text-xs font-semibold text-primary hover:underline">
          {showDone ? "Hide" : "Show"} {done.length} handled report{done.length === 1 ? "" : "s"}
        </button>
      )}
      {showDone && done.map(card)}
    </div>
  );
}

export function ModLogList({ serverId }: { serverId: string | null }) {
  const log = useModLog(serverId);
  if (log.data?.missing) return <AlmostReady />;
  const rows = log.data?.rows ?? [];
  if (!rows.length) return <p className="text-sm text-muted-foreground">{log.isLoading ? "Loading…" : "Nothing yet."}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-sunk px-3 py-2 text-sm">
          <Person person={e.actor} fallback="Someone" />
          <span className="font-semibold">{describeModAction(e.action)}</span>
          {e.target && <Person person={e.target} />}
          {e.reason && <span className="text-xs text-muted-foreground">“{e.reason}”</span>}
          <span className="ml-auto text-[11px] text-muted-foreground">{fmt(e.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}

function Section({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="flex items-center gap-2 font-bold">{icon} {title}</h3>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

// ---------- AutoMod settings ----------

function AutomodSettings({ serverId, canEdit }: { serverId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const automod = useAutomod(serverId);
  const [draft, setDraft] = useState<(Automod & { words: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  if (automod.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (automod.data?.missing) return <AlmostReady />;
  const saved = automod.data?.settings;
  const cur = draft ?? (saved ? { ...saved, words: saved.custom_words.join(", ") } : null);
  if (!cur) return null;
  const set = (patch: Partial<typeof cur>) => setDraft({ ...cur, ...patch });

  async function save() {
    if (!cur) return;
    setBusy(true);
    try {
      await saveAutomod(serverId, { ...cur, custom_words: parseWordList(cur.words) });
      await qc.invalidateQueries({ queryKey: ["automod", serverId] });
      setDraft(null);
      toast.success("AutoMod saved");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const toggles: { key: "block_bad_words" | "block_links" | "block_invites"; label: string; detail: string }[] = [
    { key: "block_bad_words", label: "Block swear words", detail: "Stops common swear words, including tricks like sh1t or f*ck spelled with symbols." },
    { key: "block_links", label: "Block links", detail: "No website links in messages." },
    { key: "block_invites", label: "Block invite links", detail: "No Discord, WhatsApp or Telegram invites." },
  ];
  return (
    <div className="space-y-3">
      {toggles.map((t) => (
        <label key={t.key} className="flex items-start justify-between gap-4 rounded-xl border border-border bg-sunk p-3">
          <span><span className="block text-sm font-semibold">{t.label}</span><span className="text-xs text-muted-foreground">{t.detail}</span></span>
          <Switch checked={cur[t.key]} disabled={!canEdit} onCheckedChange={(v) => set({ [t.key]: v })} />
        </label>
      ))}
      <div className="space-y-1.5 rounded-xl border border-border bg-sunk p-3">
        <Label htmlFor="automod-words">Your own blocked words</Label>
        <Textarea
          id="automod-words"
          value={cur.words}
          disabled={!canEdit}
          placeholder="Separate words with commas"
          onChange={(e) => set({ words: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">Whole words only, so blocking "ass" won't block "class". People with Manage Messages skip the filter.</p>
      </div>
      {canEdit && <Button onClick={save} disabled={busy || !draft}>{busy ? "Saving…" : "Save AutoMod"}</Button>}
    </div>
  );
}

// ---------- Server settings → Moderation tab ----------

export function ServerModeration({ serverId, data }: { serverId: string; data: ServerData }) {
  const { uid, roles } = useHorizon();
  const qc = useQueryClient();
  const has = (p: Parameters<typeof serverHasPermission>[2]) => serverHasPermission(data, uid, p) || roles.isMod;
  const canReports = has("manage_messages");
  const canBan = has("ban_members");
  const canTimeout = has("timeout_members");
  const canAutomod = has("manage_server");
  const reports = useServerReports(serverId, canReports);
  const bans = useServerBans(serverId, canBan);
  const timeouts = useServerTimeouts(serverId);
  const [target, setTarget] = useState<ModTarget | null>(null);
  const nameOf = (userId: string) => data.members.find((m) => m.id === userId)?.display_name ?? "this person";

  async function unban(userId: string, name: string) {
    try {
      await unbanMember(serverId, userId);
      toast.success(`${name} can join again`);
      qc.invalidateQueries({ queryKey: ["mod-bans", serverId] });
      qc.invalidateQueries({ queryKey: ["mod-log", serverId] });
    } catch (e) { toast.error(errMsg(e)); }
  }

  async function endTimeout(userId: string) {
    try {
      await timeoutMember(serverId, userId, 0);
      toast.success("Timeout removed");
      qc.invalidateQueries({ queryKey: ["mod-timeouts", serverId] });
      qc.invalidateQueries({ queryKey: ["mod-log", serverId] });
    } catch (e) { toast.error(errMsg(e)); }
  }

  const activeTimeouts = (timeouts.data?.rows ?? []).filter((t) => isActive(t.until));
  const nothing = !canReports && !canBan && !canTimeout && !canAutomod;

  return (
    <div className="space-y-7">
      {nothing && <p className="text-sm text-muted-foreground">You need a moderation permission (Manage Messages, Timeout Members, Ban Members or Manage Server) to use these tools.</p>}

      {canReports && (
        <Section icon={<Flag className="h-4 w-4 text-destructive" />} title="Reports" hint="Messages members have reported in this server.">
          {reports.data?.missing ? <AlmostReady /> : (
            <ReportList
              reports={reports.data?.rows ?? []}
              onTimeout={canTimeout ? (r) => setTarget({ kind: "timeout", userId: r.author!.id, name: r.author!.display_name }) : undefined}
              onBan={canBan ? (r) => setTarget({ kind: "ban", userId: r.author!.id, name: r.author!.display_name }) : undefined}
            />
          )}
        </Section>
      )}

      <Section icon={<ShieldAlert className="h-4 w-4 text-primary" />} title="AutoMod" hint="Blocks messages before they're posted. It's free and runs instantly.">
        <AutomodSettings serverId={serverId} canEdit={canAutomod} />
      </Section>

      {(canTimeout || activeTimeouts.length > 0) && (
        <Section icon={<Clock className="h-4 w-4 text-sun" />} title="Timed out" hint="Time someone out from the member list in the Roles tab, or from a report.">
          {timeouts.data?.missing ? <AlmostReady /> : activeTimeouts.length ? (
            <ul className="space-y-1.5">
              {activeTimeouts.map((t) => (
                <li key={t.user_id} className="flex items-center gap-3 rounded-xl bg-sunk px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate"><b>{nameOf(t.user_id)}</b> until {fmt(t.until)}{t.reason && <span className="text-muted-foreground"> · {t.reason}</span>}</span>
                  {canTimeout && <Button size="sm" variant="ghost" onClick={() => endTimeout(t.user_id)}>End timeout</Button>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nobody is timed out.</p>}
        </Section>
      )}

      {canBan && (
        <Section icon={<Gavel className="h-4 w-4 text-destructive" />} title="Bans">
          {bans.data?.missing ? <AlmostReady /> : (bans.data?.rows ?? []).length ? (
            <ul className="space-y-1.5">
              {(bans.data?.rows ?? []).map((b) => (
                <li key={b.user_id} className="flex flex-wrap items-center gap-3 rounded-xl bg-sunk px-3 py-2">
                  <Person person={b.user} />
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{b.reason || "No reason"} · {fmt(b.created_at)}</span>
                  <Button size="sm" variant="ghost" onClick={() => unban(b.user_id, b.user?.display_name ?? "They")}><UserX /> Unban</Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nobody is banned.</p>}
        </Section>
      )}

      {(canReports || canBan || canTimeout) && (
        <Section icon={<ScrollText className="h-4 w-4 text-muted-foreground" />} title="Moderation log" hint="The last 50 moderation actions in this server.">
          <ModLogList serverId={serverId} />
        </Section>
      )}

      <ModActionDialog serverId={serverId} target={target} onClose={() => setTarget(null)} />
    </div>
  );
}

// ---------- Admin page: every report on Horizon + suspensions ----------

export function HorizonModeration() {
  const qc = useQueryClient();
  const reports = useAllReports();
  const suspensions = useSuspensions();
  const [username, setUsername] = useState("");
  const [hours, setHours] = useState<number>(SUSPEND_OPTIONS[0].hours);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const missing = reports.data?.missing || suspensions.data?.missing;

  async function suspend(name = username) {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await suspendUser(name.trim().replace(/^@/, ""), hours, reason.trim());
      toast.success(`@${name.trim().replace(/^@/, "")} is suspended`);
      setUsername("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["mod-suspensions"] });
      qc.invalidateQueries({ queryKey: ["mod-log", "horizon"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function lift(userId: string) {
    try {
      await unsuspendUser(userId);
      toast.success("Suspension lifted");
      qc.invalidateQueries({ queryKey: ["mod-suspensions"] });
      qc.invalidateQueries({ queryKey: ["mod-log", "horizon"] });
    } catch (e) { toast.error(errMsg(e)); }
  }

  const active = (suspensions.data?.rows ?? []).filter((s) => isActive(s.until));
  return (
    <section className="max-w-4xl space-y-6 rounded-2xl bg-sunk/50 p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldAlert className="h-5 w-5 text-destructive" /> Moderation</h2>
      {missing ? <AlmostReady /> : <>
        <Section icon={<Flag className="h-4 w-4 text-destructive" />} title="All reports" hint="Reports from every server and from DMs. Server moderators handle their own servers too.">
          <ReportList
            reports={reports.data?.rows ?? []}
            showWhere
            banLabel="Suspend"
            onBan={(r) => { setUsername(r.author?.username ?? ""); setReason(`Report: ${r.reason}`); document.getElementById("suspend-username")?.focus(); }}
          />
        </Section>

        <Section icon={<UserX className="h-4 w-4 text-destructive" />} title="Suspend someone from Horizon" hint="A suspended account can't send messages anywhere: servers, DMs or groups.">
          <div className="flex flex-wrap gap-2">
            <Input id="suspend-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" className="w-44" />
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" maxLength={300} className="min-w-40 flex-1" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {SUSPEND_OPTIONS.map((o) => (
              <button
                key={o.hours}
                onClick={() => setHours(o.hours)}
                className={cn("rounded-xl border px-3 py-1.5 text-xs font-semibold", hours === o.hours ? "border-primary bg-accent" : "border-border hover:bg-accent/50")}
              >
                {o.label}
              </button>
            ))}
            <Button size="sm" variant="destructive" disabled={busy || !username.trim()} onClick={() => suspend()}><Ban /> Suspend</Button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {active.map((s) => (
              <li key={s.user_id} className="flex flex-wrap items-center gap-3 rounded-xl bg-sunk px-3 py-2">
                <Person person={s.user} />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {s.until ? `until ${fmt(s.until)}` : "until lifted"}{s.reason && ` · ${s.reason}`}
                </span>
                <Button size="sm" variant="ghost" onClick={() => lift(s.user_id)}>Lift</Button>
              </li>
            ))}
            {!active.length && <li className="text-sm text-muted-foreground">Nobody is suspended.</li>}
          </ul>
        </Section>

        <Section icon={<ScrollText className="h-4 w-4 text-muted-foreground" />} title="Horizon moderation log">
          <ModLogList serverId={null} />
        </Section>
      </>}
    </section>
  );
}
