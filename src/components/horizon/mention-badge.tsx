import { cn } from "@/lib/utils";
import {
  useServerUnreadMentions,
  useUnreadMentions,
  type MentionKey,
} from "@/lib/horizon/mentions";

function Pill({ count, className }: { count: number; className?: string | undefined }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-bold leading-none text-destructive-foreground",
        className,
      )}
      aria-label={`${count} unread mention${count === 1 ? "" : "s"}`}
      title={`${count} unread mention${count === 1 ? "" : "s"}`}
    >
      {count > 99 ? "99+" : `@${count}`}
    </span>
  );
}

export function MentionBadge({
  mentionKey,
  className,
}: {
  mentionKey: MentionKey;
  className?: string | undefined;
}) {
  return <Pill count={useUnreadMentions(mentionKey)} className={className} />;
}

export function ServerMentionBadge({
  serverId,
  className,
}: {
  serverId: string;
  className?: string | undefined;
}) {
  return (
    <Pill
      count={useServerUnreadMentions(serverId)}
      className={cn("ring-2 ring-background", className)}
    />
  );
}
