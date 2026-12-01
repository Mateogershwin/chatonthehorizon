import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Copy, Hash, LogOut, Plus, Rocket, Settings, Sparkles, Trash2 } from "lucide-react";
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
import { BOOST_LEVELS, BOOST_PRICE, activeBadges, boostLevel, errMsg, serverHasPermission, uploadImage, useServer, useWallet } from "@/lib/horizon/data";
import { ServerRolesManager } from "@/components/horizon/server-roles";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/app/server/$serverId")({
  component: ServerLayout,
});

function ServerLayout() {
  const { serverId } = Route.useParams();
  const { uid } = useHorizon();
  const server = useServer(serverId);
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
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
  const canManageChannels = serverHasPermission(server.data, uid, "manage_channels");
  const count = s.boost_count ?? 0;
  const lvl = boostLevel(count);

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
          <div className="flex w-full items-center justify-between gap-2">
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition hover:opacity-90"
              title="Server settings"
            >
              <span className="grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-lg bg-sunk [&_span]:text-lg [&_svg]:h-6 [&_svg]:w-6">
                <ServerIcon server={s} />
              </span>
              <span className="min-w-0 flex-1 truncate font-display font-bold">{s.name}</span>
              <ChevronDown className="h-4 w-4 flex-none text-muted-foreground" />
            </button>
            <button
              onClick={() => setBoostOpen(true)}
              className={cn(
                "flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold transition",
                lvl > 0
                  ? "bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-300 border border-pink-500/40 hover:brightness-110"
                  : "bg-sunk text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
              title="Server Boost Status"
            >
              <Rocket className="h-3.5 w-3.5 text-pink-400" />
              <span>{count > 0 ? `Lvl ${lvl}` : "Boost"}</span>
            </button>
          </div>
        }
      >
        <div className="flex items-center justify-between px-3 pb-1 pt-2 text-[11px] font-bold tracking-wider text-muted-foreground">
          TEXT CHANNELS
          {canManageChannels && (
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
      <ServerSettings open={settingsOpen} onOpenChange={setSettingsOpen} onOpenBoost={() => setBoostOpen(true)} serverId={serverId} />
      <ServerBoostModal open={boostOpen} onOpenChange={setBoostOpen} serverId={serverId} />
    </>
  );
}

function ServerBoostModal({ open, onOpenChange, serverId }: { open: boolean; onOpenChange: (v: boolean) => void; serverId: string }) {
  const { uid, roles } = useHorizon();
  const server = useServer(serverId);
  const wallet = useWallet(uid);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const s = server.data?.server;
  if (!s) return null;

  const count = s.boost_count ?? 0;
  const currentLevel = boostLevel(count);
  const isPrivileged = roles.isOwner || roles.coOwner || s.owner_id === uid;
  const myBoost = (server.data?.boosters ?? new Set()).has(uid);

  const nextTierIndex = BOOST_LEVELS.findIndex((needed) => count < needed);
  const nextTarget = nextTierIndex === -1 ? 14 : (BOOST_LEVELS[nextTierIndex] ?? 14);
  const prevTarget = nextTierIndex <= 0 ? 0 : (BOOST_LEVELS[nextTierIndex - 1] ?? 0);
  const progressPercent = nextTierIndex === -1 ? 100 : Math.min(100, Math.round(((count - prevTarget) / Math.max(1, nextTarget - prevTarget)) * 100));

  async function boost() {
    setBusy(true);
    const { error } = await supabase.rpc("boost_server", { _server: serverId });
    setBusy(false);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`You boosted ${s?.name}! 🚀`);
    qc.invalidateQueries({ queryKey: ["server", serverId] });
    qc.invalidateQueries({ queryKey: ["profile", uid] });
    qc.invalidateQueries({ queryKey: ["servers", uid] });
  }

  const perks = [
    { level: 1, boosts: 2, title: "Level 1", perks: ["+50 Custom Server Emojis", "128 Kbps Audio Quality", "Animated Server Icon"] },
    { level: 2, boosts: 7, title: "Level 2", perks: ["+100 Custom Server Emojis", "256 Kbps Audio Quality", "Custom Server Banner", "50 MB Upload Limit"] },
    { level: 3, boosts: 14, title: "Level 3", perks: ["+250 Custom Server Emojis", "384 Kbps Studio Audio", "Custom Vanity Invite URL", "100 MB Upload Limit"] },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl border-border bg-panel sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Rocket className="h-5 w-5 text-pink-400" /> Boost {s.name}
          </DialogTitle>
        </DialogHeader>

        {/* Hero Card */}
        <div className="relative overflow-hidden rounded-2xl border border-pink-500/30 bg-gradient-to-br from-pink-950/40 via-purple-950/20 to-transparent p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold tracking-wider text-pink-400">SERVER STATUS</div>
              <div className="text-2xl font-extrabold text-foreground">
                {currentLevel > 0 ? `Level ${currentLevel}` : "No Level Yet"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-extrabold text-pink-400">{count}</div>
              <div className="text-xs text-muted-foreground">{count === 1 ? "Active Boost" : "Active Boosts"}</div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
              <span>{nextTierIndex === -1 ? "Max Level Reached" : `${count} of ${nextTarget} to Level ${nextTierIndex + 1}`}</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunk">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-purple-500 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Perks Grid */}
        <div className="space-y-3">
          <div className="text-xs font-bold tracking-wider text-muted-foreground">UNLOCKABLE PERKS</div>
          <div className="grid gap-2.5">
            {perks.map((p) => {
              const unlocked = count >= p.boosts;
              return (
                <div
                  key={p.level}
                  className={cn(
                    "rounded-2xl border p-3.5 transition",
                    unlocked
                      ? "border-pink-500/40 bg-pink-500/10"
                      : "border-border/60 bg-sunk/50 opacity-70"
                  )}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className={cn(unlocked ? "text-pink-300" : "text-foreground")}>{p.title}</span>
                    <span className="text-xs text-muted-foreground">{p.boosts} Boosts {unlocked && "✓"}</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {p.perks.map((perk, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-pink-400" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        {/* Boost Action */}
        <div className="rounded-2xl bg-sunk p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold text-foreground">Boost for 30 Days</div>
              <div className="text-xs text-muted-foreground">
                {isPrivileged ? "Free with owner powers" : `Costs ${BOOST_PRICE} Glomes (Balance: ${wallet.data?.glomes ?? 0})`}
              </div>
            </div>
            <Button
              onClick={boost}
              disabled={busy}
              className="bg-gradient-to-r from-pink-500 to-purple-600 font-bold text-white hover:brightness-110"
            >
              <Rocket className="mr-1.5 h-4 w-4" />
              {myBoost ? "Boost Again" : "Boost Server"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ServerSettings({
  open,
  onOpenChange,
  onOpenBoost,
  serverId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onOpenBoost: () => void;
  serverId: string;
}) {
  const { uid } = useHorizon();
  const server = useServer(serverId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const s = server.data?.server;
  const [name, setName] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [discoverable, setDiscoverable] = useState<boolean | null>(null);
  const [section, setSection] = useState<"overview" | "roles" | "bots">("overview");
  const [busy, setBusy] = useState(false);
  if (!s || !server.data) return null;
  const isOwner = s.owner_id === uid;
  const canManageServer = serverHasPermission(server.data, uid, "manage_server");
  const canManageChannels = serverHasPermission(server.data, uid, "manage_channels");
  const invite = server.data.invite;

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

        {/* Quick Actions */}
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="panel"
            className="flex-1 justify-center gap-1.5 text-pink-400 hover:text-pink-300"
            onClick={() => {
              onOpenChange(false);
              onOpenBoost();
            }}
          >
            <Rocket className="h-4 w-4" /> Server Boosting
          </Button>
        </div>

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
