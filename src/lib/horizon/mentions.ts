import { useSyncExternalStore } from "react";

/**
 * @mentions use the unique profile username (lowercase letters, numbers, `_` and `.`).
 * A mention must start the message or follow a space/punctuation, so emails like
 * a@b.com are not treated as pings.
 */
const MENTION_RE = /(^|[^a-zA-Z0-9_.@])@([a-zA-Z0-9_.]{2,32})/g;

/** "@everyone" pings every member of a server. It is never treated as a username. */
export const EVERYONE = "everyone";

/** True when the text contains @everyone. */
export function mentionsEveryone(content: string | null | undefined): boolean {
  if (!content) return false;
  for (const m of content.matchAll(MENTION_RE)) {
    if (trimName(m[2] ?? "").toLowerCase() === EVERYONE) return true;
  }
  return false;
}

/**
 * Only the server owner and people with a role that has Administrator can ping @everyone.
 * Everyone else's "@everyone" is shown as plain text and pings nobody.
 */
export function canMentionEveryone(
  server: {
    ownerId: string | null | undefined;
    roles: { id: string; permissions: string[] }[];
    assignments: { role_id: string; user_id: string }[];
  },
  userId: string,
): boolean {
  if (server.ownerId && server.ownerId === userId) return true;
  return server.assignments.some(
    (a) =>
      a.user_id === userId &&
      !!server.roles.find((r) => r.id === a.role_id)?.permissions.includes("administrator"),
  );
}

/** Usernames can contain dots, but a sentence-ending dot ("hi @sam.") is not part of the name. */
function trimName(raw: string) {
  return raw.replace(/\.+$/, "");
}

/** Every username mentioned in the text, lowercase and without duplicates. */
export function parseMentions(content: string): string[] {
  const out = new Set<string>();
  for (const m of content.matchAll(MENTION_RE)) {
    const name = trimName(m[2] ?? "").toLowerCase();
    if (name.length >= 2 && name !== EVERYONE) out.add(name);
  }
  return [...out];
}

export function mentionsUser(content: string, username: string | null | undefined): boolean {
  if (!username) return false;
  return parseMentions(content).includes(username.toLowerCase());
}

export type MessagePart =
  | { type: "text"; text: string }
  | { type: "mention"; text: string; username: string }
  | { type: "everyone"; text: string };

/** Splits message text into plain text and @mention pieces for display. */
export function splitMentions(content: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let last = 0;
  for (const m of content.matchAll(MENTION_RE)) {
    const name = trimName(m[2] ?? "");
    if (name.length < 2) continue;
    const start = (m.index ?? 0) + (m[1] ?? "").length;
    const end = start + 1 + name.length;
    if (start > last) parts.push({ type: "text", text: content.slice(last, start) });
    const text = content.slice(start, end);
    parts.push(
      name.toLowerCase() === EVERYONE
        ? { type: "everyone", text }
        : { type: "mention", text, username: name.toLowerCase() },
    );
    last = end;
  }
  if (last < content.length) parts.push({ type: "text", text: content.slice(last) });
  return parts;
}

/** If the caret is right after "@something", returns what was typed after the @ and where the @ is. */
export function activeMentionQuery(
  text: string,
  caret: number,
): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const m = /(^|[^a-zA-Z0-9_.@])@([a-zA-Z0-9_.]{0,32})$/.exec(before);
  if (!m) return null;
  const typed = m[2] ?? "";
  return { query: typed.toLowerCase(), start: caret - typed.length - 1 };
}

/** Replaces the "@partial" at start..caret with "@username " and returns the new text and caret. */
export function insertMention(text: string, start: number, caret: number, username: string) {
  const insert = `@${username} `;
  const after = text
    .slice(caret)
    .replace(/^[a-zA-Z0-9_.]*/, "")
    .replace(/^ /, "");
  return { text: text.slice(0, start) + insert + after, caret: start + insert.length };
}

/** Best matches for an autocomplete query: names that start with it first, then ones that contain it. */
export function matchMembers<T extends { id: string; username: string; display_name: string }>(
  members: T[],
  query: string,
  excludeId?: string,
  limit = 8,
): T[] {
  const q = query.toLowerCase();
  const seen = new Set<string>();
  const scored: { m: T; score: number }[] = [];
  for (const m of members) {
    if (!m?.username || m.id === excludeId || seen.has(m.id)) continue;
    seen.add(m.id);
    const u = m.username.toLowerCase();
    const d = (m.display_name ?? "").toLowerCase();
    let score = -1;
    if (!q) score = 3;
    else if (u.startsWith(q)) score = 0;
    else if (d.startsWith(q)) score = 1;
    else if (u.includes(q) || d.includes(q)) score = 2;
    if (score >= 0) scored.push({ m, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.m.display_name.localeCompare(b.m.display_name))
    .slice(0, limit)
    .map((x) => x.m);
}

// ---------- Unread counts ----------
// Kept in the browser so the red counts survive a refresh.
// `count` is unread @mentions (the name is kept so older saved counts still load);
// `messages` is every unread message, mentions included.

export type MentionKey = `channel:${string}` | `conversation:${string}`;
type UnreadEntry = { count: number; messages?: number; serverId?: string | null };
type UnreadMap = Record<string, UnreadEntry>;

/** What a server's badge counts: every new message, only @mentions, or nothing. */
export type ServerNotify = "all" | "mentions" | "none";
export const SERVER_NOTIFY_OPTIONS: { value: ServerNotify; label: string; hint: string }[] = [
  { value: "all", label: "All messages", hint: "Count every new message." },
  { value: "mentions", label: "Only @mentions", hint: "Only count it when someone pings you." },
  { value: "none", label: "Nothing", hint: "Mute this server. No counts, no pings." },
];
type NotifyMap = Record<string, ServerNotify>;

let storageKey = "horizon-mentions";
let notifyKey = "horizon-server-notify";
let unread: UnreadMap = {};
let notify: NotifyMap = {};
const listeners = new Set<() => void>();

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage can be unavailable (private mode) — counts just won't persist */
  }
}

function emit() {
  save(storageKey, unread);
  listeners.forEach((l) => l());
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function loadUnreadMentions(uid: string) {
  storageKey = `horizon-mentions-${uid}`;
  notifyKey = `horizon-server-notify-${uid}`;
  unread = read<UnreadMap>(storageKey) ?? {};
  notify = read<NotifyMap>(notifyKey) ?? {};
  listeners.forEach((l) => l());
}

/** Counts one new unread message in a chat. `mention` is true when it pinged you. */
export function addUnread(key: MentionKey, serverId: string | null | undefined, mention: boolean) {
  const prev = unread[key];
  const prevMessages = prev?.messages ?? prev?.count ?? 0;
  unread = {
    ...unread,
    [key]: {
      count: (prev?.count ?? 0) + (mention ? 1 : 0),
      messages: prevMessages + 1,
      serverId: serverId ?? prev?.serverId ?? null,
    },
  };
  emit();
}

/** Counts a new @mention (kept for callers that only know about mentions). */
export function addUnreadMention(key: MentionKey, serverId?: string | null) {
  addUnread(key, serverId, true);
}

export function clearUnreadMentions(key: MentionKey) {
  if (!unread[key]) return;
  const { [key]: _gone, ...rest } = unread;
  unread = rest;
  emit();
}

export function getServerNotify(serverId: string): ServerNotify {
  return notify[serverId] ?? "all";
}

export function setServerNotify(serverId: string, value: ServerNotify) {
  notify = { ...notify, [serverId]: value };
  save(notifyKey, notify);
  listeners.forEach((l) => l());
  notifyListeners.forEach((l) => l());
}

/** Servers set to "Nothing" (muted). Push notifications skip these too. */
export function getMutedServers(): string[] {
  return Object.entries(notify)
    .filter(([, v]) => v === "none")
    .map(([id]) => id);
}

const notifyListeners = new Set<() => void>();
/** Runs `l` whenever a server's notification setting changes. Returns an unsubscribe. */
export function onServerNotifyChange(l: () => void) {
  notifyListeners.add(l);
  return () => {
    notifyListeners.delete(l);
  };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function useUnreadMap() {
  return useSyncExternalStore(
    subscribe,
    () => unread,
    () => unread,
  );
}

function useNotifyMap() {
  return useSyncExternalStore(
    subscribe,
    () => notify,
    () => notify,
  );
}

export function useServerNotify(serverId: string): ServerNotify {
  return useNotifyMap()[serverId] ?? "all";
}

function messagesOf(e: UnreadEntry | undefined) {
  return Math.max(e?.messages ?? 0, e?.count ?? 0);
}

export function useUnreadMentions(key: MentionKey): number {
  return useUnreadMap()[key]?.count ?? 0;
}

/** Every unread message in a chat, @mentions included. */
export function useUnreadMessages(key: MentionKey): number {
  return messagesOf(useUnreadMap()[key]);
}

/** Unread @mentions across a whole server. */
export function useServerUnreadMentions(serverId: string): number {
  const map = useUnreadMap();
  let total = 0;
  for (const v of Object.values(map)) if (v.serverId === serverId) total += v.count;
  return total;
}

/**
 * The number on a server's icon, following that server's notification choice:
 * every unread message, only @mentions, or nothing when muted.
 */
export function serverBadgeCount(map: UnreadMap, serverId: string, mode: ServerNotify): number {
  if (mode === "none") return 0;
  let total = 0;
  for (const v of Object.values(map)) {
    if (v.serverId !== serverId) continue;
    total += mode === "all" ? messagesOf(v) : v.count;
  }
  return total;
}

export function useServerBadgeCount(serverId: string): number {
  return serverBadgeCount(useUnreadMap(), serverId, useServerNotify(serverId));
}

/** Unread messages across every DM and group chat, for the Home button. */
export function useUnreadDMTotal(): number {
  const map = useUnreadMap();
  let total = 0;
  for (const [k, v] of Object.entries(map))
    if (k.startsWith("conversation:")) total += messagesOf(v);
  return total;
}

/** Which chat the person is looking at right now, so we don't ping them for it. */
let viewing: MentionKey | null = null;
export function setViewingChat(key: MentionKey | null) {
  viewing = key;
}
export function isViewingChat(key: MentionKey) {
  return (
    viewing === key && typeof document !== "undefined" && document.visibilityState === "visible"
  );
}

/** Everything that shows a red number: DMs, plus each server by its notification choice. */
export function totalUnreadCount(map: UnreadMap, notifyFor: (serverId: string) => ServerNotify) {
  let total = 0;
  for (const [k, v] of Object.entries(map)) {
    if (k.startsWith("conversation:")) total += messagesOf(v);
    else if (v.serverId) {
      const mode = notifyFor(v.serverId);
      if (mode === "all") total += messagesOf(v);
      else if (mode === "mentions") total += v.count;
    }
  }
  return total;
}

export function useTotalUnread(): number {
  const map = useUnreadMap();
  const n = useNotifyMap();
  return totalUnreadCount(map, (id) => n[id] ?? "all");
}

const TITLE_COUNT_RE = /^\(\d+\+?\) /;

/** "Horizon" → "(1) Horizon". Replaces an old count and drops it at zero. */
export function titleWithCount(title: string, count: number): string {
  const base = title.replace(TITLE_COUNT_RE, "");
  if (count <= 0) return base;
  return `(${count > 99 ? "99+" : count}) ${base}`;
}
