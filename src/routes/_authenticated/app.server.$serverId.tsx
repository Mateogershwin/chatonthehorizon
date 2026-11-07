import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Copy, Hash, LogOut, Plus, Settings, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MainPanel, SideColumn, TopBar } from "@/components/horizon/shell";
import { ServerIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, uploadImage, useServer } from "@/lib/horizon/data";

export const Route = createFileRoute("/_authenticated/app/server/$serverId")({
  component: ServerLayout,
});

function ServerLayout() {
  const { serverId } = Route.useParams();
  const { uid } = useHorizon();
  const server = useServer(serverId);
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newChannel, setNewChannel] = useState<string | null>(null);
  const qc = useQueryClient();

  if (server.isLoading) {
    return (
      <>
        <SideColumn header={<span className="text-muted-foreground">Loading…</span>}>{null}</SideColumn>
        <MainPanel>{null}</MainPanel>
      </>
    );
  }
  if (!server.data) {
    return (
      <>
        <SideColumn header={<span className="font-bold">Server</span>}>{null}</SideColumn>
        <MainPanel>
          <TopBar>Server</TopBar>
          <div className="m-auto text-muted-foreground">You're not a member of this server.</div>
        </MainPanel>
      </>
    );
  }

  const { server: s, channels } = server.data;
  const isOwner = s.owner_id === uid;

  async function addChannel() {
    const name = (newChannel ?? "").trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 32);
    if (!name) { setNewChannel(null); return; }
    const { error } = await supabase.from("channels").insert({ server_id: serverId, name, position: channels.length });
    if (error) { toast.error(errMsg(error)); return; }
    setNewChannel(null);
    qc.invalidateQueries({ queryKey: ["server", serverId] });
  }

  return (
    <>
      <SideColumn
        header={
          <button onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-2.5 text-left" title="Server settings">
            <span className="grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-lg bg-sunk [&_span]:text-lg [&_svg]:h-6 [&_svg]:w-6">
              <ServerIcon server={s} />
            </span>
            <span className="min-w-0 flex-1 truncate font-display font-bold">{s.name}</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>
        }
      >
        <div className="flex items-center justify-between px-3 pb-1 pt-2 text-[11px] font-bold tracking-wider text-muted-foreground">
          TEXT CHANNELS
          {isOwner && (
            <button onClick={() => setNewChannel("")} title="Create channel" className="rounded p-0.5 hover:bg-accent hover:text-foreground">
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="space-y-0.5">
          {channels.map((c) => {
            const active = location.pathname === `/app/server/${serverId}/${c.id}`;
            return (
              <Link
                key={c.id}
                to="/app/server/$serverId/$channelId"
                params={{ serverId, channelId: c.id }}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium transition",
                  active ? "bg-gradient-active text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Hash className="h-4 w-4 opacity-70" />
                {c.name}
              </Link>
            );
          })}
          {newChannel !== null && (
            <div className="flex gap-1 px-1 pt-1">
              <Input
                autoFocus
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addChannel();
                  if (e.key === "Escape") setNewChannel(null);
                }}
                placeholder="new-channel"
                className="h-8"
              />
              <Button size="sm" onClick={addChannel}>
                Add
              </Button>
            </div>
          )}
        </div>
      </SideColumn>
      <Outlet />
      <ServerSettings open={settingsOpen} onOpenChange={setSettingsOpen} serverId={serverId} />
    </>
  );
}

function ServerSettings({ open, onOpenChange, serverId }: { open: boolean; onOpenChange: (v: boolean) => void; serverId: string }) {
  const { uid } = useHorizon();
  const server = useServer(serverId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const s = server.data?.server;
  const [name, setName] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s) return null;
  const isOwner = s.owner_id === uid;
  const invite = server.data?.invite;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["server", serverId] });
    qc.invalidateQueries({ queryKey: ["servers", uid] });
    qc.invalidateQueries({ queryKey: ["profile", uid] });
  };

  async function save() {
    setBusy(true);
    const patch: { name?: string; tag?: string | null; icon_emoji?: string | null } = {};
    if (name !== null && name.trim()) patch.name = name.trim();
    if (tag !== null) patch.tag = tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || null;
    if (emoji !== null) patch.icon_emoji = emoji.trim() || null;
    const { error } = await supabase.from("servers").update(patch).eq("id", serverId);
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("Server saved");
    refresh();
  }
  async function uploadIcon(file?: File) {
    if (!file) return;
    try {
      const url = await uploadImage(uid, file, "server", 256);
      const { error } = await supabase.from("servers").update({ icon_url: url }).eq("id", serverId);
      if (error) throw error;
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function removeIcon() {
    await supabase.from("servers").update({ icon_url: null }).eq("id", serverId);
    refresh();
  }
  async function leave() {
    const { error } = await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", uid);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["servers", uid] });
    onOpenChange(false);
    navigate({ to: "/app" });
  }
  async function del() {
    if (!confirm(`Delete ${s!.name}? This removes every channel and message.`)) return;
    const { error } = await supabase.from("servers").delete().eq("id", serverId);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["servers", uid] });
    onOpenChange(false);
    navigate({ to: "/app" });
  }
  async function deleteChannel(id: string) {
    if ((server.data?.channels.length ?? 0) <= 1) { toast.error("A server needs at least one channel"); return; }
    const { error } = await supabase.from("channels").delete().eq("id", id);
    if (error) { toast.error(errMsg(error)); return; }
    refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" /> {s.name}
          </DialogTitle>
        </DialogHeader>

        {invite && (
          <div className="rounded-2xl bg-sunk p-4">
            <div className="text-xs font-bold tracking-wider text-muted-foreground">INVITE CODE</div>
            <div className="mt-1 flex items-center gap-2">
              <code className="flex-1 font-mono text-lg font-bold text-sun">{invite}</code>
              <Button
                size="sm"
                variant="panel"
                onClick={() => {
                  navigator.clipboard.writeText(invite);
                  toast.success("Invite code copied");
                }}
              >
                <Copy /> Copy
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Friends join from the + button on the left using this code.</p>
          </div>
        )}

        {isOwner ? (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-sunk [&_span]:text-3xl [&_svg]:h-10 [&_svg]:w-10">
                <ServerIcon server={s} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="panel" asChild>
                  <label className="cursor-pointer">
                    Upload icon
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadIcon(e.target.files?.[0])} />
                  </label>
                </Button>
                {s.icon_url && (
                  <Button size="sm" variant="ghost" onClick={removeIcon}>
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-[1fr_90px_90px] gap-2">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input defaultValue={s.name} onChange={(e) => setName(e.target.value)} maxLength={50} />
              </div>
              <div className="space-y-1.5">
                <Label>Tag</Label>
                <Input defaultValue={s.tag ?? ""} onChange={(e) => setTag(e.target.value)} maxLength={4} placeholder="TAG" className="uppercase" />
              </div>
              <div className="space-y-1.5">
                <Label>Emoji</Label>
                <Input defaultValue={s.icon_emoji ?? ""} onChange={(e) => setEmoji(e.target.value)} maxLength={4} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Server tags (up to 4 letters) can be worn next to members' names.</p>
            <Button onClick={save} disabled={busy}>
              Save changes
            </Button>

            <div>
              <div className="mb-2 text-xs font-bold tracking-wider text-muted-foreground">CHANNELS</div>
              {server.data?.channels.map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-accent">
                  <Hash className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1 text-sm">{c.name}</span>
                  <button onClick={() => deleteChannel(c.id)} className="text-muted-foreground hover:text-destructive" title="Delete channel">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            {!s.is_official && (
              <Button variant="destructive" onClick={del}>
                <Trash2 /> Delete server
              </Button>
            )}
          </div>
        ) : (
          !s.is_official && (
            <Button variant="destructive" onClick={leave}>
              <LogOut /> Leave server
            </Button>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
