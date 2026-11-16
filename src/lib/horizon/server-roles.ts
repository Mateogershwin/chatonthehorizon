import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ServerRole {
  id: string;
  name: string;
  color: string;
}

export interface ServerRolesData {
  roles: ServerRole[];
  /** user id -> role ids they wear, in priority order. */
  members: Record<string, string[]>;
}

export const EMPTY_SERVER_ROLES: ServerRolesData = { roles: [], members: {} };

export const ROLE_COLORS = [
  "#f87171",
  "#fb923c",
  "#facc15",
  "#4ade80",
  "#22d3ee",
  "#60a5fa",
  "#a78bfa",
  "#f472b6",
  "#e5e7eb",
];

/**
 * Server roles are a per-server document. The workspace has no roles table yet, so it is
 * stored in the private media bucket: every signed-in member can read it, and only the
 * server owner's folder is writable, so only the owner can change roles.
 */
export const roleDocPath = (ownerId: string, serverId: string) =>
  `${ownerId}/server-roles-${serverId}.json`;

function parse(raw: string): ServerRolesData {
  try {
    const parsed = JSON.parse(raw) as Partial<ServerRolesData>;
    return {
      roles: Array.isArray(parsed.roles) ? parsed.roles.filter((r) => r && r.id && r.name) : [],
      members: parsed.members && typeof parsed.members === "object" ? parsed.members : {},
    };
  } catch {
    return EMPTY_SERVER_ROLES;
  }
}

export function useServerRoles(ownerId: string | null | undefined, serverId: string, active = true) {
  return useQuery({
    queryKey: ["server-roles", serverId, ownerId],
    enabled: !!ownerId && active,
    retry: false,
    queryFn: async (): Promise<ServerRolesData> => {
      const { data, error } = await supabase.storage
        .from("media")
        .download(roleDocPath(ownerId!, serverId));
      if (error || !data) return EMPTY_SERVER_ROLES;
      return parse(await data.text());
    },
  });
}

export async function saveServerRoles(ownerId: string, serverId: string, next: ServerRolesData) {
  const blob = new Blob([JSON.stringify(next)], { type: "application/json" });
  const { error } = await supabase.storage
    .from("media")
    .upload(roleDocPath(ownerId, serverId), blob, {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw error;
}

/** Roles a member wears, highest priority first. */
export function rolesOf(data: ServerRolesData | null | undefined, userId: string): ServerRole[] {
  if (!data) return [];
  return (data.members[userId] ?? [])
    .map((id) => data.roles.find((r) => r.id === id))
    .filter((r): r is ServerRole => !!r);
}

export function useSaveServerRoles(ownerId: string, serverId: string) {
  const qc = useQueryClient();
  return async (next: ServerRolesData) => {
    await saveServerRoles(ownerId, serverId, next);
    await qc.invalidateQueries({ queryKey: ["server-roles", serverId, ownerId] });
  };
}
