import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { ChannelUnreadBadge } from "@/components/horizon/mention-badge";
import { ServerNotifyMenu } from "@/components/horizon/server-notify-menu";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Hash, LogOut, MicOff, HeadphoneOff, MessagesSquare, Plus, Rocket, Settings, Sparkles, Trash2, Video, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MainPanel, SideColumn, TopBar } from "@/components/horizon/shell";
import { Avatar, ServerIcon } from "@/components/horizon/cosmetics";
import { membersIn, useVoice, useVoiceRoster, VOICE_LIMIT } from "@/components/horizon/voice-channels";
import { useHorizon } from "@/components/horizon/app-context";
import { ServerInviteLinks } from "@/components/horizon/server-invite-links";
import { BOOST_LEVELS, BOOST_PRICE, boostLevel, errMsg, serverHasPermission, uploadImage, useServer, useWallet, type ChannelKind, type ChannelRow, type HUser } from "@/lib/horizon/data";
import { animatedArtBlocked } from "@/lib/horizon/server-art";
import { isForumSetupMissing } from "@/lib/horizon/forum";
import { ServerRolesManager } from "@/components/horizon/server-roles";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ServerBotsManager } from "@/components/horizon/server-bots";
import { ServerStickersManager } from "@/components/horizon/server-stickers";
import { ServerEmojisManager } from "@/components/horizon/server-emojis";
import { ServerModeration } from "@/components/horizon/moderation";
import { SERVER_EMOJIS } from "@/lib/server-settings";
import { ServerEventsButton } from "@/components/horizon/server-events";
import { ServerWelcomeGate, ServerWelcomeSettings } from "@/components/horizon/server-welcome";
import { DailyTriviaSettings } from "@/components/horizon/daily-trivia";
import { useDailyTriviaAutoPost } from "@/lib/horizon/daily-trivia";
import { ChatLevelsProvider, ServerLevelsButton, ServerLevelsSettings } from "@/components/horizon/server-levels";

export const Route = createFileRoute("/_authenticated/app/server/$serverId")({
  head: () => ({ meta: [
    { title: "Server Settings · Horizon" },
    { name: "description", content: "Your Horizon server channels, roles, bots, and community settings." },
    { property: "og:title", content: "Server Settings · Horizon" },
    { property: "og:description", content: "Your Horizon server channels, roles, bots, and community settings." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ServerLayout,
});

function ServerLayout() {
  const { serverId } = Route.useParams();
  const { uid } = useHorizon();
  const server = useServer(serverId);
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [newChannel, setNewChannel] = useState<{ name: string; kind: ChannelKind } | null>(null);
  const qc = useQueryClient();
  const voice = useVoice();
  const navigate = useNavigate();
  const roster = useVoiceRoster(serverId);
  useDailyTriviaAutoPost(serverId);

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
  const canManageChannels = serverHasPermission(server.data, uid, "manage_channels");
  const count = s.boost_count ?? 0;
  const lvl = boostLevel(count);

  async function addChannel() {
    if (!newChannel) return;
    const name = newChannel.name.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 32);
    if (!name) { setNewChannel(null); return; }
    const { error } = await supabase.from("channels").insert({ server_id: serverId, name, position: channels.length, kind: newChannel.kind });
    if (error) {
      toast.error(newChannel.kind === "forum" && isForumSetupMissing(error) ? "Forums need their database update first (forum_channels.sql)." : errMsg(error));
      return;
    }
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
            <ServerNotifyMenu serverId={serverId} />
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
        {s.banner_url && (
          <div
            className="-mx-2 -mt-2 mb-2 h-28 bg-cover bg-center"
            style={{ backgroundImage: `url(${s.banner_url})` }}
            role="img"
            aria-label={`${s.name} banner`}
          />
        )}
        <ServerWelcomeGate
          serverId={serverId}
          uid={uid}
          data={server.data}
          onLeave={async () => {
            const { error } = await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", uid);
            if (error) { toast.error(errMsg(error)); return; }
            navigate({ to: "/app" });
            qc.invalidateQueries({ queryKey: ["servers", uid] });
            qc.invalidateQueries({ queryKey: ["discover-servers"] });
          }}
        />
        <ServerEventsButton
          serverId={serverId}
          data={server.data}
          onJoinVoice={(channelId) => {
            const c = channels.find((x) => x.id === channelId);
            navigate({ to: "/app/server/$serverId/$channelId", params: { serverId, channelId } });
            if (c) void voice.join({ serverId, channelId, name: `${c.name} / ${s.name}` });
          }}
        />
        <ServerLevelsButton serverId={serverId} uid={uid} data={server.data} />
        <SectionHeader label="TEXT CHANNELS" canAdd={canManageChannels} onAdd={() => setNewChannel({ name: "", kind: "text" })} />
        <div className="space-y-0.5">
          {channels.filter((c) => c.kind === "text").map((c) => {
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
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <ChannelUnreadBadge serverId={serverId} channelId={c.id} />
              </Link>
            );
          })}
          {newChannel?.kind === "text" && <NewChannelInput value={newChannel.name} onChange={(name) => setNewChannel({ name, kind: "text" })} onAdd={addChannel} onCancel={() => setNewChannel(null)} />}
        </div>
        <SectionHeader label="FORUMS" canAdd={canManageChannels} onAdd={() => setNewChannel({ name: "", kind: "forum" })} />
        <div className="space-y-0.5">
          {channels.filter((c) => c.kind === "forum").map((c) => {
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
                <MessagesSquare className="h-4 w-4 opacity-70" />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <ChannelUnreadBadge serverId={serverId} channelId={c.id} />
              </Link>
            );
          })}
          {newChannel?.kind === "forum" && <NewChannelInput value={newChannel.name} onChange={(name) => setNewChannel({ name, kind: "forum" })} onAdd={addChannel} onCancel={() => setNewChannel(null)} />}
          {!channels.some((c) => c.kind === "forum") && newChannel?.kind !== "forum" && canManageChannels && (
            <p className="px-3 py-1 text-xs text-muted-foreground">Press + to add a forum for discussions.</p>
          )}
        </div>
        <SectionHeader label="VOICE CHANNELS" canAdd={canManageChannels} onAdd={() => setNewChannel({ name: "", kind: "voice" })} />
        <div className="space-y-0.5">
          {channels.filter((c) => c.kind === "voice").map((c) => (
            <VoiceChannelRow
              key={c.id}
              channel={c}
              people={membersIn(roster, c.id)}
              members={server.data?.members ?? []}
              joined={voice.current?.channelId === c.id}
              onJoin={() => {
                navigate({ to: "/app/server/$serverId/$channelId", params: { serverId, channelId: c.id } });
                void voice.join({ serverId, channelId: c.id, name: `${c.name} / ${s.name}` });
              }}
            />
          ))}
          {newChannel?.kind === "voice" && <NewChannelInput value={newChannel.name} onChange={(name) => setNewChannel({ name, kind: "voice" })} onAdd={addChannel} onCancel={() => setNewChannel(null)} />}
          {!channels.some((c) => c.kind === "voice") && newChannel?.kind !== "voice" && (
            <p className="px-3 py-1 text-xs text-muted-foreground">{canManageChannels ? "Press + to add a voice channel." : "No voice channels yet."}</p>
          )}
        </div>
      </SideColumn>
      <ChatLevelsProvider serverId={serverId} uid={uid}><Outlet /></ChatLevelsProvider>
      <ServerSettings key={`${serverId}-${settingsOpen}`} open={settingsOpen} onOpenChange={setSettingsOpen} onOpenBoost={() => setBoostOpen(true)} serverId={serverId} />
      <ServerBoostModal open={boostOpen} onOpenChange={setBoostOpen} serverId={serverId} />
    </>
  );
}

function SectionHeader({ label, canAdd, onAdd }: { label: string; canAdd: boolean; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between px-3 pb-1 pt-3 text-[11px] font-bold tracking-wider text-muted-foreground">
      {label}
      {canAdd && (
        <button onClick={onAdd} title={`Create ${label.toLowerCase().replace(/s$/, "")}`} className="rounded p-0.5 hover:bg-accent hover:text-foreground">
          <Plus className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function NewChannelInput({ value, onChange, onAdd, onCancel }: { value: string; onChange: (v: string) => void; onAdd: () => void; onCancel: () => void }) {
  return (
    <div className="flex gap-1 px-1 pt-1">
      <Input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onAdd();
          if (e.key === "Escape") onCancel();
        }}
        placeholder="new-channel"
        className="h-8"
      />
      <Button size="sm" onClick={onAdd}>
        Add
      </Button>
    </div>
  );
}

function VoiceChannelRow({ channel, people, members, joined, onJoin }: {
  channel: ChannelRow;
  people: [string, { muted: boolean; deafened: boolean; cam: boolean }][];
  members: HUser[];
  joined: boolean;
  onJoin: () => void;
}) {
  const full = !joined && people.length >= VOICE_LIMIT;
  return (
    <div>
      <button
        onClick={onJoin}
        disabled={full}
        title={full ? "This voice channel is full" : joined ? "You're in this voice channel" : "Join voice"}
        className={cn(
          "flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm font-medium transition disabled:opacity-60",
          joined ? "bg-emerald-500/15 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <Volume2 className={cn("h-4 w-4 opacity-70", joined && "text-emerald-400 opacity-100")} />
        <span className="min-w-0 flex-1 truncate">{channel.name}</span>
        {people.length > 0 && <span className="text-[11px] tabular-nums">{people.length}/{VOICE_LIMIT}</span>}
      </button>
      {people.length > 0 && (
        <div className="space-y-0.5 pb-1 pl-8 pr-2">
          {people.map(([id, m]) => {
            const user = members.find((u) => u.id === id);
            return (
              <div key={id} className="flex items-center gap-2 py-0.5 text-xs text-muted-foreground">
                {user ? <Avatar user={user} size={20} /> : <span className="h-5 w-5 rounded-full bg-sunk" />}
                <span className="min-w-0 flex-1 truncate">{user?.display_name ?? "Someone"}</span>
                {m.cam && <Video className="h-3.5 w-3.5 text-emerald-400" aria-label="Camera on" />}
                {m.deafened ? <HeadphoneOff className="h-3.5 w-3.5 text-destructive" aria-label="Deafened" /> : m.muted && <MicOff className="h-3.5 w-3.5 text-destructive" aria-label="Muted" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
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
    { level: 1, boosts: 2, title: "Level 1", perks: ["100 Custom Emoji Slots (+50)", "128 Kbps Audio Quality", "Animated (GIF) Server Icon"] },
    { level: 2, boosts: 7, title: "Level 2", perks: ["150 Custom Emoji Slots (+100)", "256 Kbps Audio Quality", "Animated (GIF) Server Banner", "50 MB Upload Limit"] },
    { level: 3, boosts: 14, title: "Level 3", perks: ["300 Custom Emoji Slots (+250)", "384 Kbps Studio Audio", "Custom Vanity Invite URL", "100 MB Upload Limit"] },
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
                {isPrivileged ? "Free for you" : `Costs ${BOOST_PRICE} Glomes (Balance: ${wallet.data?.glomes ?? 0})`}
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

function ServerSettings({ open, onOpenChange, onOpenBoost, serverId }: {
  open: boolean; onOpenChange: (v: boolean) => void; onOpenBoost: () => void; serverId: string;
}) {
  const { uid, roles } = useHorizon();
  const isSiteOwner = roles.isOwner;
  const server = useServer(serverId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const data = server.data;
  const s = data?.server;
  const [name, setName] = useState(s?.name ?? "");
  const [tag, setTag] = useState(s?.tag ?? "");
  const [emoji, setEmoji] = useState(s?.icon_emoji ?? "🚀");
  const [description, setDescription] = useState(s?.description ?? "");
  const [discoverable, setDiscoverable] = useState(s?.discoverable ?? false);
  const [busy, setBusy] = useState(false);
  if (!s || !data) return null;
  const isOwner = s.owner_id === uid;
  const canManageServer = serverHasPermission(data, uid, "manage_server");
  const canManageChannels = serverHasPermission(data, uid, "manage_channels");

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["server", serverId] }),
      qc.invalidateQueries({ queryKey: ["servers", uid] }),
      qc.invalidateQueries({ queryKey: ["discover-servers"] }),
    ]);
  }

  async function save() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("servers").update({
        name: name.trim(), tag: tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || null,
        icon_emoji: emoji.trim() || null, description: description.trim(), discoverable,
      }).eq("id", serverId);
      if (error) throw error;
      await refresh();
      toast.success("Server saved");
    } catch (error) { toast.error(errMsg(error)); }
    finally { setBusy(false); }
  }

  async function uploadIcon(file?: File) {
    if (!file || busy) return;
    const blocked = animatedArtBlocked("icon", file, data?.server.boost_count ?? 0);
    if (blocked) { toast.error(blocked); return; }
    setBusy(true);
    try {
      const url = await uploadImage(uid, file, "server", 256);
      const { error } = await supabase.from("servers").update({ icon_url: url }).eq("id", serverId);
      if (error) throw error;
      await refresh();
    } catch (error) { toast.error(errMsg(error)); }
    finally { setBusy(false); }
  }

  async function uploadBanner(file?: File) {
    if (!file || busy) return;
    const blocked = animatedArtBlocked("banner", file, data?.server.boost_count ?? 0);
    if (blocked) { toast.error(blocked); return; }
    setBusy(true);
    try {
      const url = await uploadImage(uid, file, "banner", 1200);
      const { error } = await supabase.from("servers").update({ banner_url: url }).eq("id", serverId);
      if (error) throw error;
      await refresh();
    } catch (error) { toast.error(errMsg(error)); }
    finally { setBusy(false); }
  }

  async function removeBanner() {
    const { error } = await supabase.from("servers").update({ banner_url: null }).eq("id", serverId);
    if (error) { toast.error(errMsg(error)); return; }
    await refresh();
  }

  async function removeIcon() {
    const { error } = await supabase.from("servers").update({ icon_url: null }).eq("id", serverId);
    if (error) { toast.error(errMsg(error)); return; }
    await refresh();
  }

  async function leave() {
    const { error } = await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", uid);
    if (error) { toast.error(errMsg(error)); return; }
    onOpenChange(false);
    navigate({ to: "/app" });
    qc.invalidateQueries({ queryKey: ["servers", uid] });
    qc.invalidateQueries({ queryKey: ["discover-servers"] });
  }

  async function del() {
    if (!s || !confirm(`Delete ${s.name}? This removes every channel and message.`)) return;
    const { error } = await supabase.from("servers").delete().eq("id", serverId);
    if (error) { toast.error(errMsg(error)); return; }
    onOpenChange(false);
    navigate({ to: "/app" });
    qc.invalidateQueries({ queryKey: ["servers", uid] });
    qc.invalidateQueries({ queryKey: ["discover-servers"] });
  }

  async function deleteChannel(id: string) {
    if ((data?.channels.length ?? 0) <= 1) { toast.error("A server needs at least one channel"); return; }
    const { error } = await supabase.from("channels").delete().eq("id", id);
    if (error) { toast.error(errMsg(error)); return; }
    await refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-panel sm:max-w-2xl">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Settings className="h-5 w-5" /> {s.name} settings</DialogTitle></DialogHeader>
        <Tabs defaultValue="overview">
          <TabsList className="grid h-auto w-full grid-cols-3 sm:grid-cols-5">
            <TabsTrigger value="overview" className="px-2">Overview</TabsTrigger>
            <TabsTrigger value="welcome" className="px-2">Welcome</TabsTrigger>
            <TabsTrigger value="trivia" className="px-2">Trivia</TabsTrigger>
            <TabsTrigger value="emojis" className="px-2">Emojis</TabsTrigger>
            <TabsTrigger value="stickers" className="px-2">Stickers</TabsTrigger>
            <TabsTrigger value="roles" className="px-2">Roles</TabsTrigger>
            <TabsTrigger value="levels" className="px-2">Levels</TabsTrigger>
            <TabsTrigger value="bots" className="px-2">Bots</TabsTrigger>
            <TabsTrigger value="moderation" className="px-2">Moderation</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="space-y-5 pt-3">
            {canManageServer ? <>
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-lg bg-sunk [&_span]:text-3xl [&_svg]:h-10 [&_svg]:w-10"><ServerIcon server={{ ...s, icon_emoji: emoji }} /></div>
                <Button size="sm" variant="panel" asChild disabled={busy}><label className="cursor-pointer">Upload icon<input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { void uploadIcon(e.target.files?.[0]); e.target.value = ""; }} /></label></Button>
                {s.icon_url && <Button size="sm" variant="ghost" onClick={removeIcon} disabled={busy}>Remove icon</Button>}
                <span className="text-xs text-muted-foreground">Square images work best. Animated GIF icons need Boost Level 1.</span>
              </div>
              <div className="space-y-2">
                <Label>Banner</Label>
                <div
                  className="grid h-28 place-items-center overflow-hidden rounded-xl border border-border bg-sunk bg-cover bg-center text-xs text-muted-foreground"
                  style={s.banner_url ? { backgroundImage: `url(${s.banner_url})` } : undefined}
                >
                  {!s.banner_url && "No banner yet. It shows at the top of the channel list and in Discover."}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="panel" asChild disabled={busy}><label className="cursor-pointer">Upload banner<input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { void uploadBanner(e.target.files?.[0]); e.target.value = ""; }} /></label></Button>
                  {s.banner_url && <Button size="sm" variant="ghost" onClick={removeBanner} disabled={busy}>Remove banner</Button>}
                  <span className="text-xs text-muted-foreground">Wide images work best (about 960 × 540). GIFs need Boost Level 2.</span>
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-3">
                <div className="space-y-1.5"><Label htmlFor="server-name">Name</Label><Input id="server-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} /></div>
                <div className="space-y-1.5"><Label htmlFor="server-tag">Tag</Label><Input id="server-tag" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={4} className="uppercase" /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="server-description">Description</Label><Textarea id="server-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></div>
              <div className="flex items-center justify-between gap-4 border-y border-border py-4">
                <Label htmlFor="server-public" className="text-sm font-bold">Public server <span className="mt-1 block text-xs font-normal text-muted-foreground">{discoverable ? "Listed in Discovery" : "Invite only"}</span></Label>
                <Switch id="server-public" checked={discoverable} onCheckedChange={setDiscoverable} />
              </div>
              <Button onClick={save} disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save changes"}</Button>
            </> : <div><h3 className="font-bold">{s.name}</h3><p className="mt-2 text-sm text-muted-foreground">{s.description || "No description"}</p><p className="mt-2 text-xs text-muted-foreground">{s.discoverable ? "Public server" : "Invite only"}</p></div>}
            <ServerInviteLinks key={data.vanity ?? ""} serverId={serverId} data={data} isOwner={isOwner} isSiteOwner={isSiteOwner} onOpenBoost={() => { onOpenChange(false); onOpenBoost(); }} />
            <Button variant="panel" onClick={() => { onOpenChange(false); onOpenBoost(); }}><Rocket /> Server Boosting</Button>
            {canManageChannels && <section className="border-t border-border pt-4"><h3 className="mb-2 text-sm font-bold">Channels</h3>{data.channels.map((channel) => <div key={channel.id} className="flex items-center gap-2 py-1">{channel.kind === "voice" ? <Volume2 className="h-4 w-4 text-muted-foreground" /> : channel.kind === "forum" ? <MessagesSquare className="h-4 w-4 text-muted-foreground" /> : <Hash className="h-4 w-4 text-muted-foreground" />}<span className="min-w-0 flex-1 truncate text-sm">{channel.name}</span><Button size="icon" variant="ghost" aria-label={`Delete ${channel.name}`} onClick={() => deleteChannel(channel.id)}><Trash2 className="h-4 w-4" /></Button></div>)}</section>}
            {!s.is_official && <div className="border-t border-border pt-4">{isOwner ? <Button variant="destructive" onClick={del}><Trash2 /> Delete server</Button> : <Button variant="destructive" onClick={leave}><LogOut /> Leave server</Button>}</div>}
          </TabsContent>
          <TabsContent value="emojis" className="space-y-4 pt-3">
            <ServerEmojisManager serverId={serverId} uid={uid} canManage={canManageServer} boostCount={s.boost_count ?? 0} onOpenBoost={() => { onOpenChange(false); onOpenBoost(); }} />
            <div className="flex items-center gap-3 border-t border-border pt-4"><span className="grid h-14 w-14 place-items-center rounded-lg bg-sunk text-3xl">{emoji}</span><div><h3 className="font-bold">Server icon emoji</h3><span className="text-xs text-muted-foreground">{SERVER_EMOJIS.length} emojis</span></div></div>
            <div className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto sm:grid-cols-12">{SERVER_EMOJIS.map((choice) => <Button key={choice} variant={emoji === choice ? "default" : "ghost"} className="h-10 w-full p-0 text-2xl" aria-label={`Server emoji ${choice}`} aria-pressed={emoji === choice} disabled={!canManageServer} onClick={() => setEmoji(choice)}>{choice}</Button>)}</div>
            <div className="space-y-1.5"><Label htmlFor="server-emoji">Or type any emoji</Label><Input id="server-emoji" value={emoji} disabled={!canManageServer} maxLength={16} onChange={(e) => setEmoji(e.target.value)} /></div>
            {canManageServer && <Button onClick={save} disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save changes"}</Button>}
          </TabsContent>
          <TabsContent value="welcome" className="pt-3"><ServerWelcomeSettings serverId={serverId} uid={uid} data={data} /></TabsContent>
          <TabsContent value="trivia" className="pt-3"><DailyTriviaSettings serverId={serverId} uid={uid} data={data} /></TabsContent>
          <TabsContent value="stickers" className="pt-3"><ServerStickersManager serverId={serverId} uid={uid} canManage={canManageServer} /></TabsContent>
          <TabsContent value="roles" className="pt-3"><ServerRolesManager serverId={serverId} data={data} /></TabsContent>
          <TabsContent value="levels" className="pt-3"><ServerLevelsSettings serverId={serverId} uid={uid} data={data} /></TabsContent>
          <TabsContent value="bots" className="pt-3"><ServerBotsManager serverId={serverId} data={data} /></TabsContent>
          <TabsContent value="moderation" className="pt-3"><ServerModeration serverId={serverId} data={data} /></TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
