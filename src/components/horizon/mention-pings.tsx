import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { emojisAsText } from "@/lib/horizon/emojis";
import { supabase } from "@/integrations/supabase/client";
import { pushIsOnHere } from "@/lib/pwa";
import {
  addUnread,
  getServerNotify,
  isViewingChat,
  loadUnreadMentions,
  canMentionEveryone,
  mentionsEveryone,
  mentionsUser,
  titleWithCount,
  useTotalUnread,
  type MentionKey,
} from "@/lib/horizon/mentions";

interface NewMessage {
  id: string;
  content: string | null;
  author_id: string;
  bot_id: string | null;
  channel_id: string | null;
  conversation_id: string | null;
  created_at?: string;
}

const MESSAGE_COLUMNS = "id, content, author_id, bot_id, channel_id, conversation_id, created_at";
/** How many missed messages to look at when the app opens again. */
const CATCH_UP_LIMIT = 500;

/** Plays a short two-note "ping" without needing a sound file. */
function playPing() {
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.3);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    /* sound is optional */
  }
}

/** Which server each channel belongs to, so we only look it up once. */
const channelInfo = new Map<string, Promise<{ name: string | null; serverId: string | null }>>();
function lookupChannel(channelId: string) {
  let p = channelInfo.get(channelId);
  if (!p) {
    p = Promise.resolve(
      supabase.from("channels").select("name, server_id").eq("id", channelId).maybeSingle(),
    ).then(({ data }) => ({
      name: (data?.name as string | undefined) ?? null,
      serverId: (data?.server_id as string | undefined) ?? null,
    }));
    channelInfo.set(channelId, p);
  }
  return p;
}

/**
 * Listens for new messages the signed-in person can read and keeps the red unread
 * counts up to date: next to each DM, on each channel and on each server icon.
 * An @mention also pings them: a sound, a pop-up with a "View" button, and a desktop
 * notification when allowed. Messages sent while the app was closed are counted
 * when it opens again.
 */
export function useMentionPings(uid: string, username: string, doNotDisturb = false) {
  useUnreadTabTitle();
  const dndRef = useRef(doNotDisturb);
  dndRef.current = doNotDisturb;
  const navigate = useNavigate();
  const nameRef = useRef(username);
  nameRef.current = username;
  const seen = useRef(new Set<string>());
  const navRef = useRef(navigate);
  navRef.current = navigate;
  const handleRef = useRef<(m: NewMessage, silent: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    loadUnreadMentions(uid);
  }, [uid]);

  handleRef.current = async (m: NewMessage, silent: boolean) => {
    if (!m?.id || seen.current.has(m.id)) return;
    seen.current.add(m.id);
    if (m.author_id === uid && !m.bot_id) return;
    const key: MentionKey | null = m.channel_id
      ? `channel:${m.channel_id}`
      : m.conversation_id
        ? `conversation:${m.conversation_id}`
        : null;
    if (!key || isViewingChat(key)) return;

    const channel = m.channel_id ? await lookupChannel(m.channel_id) : null;
    const serverId = channel?.serverId ?? null;
    if (serverId && getServerNotify(serverId) === "none") return;

    const content = emojisAsText(m.content ?? "");
    let everyone = false;
    let mention = !!content && mentionsUser(content, nameRef.current);
    if (!mention && serverId && !m.bot_id && mentionsEveryone(content)) {
      everyone = await everyonePingAllowed(serverId, m.author_id, uid);
      mention = everyone;
    }
    addUnread(key, serverId, mention);
    // Do Not Disturb still counts the ping as unread, it just stays quiet.
    if (!mention || silent || dndRef.current) return;

    const author = m.bot_id
      ? null
      : await supabase.from("profiles").select("display_name").eq("id", m.author_id).maybeSingle();
    const who = m.bot_id ? "A bot" : (author?.data?.display_name ?? "Someone");
    const where = channel?.name ? ` in #${channel.name}` : "";

    const open = () => {
      if (m.channel_id && serverId)
        navRef.current({
          to: "/app/server/$serverId/$channelId",
          params: { serverId, channelId: m.channel_id },
        });
      else if (m.conversation_id)
        navRef.current({
          to: "/app/dm/$conversationId",
          params: { conversationId: m.conversation_id },
        });
    };
    const preview = content.length > 120 ? `${content.slice(0, 117)}…` : content;

    playPing();
    toast(`${who} ${everyone ? "pinged @everyone" : "mentioned you"}${where}`, {
      description: preview,
      action: { label: "View", onClick: open },
      duration: 8000,
    });

    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      document.visibilityState !== "visible" &&
      // With push on, the push notification covers this, so don't show it twice.
      !pushIsOnHere()
    ) {
      try {
        const n = new Notification(
          `${who} ${everyone ? "pinged @everyone" : "mentioned you"}${where}`,
          { body: preview, tag: m.id, icon: "/favicon.png" },
        );
        n.onclick = () => {
          window.focus();
          open();
          n.close();
        };
      } catch {
        /* some browsers only allow notifications from a service worker */
      }
    }
  };

  // Live: every new message while the app is open.
  useEffect(() => {
    const ch = supabase
      .channel(`unread-${uid}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => void handleRef.current(payload.new as NewMessage, false),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid]);

  // Catch up: count what arrived while the app was closed, then remember when we were last here.
  const caughtUp = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || !username || caughtUp.current === uid) return;
    caughtUp.current = uid;
    const lastKey = `horizon-last-online-${uid}`;
    let since: string | null = null;
    try {
      since = localStorage.getItem(lastKey);
    } catch {
      /* no storage, no catch-up */
    }
    const stamp = () => {
      try {
        localStorage.setItem(lastKey, new Date().toISOString());
      } catch {
        /* ignore */
      }
    };
    if (since) {
      void (async () => {
        const { data } = await supabase
          .from("messages")
          .select(MESSAGE_COLUMNS)
          .gt("created_at", since)
          .order("created_at", { ascending: true })
          .limit(CATCH_UP_LIMIT);
        for (const m of (data ?? []) as NewMessage[]) await handleRef.current(m, true);
      })();
    }
    stamp();
    const timer = window.setInterval(stamp, 20_000);
    window.addEventListener("pagehide", stamp);
    document.addEventListener("visibilitychange", stamp);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", stamp);
      document.removeEventListener("visibilitychange", stamp);
      caughtUp.current = null;
    };
  }, [uid, username]);
}

/**
 * Puts the unread count in the browser tab, like "(1) Horizon". Pages set their own
 * titles when you move around, so the count is put back whenever the title changes.
 */
function useUnreadTabTitle() {
  const total = useTotalUnread();
  const totalRef = useRef(total);
  totalRef.current = total;

  useEffect(() => {
    const apply = () => {
      const next = titleWithCount(document.title, totalRef.current);
      if (next !== document.title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = titleWithCount(document.title, 0);
    };
  }, []);

  useEffect(() => {
    const next = titleWithCount(document.title, total);
    if (next !== document.title) document.title = next;
  }, [total]);
}

/** @everyone only pings members of that server, and only when the owner or an Administrator sent it. */
async function everyonePingAllowed(
  serverId: string,
  authorId: string,
  uid: string,
): Promise<boolean> {
  const [server, mine, roles] = await Promise.all([
    supabase.from("servers").select("owner_id").eq("id", serverId).maybeSingle(),
    supabase
      .from("server_members")
      .select("user_id")
      .eq("server_id", serverId)
      .eq("user_id", uid)
      .maybeSingle(),
    supabase
      .from("server_roles")
      .select("id, permissions, server_member_roles(user_id)")
      .eq("server_id", serverId),
  ]);
  if (!mine.data) return false;
  const rows = (roles.data ?? []) as unknown as {
    id: string;
    permissions: string[];
    server_member_roles: { user_id: string }[];
  }[];
  return canMentionEveryone(
    {
      ownerId: (server.data?.owner_id as string | undefined) ?? null,
      roles: rows,
      assignments: rows.flatMap((r) =>
        r.server_member_roles.map((a) => ({ role_id: r.id, user_id: a.user_id })),
      ),
    },
    authorId,
  );
}

/** Asks the browser for desktop notification permission. Must run from a click. */
export async function enableDesktopMentionNotifications(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}
