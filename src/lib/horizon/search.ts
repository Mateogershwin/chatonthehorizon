import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PROFILE_SELECT, type HUser, type MessageRow } from "./data";

/** Where a search looks: every channel of a server you can read, or one DM / group. */
export type SearchScope =
  | { kind: "server"; serverId: string; channelIds: string[] }
  | { kind: "conversation"; conversationId: string };

export type HasFilter = "file" | "image" | "link";

export interface ParsedSearch {
  /** Words that must all appear in the message text (case doesn't matter). */
  words: string[];
  /** The `from:` name, as typed (without @). */
  from: string | null;
  has: HasFilter | null;
}

export const SEARCH_LIMIT = 50;

/**
 * Splits what was typed into words and filters.
 * `from:name` (or `from:@name`) limits it to one person, `has:file`, `has:image` or `has:link` to messages with one.
 * Words in "double quotes" are kept together as one phrase.
 */
export function parseSearch(input: string): ParsedSearch {
  const out: ParsedSearch = { words: [], from: null, has: null };
  const tokens = input.match(/"[^"]*"|\S+/g) ?? [];
  for (const raw of tokens) {
    const lower = raw.toLowerCase();
    if (lower.startsWith("from:") && raw.length > 5) {
      out.from = raw.slice(5).replace(/^@/, "");
      continue;
    }
    if (lower.startsWith("has:")) {
      const what = lower.slice(4);
      const has = what === "files" ? "file" : what === "images" || what === "img" ? "image" : what === "links" ? "link" : what;
      if (has === "file" || has === "image" || has === "link") {
        out.has = has;
        continue;
      }
    }
    const word = raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2 ? raw.slice(1, -1).trim() : raw;
    if (word) out.words.push(word);
  }
  return out;
}

/** True when there's something to search for. */
export function hasSearchTerms(p: ParsedSearch) {
  return p.words.length > 0 || !!p.from || !!p.has;
}

/** Makes text safe inside an ILIKE pattern: %, _ and \ match themselves. */
export function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Finds the person a `from:` filter means: exact username first, then exact display name, then a name that starts with it. */
export function matchFrom(name: string, people: HUser[]): HUser | undefined {
  const n = name.toLowerCase();
  return (
    people.find((p) => p.username.toLowerCase() === n) ??
    people.find((p) => p.display_name.toLowerCase() === n) ??
    people.find((p) => p.username.toLowerCase().startsWith(n) || p.display_name.toLowerCase().startsWith(n))
  );
}

export interface SearchResult extends MessageRow {
  channel_id: string | null;
  conversation_id: string | null;
  post_id?: string | null;
}

export interface SearchOutcome {
  results: SearchResult[];
  /** True when there may be more matches than were loaded. */
  more: boolean;
  /** Set when `from:` named nobody here. */
  unknownFrom: string | null;
}

/** Runs a search. The database only returns messages you're allowed to read, so this can't leak anything. */
export async function searchMessages(scope: SearchScope, parsed: ParsedSearch, people: HUser[]): Promise<SearchOutcome> {
  let authorId: string | null = null;
  if (parsed.from) {
    const who = matchFrom(parsed.from, people);
    if (!who) return { results: [], more: false, unknownFrom: parsed.from };
    authorId = who.id;
  }
  if (scope.kind === "server" && !scope.channelIds.length) return { results: [], more: false, unknownFrom: null };

  let q = supabase.from("messages").select(`*, author:profiles!messages_author_id_fkey(${PROFILE_SELECT})`);
  q = scope.kind === "server" ? q.in("channel_id", scope.channelIds) : q.eq("conversation_id", scope.conversationId);
  for (const w of parsed.words) q = q.ilike("content", `%${escapeLike(w)}%`);
  if (authorId) q = q.eq("author_id", authorId).is("bot_id", null);
  if (parsed.has === "file") q = q.not("attachment_url", "is", null);
  if (parsed.has === "image") q = q.like("attachment_type", "image/%");
  if (parsed.has === "link") q = q.or("content.ilike.*http://*,content.ilike.*https://*");
  const { data, error } = await q.order("created_at", { ascending: false }).limit(SEARCH_LIMIT + 1);
  if (error) throw error;
  const rows = (data ?? []) as unknown as SearchResult[];
  return { results: rows.slice(0, SEARCH_LIMIT), more: rows.length > SEARCH_LIMIT, unknownFrom: null };
}

export function useMessageSearch(scope: SearchScope, input: string, people: HUser[]) {
  const parsed = parseSearch(input);
  const scopeKey = scope.kind === "server" ? [scope.serverId, ...scope.channelIds] : [scope.conversationId];
  return useQuery({
    queryKey: ["message-search", scope.kind, scopeKey, parsed],
    enabled: hasSearchTerms(parsed),
    staleTime: 15_000,
    queryFn: () => searchMessages(scope, parsed, people),
  });
}

/** Titles of forum posts, so forum replies in the results can say which post they're in. */
export function usePostTitles(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["post-titles", sorted],
    enabled: sorted.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("forum_posts" as never).select("id, title").in("id", sorted);
      if (error) return new Map<string, string>();
      return new Map(((data ?? []) as { id: string; title: string }[]).map((p) => [p.id, p.title]));
    },
  });
}

/** Splits text into pieces, marking the parts that match one of the words, for highlighting. */
export function highlightParts(text: string, words: string[]): { text: string; hit: boolean }[] {
  const clean = words.map((w) => w.trim()).filter(Boolean);
  if (!clean.length || !text) return [{ text, hit: false }];
  const re = new RegExp(`(${clean.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text
    .split(re)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, hit: clean.some((w) => w.toLowerCase() === part.toLowerCase()) }));
}

// ---- Jumping to a result ----
// Opening a result may switch to another channel first, so the jump waits here until that chat has loaded.

export interface PendingJump {
  /** The chat the message is in: a channel, conversation or forum post id. */
  targetId: string;
  messageId: string;
  createdAt: string;
  /** Set for forum replies, so the forum opens that post. */
  postId?: string | null;
}

let pending: PendingJump | null = null;
const listeners = new Set<() => void>();

export function requestJump(jump: PendingJump) {
  pending = jump;
  for (const l of listeners) l();
}

export function peekJump(): PendingJump | null {
  return pending;
}

/** Takes the waiting jump if it belongs to this chat. */
export function takeJump(targetId: string): PendingJump | null {
  if (!pending || pending.targetId !== targetId) return null;
  const j = pending;
  pending = null;
  return j;
}

export function onJumpRequest(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
