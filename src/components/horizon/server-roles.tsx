import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errMsg, type HUser } from "@/lib/horizon/data";

type RoleRow = { id: string; name: string; user_id: string | null };
const dynamicRpc = supabase.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export function ServerRolesManager({ serverId, members }: { serverId: string; members: HUser[] }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const rolesQuery = useQuery({
    queryKey: ["server-roles", serverId],
    queryFn: async () => {
      const { data, error } = await dynamicRpc("list_server_roles", { _server: serverId });
      if (error) throw error;
      return (data ?? []) as RoleRow[];
    },
  });

  async function runRoleAction(action: string, args: Record<string, unknown>, success: string) {
    const { error } = await dynamicRpc(action, args);
    if (error) { toast.error(errMsg(error)); return false; }
    toast.success(success);
    await qc.invalidateQueries({ queryKey: ["server-roles", serverId] });
    return true;
  }

  async function createRole() {
    const roleName = name.trim();
    if (!roleName) return;
    if (await runRoleAction("create_server_role", { _server: serverId, _name: roleName }, "Role created")) setName("");
  }

  const roles = [...new Map((rolesQuery.data ?? []).map((r) => [r.id, { id: r.id, name: r.name }])).values()];
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-sunk/40 p-4">
      <div className="flex items-center gap-2 font-bold"><ShieldCheck className="h-4 w-4 text-sun" /> Server roles</div>
      <p className="text-xs text-muted-foreground">Create roles and assign them to members. Roles are labels and do not currently change channel permissions.</p>
      <div className="flex gap-2"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="Role name" onKeyDown={(e) => e.key === "Enter" && createRole()} /><Button onClick={createRole} disabled={!name.trim()}>Create</Button></div>
      {rolesQuery.isLoading && <p className="text-sm text-muted-foreground">Loading roles…</p>}
      {rolesQuery.isError && <p role="alert" className="text-sm text-destructive">Couldn’t load roles: {errMsg(rolesQuery.error)}</p>}
      <div className="space-y-3">
        {roles.map((role) => {
          const assigned = (rolesQuery.data ?? []).filter((row) => row.id === role.id && row.user_id).map((row) => row.user_id!);
          return <div key={role.id} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2"><span className="flex-1 text-sm font-semibold">{role.name}</span><Button variant="ghost" size="icon" aria-label={`Delete ${role.name} role`} onClick={() => runRoleAction("delete_server_role", { _server: serverId, _role: role.id }, "Role deleted")}><Trash2 className="h-4 w-4" /></Button></div>
            <div className="flex gap-2"><select aria-label={`Choose a member for ${role.name}`} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm" value={picked[role.id] ?? ""} onChange={(e) => setPicked((current) => ({ ...current, [role.id]: e.target.value }))}><option value="">Choose member to assign…</option>{members.filter((m) => !assigned.includes(m.id)).map((member) => <option key={member.id} value={member.id}>{member.display_name} (@{member.username})</option>)}</select><Button size="sm" disabled={!picked[role.id]} onClick={async () => { const userId = picked[role.id]; if (await runRoleAction("set_server_role_member", { _server: serverId, _role: role.id, _member: userId, _grant: true }, "Role assigned")) setPicked((current) => ({ ...current, [role.id]: "" })); }}><UserPlus className="mr-1 h-4 w-4" />Assign</Button></div>
            <div className="flex flex-wrap gap-1.5">{assigned.map((id) => { const member = members.find((m) => m.id === id); return <button key={id} onClick={() => runRoleAction("set_server_role_member", { _server: serverId, _role: role.id, _member: id, _grant: false }, "Role removed")} title={`Remove ${role.name} from ${member?.display_name ?? "member"}`} className="rounded-full bg-accent px-2.5 py-1 text-xs hover:text-destructive">{member?.display_name ?? "Member"} ×</button>; })}</div>
          </div>;
        })}
      </div>
    </section>
  );
}
