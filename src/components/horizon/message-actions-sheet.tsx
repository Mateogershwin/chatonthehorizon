import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Copy, Flag, Pencil, Pin, PinOff, Reply, SmilePlus, Trash2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import type { ServerEmoji } from "@/lib/horizon/emojis";
import type { ReactionPick } from "@/lib/horizon/reactions";
import { EmojiGrid } from "./emoji-picker";

/** One-tap reactions at the top of the phone message menu. */
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

export type MessageActions = {
  /** Who sent it and a short preview, shown at the top so you know which message you held. */
  name: string;
  preview: string;
  serverId?: string | null | undefined;
  /** Emoji keys (unicode or custom id) you've already reacted with, so they show as picked. */
  myReactions: string[];
  onReact: (pick: ReactionPick, emoji?: ServerEmoji) => void;
  onReply: () => void;
  onCopy?: (() => void) | undefined;
  onEdit?: (() => void) | undefined;
  pinned?: boolean | undefined;
  onPin?: (() => void) | undefined;
  onReport?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
};

/**
 * The menu you get by pressing and holding a message on a phone (or right-clicking it):
 * react, reply, copy, edit, pin, report and delete, as big buttons.
 */
export function MessageActionsSheet({
  actions,
  onClose,
}: {
  actions: MessageActions | null;
  onClose: () => void;
}) {
  const [view, setView] = useState<"menu" | "emoji" | "delete">("menu");
  const open = !!actions;
  useEffect(() => {
    if (open) setView("menu");
  }, [open]);

  function run(fn: () => void) {
    onClose();
    fn();
  }

  return (
    <Drawer open={open} onOpenChange={(v) => !v && onClose()} shouldScaleBackground={false}>
      <DrawerContent
        className="border-border bg-panel pb-[max(env(safe-area-inset-bottom),0.75rem)]"
        // Let Reply/Edit keep the message box focused instead of jumping focus back.
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {actions && (
          <div className="mx-auto w-full max-w-md px-3 pt-3">
            <DrawerTitle className="truncate text-sm font-bold">{actions.name}</DrawerTitle>
            <DrawerDescription className="mb-3 line-clamp-2 text-xs text-muted-foreground">
              {actions.preview || "Message"}
            </DrawerDescription>

            {view === "menu" && (
              <>
                <div className="mb-3 flex items-center justify-between gap-1.5">
                  {QUICK_REACTIONS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => run(() => actions.onReact({ emoji: e }))}
                      className={cn(
                        "grid h-11 w-11 place-items-center rounded-full text-2xl leading-none transition active:scale-95",
                        actions.myReactions.includes(e)
                          ? "bg-primary/20 ring-1 ring-primary/60"
                          : "bg-sunk",
                      )}
                      aria-label={`React with ${e}`}
                    >
                      {e}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setView("emoji")}
                    className="grid h-11 w-11 place-items-center rounded-full bg-sunk text-muted-foreground transition active:scale-95"
                    aria-label="More reactions"
                  >
                    <SmilePlus className="h-5 w-5" />
                  </button>
                </div>
                <div className="overflow-hidden rounded-2xl bg-sunk">
                  <Row icon={<Reply />} label="Reply" onClick={() => run(actions.onReply)} />
                  {actions.onEdit && (
                    <Row
                      icon={<Pencil />}
                      label="Edit message"
                      onClick={() => run(actions.onEdit!)}
                    />
                  )}
                  {actions.onPin && (
                    <Row
                      icon={actions.pinned ? <PinOff /> : <Pin />}
                      label={actions.pinned ? "Unpin message" : "Pin message"}
                      onClick={() => run(actions.onPin!)}
                    />
                  )}
                  {actions.onCopy && (
                    <Row icon={<Copy />} label="Copy text" onClick={() => run(actions.onCopy!)} />
                  )}
                  {actions.onReport && (
                    <Row
                      icon={<Flag />}
                      label="Report message"
                      danger
                      onClick={() => run(actions.onReport!)}
                    />
                  )}
                  {actions.onDelete && (
                    <Row
                      icon={<Trash2 />}
                      label="Delete message"
                      danger
                      onClick={() => setView("delete")}
                    />
                  )}
                </div>
              </>
            )}

            {view === "emoji" && (
              <>
                <BackButton onClick={() => setView("menu")} />
                <EmojiGrid
                  serverId={actions.serverId}
                  listClassName="max-h-[45vh]"
                  onPick={(p, e) => run(() => actions.onReact(p, e))}
                />
              </>
            )}

            {view === "delete" && (
              <>
                <p className="mb-3 text-sm">Delete this message? This can't be undone.</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setView("menu")}
                    className="h-11 rounded-xl bg-sunk text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => run(actions.onDelete!)}
                    className="h-11 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground"
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function Row({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-12 w-full items-center gap-3 border-b border-border/60 px-4 text-left text-[15px] font-medium last:border-b-0 active:bg-accent [&_svg]:h-5 [&_svg]:w-5",
        danger ? "text-destructive" : "text-foreground [&_svg]:text-muted-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> Back
    </button>
  );
}
