import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Hash, Lock, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  conversationTitle,
  errMsg,
  uploadAttachment,
  useConversations,
  useMyServers,
} from "@/lib/horizon/data";
import { moderationErrorText } from "@/lib/horizon/moderation";
import { cardFile, CARD_H, CARD_W, drawRecapCard } from "@/lib/horizon/recap-card";
import {
  dayLabel,
  hourLabel,
  isStillCounting,
  peakHour,
  recapTitle,
  recapYear,
  useRecap,
  type Recap,
} from "@/lib/horizon/recap";
import { useHorizon } from "./app-context";

const num = (n: number) => n.toLocaleString("en-GB");
const times = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function HorizonRecap() {
  const { uid } = useHorizon();
  const [year] = useState(() => recapYear());
  const recap = useRecap(uid, year);

  if (recap.isLoading)
    return <p className="py-12 text-center text-muted-foreground">Adding up your {year}…</p>;
  if (recap.error)
    return <p className="py-12 text-center text-destructive">{errMsg(recap.error)}</p>;
  if (!recap.data)
    return (
      <p className="mx-auto max-w-xl rounded-2xl bg-sunk p-6 text-center text-muted-foreground">
        Your recap is almost ready. It switches on once year_recap.sql has been run.
      </p>
    );
  if (!recap.data.messages)
    return (
      <div className="mx-auto max-w-xl rounded-2xl bg-sunk p-6 text-center">
        <h1 className="font-display text-xl font-extrabold">Nothing to look back on yet</h1>
        <p className="mt-1 text-muted-foreground">
          {isStillCounting(year)
            ? "Send your first message before the year ends and your recap starts here."
            : `You didn't send any messages in ${year}. See you at the next one!`}
        </p>
      </div>
    );
  return <RecapView recap={recap.data} />;
}

function RecapView({ recap }: { recap: Recap }) {
  const { me } = useHorizon();
  const canvas = useRef<HTMLCanvasElement>(null);
  // Names of other people and servers are only on the card when you choose to put them there.
  const [showServer, setShowServer] = useState(false);
  const [showFriend, setShowFriend] = useState(false);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const { display_name, username, avatar_url } = me;
  const title = recapTitle(recap);

  useEffect(() => {
    let live = true;
    setReady(false);
    // Drawn off screen first, so an older drawing that finishes late can't replace a newer one.
    const next = document.createElement("canvas");
    drawRecapCard(next, recap, { display_name, username, avatar_url }, { showServer, showFriend })
      .then(() => {
        const el = canvas.current;
        if (!live || !el) return;
        el.width = CARD_W;
        el.height = CARD_H;
        el.getContext("2d")?.drawImage(next, 0, 0);
        setReady(true);
      })
      .catch((e) => live && toast.error(errMsg(e)));
    return () => {
      live = false;
    };
  }, [recap, display_name, username, avatar_url, showServer, showFriend]);

  async function picture() {
    if (!canvas.current) throw new Error("The card isn't ready yet");
    return cardFile(canvas.current, recap.year);
  }
  async function save() {
    try {
      const file = await picture();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    const probe = new File([""], "card.png", { type: "image/png" });
    setCanShare(!!navigator.canShare?.({ files: [probe] }));
  }, []);
  async function share() {
    try {
      await navigator.share({ files: [await picture()], title: `My ${recap.year} on Horizon` });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast.error(errMsg(e));
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-[380px] space-y-3">
        <canvas
          ref={canvas}
          width={CARD_W}
          height={CARD_H}
          role="img"
          aria-label={`Your ${recap.year} card: ${title.name}, ${times(recap.messages, "message")} sent`}
          className={cn("w-full rounded-3xl transition-opacity", !ready && "opacity-40")}
        />
        <div className="space-y-2 rounded-2xl bg-sunk p-3 text-sm">
          {recap.top_server && (
            <Toggle label="Show my top server" checked={showServer} onChange={setShowServer} />
          )}
          {recap.top_friend && (
            <Toggle
              label="Show who I chatted with most"
              checked={showFriend}
              onChange={setShowFriend}
            />
          )}
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Only you can see this page. Others see
            the card when you send it to them.
          </p>
        </div>
        <Button className="w-full" disabled={!ready} onClick={() => setSending(true)}>
          <Send className="h-4 w-4" /> Send in Horizon
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={!ready} onClick={save}>
            <Download className="h-4 w-4" /> Save picture
          </Button>
          {canShare && (
            <Button variant="secondary" className="flex-1" disabled={!ready} onClick={share}>
              <Share2 className="h-4 w-4" /> Share
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">
            Your {recap.year} on Horizon
          </h1>
          <p className="mt-1 text-muted-foreground">
            You sent {times(recap.messages, "message")} on {times(recap.active_days, "day")}.
            {isStillCounting(recap.year) && " It keeps counting until the end of 31 December."}
          </p>
        </div>
        <HoursChart hours={recap.hours} />
        <Facts recap={recap} />
        <p className="text-xs text-muted-foreground">
          Deleted messages aren't counted. Glomes are the ones Horizon kept a record of: rewards,
          games, codes and gifts, but not early daily check-ins or Glomes given by admins. Voice
          time isn't recorded.
        </p>
      </div>
      {sending && (
        <SendDialog year={recap.year} picture={picture} onClose={() => setSending(false)} />
      )}
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function HoursChart({ hours }: { hours: number[] }) {
  const peak = peakHour(hours);
  const top = Math.max(1, ...hours);
  return (
    <section className="rounded-2xl bg-sunk p-4">
      <h2 className="font-display font-bold">You chat most around {hourLabel(peak)}</h2>
      <p className="text-xs text-muted-foreground">Messages sent in each hour of the day</p>
      <div className="mt-8 flex h-32 items-end gap-0.5 border-b border-border" aria-hidden="true">
        {hours.map((n, h) => (
          <div key={h} className="group relative flex h-full flex-1 items-end">
            <div
              className={cn(
                "w-full rounded-t",
                h === peak ? "bg-sun" : "bg-primary group-hover:brightness-125",
              )}
              style={{ height: n ? `max(3px, ${(n / top) * 100}%)` : 0 }}
            />
            <span
              className={cn(
                "pointer-events-none absolute -top-7 z-10 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-0.5 text-xs group-hover:block",
                h < 5 ? "left-0" : h > 18 ? "right-0" : "left-1/2 -translate-x-1/2",
              )}
            >
              {hourLabel(h)}: <b>{num(n)}</b>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-4 text-[11px] text-muted-foreground" aria-hidden="true">
        {[0, 6, 12, 18].map((h) => (
          <span key={h}>{hourLabel(h)}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Messages sent in each hour of the day</caption>
        <tbody>
          {hours.map((n, h) => (
            <tr key={h}>
              <th scope="row">{hourLabel(h)}</th>
              <td>{n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Facts({ recap: r }: { recap: Recap }) {
  const emoji = r.top_emoji;
  const facts: [string, React.ReactNode, string?][] = [];
  if (r.busiest_day)
    facts.push([
      "Busiest day",
      dayLabel(r.busiest_day.day),
      times(r.busiest_day.messages, "message"),
    ]);
  if (r.longest_streak > 1)
    facts.push(["Longest streak", `${r.longest_streak} days`, "chatting every day"]);
  if (r.top_server)
    facts.push(["Top server", r.top_server.name, times(r.top_server.messages, "message")]);
  if (r.top_friend)
    facts.push([
      "Most chatted with",
      r.top_friend.name,
      `${times(r.top_friend.messages, "message")} between you`,
    ]);
  if (r.glomes) facts.push(["Glomes collected", num(r.glomes)]);
  if (r.new_items) facts.push(["New items", num(r.new_items), "decorations, effects and more"]);
  if (emoji)
    facts.push([
      "Favourite reaction",
      emoji.image_url ? (
        <img src={emoji.image_url} alt={`:${emoji.name}:`} className="h-7 w-7 object-contain" />
      ) : (
        emoji.emoji
      ),
      `used ${times(emoji.count, "time")}`,
    ]);
  if (r.reactions_received) facts.push(["Reactions received", num(r.reactions_received)]);
  if (r.new_friends) facts.push(["New friends", num(r.new_friends)]);
  if (r.calls_started) facts.push(["Calls started", num(r.calls_started), "in DMs and groups"]);
  if (r.games_played) facts.push(["Minigames finished", num(r.games_played)]);
  if (r.gifts_sent) facts.push(["Gifts sent", num(r.gifts_sent)]);
  return (
    <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
      {facts.map(([label, value, note]) => (
        <div key={label} className="min-w-0 border-t border-border py-3">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="truncate font-display text-lg font-bold">{value}</dd>
          {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

interface Target {
  key: string;
  name: string;
  place: string;
  row: { channel_id: string } | { conversation_id: string };
}

function SendDialog({
  year,
  picture,
  onClose,
}: {
  year: number;
  picture: () => Promise<File>;
  onClose: () => void;
}) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const convos = useConversations(uid);
  const servers = useMyServers(uid);
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = (servers.data ?? []).map((s) => s.id);
  const channels = useQuery({
    queryKey: ["recap-channels", uid, ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("channels")
        .select("id, name, kind, server_id")
        .in("server_id", ids)
        .eq("kind", "text")
        .order("position");
      if (error) throw error;
      return data ?? [];
    },
  });

  const targets = useMemo<Target[]>(() => {
    const chats = (convos.data ?? []).map((c) => ({
      key: `d${c.id}`,
      name: conversationTitle(c, uid),
      place: c.is_group ? "Group chat" : "Direct message",
      row: { conversation_id: c.id },
    }));
    const rooms = (servers.data ?? []).flatMap((s) =>
      (channels.data ?? [])
        .filter((ch) => ch.server_id === s.id)
        .map((ch) => ({
          key: `c${ch.id}`,
          name: ch.name,
          place: s.name,
          row: { channel_id: ch.id },
        })),
    );
    const q = find.trim().toLowerCase();
    return [...chats, ...rooms].filter((t) => `${t.name} ${t.place}`.toLowerCase().includes(q));
  }, [convos.data, servers.data, channels.data, find, uid]);

  async function send() {
    if (!picked || busy) return;
    setBusy(true);
    try {
      const file = await picture();
      const url = await uploadAttachment(uid, file);
      const { error } = await supabase.from("messages").insert({
        ...picked.row,
        author_id: uid,
        content: `My ${year} on Horizon ☀️`,
        attachment_url: url,
        attachment_name: file.name,
        attachment_type: file.type,
        attachment_size: file.size,
      } as never);
      if (error) throw error;
      const [kind, id] =
        "channel_id" in picked.row
          ? ["channel", picked.row.channel_id]
          : ["conversation", picked.row.conversation_id];
      qc.invalidateQueries({ queryKey: ["messages", kind, id] });
      toast.success(`Card sent to ${picked.name}`);
      onClose();
    } catch (e) {
      toast.error(moderationErrorText(e) ?? errMsg(e));
      setBusy(false);
    }
  }

  const loading = convos.isLoading || servers.isLoading || channels.isLoading;
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>Send your card</DialogTitle>
          <DialogDescription>Everyone in the chat you pick will see it.</DialogDescription>
        </DialogHeader>
        <Input
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder="Find a friend or channel"
          aria-label="Find a friend or channel"
        />
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {targets.map((t) => (
            <button
              key={t.key}
              aria-pressed={picked?.key === t.key}
              onClick={() => setPicked(t)}
              className={cn(
                "flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm",
                picked?.key === t.key
                  ? "border-primary bg-accent"
                  : "border-transparent hover:bg-accent",
              )}
            >
              {"channel_id" in t.row && <Hash className="h-4 w-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
              <span className="max-w-[45%] truncate text-xs text-muted-foreground">{t.place}</span>
            </button>
          ))}
          {!targets.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {loading
                ? "Loading your chats…"
                : find
                  ? "No chats match that."
                  : "Add a friend or join a server first."}
            </p>
          )}
        </div>
        <Button disabled={!picked || busy} onClick={send}>
          {busy ? "Sending…" : picked ? `Send to ${picked.name}` : "Pick a chat"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
