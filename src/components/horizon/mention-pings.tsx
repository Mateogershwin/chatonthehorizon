import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  addUnreadMention,
  isViewingChat,
  loadUnreadMentions,
  canMentionEveryone,
  mentionsEveryone,
  mentionsUser,
  type MentionKey,
} from "@/lib/horizon/mentions";

interface NewMessage {
  id: string;
  content: string | null;
  author_id: string;
  bot_id: string | null;
  channel_id: string | null;
  conversation_id: string | null;
}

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

/**
 * Listens for new messages the signed-in person can read and pings them when one
 * @mentions their username: a sound, a pop-up with a "View" button, a desktop
 * notification when allowed, and a red @ count on the chat until they open it.
 */
export function useMentionPings(uid: string, username: string) {
  const navigate = useNavigate();
  const nameRef = useRef(username);
  nameRef.current = username;
  const seen = useRef(new Set<string>());

  useEffect(() => {
    loadUnreadMentions(uid);
  }, [uid]);

  useEffect(() => {
    const ch = supabase
      .channel(`mentions-${uid}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const m = payload.new as NewMessage;
          if (!m?.id || seen.current.has(m.id)) return;
          seen.current.add(m.id);
          if (m.author_id === uid && !m.bot_id) return;
          if (!m.content) return;
          if (mentionsUser(m.content, nameRef.current)) void handleMention(m, false);
          else if (m.channel_id && !m.bot_id && mentionsEveryone(m.content))
            void handleMention(m, true);
        },
      )
      .subscribe();

    async function handleMention(m: NewMessage, everyone: boolean) {
      const key: MentionKey | null = m.channel_id
        ? `channel:${m.channel_id}`
        : m.conversation_id
          ? `conversation:${m.conversation_id}`
          : null;
      if (!key || isViewingChat(key)) return;

      const [author, channel] = await Promise.all([
        m.bot_id
          ? Promise.resolve(null)
          : supabase.from("profiles").select("display_name").eq("id", m.author_id).maybeSingle(),
        m.channel_id
          ? supabase.from("channels").select("name, server_id").eq("id", m.channel_id).maybeSingle()
          : Promise.resolve(null),
      ]);
      const who = m.bot_id ? "A bot" : (author?.data?.display_name ?? "Someone");
      const serverId = (channel?.data?.server_id as string | undefined) ?? null;
      if (everyone && (!serverId || !(await everyonePingAllowed(serverId, m.author_id, uid))))
        return;
      const where = channel?.data?.name ? ` in #${channel.data.name}` : "";
      addUnreadMention(key, serverId);

      const open = () => {
        if (m.channel_id && serverId)
          navigate({
            to: "/app/server/$serverId/$channelId",
            params: { serverId, channelId: m.channel_id },
          });
        else if (m.conversation_id)
          navigate({
            to: "/app/dm/$conversationId",
            params: { conversationId: m.conversation_id },
          });
      };
      const preview = m.content!.length > 120 ? `${m.content!.slice(0, 117)}…` : m.content!;

      playPing();
      toast(`${who} ${everyone ? "pinged @everyone" : "mentioned you"}${where}`, {
        description: preview,
        action: { label: "View", onClick: open },
        duration: 8000,
      });

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        document.visibilityState !== "visible"
      ) {
        try {
          const n = new Notification(
            `${who} ${everyone ? "pinged @everyone" : "mentioned you"}${where}`,
            {
              body: preview,
              tag: m.id,
              icon: "/favicon.png",
            },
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
    }

    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid, navigate]);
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
