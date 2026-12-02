import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, MessageCircle, UserPlus, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { Avatar, BadgeIcons, NameTags, STATUS_LABEL } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, useFriends, type FriendRow } from "@/lib/horizon/data";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [
    { title: "Friends · Horizon" },
    { name: "description", content: "Your Horizon friends, conversations, and friend requests." },
    { property: "og:title", content: "Friends · Horizon" },
    { property: "og:description", content: "Your Horizon friends, conversations, and friend requests." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: FriendsPage,
});

type Tab = "online" | "all" | "pending" | "add";

function FriendsPage() {
  const { uid, statusOf, openProfile } = useHorizon();
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("online");
  const [username, setUsername] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const all = friends.data ?? [];
  const accepted = all.filter((f) => f.status === "accepted");
  const pending = all.filter((f) => f.status === "pending");
  const onlineList = accepted.filter((f) => statusOf(f.other) !== "offline");
  const incomingCount = pending.filter((f) => f.incoming).length;

  const refresh = () => qc.invalidateQueries({ queryKey: ["friends", uid] });

  async function add() {
    const name = username.trim().replace(/^@/, "");
    if (!name) return;
    const { data, error } = await supabase.rpc("send_friend_request", { _username: name });
    if (error) { setResult({ ok: false, text: errMsg(error) }); return; }
    const msg: Record<string, string> = {
      sent: `Friend request sent to @${name.toLowerCase()}!`,
      accepted: `They'd already asked you — you're now friends with @${name.toLowerCase()}!`,
      already_friends: "You're already friends!",
      already_sent: "You've already sent them a request.",
    };
    setResult({ ok: true, text: msg[data] ?? "Done" });
    setUsername("");
    refresh();
  }

  async function respond(f: FriendRow, accept: boolean) {
    const { error } = await supabase.rpc("respond_friend_request", { _id: f.id, _accept: accept });
    if (error) { toast.error(errMsg(error)); return; }
    refresh();
  }
  async function removeRow(f: FriendRow) {
    const { error } = await supabase.from("friend_requests").delete().eq("id", f.id);
    if (error) { toast.error(errMsg(error)); return; }
    refresh();
  }
  async function message(f: FriendRow) {
    const { data, error } = await supabase.rpc("open_dm", { _other: f.other.id });
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["conversations", uid] });
    navigate({ to: "/app/dm/$conversationId", params: { conversationId: data } });
  }

  const row = (f: FriendRow, actions: ReactNode, sub?: string) => {
    const s = statusOf(f.other);
    return (
      <div key={f.id} className="flex items-center gap-3 rounded-2xl border-t border-border px-3 py-3 first:border-t-0 hover:bg-accent/40">
        <button onClick={() => openProfile(f.other.id)}>
          <Avatar user={f.other} size={40} status={s} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center">
            <button onClick={() => openProfile(f.other.id)} className="font-bold hover:underline">
              {f.other.display_name}
            </button>
            <NameTags user={f.other} />
            <BadgeIcons user={f.other} />
            <span className="ml-2 text-xs text-muted-foreground">@{f.other.username}</span>
          </div>
          <div className="truncate text-sm text-muted-foreground">{sub ?? (f.other.status || STATUS_LABEL[s])}</div>
        </div>
        <div className="flex gap-1.5">{actions}</div>
      </div>
    );
  };

  const tabs: [Tab, string][] = [
    ["online", "Online"],
    ["all", "All"],
    ["pending", incomingCount ? `Pending (${incomingCount})` : "Pending"],
    ["add", "Add Friend"],
  ];

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="mr-2 flex items-center gap-2 font-display font-bold">
            <UsersRound className="h-5 w-5 text-muted-foreground" /> Friends
          </span>
          {tabs.map(([t, label]) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setResult(null);
              }}
              className={cn(
                "rounded-lg px-3 py-1 text-sm font-semibold transition",
                t === "add"
                  ? tab === t
                    ? "bg-transparent text-online"
                    : "bg-online/90 text-background"
                  : tab === t
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </TopBar>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {tab === "add" && (
            <div className="max-w-2xl">
              <h2 className="text-lg font-bold">Add Friend</h2>
              <p className="mt-1 text-sm text-muted-foreground">You can add friends with their Horizon username.</p>
              <div className="mt-4 flex gap-2">
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && add()}
                  placeholder="Enter a username"
                  className="h-12"
                />
                <Button onClick={add} size="lg" className="h-12" disabled={!username.trim()}>
                  <UserPlus /> Send Request
                </Button>
              </div>
              {result && <p className={cn("mt-3 text-sm font-medium", result.ok ? "text-online" : "text-destructive")}>{result.text}</p>}
            </div>
          )}

          {(tab === "online" || tab === "all") && (
            <>
              <div className="mb-2 px-3 text-[11px] font-bold tracking-wider text-muted-foreground">
                {tab === "online" ? "ONLINE" : "ALL FRIENDS"} — {(tab === "online" ? onlineList : accepted).length}
              </div>
              {(tab === "online" ? onlineList : accepted).map((f) =>
                row(
                  f,
                  <>
                    <Button size="icon" variant="panel" onClick={() => message(f)} title="Message">
                      <MessageCircle />
                    </Button>
                    <Button size="icon" variant="panel" onClick={() => removeRow(f)} title="Remove friend">
                      <X />
                    </Button>
                  </>,
                ),
              )}
              {!(tab === "online" ? onlineList : accepted).length && (
                <Empty text={tab === "online" ? "No friends are online right now." : "No friends yet. Use Add Friend to send a request."} />
              )}
            </>
          )}

          {tab === "pending" && (
            <>
              <div className="mb-2 px-3 text-[11px] font-bold tracking-wider text-muted-foreground">PENDING — {pending.length}</div>
              {pending.map((f) =>
                row(
                  f,
                  f.incoming ? (
                    <>
                      <Button size="icon" onClick={() => respond(f, true)} title="Accept">
                        <Check />
                      </Button>
                      <Button size="icon" variant="panel" onClick={() => respond(f, false)} title="Decline">
                        <X />
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="panel" onClick={() => removeRow(f)}>
                      Cancel
                    </Button>
                  ),
                  f.incoming ? "Incoming friend request" : "Outgoing friend request",
                ),
              )}
              {!pending.length && <Empty text="No pending requests." />}
            </>
          )}
        </div>
      </MainPanel>
    </>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-16 flex flex-col items-center text-center text-muted-foreground">
      <div className="text-5xl">🌅</div>
      <p className="mt-3">{text}</p>
    </div>
  );
}
