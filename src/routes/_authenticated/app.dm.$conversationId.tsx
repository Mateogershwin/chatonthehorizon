import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AtSign, LogOut, Pencil, Phone, UserPlus, UsersRound, Video } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GroupDialog, HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { ChatView, MemberList } from "@/components/horizon/chat-view";
import { PinnedMessagesButton } from "@/components/horizon/pinned-messages";
import { Avatar } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { conversationTitle, errMsg, useConversations } from "@/lib/horizon/data";
import { useCalls, useActiveCall } from "@/components/horizon/calls";
import { MessageSearch, SearchButton, useSearchShortcut } from "@/components/horizon/message-search";

export const Route = createFileRoute("/_authenticated/app/dm/$conversationId")({
  head: () => ({ meta: [
    { title: "Direct Messages · Horizon" },
    { name: "description", content: "Chat and call privately with friends on Horizon." },
    { property: "og:title", content: "Direct Messages · Horizon" },
    { property: "og:description", content: "Chat and call privately with friends on Horizon." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DmPage,
});

function DmPage() {
  const { conversationId } = Route.useParams();
  const { uid, openProfile } = useHorizon();
  const convos = useConversations(uid);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  useSearchShortcut(() => setSearchOpen(true));
  const c = convos.data?.find((x) => x.id === conversationId);

  const { startCall, joinCall, current } = useCalls();
  const activeCall = useActiveCall(conversationId);

  if (convos.isLoading) {
    return (
      <>
        <HomeSidebar />
        <MainPanel>{null}</MainPanel>
      </>
    );
  }
  if (!c) {
    return (
      <>
        <HomeSidebar />
        <MainPanel>
          <TopBar>Conversation</TopBar>
          <div className="m-auto text-muted-foreground">This conversation isn't available.</div>
        </MainPanel>
      </>
    );
  }

  const title = conversationTitle(c, uid);
  const other = c.members.find((m) => m.id !== uid);

  async function leave() {
    const { error } = await supabase.from("conversation_members").delete().eq("conversation_id", conversationId).eq("user_id", uid);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["conversations", uid] });
    navigate({ to: "/app" });
  }
  async function rename() {
    const { error } = await supabase.from("conversations").update({ name: renaming?.trim() || null }).eq("id", conversationId);
    if (error) { toast.error(errMsg(error)); return; }
    setRenaming(null);
    qc.invalidateQueries({ queryKey: ["conversations", uid] });
  }

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          {c.is_group ? (
            <UsersRound className="h-5 w-5 text-muted-foreground" />
          ) : (
            other && (
              <button onClick={() => openProfile(other.id)}>
                <Avatar user={other} size={26} />
              </button>
            )
          )}
          {renaming !== null ? (
            <div className="flex items-center gap-2">
              <Input value={renaming} onChange={(e) => setRenaming(e.target.value)} className="h-8 w-48" maxLength={50} autoFocus onKeyDown={(e) => e.key === "Enter" && rename()} />
              <Button size="sm" onClick={rename}>
                Save
              </Button>
            </div>
          ) : (
            <span className="flex items-center gap-1 font-display font-bold">
              {!c.is_group && <AtSign className="h-4 w-4 text-muted-foreground" />}
              {title}
            </span>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            <PinnedMessagesButton key={conversationId} target={{ kind: "conversation", id: conversationId }} canUnpin />
            <SearchButton onClick={() => setSearchOpen(true)} />
            {c.is_group && (
              <>
                <Button size="sm" variant="panel" onClick={() => setRenaming(c.name ?? "")} title="Rename">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="panel" onClick={() => setAddOpen(true)}>
                  <UserPlus className="h-4 w-4 mr-1" /> Add
                </Button>
                <Button size="sm" variant="panel" onClick={leave} title="Leave group">
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            )}

            {/* Active call join button or Start call buttons */}
            {activeCall.data && current?.id !== activeCall.data.id ? (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5 font-bold shadow-md shadow-emerald-950/40"
                onClick={() => void joinCall(activeCall.data!)}
              >
                <Phone className="h-4 w-4 animate-pulse" /> Join Call
              </Button>
            ) : (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="panel"
                  title="Start voice call"
                  disabled={!!current}
                  onClick={() => void startCall(conversationId, "voice")}
                >
                  <Phone className="h-4 w-4 text-emerald-400" />
                </Button>
                <Button
                  size="sm"
                  variant="panel"
                  title="Start video call"
                  disabled={!!current}
                  onClick={() => void startCall(conversationId, "video")}
                >
                  <Video className="h-4 w-4 text-sky-400" />
                </Button>
              </div>
            )}
          </div>
        </TopBar>
        <ChatView
          target={{ kind: "conversation", id: conversationId }}
          members={c.members}
          placeholder={`Message ${c.is_group ? title : "@" + title}`}
          empty={
            <div>
              <div className="text-5xl">👋</div>
              <p className="mt-3">This is the beginning of your conversation{c.is_group ? ` in ${title}` : ` with ${title}`}.</p>
            </div>
          }
        />
      </MainPanel>
      {c.is_group && <MemberList members={c.members} title="GROUP MEMBERS" ownerId={c.owner_id} />}
      <MessageSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        scope={{ kind: "conversation", conversationId }}
        people={c.members}
        title={c.is_group ? title : `@${title}`}
      />
      <GroupDialog open={addOpen} onOpenChange={setAddOpen} conversationId={conversationId} existing={c.members.map((m) => m.id)} />
    </>
  );
}

