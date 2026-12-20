import { cn } from "@/lib/utils";
import {
  useServerBadgeCount,
  useServerNotify,
  useUnreadDMTotal,
  useUnreadMentions,
  useUnreadMessages,
  type MentionKey,
} from "@/lib/horizon/mentions";

function Pill({
  count,
  mention = false,
  muted = false,
  className,
}: {
  count: number;
  mention?: boolean;
  muted?: boolean;
  className?: string | undefined;
}) {
  if (!count) return null;
  const what = mention ? "mention" : "message";
  const label = `${count} unread ${what}${count === 1 ? "" : "s"}`;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none",
        muted ? "bg-muted text-muted-foreground" : "bg-destructive text-destructive-foreground",
        className,
      )}
      aria-label={label}
      title={label}
    >
      {count > 99 ? "99+" : mention ? `@${count}` : count}
    </span>
  );
}

/** Red @ count of unread mentions in one chat. */
export function MentionBadge({
  mentionKey,
  className,
}: {
  mentionKey: MentionKey;
  className?: string | undefined;
}) {
  return <Pill count={useUnreadMentions(mentionKey)} mention className={className} />;
}

/** Red number of unread messages in a DM or group chat. */
export function UnreadBadge({
  mentionKey,
  className,
}: {
  mentionKey: MentionKey;
  className?: string | undefined;
}) {
  return <Pill count={useUnreadMessages(mentionKey)} className={className} />;
}

/**
 * A server channel's count: a red @ number when someone pinged you, otherwise a grey
 * number of new messages (only when the server is set to "All messages").
 */
export function ChannelUnreadBadge({
  serverId,
  channelId,
  className,
}: {
  serverId: string;
  channelId: string;
  className?: string | undefined;
}) {
  const key: MentionKey = `channel:${channelId}`;
  const mentions = useUnreadMentions(key);
  const messages = useUnreadMessages(key);
  const mode = useServerNotify(serverId);
  if (mode === "none") return null;
  if (mentions) return <Pill count={mentions} mention className={className} />;
  if (mode === "all") return <Pill count={messages} muted className={className} />;
  return null;
}

/** The number in the corner of a server icon, following that server's notification choice. */
export function ServerMentionBadge({
  serverId,
  className,
}: {
  serverId: string;
  className?: string | undefined;
}) {
  return (
    <Pill
      count={useServerBadgeCount(serverId)}
      className={cn("ring-2 ring-background", className)}
    />
  );
}

/** Unread DMs, shown on the Home button so you notice them from inside a server. */
export function HomeUnreadBadge({ className }: { className?: string | undefined }) {
  return <Pill count={useUnreadDMTotal()} className={cn("ring-2 ring-background", className)} />;
}
