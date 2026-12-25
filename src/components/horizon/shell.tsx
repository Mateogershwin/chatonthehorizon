import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, Plus, Settings, ShieldCheck, Store, UsersRound, Coins, X, Sparkles, Compass, Palette, Pencil, Sunrise, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, GlomeIcon, NameTags, ServerIcon, StyledName, SunLogo } from "./cosmetics";
import { useHorizon } from "./app-context";
import { HomeUnreadBadge, ServerMentionBadge, UnreadBadge } from "./mention-badge";
import { conversationTitle, errMsg, useConversations, useFriends, useMyServers, useWallet } from "@/lib/horizon/data";
import { inviteCodeFromInput } from "@/lib/horizon/invites";
import { applyServerTemplate, SERVER_TEMPLATES, type ServerTemplate } from "@/lib/horizon/server-templates";
import { ServerTemplatePicker } from "./server-template-picker";
import { VoiceStatusBar } from "./voice-channels";
import { StatusPicker } from "./status-picker";
import { BotTutorialButton } from "./bot-tutorial";
import { STATUS_LABEL } from "./cosmetics";
import { SnowToggle } from "./christmas-snow";
import { SnowflakeIcon } from "./frostfall-art";
import { frostPhase, frostWaiting, useFrostState, type FrostPhase } from "@/lib/horizon/frostfall";
import { isRecapSeason, recapYear } from "@/lib/horizon/recap";

// ---------- Rail ----------
export function ServerRail({ className }: { className?: string }) {
  const { uid } = useHorizon();
  const servers = useMyServers(uid);
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const inServer = location.pathname.startsWith("/app/server/");

  return (
    <nav className={cn("panel flex w-[74px] flex-none flex-col items-center gap-2.5 overflow-y-auto py-3", className)}>
      <Link
        to="/app"
        title="Home"
        className={cn(
          "relative grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] bg-sunk transition hover:-translate-y-0.5",
          !inServer ? "border-sun shadow-sun" : "border-transparent hover:border-sun/60",
        )}
      >
        <SunLogo className="h-7 w-7" />
        {inServer && <HomeUnreadBadge className="absolute -bottom-1 -right-1" />}
      </Link>
      <div className="h-px w-8 bg-border" />
      {servers.data?.map((s) => {
        const active = location.pathname.startsWith(`/app/server/${s.id}`);
        return (
          <Link
            key={s.id}
            to="/app/server/$serverId"
            params={{ serverId: s.id }}
            title={s.name}
            className="relative transition hover:-translate-y-0.5"
          >
            <span
              className={cn(
                "grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-[1.5px] bg-sunk",
                active ? "border-primary bg-accent" : "border-transparent hover:border-primary/50",
              )}
            >
              <ServerIcon server={s} />
            </span>
            <ServerMentionBadge serverId={s.id} className="absolute -bottom-1 -right-1" />
          </Link>
        );
      })}
      <button
        onClick={() => setOpen(true)}
        title="Create or join a server"
        className="grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] border-dashed border-border bg-sunk text-online transition hover:-translate-y-0.5 hover:border-online"
      >
        <Plus className="h-5 w-5" />
      </button>
      <Link
        to="/app/discover"
        title="Discover servers"
        className={cn(
          "grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] bg-sunk text-sun transition hover:-translate-y-0.5 hover:border-sun",
          location.pathname === "/app/discover" ? "border-sun shadow-sun" : "border-transparent",
        )}
      >
        <Compass className="h-5 w-5" />
      </Link>
      <ServerDialog open={open} onOpenChange={setOpen} />
    </nav>
  );
}

const EMOJIS = ["🎮", "🎨", "🎵", "📚", "⚽", "🍕", "🚀", "🌙", "🔥", "🐱", "💻", "🌸"];

export function ServerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { uid, me } = useHorizon();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<ServerTemplate>(SERVER_TEMPLATES[0]!);
  // Until someone picks an icon, it follows the template.
  const [pickedEmoji, setEmoji] = useState<string | null>(null);
  const emoji = pickedEmoji ?? template.emoji;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!name.trim()) { toast.error("Give your server a name"); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("create_server", { _name: name.trim(), _emoji: emoji });
    if (error) { setBusy(false); toast.error(errMsg(error)); return; }
    // The server exists from here on, so a template problem never blocks opening it.
    const ready = await applyServerTemplate(data, template).catch(() => false);
    setBusy(false);
    if (!ready) toast.error("Your server is ready, but some template channels couldn't be added. You can add them with +.");
    await qc.invalidateQueries({ queryKey: ["servers", uid] });
    onOpenChange(false);
    setName("");
    setTemplate(SERVER_TEMPLATES[0]!);
    setEmoji(null);
    navigate({ to: "/app/server/$serverId", params: { serverId: data } });
  }
  async function join() {
    if (!code.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("join_server", { _code: inviteCodeFromInput(code) });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["servers", uid] });
    onOpenChange(false);
    setCode("");
    navigate({ to: "/app/server/$serverId", params: { serverId: data } });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[100dvh] overflow-y-auto rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>Your place to hang out</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="create">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="create">Create</TabsTrigger>
            <TabsTrigger value="join">Join</TabsTrigger>
          </TabsList>
          <TabsContent value="create" className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label>Server name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="The Sunrise Club" />
            </div>
            <div className="space-y-1.5">
              <Label>Start with</Label>
              <ServerTemplatePicker value={template} onChange={setTemplate} />
            </div>
            <div className="space-y-1.5">
              <Label>Icon</Label>
              <div className="flex flex-wrap gap-2">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    onClick={() => setEmoji(e)}
                    className={cn("grid h-10 w-10 place-items-center rounded-xl border bg-sunk text-xl", emoji === e ? "border-primary" : "border-transparent")}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <Button onClick={create} disabled={busy} className="w-full">
              {busy ? "Setting up…" : "Create server"}
            </Button>
          </TabsContent>
          <TabsContent value="join" className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label>Invite code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Invite link or code, e.g. horizon" onKeyDown={(e) => e.key === "Enter" && join()} />
            </div>
            <Button onClick={join} disabled={busy} className="w-full">
              Join server
            </Button>
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              Not sure how? <BotTutorialButton userName={me.display_name} label="Take the tutorial" variant="ghost" className="h-7 px-2" />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Sidebar column ----------
export function SideColumn({ header, children }: { header: ReactNode; children: ReactNode }) {
  const { sideOpen, setSideOpen } = useHorizon();
  const inner = (
    <aside className="panel flex w-64 flex-none flex-col overflow-hidden">
      <div className="flex min-h-[57px] items-center border-b border-border px-4 py-3">{header}</div>
      <div className="flex-1 overflow-y-auto p-2">{children}</div>
      <VoiceStatusBar />
      <UserBar />
    </aside>
  );
  return (
    <>
      <div className="hidden md:flex">{inner}</div>
      {sideOpen && (
        <div className="fixed inset-0 z-40 flex gap-2 bg-background/85 p-2 backdrop-blur md:hidden">
          <ServerRail />
          {inner}
          <button onClick={() => setSideOpen(false)} className="ml-auto self-start rounded-xl bg-panel p-2" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </>
  );
}

export function TopBar({ children, className }: { children: ReactNode; className?: string }) {
  const { setSideOpen } = useHorizon();
  return (
    <div className={cn("flex min-h-[57px] flex-wrap items-center gap-2 border-b border-border px-4 py-3 md:px-5", className)}>
      <button className="rounded-lg p-1 text-muted-foreground hover:text-foreground md:hidden" onClick={() => setSideOpen(true)} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>
      {children}
    </div>
  );
}

export function MainPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn("panel flex min-w-0 flex-1 flex-col overflow-hidden", className)}>{children}</main>;
}

function UserBar() {
  const { me, statusOf, openProfile } = useHorizon();
  return (
    <div className="m-2 flex items-center gap-2.5 rounded-2xl border border-border bg-sunk p-2 transition hover:border-primary/60">
      <StatusPicker>
        <button
          className="shrink-0 rounded-full transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-primary"
          title={`Set status (now: ${STATUS_LABEL[me.presence]})`}
          aria-label={`Set status, currently ${STATUS_LABEL[me.presence]}`}
        >
          <Avatar user={me} size={36} status={statusOf(me)} />
        </button>
      </StatusPicker>
      <button onClick={() => openProfile(me.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <div className="min-w-0 leading-tight">
          <div className="flex items-center truncate text-sm font-bold">
            <StyledName style={me.name_style} className="truncate">{me.display_name}</StyledName>
            <NameTags user={me} />
          </div>
          <div className="truncate text-xs text-muted-foreground">{me.status || `@${me.username}`}</div>
        </div>
      </button>
      <SnowToggle />
      <Link to="/app/settings" className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Settings">
        <Settings className="h-4 w-4" />
      </Link>
    </div>
  );
}

// ---------- Home sidebar ----------
function NavItem({ to, icon, label, extra }: { to: "/app" | "/app/shop" | "/app/earn" | "/app/admin" | "/app/discover" | "/app/community" | "/app/frostfall" | "/app/recap"; icon: ReactNode; label: string; extra?: ReactNode }) {
  const location = useLocation();
  const active = location.pathname === to;
  return (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition",
        active ? "bg-gradient-active text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {icon}
      <span className="flex-1">{label}</span>
      {extra}
    </Link>
  );
}

/** The Frostfall Festival, from its announcement until the last day to collect rewards. */
function FrostfallNavItem() {
  const { uid } = useHorizon();
  const [phase, setPhase] = useState<FrostPhase>("over");
  useEffect(() => setPhase(frostPhase()), []);
  const state = useFrostState(uid, phase === "open" || phase === "collect");
  if (phase === "over") return null;
  const waiting = frostWaiting(state.data);
  return (
    <NavItem
      to="/app/frostfall"
      icon={<SnowflakeIcon className="h-4 w-4" />}
      label="Frostfall Festival"
      extra={
        phase === "soon" ? (
          <span className="rounded-full bg-sky-400/20 px-1.5 text-[10px] font-bold text-sky-400">1 JAN</span>
        ) : waiting ? (
          <span className="rounded-full bg-sky-500 px-1.5 text-[11px] font-bold text-white" title={`${waiting} to collect`}>
            {waiting}
          </span>
        ) : null
      }
    />
  );
}

/** Your year on Horizon, from 20 December to the end of January. */
function RecapNavItem() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(isRecapSeason()), []);
  return show ? <NavItem to="/app/recap" icon={<Sunrise className="h-4 w-4 text-sun" />} label={`${recapYear()} Recap`} /> : null;
}

export function HomeSidebar() {
  const { uid, isOwner, isAdmin, statusOf } = useHorizon();
  const friends = useFriends(uid);
  const convos = useConversations(uid);
  const wallet = useWallet(uid);
  const location = useLocation();
  const [groupOpen, setGroupOpen] = useState(false);
  const [updateLogOpen, setUpdateLogOpen] = useState(false);
  // The badge follows the newest Update Log entry; posting an update invalidates ["changelogs"] and refreshes it.
  const latest = useQuery({
    queryKey: ["changelogs", "latest"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("changelogs")
        .select("version")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.version ?? null;
    },
  });
  const latestVersion = latest.data;
  const incoming = friends.data?.filter((f) => f.status === "pending" && f.incoming).length ?? 0;

  return (
    <SideColumn
      header={
        <div className="flex items-center gap-2.5">
          <SunLogo className="h-6 w-6" />
          <span className="font-display text-base font-extrabold text-sun-glow">Horizon</span>
        </div>
      }
    >
      <div className="space-y-0.5">
        <NavItem
          to="/app"
          icon={<UsersRound className="h-4 w-4" />}
          label="Friends"
          extra={incoming ? <span className="rounded-full bg-dnd px-1.5 text-[11px] font-bold text-destructive-foreground">{incoming}</span> : null}
        />
        <NavItem
          to="/app/shop"
          icon={<Store className="h-4 w-4" />}
          label="Glome Shop"
          extra={
            <span className="flex items-center gap-1 text-xs font-bold text-sun">
              <GlomeIcon /> {isOwner ? "∞" : (wallet.data?.glomes ?? "…")}
            </span>
          }
        />
        <NavItem to="/app/earn" icon={<Coins className="h-4 w-4" />} label="Earn Glomes" />
        <FrostfallNavItem />
        <RecapNavItem />
        <NavItem to="/app/community" icon={<Palette className="h-4 w-4" />} label="Community" />
        <button
          onClick={() => setUpdateLogOpen(true)}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
        >
          <Sparkles className="h-4 w-4 text-sun" />
          <span className="flex-1 text-left">Update Log</span>
          {latestVersion && (
            <span className="rounded-full bg-sun/20 px-1.5 py-0.2 text-[10px] font-bold text-sun">v{latestVersion}</span>
          )}
        </button>
        {isAdmin && <NavItem to="/app/admin" icon={<ShieldCheck className="h-4 w-4 text-badge-admin" />} label="Admin" />}
      </div>
      <div className="mt-4 flex items-center justify-between px-3 pb-1 text-[11px] font-bold tracking-wider text-muted-foreground">
        DIRECT MESSAGES
        <button onClick={() => setGroupOpen(true)} title="New group chat" className="rounded p-0.5 hover:bg-accent hover:text-foreground">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-0.5">
        {convos.data?.map((c) => {
          const others = c.members.filter((m) => m.id !== uid);
          const active = location.pathname === `/app/dm/${c.id}`;
          return (
            <Link
              key={c.id}
              to="/app/dm/$conversationId"
              params={{ conversationId: c.id }}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition",
                active ? "bg-gradient-active text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {c.is_group ? (
                <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-primary text-xs font-bold text-primary-foreground">
                  {c.members.length}
                </div>
              ) : others[0] ? (
                <Avatar user={others[0]} size={32} status={statusOf(others[0])} />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{conversationTitle(c, uid)}</div>
                {c.is_group && <div className="text-[11px] text-muted-foreground">{c.members.length} members</div>}
              </div>
              <UnreadBadge mentionKey={`conversation:${c.id}`} />
            </Link>
          );
        })}
        {convos.data && !convos.data.length && (
          <p className="px-3 py-2 text-xs text-muted-foreground">Add a friend, then message them here.</p>
        )}
      </div>
      <GroupDialog open={groupOpen} onOpenChange={setGroupOpen} />
      <UpdateLogDialog open={updateLogOpen} onOpenChange={setUpdateLogOpen} />
    </SideColumn>
  );
}

export function GroupDialog({
  open,
  onOpenChange,
  conversationId,
  existing = [],
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversationId?: string;
  existing?: string[];
}) {
  const { uid } = useHorizon();
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const list = (friends.data ?? []).filter((f) => f.status === "accepted" && !existing.includes(f.other.id));

  async function submit() {
    if (!picked.length) { toast.error("Pick at least one friend"); return; }
    if (conversationId) {
      const { error } = await supabase.rpc("add_group_members", { _conv: conversationId, _members: picked });
      if (error) { toast.error(errMsg(error)); return; }
      toast.success("Added to the group");
      qc.invalidateQueries({ queryKey: ["conversations", uid] });
    } else {
      const { data, error } = await supabase.rpc("create_group", { _name: name, _members: picked });
      if (error) { toast.error(errMsg(error)); return; }
      await qc.invalidateQueries({ queryKey: ["conversations", uid] });
      navigate({ to: "/app/dm/$conversationId", params: { conversationId: data } });
    }
    setPicked([]);
    setName("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>{conversationId ? "Add friends to the group" : "New group chat"}</DialogTitle>
        </DialogHeader>
        {!conversationId && (
          <div className="space-y-1.5">
            <Label>Group name (optional)</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="Weekend squad" />
          </div>
        )}
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {list.map((f) => (
            <label key={f.other.id} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-accent">
              <Checkbox
                checked={picked.includes(f.other.id)}
                onCheckedChange={(v) => setPicked((p) => (v ? [...p, f.other.id] : p.filter((x) => x !== f.other.id)))}
              />
              <Avatar user={f.other} size={32} />
              <span className="font-medium">{f.other.display_name}</span>
              <span className="text-xs text-muted-foreground">@{f.other.username}</span>
            </label>
          ))}
          {!list.length && <p className="py-4 text-center text-sm text-muted-foreground">No friends to add yet.</p>}
        </div>
        <Button onClick={submit} disabled={!picked.length}>
          {conversationId ? "Add to group" : `Create group (${picked.length + 1} people)`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function UpdateLogDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { uid, isAdmin } = useHorizon();
  const qc = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [version, setVersion] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [highlights, setHighlights] = useState("");
  const [posting, setPosting] = useState(false);
  // When set, the composer edits this existing post instead of publishing a new one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function resetComposer() {
    setComposing(false);
    setEditingId(null);
    setVersion("");
    setTitle("");
    setBody("");
    setHighlights("");
  }

  function startEdit(item: { id: string; version: string; title: string; body: string; highlights: string[] | null }) {
    setEditingId(item.id);
    setVersion(item.version);
    setTitle(item.title);
    setBody(item.body ?? "");
    setHighlights((item.highlights ?? []).join("\n"));
    setConfirmDeleteId(null);
    setComposing(true);
  }

  // Admins publish straight from the dialog; RLS only accepts admin inserts authored by themselves.
  async function publish() {
    setPosting(true);
    try {
      const fields = {
        version: version.trim(),
        title: title.trim(),
        body: body.trim(),
        highlights: highlights
          .split("\n")
          .map((h) => h.trim())
          .filter(Boolean)
          .slice(0, 12),
      };
      if (editingId) {
        // RLS silently skips rows it refuses, so ask for the row back to know the edit landed.
        const { data, error } = await supabase.from("changelogs").update(fields).eq("id", editingId).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("Editing isn't switched on yet. Run update_log_edit_delete.sql in Supabase.");
        toast.success("Update saved");
      } else {
        const { error } = await supabase.from("changelogs").insert({ ...fields, author_id: uid });
        if (error) throw error;
        toast.success("Update posted");
      }
      resetComposer();
      await qc.invalidateQueries({ queryKey: ["changelogs"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setPosting(false);
    }
  }

  async function remove(id: string) {
    setDeletingId(id);
    try {
      const { data, error } = await supabase.from("changelogs").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Deleting isn't switched on yet. Run update_log_edit_delete.sql in Supabase.");
      toast.success("Update deleted");
      setConfirmDeleteId(null);
      if (editingId === id) resetComposer();
      await qc.invalidateQueries({ queryKey: ["changelogs"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setDeletingId(null);
    }
  }

  const updates = useQuery({
    queryKey: ["changelogs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("changelogs")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-3 border-b border-border">
          <DialogTitle className="flex items-center gap-2 text-xl font-display font-extrabold text-sun-glow">
            <Sparkles className="h-5 w-5 text-sun" /> What's New in Horizon
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {isAdmin &&
            (composing ? (
              <div className="rounded-2xl border border-sun/40 bg-sunk/60 p-5 space-y-3">
                {editingId && <div className="text-sm font-bold text-sun">Editing update</div>}
                <div className="grid grid-cols-[6rem_1fr] gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cl-version">Version</Label>
                    <Input id="cl-version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.5" maxLength={20} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cl-title">Title</Label>
                    <Input id="cl-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cl-body">Description</Label>
                  <Textarea id="cl-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={3} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cl-highlights">Highlights (one per line)</Label>
                  <Textarea id="cl-highlights" value={highlights} onChange={(e) => setHighlights(e.target.value)} rows={3} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={resetComposer}>
                    Cancel
                  </Button>
                  <Button onClick={publish} disabled={posting || !version.trim() || !title.trim()}>
                    {editingId ? (posting ? "Saving…" : "Save changes") : posting ? "Posting…" : "Post update"}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" className="w-full" onClick={() => setComposing(true)}>
                <Plus /> Post an update
              </Button>
            ))}
          {updates.isLoading && <div className="text-center py-8 text-muted-foreground">Loading update log...</div>}
          {updates.data?.map((item) => (
            <div key={item.id} className="rounded-2xl border border-border bg-sunk/60 p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-sun/20 px-2.5 py-0.5 text-xs font-bold text-sun">
                    v{item.version}
                  </span>
                  <h3 className="font-display font-bold text-base text-foreground">{item.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  {isAdmin && (
                    <>
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Edit update" aria-label="Edit update" onClick={() => startEdit(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        title="Delete update"
                        aria-label="Delete update"
                        onClick={() => setConfirmDeleteId(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {isAdmin && confirmDeleteId === item.id && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                  <span>Delete this update for everyone?</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                      Keep
                    </Button>
                    <Button size="sm" variant="destructive" disabled={deletingId === item.id} onClick={() => remove(item.id)}>
                      {deletingId === item.id ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                </div>
              )}
              <p className="text-sm text-muted-foreground">{item.body}</p>
              {item.highlights && item.highlights.length > 0 && (
                <ul className="space-y-1.5 pt-1 text-xs">
                  {item.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-foreground/90">
                      <span className="text-sun font-bold">•</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
