import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar } from "./cosmetics";
import { errMsg, type HUser } from "@/lib/horizon/data";
import {
  EMPTY_SERVER_ROLES,
  ROLE_COLORS,
  rolesOf,
  useSaveServerRoles,
  useServerRoles,
  type ServerRolesData,
} from "@/lib/horizon/server-roles";

const MAX_ROLES = 12;

/** Owner-only editor for a server's custom roles and who wears them. */
export function ServerRolesDialog({
  open,
  onOpenChange,
  serverId,
  ownerId,
  members,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  serverId: string;
  ownerId: string;
  members: HUser[];
}) {
  const roles = useServerRoles(ownerId, serverId, open);
  const save = useSaveServerRoles(ownerId, serverId);
  const [name, setName] = useState("");
  const [color, setColor] = useState(ROLE_COLORS[0]!);
  const [busy, setBusy] = useState(false);
  const data = roles.data ?? EMPTY_SERVER_ROLES;

  async function persist(next: ServerRolesData) {
    setBusy(true);
    try {
      await save(next);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  function addRole() {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    if (data.roles.length >= MAX_ROLES) {
      toast.error(`A server can have up to ${MAX_ROLES} custom roles`);
      return;
    }
    void persist({
      ...data,
      roles: [...data.roles, { id: crypto.randomUUID(), name: clean, color }],
    });
    setName("");
  }

  function removeRole(roleId: string) {
    const members = Object.fromEntries(
      Object.entries(data.members).map(([memberId, ids]) => [
        memberId,
        ids.filter((id) => id !== roleId),
      ]),
    );
    void persist({ roles: data.roles.filter((r) => r.id !== roleId), members });
  }

  function toggleRole(memberId: string, roleId: string) {
    const current = data.members[memberId] ?? [];
    const next = current.includes(roleId)
      ? current.filter((id) => id !== roleId)
      : [...current, roleId];
    void persist({ ...data, members: { ...data.members, [memberId]: next } });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>Server roles</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Give your members a title and colour. Click a role under a member to add or remove it.
        </p>

        <div className="space-y-3 rounded-2xl bg-sunk p-4">
          <Label>New role</Label>
          <div className="flex gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="Moderator"
              onKeyDown={(e) => e.key === "Enter" && addRole()}
            />
            <Button onClick={addRole} disabled={busy || !name.trim()}>
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                aria-label={`Use colour ${c}`}
                className={cn(
                  "h-7 w-7 rounded-lg border-2 transition",
                  color === c ? "border-foreground" : "border-transparent",
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold tracking-wider text-muted-foreground">ROLES</div>
          {roles.isLoading && <p className="text-sm text-muted-foreground">Loading roles…</p>}
          {!roles.isLoading && !data.roles.length && (
            <p className="text-sm text-muted-foreground">No custom roles yet.</p>
          )}
          {data.roles.map((role) => {
            const wearers = Object.values(data.members).filter((ids) =>
              ids.includes(role.id),
            ).length;
            return (
              <div key={role.id} className="flex items-center gap-2 rounded-xl bg-sunk px-3 py-2">
                <span
                  className="h-3 w-3 flex-none rounded-full"
                  style={{ background: role.color }}
                />
                <span
                  className="min-w-0 flex-1 truncate text-sm font-semibold"
                  style={{ color: role.color }}
                >
                  {role.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {wearers} member{wearers === 1 ? "" : "s"}
                </span>
                <button
                  onClick={() => removeRole(role.id)}
                  disabled={busy}
                  className="text-muted-foreground transition hover:text-destructive"
                  title="Delete role"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold tracking-wider text-muted-foreground">MEMBERS</div>
          {members.map((m) => {
            const worn = rolesOf(data, m.id);
            return (
              <div key={m.id} className="rounded-xl px-2 py-2 hover:bg-accent/40">
                <div className="flex items-center gap-2.5">
                  <Avatar user={m} size={30} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {m.display_name}
                  </span>
                </div>
                {data.roles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 pl-[42px]">
                    {data.roles.map((role) => {
                      const active = worn.some((r) => r.id === role.id);
                      return (
                        <button
                          key={role.id}
                          onClick={() => toggleRole(m.id, role.id)}
                          disabled={busy}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px] font-bold transition disabled:opacity-50",
                            active
                              ? "text-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                          style={{
                            borderColor: active ? role.color : "hsl(var(--border))",
                            background: active ? `${role.color}26` : "transparent",
                            color: active ? role.color : undefined,
                          }}
                        >
                          {role.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
