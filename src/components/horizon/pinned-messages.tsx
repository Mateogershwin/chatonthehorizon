import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { errMsg, PinsNotReadyError, requestJumpToMessage, setMessagePinned, usePinnedMessages, type MessageRow } from "@/lib/horizon/data";
import { SERVER_BOTS } from "@/lib/server-settings";
import { TRIVIA_BOT } from "@/lib/horizon/daily-trivia";
import { GIVEAWAY_BOT } from "@/lib/horizon/giveaways";
import { LEVELS_BOT } from "@/lib/horizon/levels";
import { customBotIdFromMessage, type CustomBot } from "@/lib/custom-bots";
import { Avatar, StyledName } from "./cosmetics";
import { attachmentLabel } from "@/lib/horizon/message-preview";
import { emojisAsText } from "@/lib/horizon/emojis";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function botName(botId: string | null, customBots: CustomBot[]) {
  if (!botId) return undefined;
  const customId = customBotIdFromMessage(botId);
  if (customId) {
    const b = customBots.find((x) => x.id === customId);
    return { name: b?.name ?? "Bot", emoji: b?.emoji ?? "🤖" };
  }
  if (botId === TRIVIA_BOT.id) return { name: TRIVIA_BOT.name, emoji: TRIVIA_BOT.emoji };
  if (botId === GIVEAWAY_BOT.id) return { name: GIVEAWAY_BOT.name, emoji: GIVEAWAY_BOT.emoji };
  if (botId === LEVELS_BOT.id) return { name: LEVELS_BOT.name, emoji: LEVELS_BOT.emoji };
  const b = SERVER_BOTS.find((x) => x.id === botId);
  return b ? { name: b.name, emoji: b.emoji } : { name: "Bot", emoji: "🤖" };
}

/**
 * The pin button in a chat's top bar. Opens the list of pinned messages for a server channel or DM/group.
 * Clicking one jumps to it in the chat; people allowed to pin can unpin from here too.
 */
export function PinnedMessagesButton({
  target,
  canUnpin,
  customBots = [],
}: {
  target: { kind: "channel" | "conversation"; id: string };
  canUnpin: boolean;
  customBots?: CustomBot[] | undefined;
}) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  // Load as soon as the chat opens, so the count shows on the button.
  const pins = usePinnedMessages(target);
  const list = pins.data ?? [];
  const notReady = pins.error instanceof PinsNotReadyError;

  async function unpin(m: MessageRow) {
    try {
      await setMessagePinned(m.id, false);
      qc.invalidateQueries({ queryKey: ["pinned-messages", target.kind, target.id] });
      qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="panel" title="Pinned messages" aria-label="Pinned messages" className="relative">
          <Pin className="h-4 w-4" />
          {list.length > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {list.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] rounded-2xl border-border bg-panel p-0">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Pin className="h-4 w-4 text-primary" />
          <span className="font-display font-bold">Pinned messages</span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {pins.isLoading && <p className="p-4 text-center text-sm text-muted-foreground">Loading…</p>}
          {notReady && (
            <p className="p-4 text-center text-sm text-muted-foreground">Pinned messages are almost ready. They need a quick database update first.</p>
          )}
          {pins.error && !notReady && <p className="p-4 text-center text-sm text-destructive">{errMsg(pins.error)}</p>}
          {!pins.isLoading && !pins.error && list.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-sunk">
                <Pin className="h-5 w-5" />
              </div>
              No pinned messages yet.
              <br />
              {canUnpin ? "Hover a message and press the pin to pin it." : "Important messages pinned here will show up in this list."}
            </div>
          )}
          {list.map((m) => {
            const bot = botName(m.bot_id, customBots);
            const preview = emojisAsText(m.content ?? "").trim() || (m.attachment_url ? attachmentLabel(m) : "");
            return (
              <div key={m.id} className="group relative mb-1 rounded-xl border border-border bg-sunk/60 p-2.5 hover:bg-accent/40">
                <button
                  type="button"
                  className="block w-full text-left"
                  title="Jump to message"
                  onClick={() => {
                    setOpen(false);
                    requestJumpToMessage(m.id);
                  }}
                >
                  <div className="flex items-center gap-2 pr-7">
                    {bot ? <span className="text-base">{bot.emoji}</span> : <Avatar user={m.author} size={22} />}
                    <span className="min-w-0 truncate text-sm font-semibold">
                      {bot ? bot.name : <StyledName style={m.author?.name_style}>{m.author?.display_name ?? "Someone"}</StyledName>}
                    </span>
                    <time className="flex-none text-[11px] text-muted-foreground">{fmtDate(m.created_at)}</time>
                  </div>
                  <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-sm">{preview}</p>
                  {m.attachment_url && m.attachment_type?.startsWith("image/") && (
                    <img src={m.attachment_url} alt={m.attachment_name ?? "image"} className="mt-1.5 max-h-32 rounded-lg border border-border object-contain" loading="lazy" />
                  )}
                </button>
                {canUnpin && (
                  <button
                    type="button"
                    onClick={() => unpin(m)}
                    className="absolute right-2 top-2 rounded-lg p-1 text-muted-foreground hover:text-destructive"
                    title="Unpin message"
                    aria-label="Unpin message"
                  >
                    <PinOff className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
