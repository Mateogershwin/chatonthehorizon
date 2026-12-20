import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, MessagesSquare, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, StyledName } from "./cosmetics";
import { useHorizon } from "./app-context";
import { ChatView } from "./chat-view";
import { TopBar } from "./shell";
import { errMsg, type ChannelRow, type HUser, type RoleAssignment, type ServerRole } from "@/lib/horizon/data";
import { createForumPost, deleteForumPost, isForumSetupMissing, MAX_POST_TITLE, useForumPosts, type ForumPost } from "@/lib/horizon/forum";
import type { CustomBot } from "@/lib/custom-bots";
import { onJumpRequest, peekJump } from "@/lib/horizon/search";

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString();
}

/** A forum channel: a list of posts, each with its own replies. */
export function ForumView({
  channel,
  canModerate,
  serverRoles,
  roleAssignments,
  customBots,
  members,
  serverOwnerId,
  searchButton,
}: {
  channel: ChannelRow;
  canModerate: boolean;
  serverRoles: ServerRole[];
  roleAssignments: RoleAssignment[];
  customBots: CustomBot[];
  members: HUser[];
  serverOwnerId?: string | null | undefined;
  /** Shown at the right of the top bar (message search). */
  searchButton?: ReactNode;
}) {
  const { uid, roles } = useHorizon();
  const posts = useForumPosts(channel.id);
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  // A search result in one of this forum's posts opens that post; its chat then scrolls to the reply.
  useEffect(() => {
    const check = () => {
      const j = peekJump();
      if (j?.postId) setOpenId(j.postId);
    };
    check();
    return onJumpRequest(check);
  }, []);
  const [composing, setComposing] = useState(false);
  const open = posts.data?.find((p) => p.id === openId) ?? null;

  async function remove(post: ForumPost) {
    if (!confirm(`Delete the post "${post.title}" and all its replies?`)) return;
    try {
      await deleteForumPost(post.id);
      setOpenId(null);
      qc.invalidateQueries({ queryKey: ["forum-posts", channel.id] });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const canDelete = (p: ForumPost) => p.author_id === uid || canModerate || roles.isMod;

  if (open) {
    return (
      <>
        <TopBar>
          <button onClick={() => setOpenId(null)} className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Back to #${channel.name}`} title={`Back to #${channel.name}`}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <MessagesSquare className="h-5 w-5 text-muted-foreground" />
          <button onClick={() => setOpenId(null)} className="text-sm text-muted-foreground hover:text-foreground hover:underline">{channel.name}</button>
          <span className="text-muted-foreground">/</span>
          <span className="min-w-0 flex-1 truncate font-display font-bold">{open.title}</span>
          {canDelete(open) && (
            <Button size="icon" variant="ghost" aria-label="Delete post" title="Delete post" onClick={() => remove(open)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          {searchButton}
        </TopBar>
        <ChatView
          key={open.id}
          target={{ kind: "post", id: open.id, channelId: channel.id }}
          placeholder={`Reply to "${open.title}"`}
          canModerate={canModerate}
          serverRoles={serverRoles}
          roleAssignments={roleAssignments}
          customBots={customBots}
          members={members}
          serverOwnerId={serverOwnerId}
          serverId={channel.server_id}
        />
      </>
    );
  }

  let body: ReactNode;
  if (posts.isLoading) {
    body = <div className="mt-10 text-center text-sm text-muted-foreground">Loading posts…</div>;
  } else if (posts.error && isForumSetupMissing(posts.error)) {
    body = (
      <div className="m-auto max-w-sm text-center text-muted-foreground">
        <MessagesSquare className="mx-auto h-10 w-10" />
        <p className="mt-3 font-bold text-foreground">Forums are almost ready</p>
        <p className="mt-1 text-sm">They switch on once the forum database update has been run.</p>
      </div>
    );
  } else if (posts.error) {
    body = <div className="mt-10 text-center text-sm text-muted-foreground">Couldn't load posts. {errMsg(posts.error)}</div>;
  } else if (!posts.data?.length) {
    body = (
      <div className="mt-16 text-center text-muted-foreground">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sunk">
          <MessagesSquare className="h-8 w-8" />
        </div>
        <p className="mt-3 text-lg font-bold text-foreground">Welcome to {channel.name}!</p>
        <p className="text-sm">Start the first discussion.</p>
        <Button className="mt-4" onClick={() => setComposing(true)}><Plus /> New post</Button>
      </div>
    );
  } else {
    body = (
      <div className="space-y-2">
        {posts.data.map((p) => (
          <button
            key={p.id}
            onClick={() => setOpenId(p.id)}
            className="flex w-full items-center gap-3 rounded-2xl border border-border bg-sunk/40 p-3 text-left transition hover:bg-accent"
          >
            {p.author ? <Avatar user={p.author} size={36} /> : <span className="h-9 w-9 flex-none rounded-full bg-sunk" />}
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{p.title}</div>
              <div className="truncate text-xs text-muted-foreground">
                {p.author ? <StyledName style={p.author.name_style}>{p.author.display_name}</StyledName> : "Someone"} · {ago(p.last_activity_at)}
              </div>
            </div>
            <span className="flex flex-none items-center gap-1 text-xs text-muted-foreground" title={`${p.reply_count} ${p.reply_count === 1 ? "reply" : "replies"}`}>
              <MessageSquare className="h-4 w-4" /> {p.reply_count}
            </span>
          </button>
        ))}
      </div>
    );
  }

  const ready = !posts.error && !posts.isLoading;

  return (
    <>
      <TopBar>
        <MessagesSquare className="h-5 w-5 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate font-display font-bold">{channel.name}</span>
        {ready && (
          <Button size="sm" onClick={() => setComposing(true)}>
            <Plus /> New post
          </Button>
        )}
        {searchButton}
      </TopBar>
      <div className="flex flex-1 flex-col overflow-y-auto px-3 py-4 md:px-5">{body}</div>
      <NewPostDialog
        open={composing}
        channel={channel}
        onClose={() => setComposing(false)}
        onCreated={(id) => {
          setComposing(false);
          qc.invalidateQueries({ queryKey: ["forum-posts", channel.id] });
          setOpenId(id);
        }}
      />
    </>
  );
}

function NewPostDialog({ open, channel, onClose, onCreated }: { open: boolean; channel: ChannelRow; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!title.trim() || !text.trim() || busy) return;
    setBusy(true);
    try {
      const id = await createForumPost(channel.id, title, text);
      setTitle("");
      setText("");
      onCreated(id);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="border-border bg-panel sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New post in {channel.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="forum-title">Title</Label>
          <Input id="forum-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MAX_POST_TITLE} placeholder="What do you want to talk about?" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="forum-body">Message</Label>
          <Textarea id="forum-body" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={6} placeholder="Share the details" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !title.trim() || !text.trim()}>{busy ? "Posting…" : "Post"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
