import { createFileRoute } from "@tanstack/react-router";
import { Hash, Volume2 } from "lucide-react";
import { MainPanel, TopBar } from "@/components/horizon/shell";
import { ChatView, MemberList } from "@/components/horizon/chat-view";
import { useHorizon } from "@/components/horizon/app-context";
import { serverHasPermission, useServer } from "@/lib/horizon/data";
import { useCustomBots } from "@/lib/custom-bots";
import { ForumView } from "@/components/horizon/forum-view";
import { VoiceRoom } from "@/components/horizon/voice-channels";
import { Avatar } from "@/components/horizon/cosmetics";
import { MessageSearch, SearchButton, useSearchShortcut } from "@/components/horizon/message-search";
import { useState } from "react";
import { PinnedMessagesButton } from "@/components/horizon/pinned-messages";

export const Route = createFileRoute("/_authenticated/app/server/$serverId/$channelId")({
  head: () => ({ meta: [
    { title: "Server Channel · Horizon" },
    { name: "description", content: "Chat with your Horizon server community." },
    { property: "og:title", content: "Server Channel · Horizon" },
    { property: "og:description", content: "Chat with your Horizon server community." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ChannelPage,
});

const TOPICS: Record<string, string> = {
  general: "Hang out and chat about anything",
  showcase: "Show off your profile setups",
  artwork: "Share your art with the Horizon community",
  "bug-reports": "Found a bug? Report it here to earn the Bug Hunter badge",
};

function ChannelPage() {
  const { serverId, channelId } = Route.useParams();
  const { uid, roles } = useHorizon();
  const server = useServer(serverId);
  const customBots = useCustomBots(serverId);
  const data = server.data;
  const channel = data?.channels.find((c) => c.id === channelId);
  const s = data?.server;
  const [searchOpen, setSearchOpen] = useState(false);
  useSearchShortcut(() => setSearchOpen(true));
  const searchable = (data?.channels ?? []).filter((c) => c.kind !== "voice");
  const searchButton = <span className="ml-auto"><SearchButton onClick={() => setSearchOpen(true)} /></span>;

  return (
    <>
      <MainPanel>
        {channel?.kind === "voice" && s ? (
          <>
            <TopBar>
              <Volume2 className="h-5 w-5 text-muted-foreground" />
              <span className="font-display font-bold">{channel.name}</span>
              {searchButton}
            </TopBar>
            <VoiceRoom
              key={channelId}
              target={{ serverId, channelId, name: `${channel.name} / ${s.name}` }}
              people={(id) => {
                const user = data?.members.find((u) => u.id === id);
                return {
                  id,
                  name: user?.display_name ?? "Someone",
                  avatar: user ? <Avatar user={user} size={72} /> : <span className="h-[72px] w-[72px] rounded-full bg-panel" />,
                };
              }}
            />
          </>
        ) : channel?.kind === "forum" ? (
          <ForumView
            key={channelId}
            channel={channel}
            canModerate={data ? serverHasPermission(data, uid, "manage_messages") : false}
            serverRoles={data?.roles ?? []}
            roleAssignments={data?.assignments ?? []}
            customBots={customBots.data?.bots ?? []}
            members={data?.members ?? []}
            serverOwnerId={s?.owner_id ?? null}
            searchButton={searchButton}
          />
        ) : <>
        <TopBar>
          <Hash className="h-5 w-5 text-muted-foreground" />
          <span className="font-display font-bold">{channel?.name ?? "…"}</span>
          {s?.is_official && channel && TOPICS[channel.name] && (
            <span className="ml-2 hidden truncate border-l border-border pl-3 text-sm text-muted-foreground sm:inline">{TOPICS[channel.name]}</span>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {channel && (
              <PinnedMessagesButton
                key={channelId}
                target={{ kind: "channel", id: channelId }}
                canUnpin={(data ? serverHasPermission(data, uid, "manage_messages") : false) || roles.isMod}
                customBots={customBots.data?.bots ?? []}
              />
            )}
            <SearchButton onClick={() => setSearchOpen(true)} />
          </div>
        </TopBar>
        {channel ? (
          <ChatView
            key={channelId}
            target={{ kind: "channel", id: channelId }}
            placeholder={`Message #${channel.name}`}
            canModerate={data ? serverHasPermission(data, uid, "manage_messages") : false}
            serverRoles={data?.roles ?? []}
            roleAssignments={data?.assignments ?? []}
            customBots={customBots.data?.bots ?? []}
            members={data?.members ?? []}
            serverOwnerId={s?.owner_id ?? null}
            serverId={serverId}
            empty={
              <div>
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sunk">
                  <Hash className="h-8 w-8" />
                </div>
                <p className="mt-3 text-lg font-bold text-foreground">Welcome to #{channel.name}!</p>
                <p className="text-sm">This is the start of the channel.</p>
              </div>
            }
          />
        ) : (
          <div className="m-auto text-muted-foreground">{server.isLoading ? "Loading…" : "Channel not found."}</div>
        )}
        </>}
      </MainPanel>
      {data && (
        <MessageSearch
          open={searchOpen}
          onOpenChange={setSearchOpen}
          scope={{ kind: "server", serverId, channelIds: searchable.map((c) => c.id) }}
          people={data.members}
          channels={searchable}
          title={data.server.name}
        />
      )}
      {server.data && <MemberList members={server.data.members} ownerId={s?.owner_id ?? null} serverRoles={server.data.roles} roleAssignments={server.data.assignments} />}
    </>
  );
}
