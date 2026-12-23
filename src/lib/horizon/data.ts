import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Largest chat file a member may attach. Keep in sync with the media bucket limit. */
export const MAX_FILE_BYTES = 400 * 1024 * 1024;
export const MAX_FILE_LABEL = "400 MB";

export type Presence = "online" | "idle" | "dnd" | "invisible" | "offline";

export interface TagServer {
  id: string;
  name: string;
  tag: string | null;
  icon_emoji: string | null;
  icon_url: string | null;
  is_official: boolean;
}

export interface HUser {
  id: string;
  username: string;
  display_name: string;
  status: string;
  bio: string;
  avatar_url: string | null;
  banner_url: string | null;
  decoration: string | null;
  effect: string | null;
  nameplate: string | null;
  frame: string | null;
  presence: "online" | "idle" | "dnd" | "invisible";
  server_tag_id: string | null;
  card_material?: string | null;
  name_style?: string | null;
  hidden_badges?: string[] | null;
  created_at: string;
  user_badges: { badge: string; expires_at: string | null; granted_at?: string | null; plus_tier?: string | null }[];
  tag_server: TagServer | null;
}

export const PROFILE_SELECT =
  "id, username, display_name, status, bio, avatar_url, banner_url, decoration, effect, nameplate, frame, presence, server_tag_id, card_material, name_style, hidden_badges, created_at, user_badges(badge, expires_at, granted_at, plus_tier), tag_server:servers!profiles_server_tag_fk(id, name, tag, icon_emoji, icon_url, is_official)";

export const BADGE_ORDER = ["owner", "coowner", "admin", "dev", "staff", "verified_gold", "verified_blue", "bug", "og", "frostfall", "rank_master", "rank_legend", "rank_champion", "rank_captain", "rank_knight", "rank_scout", "rank_recruit", "xmas_star", "xmas_gift", "xmas_tree", "xmas_candy", "xmas_snowflake", "plus_admin", "plus", "devmode"];

export function activeBadges(u: Pick<HUser, "user_badges">): string[] {
  const now = Date.now();
  const badges = (u.user_badges ?? [])
    .filter((b) => !b.expires_at || new Date(b.expires_at).getTime() > now)
    .map((b) => b.badge);
  // Gold is a verified PLUS status, not a standalone verification tier.
  return badges
    .filter((badge) => badge !== "verified_gold" || badges.includes("plus"))
    .filter((badge) => badge !== "plus_admin" || (badges.includes("plus") && badges.includes("admin")))
    .sort((a, b) => BADGE_ORDER.indexOf(a) - BADGE_ORDER.indexOf(b));
}

export const hasPlus = (u: Pick<HUser, "user_badges">) => activeBadges(u).includes("plus");

export function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: string }).message);
  return "Something went wrong";
}

// ---------- Current user ----------
export function useMyProfile(uid: string) {
  return useQuery({
    queryKey: ["profile", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_SELECT).eq("id", uid).single();
      if (error) throw error;
      return data as unknown as HUser;
    },
  });
}

export interface Access {
  /** Owner powers: the real owner, co-owners and dev mode users. */
  isOwner: boolean;
  isTrueOwner: boolean;
  isAdmin: boolean;
  /** Staff badge holders and admins can monitor servers. */
  isMod: boolean;
  devMode: boolean;
  coOwner: boolean;
}

export function useRoles(uid: string) {
  return useQuery({
    queryKey: ["roles", uid],
    queryFn: async (): Promise<Access> => {
      const { data, error } = await supabase.rpc("my_access");
      if (error) throw error;
      const a = (data ?? {}) as { owner?: boolean; trueOwner?: boolean; admin?: boolean; mod?: boolean; devmode?: boolean; coowner?: boolean };
      return {
        isOwner: !!a.owner,
        isTrueOwner: !!a.trueOwner,
        isAdmin: !!a.admin,
        isMod: !!a.mod,
        devMode: !!a.devmode,
        coOwner: !!a.coowner,
      };
    },
  });
}

export function useWallet(uid: string) {
  return useQuery({
    queryKey: ["wallet", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("wallets").select("glomes, daily_claimed_on").eq("user_id", uid).maybeSingle();
      if (error) throw error;
      return data ?? { glomes: 0, daily_claimed_on: null };
    },
  });
}

export function useOwnedItems(uid: string) {
  return useQuery({
    queryKey: ["items", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_items").select("item_id").eq("user_id", uid);
      if (error) throw error;
      return (data ?? []).map((r) => r.item_id);
    },
  });
}

export function useClaims(uid: string) {
  return useQuery({
    queryKey: ["claims", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("reward_claims").select("reward_id").eq("user_id", uid);
      if (error) throw error;
      return (data ?? []).map((r) => r.reward_id);
    },
  });
}

export function useUser(id: string | null) {
  return useQuery({
    queryKey: ["user", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_SELECT).eq("id", id!).single();
      if (error) throw error;
      return data as unknown as HUser;
    },
  });
}

// ---------- Friends ----------
export interface FriendRow {
  id: string;
  status: "pending" | "accepted";
  requester_id: string;
  addressee_id: string;
  created_at: string;
  other: HUser;
  incoming: boolean;
}

export function useFriends(uid: string) {
  return useQuery({
    queryKey: ["friends", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("friend_requests")
        .select(
          `id, status, requester_id, addressee_id, created_at, requester:profiles!friend_requests_requester_id_fkey(${PROFILE_SELECT}), addressee:profiles!friend_requests_addressee_id_fkey(${PROFILE_SELECT})`,
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => {
        const row = r as unknown as {
          id: string;
          status: "pending" | "accepted";
          requester_id: string;
          addressee_id: string;
          created_at: string;
          requester: HUser;
          addressee: HUser;
        };
        const incoming = row.addressee_id === uid;
        return { ...row, incoming, other: incoming ? row.requester : row.addressee } as FriendRow;
      });
    },
  });
}

// ---------- Servers ----------
export interface ServerRow extends TagServer {
  owner_id: string | null;
  banner_url?: string | null;
  description?: string;
  discoverable?: boolean;
  boost_count?: number;
}

export const BOOST_PRICE = 500;
export const BOOST_DAYS = 30;
/** Boosts needed for levels 1, 2 and 3. */
export const BOOST_LEVELS = [2, 7, 14] as const;
export function boostLevel(count: number) {
  return BOOST_LEVELS.filter((n) => count >= n).length;
}
const activeBoosts = (rows: { expires_at: string }[] | null | undefined) =>
  (rows ?? []).filter((b) => new Date(b.expires_at).getTime() > Date.now());

export function useMyServers(uid: string) {
  return useQuery({
    queryKey: ["servers", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("server_members")
        .select("joined_at, server:servers!server_members_server_id_fkey(id, name, tag, icon_emoji, icon_url, is_official, owner_id, server_boosts(expires_at))")
        .eq("user_id", uid)
        .order("joined_at");
      if (error) throw error;
      const list = (data ?? [])
        .map((r) => (r as unknown as { server: (ServerRow & { server_boosts: { expires_at: string }[] }) | null }).server)
        .filter((s): s is ServerRow & { server_boosts: { expires_at: string }[] } => !!s)
        .map(({ server_boosts, ...s }) => ({ ...s, boost_count: activeBoosts(server_boosts).length }) as ServerRow);
      return list.sort((a, b) => Number(b.is_official) - Number(a.is_official));
    },
  });
}

export type ChannelKind = "text" | "voice" | "forum";

export interface ChannelRow {
  id: string;
  name: string;
  position: number;
  server_id: string;
  kind: ChannelKind;
}

/** Load a server's channels. Falls back to all-text if the database has no `kind` column yet. */
async function loadChannels(serverId: string) {
  const withKind = await supabase.from("channels").select("id, name, position, server_id, kind").eq("server_id", serverId).order("position").order("created_at");
  if (!withKind.error) return withKind;
  const plain = await supabase.from("channels").select("id, name, position, server_id").eq("server_id", serverId).order("position").order("created_at");
  return { ...plain, data: (plain.data ?? []).map((c) => ({ ...c, kind: "text" as const })) };
}

export type ServerPermission = "administrator" | "manage_server" | "manage_channels" | "manage_roles" | "manage_messages" | "kick_members" | "manage_bots" | "timeout_members" | "ban_members" | "manage_events";
export const SERVER_PERMISSIONS: { id: ServerPermission; label: string; description: string }[] = [
  { id: "administrator", label: "Administrator", description: "Every server permission. Only administrators can grant this." },
  { id: "manage_server", label: "Manage Server", description: "Edit the server name, icon, tag, and Discover listing." },
  { id: "manage_channels", label: "Manage Channels", description: "Create, edit, and delete channels." },
  { id: "manage_roles", label: "Manage Roles", description: "Create roles and assign roles with permissions they hold." },
  { id: "manage_messages", label: "Manage Messages", description: "Remove messages from server channels." },
  { id: "kick_members", label: "Kick Members", description: "Remove members, except the server owner." },
  { id: "manage_bots", label: "Manage Bots", description: "Enable or disable bots in this server." },
  { id: "timeout_members", label: "Timeout Members", description: "Stop someone sending messages for a while." },
  { id: "ban_members", label: "Ban Members", description: "Remove someone and stop them rejoining." },
  { id: "manage_events", label: "Manage Events", description: "Schedule server events and remove any event." },
];

export interface ServerRole {
  id: string;
  server_id: string;
  name: string;
  color: string;
  position: number;
  permissions: ServerPermission[];
}

export interface RoleAssignment {
  role_id: string;
  user_id: string;
}

export interface ServerData {
  server: ServerRow;
  channels: ChannelRow[];
  members: HUser[];
  invite: string | null;
  /** Custom invite link name (Boost Level 3), once docs/database/custom_invite_links.sql is run. */
  vanity?: string | null | undefined;
  boosts: BoostRow[];
  boosters: Set<string>;
  bots: string[];
  roles: ServerRole[];
  assignments: RoleAssignment[];
}

export function serverHasPermission(data: Pick<ServerData, "server" | "roles" | "assignments">, uid: string, permission: ServerPermission): boolean {
  if (data.server.owner_id === uid) return true;
  return data.assignments.some((a) => {
    if (a.user_id !== uid) return false;
    const role = data.roles.find((r) => r.id === a.role_id);
    return !!role && (role.permissions.includes("administrator") || role.permissions.includes(permission));
  });
}

export function highestRoleFor(data: Pick<ServerData, "roles" | "assignments">, uid: string): ServerRole | null {
  const ids = new Set(data.assignments.filter((a) => a.user_id === uid).map((a) => a.role_id));
  return data.roles.filter((r) => ids.has(r.id)).sort((a, b) => b.position - a.position)[0] ?? null;
}

export interface BoostRow {
  user_id: string;
  expires_at: string;
}

export function useServer(serverId: string) {
  return useQuery({
    queryKey: ["server", serverId],
    queryFn: async (): Promise<ServerData> => {
      const [s, c, m, inv, b, bots, roleRows] = await Promise.all([
        supabase
          .from("servers")
          .select("id, name, tag, icon_emoji, icon_url, is_official, owner_id, banner_url, description, discoverable")
          .eq("id", serverId)
          .single(),
        loadChannels(serverId),
        supabase.from("server_members").select(`user_id, profile:profiles!server_members_user_id_fkey(${PROFILE_SELECT})`).eq("server_id", serverId),
        supabase.from("server_invites").select("*").eq("server_id", serverId).maybeSingle(),
        supabase.from("server_boosts").select("user_id, expires_at").eq("server_id", serverId).gt("expires_at", new Date().toISOString()),
        supabase.from("server_bots").select("bot_id").eq("server_id", serverId),
        supabase.from("server_roles").select("id, server_id, name, color, position, permissions, server_member_roles(user_id)").eq("server_id", serverId).order("position", { ascending: false }),
      ]);
      if (s.error) throw s.error;
      if (c.error) throw c.error;
      if (m.error) throw m.error;
      if (roleRows.error) throw roleRows.error;
      const boosts = (b.data ?? []) as BoostRow[];
      const rawRoles = (roleRows.data ?? []) as unknown as (Omit<ServerRole, "permissions"> & { permissions: string[]; server_member_roles: { user_id: string }[] })[];
      const roles: ServerRole[] = rawRoles.map(({ server_member_roles: _assignments, ...r }) => ({ ...r, permissions: r.permissions as ServerPermission[] }));
      return {
        server: { ...(s.data as ServerRow), boost_count: boosts.length },
        channels: (c.data ?? []) as ChannelRow[],
        members: (m.data ?? []).map((r) => (r as unknown as { profile: HUser }).profile).filter(Boolean),
        invite: inv.data?.code ?? null,
        // undefined = the custom invite SQL hasn't been run yet.
        vanity: inv.data && "vanity" in inv.data ? ((inv.data as { vanity: string | null }).vanity ?? null) : undefined,
        boosts,
        boosters: new Set(boosts.map((x) => x.user_id)),
        bots: (bots.data ?? []).map((x) => x.bot_id as string),
        roles,
        assignments: rawRoles.flatMap((r) => r.server_member_roles.map((a) => ({ role_id: r.id, user_id: a.user_id }))),
      };
    },
  });
}

// ---------- Conversations ----------
export interface ConversationRow {
  id: string;
  is_group: boolean;
  name: string | null;
  owner_id: string | null;
  last_message_at: string;
  members: HUser[];
}

export function useConversations(uid: string) {
  return useQuery({
    queryKey: ["conversations", uid],
    queryFn: async () => {
      const { data: mine, error: e1 } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", uid);
      if (e1) throw e1;
      const ids = (mine ?? []).map((r) => r.conversation_id);
      if (!ids.length) return [] as ConversationRow[];
      const { data, error } = await supabase
        .from("conversations")
        .select(`id, is_group, name, owner_id, last_message_at, conversation_members(user_id, profile:profiles!conversation_members_user_id_fkey(${PROFILE_SELECT}))`)
        .in("id", ids)
        .order("last_message_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((c) => {
        const row = c as unknown as Omit<ConversationRow, "members"> & {
          conversation_members: { user_id: string; profile: HUser }[];
        };
        return {
          id: row.id,
          is_group: row.is_group,
          name: row.name,
          owner_id: row.owner_id,
          last_message_at: row.last_message_at,
          members: row.conversation_members.map((m) => m.profile).filter(Boolean),
        } as ConversationRow;
      });
    },
  });
}

export function conversationTitle(c: ConversationRow, uid: string) {
  if (c.name) return c.name;
  const others = c.members.filter((m) => m.id !== uid);
  if (!others.length) return "Just you";
  return others.map((m) => m.display_name).join(", ");
}

// ---------- Messages ----------
export interface MessageRow {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  bot_id: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  /** When the author last edited the message. Missing until docs/database/message_edits.sql is run. */
  edited_at?: string | null;
  /** The message this one replies to. Missing until docs/database/message_replies.sql is run. */
  reply_to_id?: string | null;
  /** When the message was pinned. Missing until docs/database/pinned_messages.sql is run. */
  pinned_at?: string | null;
  pinned_by?: string | null;
  author: HUser;
}

/** Where messages are read and sent: a text channel, a DM/group, or one post inside a forum channel. */
export type ChatTarget =
  | { kind: "channel" | "conversation"; id: string }
  | { kind: "post"; id: string; channelId: string };

/**
 * The newest 150 messages of a chat. With `since` (set when jumping to an older search result),
 * every message from that time on is loaded instead, up to 1,000.
 */
export function useMessages(target: ChatTarget, since: string | null = null) {
  const qc = useQueryClient();
  const col = target.kind === "channel" ? "channel_id" : target.kind === "post" ? "post_id" : "conversation_id";
  const key = since ? ["messages", target.kind, target.id, since] : ["messages", target.kind, target.id];

  useEffect(() => {
    const channel = supabase
      .channel(`msgs-${target.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `${col}=eq.${target.id}` }, () => {
        qc.invalidateQueries({ queryKey: key });
        qc.invalidateQueries({ queryKey: ["pinned-messages", target.kind, target.id] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, target.kind, since]);

  return useQuery({
    queryKey: key,
    queryFn: async () => {
      let q = supabase
        .from("messages")
        .select(`*, author:profiles!messages_author_id_fkey(${PROFILE_SELECT})`)
        .eq(col, target.id);
      if (since) q = q.gte("created_at", since);
      const { data, error } = await q
        .order("created_at", { ascending: false })
        .limit(since ? 1000 : 150);
      if (error) throw error;
      return ((data ?? []) as unknown as MessageRow[]).reverse();
    },
  });
}

/**
 * Loads messages that replies point to but that aren't in the loaded list (older than the newest 150),
 * so their quote can still be shown. Ids that come back missing were deleted or can't be seen.
 */
export function useQuotedMessages(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["quoted-messages", sorted],
    enabled: sorted.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select(`*, author:profiles!messages_author_id_fkey(${PROFILE_SELECT})`)
        .in("id", sorted);
      if (error) throw error;
      return (data ?? []) as unknown as MessageRow[];
    },
  });
}

/** True when the database doesn't have the reply column yet (docs/database/message_replies.sql not run). */
export function isMissingReplyColumn(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (error.code === "PGRST204" || error.code === "42703") && /reply_to_id/.test(error.message ?? "");
}

/** Changes the text of one of your own messages and marks it as edited. */
export async function editMessage(id: string, content: string) {
  const { error } = await supabase.rpc("edit_message" as never, { _message: id, _content: content } as never);
  if (!error) return;
  // The function doesn't exist until the database update has been run.
  if (error.code === "PGRST202" || error.code === "42883") throw new Error("Editing messages is almost ready. It needs a quick database update first.");
  throw error;
}

/** Most pins one channel or chat can hold (the database enforces the same limit). */
export const MAX_PINS = 50;

/** True when the pin columns or function aren't in the database yet (docs/database/pinned_messages.sql not run). */
export function isMissingPins(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  if (error.code === "PGRST202" || error.code === "42883") return true;
  return (error.code === "PGRST204" || error.code === "42703" || error.code === "PGRST100") && /pinned_/.test(error.message ?? "");
}

export class PinsNotReadyError extends Error {
  constructor() {
    super("Pinned messages are almost ready. They need a quick database update first.");
  }
}

/** The pinned messages in a server channel or DM/group, newest pin first. */
export function usePinnedMessages(target: { kind: "channel" | "conversation"; id: string }, enabled = true) {
  const col = target.kind === "channel" ? "channel_id" : "conversation_id";
  return useQuery({
    queryKey: ["pinned-messages", target.kind, target.id],
    enabled,
    retry: (count, e) => !(e instanceof PinsNotReadyError) && count < 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select(`*, author:profiles!messages_author_id_fkey(${PROFILE_SELECT})`)
        .eq(col, target.id)
        .is("post_id" as never, null)
        .not("pinned_at" as never, "is", null)
        .order("pinned_at" as never, { ascending: false })
        .limit(MAX_PINS);
      if (error) throw isMissingPins(error) ? new PinsNotReadyError() : error;
      return (data ?? []) as unknown as MessageRow[];
    },
  });
}

/** Pins or unpins a message. The database checks who is allowed to. */
export async function setMessagePinned(id: string, pinned: boolean) {
  const { error } = await supabase.rpc("set_message_pinned" as never, { _message: id, _pinned: pinned } as never);
  if (!error) return;
  if (isMissingPins(error)) throw new PinsNotReadyError();
  throw error;
}

/** Asks the open chat to scroll to a message and make it glow (used by the pinned messages list). */
export const JUMP_TO_MESSAGE_EVENT = "horizon:jump-to-message";
export function requestJumpToMessage(id: string) {
  window.dispatchEvent(new CustomEvent(JUMP_TO_MESSAGE_EVENT, { detail: id }));
}

/** Keeps friend + conversation + server lists fresh across users. */
export function useLiveLists(uid: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`lists-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests" }, () =>
        qc.invalidateQueries({ queryKey: ["friends", uid] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members" }, () =>
        qc.invalidateQueries({ queryKey: ["conversations", uid] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "server_members" }, () => {
        qc.invalidateQueries({ queryKey: ["servers", uid] });
        qc.invalidateQueries({ queryKey: ["server"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, qc]);
}

// ---------- Uploads ----------
async function resize(file: File, max: number): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * k);
    canvas.height = Math.round(img.height * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), type, 0.88));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads an image to the user's media folder and returns a long-lived link. */
export async function uploadImage(uid: string, file: File, kind: "avatar" | "banner" | "server" | "art" | "community" | "sticker" | "emoji", max: number) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > 8 * 1024 * 1024) throw new Error("Images must be under 8 MB");
  const blob = await resize(file, max);
  const ext = file.type === "image/gif" ? "gif" : file.type === "image/png" ? "png" : "jpg";
  const path = `${uid}/${kind}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: blob.type || file.type });
  if (error) throw error;
  const { data, error: e2 } = await supabase.storage.from("media").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (e2 || !data) throw e2 ?? new Error("Upload failed");
  return data.signedUrl;
}

/** Uploads any chat file (max 400 MB) and returns a long-lived link. */
export async function uploadAttachment(uid: string, file: File) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`Files must be under ${MAX_FILE_LABEL}`);
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `${uid}/chat-${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) throw error;
  const { data, error: e2 } = await supabase.storage.from("media").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (e2 || !data) throw e2 ?? new Error("Upload failed");
  return data.signedUrl;
}
