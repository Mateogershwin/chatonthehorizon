import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Clock, Plus, Save, Shield, Trash2, UserMinus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, StyledName } from "./cosmetics";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  errMsg,
  SERVER_PERMISSIONS,
  serverHasPermission,
  type ServerData,
  type ServerPermission,
} from "@/lib/horizon/data";
import { useHorizon } from "./app-context";
import { ModActionDialog, type ModTarget } from "./moderation";
import { isModerationSetupMissing } from "@/lib/horizon/moderation";

interface Draft {
  id: string | null;
  name: string;
  color: string;
  permissions: ServerPermission[];
  position: number;
}

export function ServerRolesManager({ serverId, data }: { serverId: string; data: ServerData }) {
  const { uid, roles } = useHorizon();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const canManage = serverHasPermission(data, uid, "manage_roles");
  const canKick = serverHasPermission(data, uid, "kick_members");
  const canTimeout = serverHasPermission(data, uid, "timeout_members") || roles.isMod;
  const canBan = serverHasPermission(data, uid, "ban_members") || roles.isMod;
  const [modTarget, setModTarget] = useState<ModTarget | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["server", serverId] });

  function edit(role?: ServerData["roles"][number]) {
    setDraft(role ? {
      id: role.id,
      name: role.name,
      color: role.color,
      permissions: role.permissions,
      position: role.position,
    } : { id: null, name: "New role", color: "#8b5cf6", permissions: [], position: data.roles.length });
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    const { error } = await supabase.rpc("save_server_role", {
      _server: serverId,
      // The SQL function deliberately accepts null here to create a new role.
      _role: draft.id as string,
      _name: draft.name,
      _color: draft.color,
      _permissions: draft.permissions,
      _position: draft.position,
    });
    setBusy(false);
    if (error && isModerationSetupMissing(error)) {
      toast.error("Timeout Members and Ban Members need the moderation database update first.");
      return;
    }
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(draft.id ? "Role updated" : "Role created");
    setDraft(null);
    refresh();
  }

  async function remove(roleId: string) {
    if (!confirm("Delete this role? It will be removed from every member.")) return;
    const { error } = await supabase.rpc("delete_server_role", { _server: serverId, _role: roleId });
    if (error) { toast.error(errMsg(error)); return; }
    if (draft?.id === roleId) setDraft(null);
    toast.success("Role deleted");
    refresh();
  }

  async function assign(roleId: string, userId: string, value: boolean) {
    const { error } = await supabase.rpc("assign_server_role", { _server: serverId, _role: roleId, _user: userId, _assign: value });
    if (error) { toast.error(errMsg(error)); return; }
    refresh();
  }

  async function kick(userId: string, name: string) {
    if (!confirm(`Kick ${name} from this server?`)) return;
    const { error } = await supabase.rpc("kick_server_member", { _server: serverId, _user: userId });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`${name} was removed from the server`);
    refresh();
    qc.invalidateQueries({ queryKey: ["servers"] });
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-bold"><Shield className="h-4 w-4 text-primary" /> Server roles</h3>
            <p className="mt-1 text-xs text-muted-foreground">Create roles, choose their colors, and delegate exactly the permissions each member needs.</p>
          </div>
          {canManage && <Button size="sm" onClick={() => edit()}><Plus /> New role</Button>}
        </div>
        <div className="mt-3 space-y-2">
          {data.roles.map((role) => (
            <div key={role.id} className="flex items-center gap-3 rounded-xl border border-border bg-sunk px-3 py-2">
              <span className="h-3 w-3 flex-none rounded-full" style={{ backgroundColor: role.color, boxShadow: `0 0 10px ${role.color}66` }} />
              <button className="min-w-0 flex-1 text-left" onClick={() => canManage && edit(role)}>
                <span className="block truncate text-sm font-semibold" style={{ color: role.color }}>{role.name}</span>
                <span className="text-[11px] text-muted-foreground">{role.permissions.includes("administrator") ? "All permissions" : `${role.permissions.length} permissions`}</span>
              </button>
              {canManage && (
                <>
                  <Button size="sm" variant="ghost" onClick={() => edit(role)}>Edit</Button>
                  <button onClick={() => remove(role.id)} className="p-1.5 text-muted-foreground hover:text-destructive" title="Delete role"><Trash2 className="h-4 w-4" /></button>
                </>
              )}
            </div>
          ))}
          {!data.roles.length && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No custom roles yet. Create a Moderator, Artist, or VIP role to get started.</p>}
        </div>
      </section>

      {draft && canManage && (
        <section className="rounded-2xl border border-primary/30 bg-sunk p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">{draft.id ? "Edit role" : "Create role"}</h3>
            <button onClick={() => setDraft(null)} aria-label="Close role editor"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_100px_90px]">
            <div><Label>Role name</Label><Input className="mt-1.5" value={draft.name} maxLength={32} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div><Label>Color</Label><input aria-label="Role color" type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} className="mt-1.5 h-9 w-full cursor-pointer rounded-md border border-input bg-transparent p-1" /></div>
            <div><Label>Position</Label><Input className="mt-1.5" type="number" min={0} max={999} value={draft.position} onChange={(e) => setDraft({ ...draft, position: Number(e.target.value) })} /></div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {SERVER_PERMISSIONS.map((p) => {
              const checked = draft.permissions.includes(p.id) || (p.id !== "administrator" && draft.permissions.includes("administrator"));
              return (
                <label key={p.id} className={cn("flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3", checked && "border-primary/50 bg-accent/40")}>
                  <Checkbox
                    checked={checked}
                    disabled={p.id !== "administrator" && draft.permissions.includes("administrator")}
                    onCheckedChange={(value) => setDraft({
                      ...draft,
                      permissions: value ? [...draft.permissions, p.id] : draft.permissions.filter((x) => x !== p.id),
                    })}
                  />
                  <span><span className="block text-sm font-semibold">{p.label}</span><span className="text-xs text-muted-foreground">{p.description}</span></span>
                </label>
              );
            })}
          </div>
          <Button className="mt-4" onClick={save} disabled={busy || !draft.name.trim()}><Save /> {busy ? "Saving…" : "Save role"}</Button>
        </section>
      )}

      <section>
        <h3 className="font-bold">Members & role assignments</h3>
        <p className="mt-1 text-xs text-muted-foreground">Toggle roles for each member. Higher-position roles determine their displayed role.</p>
        <div className="mt-3 space-y-2">
          {data.members.map((member) => (
            <div key={member.id} className="rounded-2xl border border-border bg-sunk p-3">
              <div className="flex items-center gap-2.5">
                <Avatar user={member} size={32} />
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold"><StyledName style={member.name_style}>{member.display_name}</StyledName></div><div className="text-xs text-muted-foreground">@{member.username}</div></div>
                {data.server.owner_id === member.id && <span title="Server owner">👑</span>}
                {member.id !== uid && data.server.owner_id !== member.id && (
                  <div className="flex flex-wrap justify-end gap-0.5">
                    {canTimeout && (
                      <Button size="sm" variant="ghost" onClick={() => setModTarget({ kind: "timeout", userId: member.id, name: member.display_name })}><Clock /> Timeout</Button>
                    )}
                    {canKick && (
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => kick(member.id, member.display_name)}><UserMinus /> Kick</Button>
                    )}
                    {canBan && (
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setModTarget({ kind: "ban", userId: member.id, name: member.display_name })}><Ban /> Ban</Button>
                    )}
                  </div>
                )}
              </div>
              {canManage && !!data.roles.length && data.server.owner_id !== member.id && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
                  {data.roles.map((role) => {
                    const assigned = data.assignments.some((a) => a.role_id === role.id && a.user_id === member.id);
                    return (
                      <button
                        key={role.id}
                        onClick={() => assign(role.id, member.id, !assigned)}
                        className={cn("rounded-lg border px-2 py-1 text-[11px] font-semibold transition", assigned ? "border-current bg-accent" : "border-border text-muted-foreground opacity-60 hover:opacity-100")}
                        style={assigned ? { color: role.color } : undefined}
                      >
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      <ModActionDialog serverId={serverId} target={modTarget} onClose={() => setModTarget(null)} />
    </div>
  );
}
