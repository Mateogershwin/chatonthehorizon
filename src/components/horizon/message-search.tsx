import { useEffect, useRef, useState } from "react";
import { emojisAsText } from "@/lib/horizon/emojis";
import { useNavigate } from "@tanstack/react-router";
import { Hash, Loader2, MessagesSquare, Paperclip, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Avatar, StyledName } from "./cosmetics";
import { useHorizon } from "./app-context";
import { errMsg, type ChannelRow, type HUser } from "@/lib/horizon/data";
import { highlightParts, parseSearch, requestJump, SEARCH_LIMIT, useMessageSearch, usePostTitles, type SearchResult, type SearchScope } from "@/lib/horizon/search";

function fmtWhen(iso: string) {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const date = d.toLocaleDateString([], sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return `${date}, ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

/** The magnifying glass button for a chat's top bar. Opens the search panel. */
export function SearchButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="panel" onClick={onClick} title="Search messages (Ctrl+F)" aria-label="Search messages">
      <Search className="h-4 w-4" />
    </Button>
  );
}

/** Ctrl+F / Cmd+F opens search while a chat is open. */
export function useSearchShortcut(open: () => void) {
  const ref = useRef(open);
  ref.current = open;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        ref.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/**
 * Search panel for a server (all its text channels and forum posts) or one DM / group.
 * Clicking a result opens that chat and scrolls to the message.
 */
export function MessageSearch({
  open,
  onOpenChange,
  scope,
  people,
  channels = [],
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: SearchScope;
  /** Who `from:` can name: server or DM members. */
  people: HUser[];
  /** Server channels, to label results and link to them. */
  channels?: ChannelRow[];
  /** "this server" or the DM's name, for the panel heading. */
  title: string;
}) {
  const navigate = useNavigate();
  const { openProfile } = useHorizon();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");

  // Search shortly after typing stops, so every key press isn't a request.
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(typed.trim()), 300);
    return () => window.clearTimeout(t);
  }, [typed]);

  const search = useMessageSearch(scope, query, people);
  const parsed = parseSearch(query);
  const results = search.data?.results ?? [];
  const postTitles = usePostTitles(results.flatMap((r) => (r.post_id ? [r.post_id] : [])));
  const channelById = new Map(channels.map((c) => [c.id, c]));

  function openResult(r: SearchResult) {
    requestJump({
      targetId: r.post_id ?? r.channel_id ?? r.conversation_id ?? "",
      messageId: r.id,
      createdAt: r.created_at,
      postId: r.post_id ?? null,
    });
    onOpenChange(false);
    if (scope.kind === "server" && r.channel_id) {
      navigate({ to: "/app/server/$serverId/$channelId", params: { serverId: scope.serverId, channelId: r.channel_id } });
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-3 p-4 sm:max-w-md">
        <SheetHeader className="pr-6 text-left">
          <SheetTitle className="font-display">Search {title}</SheetTitle>
          <SheetDescription className="text-xs">
            Try <code className="rounded bg-sunk px-1">from:name</code>, <code className="rounded bg-sunk px-1">has:image</code>,{" "}
            <code className="rounded bg-sunk px-1">has:file</code>, <code className="rounded bg-sunk px-1">has:link</code> or "an exact phrase".
          </SheetDescription>
        </SheetHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setQuery(typed.trim())}
            placeholder="Search messages"
            aria-label="Search messages"
            className="pl-9 pr-9"
            maxLength={200}
          />
          {typed && (
            <button
              onClick={() => { setTyped(""); setQuery(""); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="-mx-1 flex-1 overflow-y-auto px-1" aria-live="polite">
          {!query && <p className="mt-8 text-center text-sm text-muted-foreground">Type to search messages.</p>}
          {query && search.isFetching && !search.data && (
            <p className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </p>
          )}
          {query && search.error && <p className="mt-8 text-center text-sm text-destructive">Search failed: {errMsg(search.error)}</p>}
          {search.data?.unknownFrom && (
            <p className="mt-8 text-center text-sm text-muted-foreground">Nobody called "{search.data.unknownFrom}" is in {title}.</p>
          )}
          {query && search.data && !search.data.unknownFrom && (
            <>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {results.length === 0 ? "No results" : search.data.more ? `Newest ${SEARCH_LIMIT} results` : `${results.length} result${results.length === 1 ? "" : "s"}`}
              </p>
              <div className="space-y-1.5">
                {results.map((r) => {
                  const ch = r.channel_id ? channelById.get(r.channel_id) : undefined;
                  const postTitle = r.post_id ? postTitles.data?.get(r.post_id) : undefined;
                  return (
                    <div
                      key={r.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openResult(r)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openResult(r))}
                      className="cursor-pointer rounded-xl border border-border bg-panel/60 p-2.5 text-left transition hover:border-primary/50 hover:bg-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {scope.kind === "server" && ch && (
                        <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                          {r.post_id ? <MessagesSquare className="h-3 w-3" /> : <Hash className="h-3 w-3" />}
                          <span className="truncate">{ch.name}{r.post_id && postTitle ? ` › ${postTitle}` : ""}</span>
                        </div>
                      )}
                      <div className="flex gap-2.5">
                        <button
                          className="shrink-0"
                          onClick={(e) => { e.stopPropagation(); if (r.author) openProfile(r.author.id); }}
                          aria-label={`Open ${r.author?.display_name ?? "profile"}`}
                        >
                          {r.author ? <Avatar user={r.author} size={32} /> : <span className="block h-8 w-8 rounded-full bg-sunk" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <StyledName style={r.author?.name_style} className="truncate text-sm font-bold">
                              {r.author?.display_name ?? "Someone"}
                            </StyledName>
                            <span className="shrink-0 text-[11px] text-muted-foreground">{fmtWhen(r.created_at)}</span>
                          </div>
                          {r.content && (
                            <p className="line-clamp-4 whitespace-pre-wrap break-words text-sm">
                              {highlightParts(emojisAsText(r.content), parsed.words).map((part, i) => (
                                <span key={i} className={cn(part.hit && "rounded bg-sun/30 px-0.5 font-semibold text-foreground")}>{part.text}</span>
                              ))}
                            </p>
                          )}
                          {r.attachment_url && (
                            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                              <Paperclip className="h-3 w-3 shrink-0" /> {r.attachment_name ?? (r.attachment_type?.startsWith("image/") ? "Image" : "Attachment")}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {search.data.more && (
                <p className="mt-3 text-center text-xs text-muted-foreground">Add more words to narrow it down.</p>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
