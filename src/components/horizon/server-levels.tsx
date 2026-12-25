import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Lock, Plus, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { errMsg, serverHasPermission, type ServerData } from "@/lib/horizon/data";
import {
  ChatLevelsContext,
  isLevelsSetupMissing,
  levelProgress,
  MAX_LEVEL,
  MAX_LEVEL_ROLES,
  rankMembers,
  saveLevelSettings,
  setLevelRole,
  useChatLevel,
  useRefreshOnLevelUp,
  useServerLevels,
  type LevelProgress,
  type LevelSettings,
} from "@/lib/horizon/levels";
import { Avatar, StyledName } from "./cosmetics";

const LEADERBOARD_SIZE = 50;
const SELECT = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

/** Shares everyone's chat level with the chat and member list inside a server. */
export function ChatLevelsProvider({
  serverId,
  uid,
  children,
}: {
  serverId: string;
  uid: string;
  children: ReactNode;
}) {
  const { data } = useServerLevels(serverId);
  const levels = useMemo(
    () =>
      data?.settings?.enabled
        ? new Map(data.xp.map((row) => [row.user_id, levelProgress(row.xp).level]))
        : null,
    [data],
  );
  useRefreshOnLevelUp(serverId, levels ? (levels.get(uid) ?? 0) : null);
  return <ChatLevelsContext.Provider value={levels}>{children}</ChatLevelsContext.Provider>;
}

/** Small level number next to a name. Shows nothing at level 0 or where chat levels are off. */
export function ChatLevelChip({ userId, className }: { userId: string; className?: string }) {
  const level = useChatLevel(userId);
  if (!level) return null;
  return (
    <span
      title={`Chat level ${level} in this server`}
      aria-label={`Chat level ${level}`}
      className={cn(
        "ml-1.5 inline-flex flex-none items-center gap-0.5 rounded-md bg-sun/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-sun",
        className,
      )}
    >
      <Trophy className="h-2.5 w-2.5" aria-hidden />
      {level}
    </span>
  );
}

function ProgressBar({ progress, className }: { progress: LevelProgress; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label="Progress to the next chat level"
      aria-valuenow={progress.percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-2 overflow-hidden rounded-full bg-sunk", className)}
    >
      <div
        className="h-full rounded-full bg-sun transition-all"
        style={{ width: `${progress.percent}%` }}
      />
    </div>
  );
}

/** "Chat levels" row at the top of the channel list. Opens your progress, the rewards and the ranking. */
export function ServerLevelsButton({
  serverId,
  uid,
  data,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
}) {
  const levels = useServerLevels(serverId);
  const [open, setOpen] = useState(false);
  if (!levels.data?.settings?.enabled) return null;

  const progress = levelProgress(levels.data.xp.find((row) => row.user_id === uid)?.xp ?? 0);
  const ranked = rankMembers(levels.data.xp, data.members);
  const mine = ranked.find((row) => row.member.id === uid);
  const shown = ranked.slice(0, LEADERBOARD_SIZE);
  if (mine && mine.rank > LEADERBOARD_SIZE) shown.push(mine);
  const rewards = levels.data.rewards.flatMap((reward) => {
    const role = data.roles.find((r) => r.id === reward.role_id);
    return role ? [{ ...reward, role }] : [];
  });

  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
          void levels.refetch();
        }}
        className="mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
      >
        <Trophy className="h-4 w-4 flex-none opacity-70" />
        <span className="min-w-0 flex-1 truncate text-left">Chat levels</span>
        <span className="text-xs font-bold tabular-nums text-sun">{progress.level}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-panel sm:max-w-lg">
          <div>
            <DialogTitle className="font-display text-xl font-bold">Chat levels</DialogTitle>
            <DialogDescription>
              Chat in {data.server.name} to level up. You earn XP once a minute, so there's no need
              to spam.
            </DialogDescription>
          </div>

          <section className="rounded-xl border border-border bg-sunk/60 p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">Your level</div>
                <div className="font-display text-3xl font-bold tabular-nums">{progress.level}</div>
              </div>
              <div className="text-right text-xs tabular-nums text-muted-foreground">
                {mine && <div>Rank #{mine.rank}</div>}
                <div>
                  {progress.needed
                    ? `${progress.into.toLocaleString()} / ${progress.needed.toLocaleString()} XP to level ${progress.level + 1}`
                    : "Top level reached"}
                </div>
              </div>
            </div>
            <ProgressBar progress={progress} className="mt-3 bg-panel" />
          </section>

          {rewards.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-bold">Roles to unlock</h3>
              <ul className="space-y-1.5">
                {rewards.map(({ role, level }) => {
                  const has = data.assignments.some(
                    (a) => a.role_id === role.id && a.user_id === uid,
                  );
                  return (
                    <li
                      key={role.id}
                      className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2 text-sm"
                    >
                      <span
                        className="h-3 w-3 flex-none rounded-full"
                        style={{ backgroundColor: role.color }}
                      />
                      <span
                        className="min-w-0 flex-1 truncate font-semibold"
                        style={{ color: role.color }}
                      >
                        {role.name}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {has ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" /> Unlocked
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Level {level}
                          </>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-sm font-bold">Top chatters</h3>
            {shown.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nobody has any XP yet. Send a message to be first.
              </p>
            ) : (
              <ol className="space-y-0.5">
                {shown.map(({ member, xp, rank, level }) => (
                  <li
                    key={member.id}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm",
                      member.id === uid && "bg-accent",
                    )}
                  >
                    <span className="w-6 flex-none text-right text-xs font-bold tabular-nums text-muted-foreground">
                      {rank}
                    </span>
                    <Avatar user={member} size={28} />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      <StyledName style={member.name_style}>{member.display_name}</StyledName>
                    </span>
                    <span className="flex-none text-xs tabular-nums text-muted-foreground">
                      {xp.toLocaleString()} XP
                    </span>
                    <span className="w-16 flex-none text-right text-xs font-bold tabular-nums">
                      Level {level}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Server settings > Levels: the on switch, where level-up messages go, and which roles levels unlock. */
export function ServerLevelsSettings({
  serverId,
  uid,
  data,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
}) {
  const qc = useQueryClient();
  const levels = useServerLevels(serverId);
  const canManage = serverHasPermission(data, uid, "manage_server");
  const [draft, setDraft] = useState<LevelSettings | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (draft || !levels.isSuccess) return;
    setDraft(levels.data.settings ?? { enabled: false, announce: true, channel_id: null });
  }, [draft, levels.isSuccess, levels.data]);

  if (isLevelsSetupMissing(levels.error)) {
    return (
      <p className="rounded-xl border border-border bg-sunk p-4 text-sm text-muted-foreground">
        Chat levels are almost ready. They switch on once the server_levels.sql database update has
        been run.
      </p>
    );
  }
  if (levels.isError) return <p className="text-sm text-destructive">{errMsg(levels.error)}</p>;
  if (!draft || !levels.data) return <p className="text-sm text-muted-foreground">Loading…</p>;

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      await saveLevelSettings(serverId, draft);
      await qc.invalidateQueries({ queryKey: ["server-levels", serverId] });
      toast.success(draft.enabled ? "Chat levels are on" : "Chat levels are off");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  const textChannels = data.channels.filter((c) => c.kind === "text");

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <h3 className="font-bold">Chat levels</h3>
          <p className="text-sm text-muted-foreground">
            Members level up by chatting here and can unlock roles. They earn XP at most once a
            minute, so spamming doesn't help. This is separate from Boost Levels.
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 border-y border-border py-4">
          <Label htmlFor="levels-on" className="text-sm font-bold">
            Turn on chat levels
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              Turning them off keeps everyone's XP and roles.
            </span>
          </Label>
          <Switch
            id="levels-on"
            checked={draft.enabled}
            disabled={!canManage}
            onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="levels-announce" className="text-sm font-bold">
            Post a message when someone levels up
          </Label>
          <Switch
            id="levels-announce"
            checked={draft.announce}
            disabled={!canManage}
            onCheckedChange={(announce) => setDraft({ ...draft, announce })}
          />
        </div>
        {draft.announce && (
          <div className="space-y-1.5">
            <Label htmlFor="levels-channel">Where to post it</Label>
            <select
              id="levels-channel"
              className={SELECT}
              value={draft.channel_id ?? ""}
              disabled={!canManage}
              onChange={(e) => setDraft({ ...draft, channel_id: e.target.value || null })}
            >
              <option value="">The channel they're chatting in</option>
              {textChannels.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {canManage ? (
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Only people with Manage Server can change this.
          </p>
        )}
      </section>
      <LevelRewards serverId={serverId} uid={uid} data={data} />
    </div>
  );
}

function LevelRewards({
  serverId,
  uid,
  data,
}: {
  serverId: string;
  uid: string;
  data: ServerData;
}) {
  const qc = useQueryClient();
  const rewards = useServerLevels(serverId).data?.rewards ?? [];
  const canManage = serverHasPermission(data, uid, "manage_roles");
  const [level, setLevel] = useState("5");
  const [roleId, setRoleId] = useState("");
  const [busy, setBusy] = useState(false);

  const linked = new Set(rewards.map((r) => r.role_id));
  const free = data.roles.filter((r) => r.permissions.length === 0 && !linked.has(r.id));
  const chosen = free.find((r) => r.id === roleId) ?? free[0];

  async function change(id: string, to: number | null) {
    setBusy(true);
    try {
      const given = await setLevelRole(serverId, id, to);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["server-levels", serverId] }),
        qc.invalidateQueries({ queryKey: ["server", serverId] }),
      ]);
      if (to === null) toast.success("Reward removed. Members who have the role keep it.");
      else if (given > 0)
        toast.success(
          `Reward added, and ${given} ${given === 1 ? "member" : "members"} got it now`,
        );
      else toast.success("Reward added");
      setRoleId("");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  function add() {
    const n = Number(level);
    if (!Number.isInteger(n) || n < 1 || n > MAX_LEVEL) {
      toast.error(`Pick a level from 1 to ${MAX_LEVEL}`);
      return;
    }
    if (chosen) void change(chosen.id, n);
  }

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div>
        <h3 className="font-bold">Roles to unlock</h3>
        <p className="text-sm text-muted-foreground">
          Members get the role when they reach its level. Only roles with no permissions can be
          used, so a level never makes anyone a moderator.
        </p>
      </div>
      {rewards.map((reward) => {
        const role = data.roles.find((r) => r.id === reward.role_id);
        if (!role) return null;
        return (
          <div
            key={role.id}
            className="flex items-center gap-3 rounded-xl border border-border bg-sunk px-3 py-2 text-sm"
          >
            <span className="w-16 flex-none font-bold tabular-nums">Level {reward.level}</span>
            <span
              className="h-3 w-3 flex-none rounded-full"
              style={{ backgroundColor: role.color }}
            />
            <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: role.color }}>
              {role.name}
            </span>
            {canManage && (
              <button
                onClick={() => change(role.id, null)}
                disabled={busy}
                aria-label={`Remove the ${role.name} reward`}
                className="p-1.5 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      })}
      {!canManage ? (
        <p className="text-xs text-muted-foreground">
          Only people with Manage Roles can change rewards.
        </p>
      ) : rewards.length >= MAX_LEVEL_ROLES ? (
        <p className="text-xs text-muted-foreground">
          That's the most rewards a server can have ({MAX_LEVEL_ROLES}).
        </p>
      ) : chosen ? (
        <div className="flex items-end gap-2">
          <div className="w-20 flex-none space-y-1.5">
            <Label htmlFor="reward-level">Level</Label>
            <Input
              id="reward-level"
              type="number"
              min={1}
              max={MAX_LEVEL}
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="h-10"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="reward-role">Role</Label>
            <select
              id="reward-role"
              className={SELECT}
              value={chosen.id}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {free.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <Button className="h-10" onClick={add} disabled={busy}>
            <Plus /> Add
          </Button>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {rewards.length > 0 ? "To add another reward, make" : "First make"} a role with no
          permissions in the Roles tab, then come back here to give it a level.
        </p>
      )}
    </section>
  );
}
