import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, CornerUpLeft, Gift, FileText, Flag, Paperclip, Pencil, Pin, PinOff, Reply, SendHorizonal, SmilePlus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Avatar, BadgeIcons, NameTags, StyledName } from "./cosmetics";
import { BirthdayTag } from "./birthday-art";
import { useHorizon } from "./app-context";
import { editMessage, errMsg, highestRoleFor, isMissingReplyColumn, JUMP_TO_MESSAGE_EVENT, setMessagePinned, MAX_FILE_BYTES, MAX_FILE_LABEL, uploadAttachment, useMessages, useQuotedMessages, type ChatTarget, type HUser, type MessageRow, type RoleAssignment, type ServerRole } from "@/lib/horizon/data";
import { findNameplate } from "@/lib/cosmetics";
import { getCommunityCosmetic, useCommunityCosmeticsVersion } from "@/lib/community-cosmetics";
import { SERVER_BOTS } from "@/lib/server-settings";
import { customBotIdFromMessage, type CustomBot } from "@/lib/custom-bots";
import { useTyping } from "@/lib/horizon/typing";
import { GIF_TYPE, isGifNotAllowedYet, isGiphyLink, type GifResult } from "@/lib/horizon/gifs";
import { STICKER_TYPE, type Sticker } from "@/lib/horizon/stickers";
import { attachmentLabel } from "@/lib/horizon/message-preview";
import { GifStickerPicker } from "./gif-sticker-picker";
import { ScheduleButton, ScheduledBar } from "./scheduled-messages";
import { CustomEmoji, EmojiPicker, useMyEmojiList } from "./emoji-picker";
import { activeEmojiQuery, emojiIdsIn, emojisAsText, encodeEmojis, isEmojiOnly, matchEmojis, splitEmojis, useEmojisById, type ServerEmoji } from "@/lib/horizon/emojis";
import { groupReactions, toggleReaction, useReactions, type ReactionGroup, type ReactionPick } from "@/lib/horizon/reactions";
import { PollCard, PollCreateDialog } from "./polls";
import { GiveawayCard, GiveawayCreateDialog } from "./giveaways";
import { GIVEAWAY_BOT, GIVEAWAY_TYPE, startGiveaway, useGiveawayStates, type GiveawayDraft } from "@/lib/horizon/giveaways";
import { TriviaCard } from "./daily-trivia";
import { TRIVIA_BOT, TRIVIA_TYPE, useTriviaStates } from "@/lib/horizon/daily-trivia";
import { LEVELS_BOT } from "@/lib/horizon/levels";
import { ChatLevelChip } from "./server-levels";
import { createPoll, POLL_TYPE, usePolls, type PollDraft } from "@/lib/horizon/polls";
import { onJumpRequest, peekJump, takeJump } from "@/lib/horizon/search";
import { moderationErrorText } from "@/lib/horizon/moderation";
import { ReportDialog } from "./moderation";
import { MessageActionsSheet, type MessageActions } from "./message-actions-sheet";
import { useLongPress } from "@/hooks/use-long-press";
import { activeMentionQuery, canMentionEveryone, clearUnreadMentions, EVERYONE, insertMention, matchMembers, mentionsEveryone, mentionsUser, setViewingChat, splitMentions, type MentionKey } from "@/lib/horizon/mentions";
import { isFestiveMessage, snowBurst } from "./christmas-snow";

function fmtTime(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? `Today at ${t}` : `${d.toLocaleDateString()} ${t}`;
}

/** Name and emoji for a bot message: a built-in bot, a server's custom bot, or a bot that was deleted. */
function botFor(botId: string | null, customBots: CustomBot[]): { name: string; emoji: string } | undefined {
  if (!botId) return undefined;
  const customId = customBotIdFromMessage(botId);
  if (customId) {
    const custom = customBots.find((b) => b.id === customId);
    return custom ? { name: custom.name, emoji: custom.emoji } : { name: "Bot", emoji: "🤖" };
  }
  if (botId === TRIVIA_BOT.id) return TRIVIA_BOT;
  if (botId === GIVEAWAY_BOT.id) return GIVEAWAY_BOT;
  if (botId === LEVELS_BOT.id) return LEVELS_BOT;
  return SERVER_BOTS.find((candidate) => candidate.id === botId);
}

export function ChatView({
  target,
  placeholder,
  canModerate,
  empty,
  serverRoles = [],
  roleAssignments = [],
  customBots = [],
  members = [],
  serverOwnerId,
  serverId,
}: {
  target: ChatTarget;
  placeholder: string;
  canModerate?: boolean | undefined;
  empty?: ReactNode | undefined;
  serverRoles?: ServerRole[] | undefined;
  roleAssignments?: RoleAssignment[] | undefined;
  customBots?: CustomBot[] | undefined;
  /** People who can be @mentioned here (server members or DM members). */
  members?: HUser[] | undefined;
  /** Set in server channels: the owner and Administrators can ping @everyone. */
  serverOwnerId?: string | null | undefined;
  /** Set in server chats, so that server's stickers come first in the sticker picker. */
  serverId?: string | null | undefined;
}) {
  const { uid, me, openProfile, roles } = useHorizon();
  // Set when a search result is older than the loaded messages: loads everything from it onwards.
  const [since, setSince] = useState<{ targetId: string; at: string } | null>(null);
  const messages = useMessages(target, since?.targetId === target.id ? since.at : null);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [replyingTo, setReplyingTo] = useState<MessageRow | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);
  // The press-and-hold menu for phones (also right-click on a computer).
  const [actionsFor, setActionsFor] = useState<MessageActions | null>(null);
  const longPress = useLongPress();
  const [pollOpen, setPollOpen] = useState(false);
  const [giveawayOpen, setGiveawayOpen] = useState(false);
  const [emojiQuery, setEmojiQuery] = useState<{ query: string; start: number } | null>(null);
  const [emojiIndex, setEmojiIndex] = useState(0);
  const myEmojis = useMyEmojiList();
  // A forum post's mentions count toward its forum channel.
  const mentionKey: MentionKey = target.kind === "post" ? `channel:${target.channelId}` : `${target.kind}:${target.id}`;
  const { typingLine, notifyTyping, notifyStopped } = useTyping(`${target.kind}:${target.id}`, uid, me?.display_name || me?.username || "Someone");

  // While this chat is open, mentions here count as read.
  useEffect(() => {
    setViewingChat(mentionKey);
    clearUnreadMentions(mentionKey);
    const onVisible = () => {
      if (document.visibilityState === "visible") clearUnreadMentions(mentionKey);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      setViewingChat(null);
    };
  }, [mentionKey]);

  // Everyone who has posted here can be mentioned too, even if no member list was passed.
  const authors = (messages.data ?? []).filter((m) => !m.bot_id).map((m) => m.author);
  const mentionable = [...members, ...authors];
  const byUsername = new Map(mentionable.filter((u) => u?.username).map((u) => [u.username.toLowerCase(), u]));
  const isServerChat = target.kind !== "conversation";
  const mayPingEveryone = (userId: string) =>
    isServerChat && canMentionEveryone({ ownerId: serverOwnerId, roles: serverRoles, assignments: roleAssignments }, userId);
  const iCanPingEveryone = mayPingEveryone(uid);
  const showEveryone = !!mention && iCanPingEveryone && EVERYONE.startsWith(mention.query);
  const suggestions = mention ? matchMembers(mentionable, mention.query, uid, showEveryone ? 7 : 8) : [];
  const optionCount = suggestions.length + (showEveryone ? 1 : 0);

  function updateMention(value: string, caret: number | null) {
    const next = caret == null ? null : activeMentionQuery(value, caret);
    setMention(next);
    if (next?.query !== mention?.query) setMentionIndex(0);
    const nextEmoji = caret == null ? null : activeEmojiQuery(value, caret);
    setEmojiQuery(nextEmoji);
    if (nextEmoji?.query !== emojiQuery?.query) setEmojiIndex(0);
  }

  // The :word must still be in the box as typed (not already finished by picking an emoji).
  const emojiQueryLive =
    !!emojiQuery &&
    text.slice(emojiQuery.start, emojiQuery.start + emojiQuery.query.length + 1).toLowerCase() === `:${emojiQuery.query}` &&
    !/[A-Za-z0-9_:]/.test(text.charAt(emojiQuery.start + emojiQuery.query.length + 1));
  const emojiSuggestions = emojiQuery && emojiQueryLive && !mention ? matchEmojis(myEmojis.emojis, emojiQuery.query, serverId) : [];

  /** Finishes the :name being typed with the picked emoji. */
  function pickEmojiSuggestion(e: ServerEmoji) {
    const el = inputRef.current;
    if (!emojiQuery || !el) return;
    const caret = el.selectionStart ?? text.length;
    const insert = `:${e.name}: `;
    const next = text.slice(0, emojiQuery.start) + insert + text.slice(caret);
    setText(next.slice(0, 2000));
    setEmojiQuery(null);
    const at = emojiQuery.start + insert.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at, at);
    });
  }

  /** Puts an emoji from the 😀 picker where the caret is. Custom ones go in as :name:. */
  function insertEmoji(p: ReactionPick, e?: ServerEmoji) {
    const el = inputRef.current;
    const piece = "custom" in p ? `:${e?.name ?? ""}:` : p.emoji;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const before = text.slice(0, start);
    const pad = before && !/\s$/.test(before) && "custom" in p ? " " : "";
    const insert = pad + piece + ("custom" in p ? " " : "");
    setText((text.slice(0, start) + insert + text.slice(end)).slice(0, 2000));
    const at = start + insert.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at, at);
    });
  }

  function pickMention(name: string) {
    const el = inputRef.current;
    if (!mention || !el) return;
    const caret = el.selectionStart ?? text.length;
    const next = insertMention(text, mention.start, caret, name);
    setText(next.text);
    setMention(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }

  // Jump to the newest message whenever one arrives (yours or someone else's) or you open a chat.
  // Keyed on the last message id, since the list is capped at 150 and its length stops changing.
  const lastId = messages.data?.at(-1)?.id;
  const stickToBottom = useRef(true);
  const lastScrollTop = useRef(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = true;
    el.scrollTop = el.scrollHeight;
  }, [lastId, target.id]);

  // Someone else says "Merry Christmas" while you're in the chat: it snows harder for a moment.
  const seenLast = useRef<{ target: string; id: string | undefined } | null>(null);
  useEffect(() => {
    const prev = seenLast.current;
    seenLast.current = { target: target.id, id: lastId };
    if (!prev || prev.target !== target.id || !prev.id || prev.id === lastId) return;
    const last = messages.data?.at(-1);
    if (last && last.author_id !== uid && isFestiveMessage(last.content ?? "")) snowBurst();
  }, [lastId, target.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Images and embeds load after the first scroll and push the newest message out of view.
  // While you're at the bottom, stay there as they grow.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stickToBottom.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [messages.data, target.id]);

  useEffect(() => {
    inputRef.current?.focus();
    setReplyingTo(null);
  }, [target.id]);

  // The pinned messages list asks the chat to jump to a message.
  const jumpRef = useRef(jumpTo);
  jumpRef.current = jumpTo;
  useEffect(() => {
    const onJump = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === "string") jumpRef.current(id);
    };
    window.addEventListener(JUMP_TO_MESSAGE_EVENT, onJump);
    return () => window.removeEventListener(JUMP_TO_MESSAGE_EVENT, onJump);
  }, []);

  function startReply(m: MessageRow) {
    setEditing(null);
    setReplyingTo(m);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  /** Scrolls to the message a reply quotes and makes it glow for a moment. */
  function jumpTo(id: string) {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-message-id="${id}"]`);
    if (!el) { toast("That message is too far back to jump to."); return; }
    stickToBottom.current = false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashId(id);
    window.setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 1600);
  }

  // Jump to a search result once this chat has loaded it. If it's older than what's loaded, load back to it first.
  const [jumpTick, setJumpTick] = useState(0);
  useEffect(() => onJumpRequest(() => setJumpTick((n) => n + 1)), []);
  const loadedBack = useRef<string | null>(null);
  useEffect(() => {
    if (!messages.data || messages.isFetching) return;
    const want = peekJump();
    if (!want || want.targetId !== target.id) return;
    if (messages.data.some((m) => m.id === want.messageId)) {
      takeJump(target.id);
      loadedBack.current = null;
      requestAnimationFrame(() => jumpTo(want.messageId));
      return;
    }
    if (loadedBack.current !== want.messageId) {
      loadedBack.current = want.messageId;
      setSince({ targetId: target.id, at: want.createdAt });
      return;
    }
    takeJump(target.id);
    loadedBack.current = null;
    toast("Couldn't find that message here. It may have been deleted.");
  }, [messages.data, messages.isFetching, target.id, jumpTick]);

  async function send() {
    const content = text.trim();
    if ((!content && !file) || sending) return;
    setSending(true);
    stickToBottom.current = true;
    const row = targetRow();
    let att = {};
    if (file) {
      try {
        const url = await uploadAttachment(uid, file);
        att = { attachment_url: url, attachment_name: file.name.slice(0, 200), attachment_type: file.type || null, attachment_size: file.size };
      } catch (e) { setSending(false); toast.error(errMsg(e)); return; }
    }
    const error = await insertMessage({ ...row, ...att, author_id: uid, content: encodeEmojis(content, myEmojis.emojis, serverId).slice(0, 2000) });
    setSending(false);
    if (error) { toast.error(moderationErrorText(error) ?? errMsg(error)); return; }
    setReplyingTo(null);
    notifyStopped();
    if (isFestiveMessage(content)) snowBurst();
    if (mentionsEveryone(content) && isServerChat && !iCanPingEveryone)
      toast("Only the server owner and admins can ping @everyone, so nobody was pinged.");
    setText("");
    setMention(null);
    setEmojiQuery(null);
    setFile(null);
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
  }

  // Scheduled messages work in text channels, DMs and groups (not forum posts).
  const scheduleTarget = target.kind === "post" ? null : { kind: target.kind, id: target.id };
  const encodeForSend = (t: string) => encodeEmojis(t, myEmojis.emojis, serverId);

  function targetRow() {
    return target.kind === "channel" ? { channel_id: target.id }
      : target.kind === "post" ? { channel_id: target.channelId, post_id: target.id }
      : { conversation_id: target.id };
  }

  /** Sends one message, as a reply when one is being written. Returns the error, if any. */
  async function insertMessage(base: Record<string, unknown>) {
    const replyTo = replyingTo && list.some((x) => x.id === replyingTo.id) ? replyingTo.id : null;
    // reply_to_id isn't in the generated table types until the database update is run.
    const insert = (payload: Record<string, unknown>) => supabase.from("messages").insert(payload as never);
    let { error } = await insert(replyTo ? { ...base, reply_to_id: replyTo } : base);
    if (error && replyTo && isMissingReplyColumn(error)) {
      // The database update for replies hasn't been run yet, so send it as a normal message.
      ({ error } = await insert(base));
      if (!error) toast("Replies are almost ready. They need a quick database update, so this was sent as a normal message.");
    }
    return error;
  }

  /** Sends a GIF or sticker straight away as its own message. Whatever is typed stays in the box. */
  async function sendMedia(att: { attachment_url: string; attachment_name: string; attachment_type: string }, kind: "gif" | "sticker") {
    if (sending) return;
    setSending(true);
    stickToBottom.current = true;
    const error = await insertMessage({ ...targetRow(), ...att, attachment_size: null, author_id: uid, content: "" });
    setSending(false);
    if (error) {
      if (kind === "gif" && isGifNotAllowedYet(error)) toast("GIFs are almost ready. They need a quick database update first.");
      else toast.error(moderationErrorText(error) ?? errMsg(error));
      return;
    }
    setReplyingTo(null);
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function sendGif(g: GifResult) {
    if (!isGiphyLink(g.url)) { toast.error("That GIF can't be sent"); return; }
    void sendMedia({ attachment_url: g.url, attachment_name: g.title.slice(0, 200), attachment_type: GIF_TYPE }, "gif");
  }

  function sendSticker(st: Sticker) {
    void sendMedia({ attachment_url: st.image_url, attachment_name: st.name.slice(0, 200), attachment_type: STICKER_TYPE }, "sticker");
  }

  /** Posts a poll as its own message. Throws (after telling the person) if it couldn't be posted. */
  async function postPoll(draft: PollDraft) {
    stickToBottom.current = true;
    try {
      await createPoll({ ...targetRow(), author_id: uid }, draft);
    } catch (e) {
      toast.error(moderationErrorText(e) ?? errMsg(e));
      throw e;
    }
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    qc.invalidateQueries({ queryKey: ["polls"] });
  }

  /** Starts a Glome code giveaway in this server channel. Throws (after telling the person) if it couldn't start. */
  async function postGiveaway(draft: GiveawayDraft) {
    if (target.kind !== "channel") return;
    stickToBottom.current = true;
    try {
      await startGiveaway(target.id, draft);
    } catch (e) {
      toast.error(moderationErrorText(e) ?? errMsg(e));
      throw e;
    }
    toast.success("Giveaway started! 🎁");
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    qc.invalidateQueries({ queryKey: ["giveaways"] });
  }

  async function remove(m: MessageRow) {
    const { error } = await supabase.from("messages").delete().eq("id", m.id);
    if (error) { toast.error(errMsg(error)); return; }
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
  }

  async function togglePin(m: MessageRow) {
    const pin = !m.pinned_at;
    try {
      await setMessagePinned(m.id, pin);
      toast(pin ? "Message pinned" : "Message unpinned");
      qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
      qc.invalidateQueries({ queryKey: ["pinned-messages", target.kind, target.id] });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function saveEdit(m: MessageRow) {
    if (!editing || savingEdit) return;
    const content = editing.text.trim();
    if (content === emojisAsText(m.content).trim()) { setEditing(null); return; }
    if (!content && !m.attachment_url) { toast.error("A message can't be empty. Delete it instead."); return; }
    setSavingEdit(true);
    try {
      await editMessage(m.id, encodeEmojis(content, myEmojis.emojis, serverId).slice(0, 2000));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    } catch (e) {
      toast.error(moderationErrorText(e) ?? errMsg(e));
    } finally {
      setSavingEdit(false);
    }
  }

  const list = messages.data ?? [];
  const byId = new Map(list.map((m) => [m.id, m]));
  const quoted = useQuotedMessages(list.flatMap((m) => (m.reply_to_id && !byId.has(m.reply_to_id) ? [m.reply_to_id] : [])));
  for (const q of quoted.data ?? []) if (!byId.has(q.id)) byId.set(q.id, q);
  const polls = usePolls(list.filter((m) => m.attachment_type === POLL_TYPE).map((m) => m.id));
  const pollById = new Map((polls.data ?? []).map((p) => [p.message_id, p]));
  const trivia = useTriviaStates(list.filter((m) => m.attachment_type === TRIVIA_TYPE && m.bot_id === TRIVIA_BOT.id).map((m) => m.id));
  const triviaById = new Map((trivia.data ?? []).map((t) => [t.message_id, t]));
  const giveaways = useGiveawayStates(list.filter((m) => m.attachment_type === GIVEAWAY_TYPE && m.bot_id === GIVEAWAY_BOT.id).map((m) => m.id));
  const giveawayById = new Map((giveaways.data ?? []).map((g) => [g.message_id, g]));
  const reactions = useReactions(list.map((m) => m.id));
  // Custom emojis used in messages or reactions here that aren't from your own servers.
  const knownEmojis = new Map(myEmojis.emojis.map((e) => [e.id, e]));
  const unknownEmojiIds = [
    ...emojiIdsIn([...list.map((m) => m.content), ...[...byId.values()].map((m) => m.content)]),
    ...[...(reactions.data?.byMessage.values() ?? [])].flat().flatMap((r) => (r.emoji_id ? [r.emoji_id] : [])),
  ].filter((id) => !knownEmojis.has(id));
  const otherEmojis = useEmojisById(unknownEmojiIds);
  for (const e of otherEmojis.data ?? []) knownEmojis.set(e.id, e);

  async function react(m: MessageRow, pick: ReactionPick, mine: boolean) {
    try {
      await toggleReaction(m.id, uid, pick, mine);
      qc.invalidateQueries({ queryKey: ["reactions"] });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const nameFor = (m: MessageRow) => botFor(m.bot_id, customBots)?.name ?? m.author?.display_name ?? "Someone";

  return (
    <>
      <div
        ref={scroller}
        onScroll={(e) => {
          // Only scrolling up yourself lets go of the bottom. Images loading make the chat taller
          // without moving it, and that used to count as scrolling up and left the chat halfway.
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) stickToBottom.current = true;
          else if (el.scrollTop < lastScrollTop.current) stickToBottom.current = false;
          lastScrollTop.current = el.scrollTop;
        }}
        className="flex-1 overflow-y-auto px-3 py-4 md:px-5"
      >
        {messages.isLoading && <div className="mt-10 text-center text-sm text-muted-foreground">Loading messages…</div>}
        {!messages.isLoading && !list.length && (
          <div className="mt-16 text-center text-muted-foreground">{empty ?? "No messages yet. Say hi 👋"}</div>
        )}
        {list.map((m, i) => {
          const prev = list[i - 1];
          const bot = botFor(m.bot_id, customBots);
          const parent = m.reply_to_id ? byId.get(m.reply_to_id) : undefined;
          const grouped =
            !m.reply_to_id && prev && prev.author_id === m.author_id && prev.bot_id === m.bot_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60 * 1000;
          const role = bot ? null : highestRoleFor({ roles: serverRoles, assignments: roleAssignments }, m.author_id);
          const isPoll = m.attachment_type === POLL_TYPE;
          const isMine = !m.bot_id && m.author_id === uid;
          const canEdit = isMine && !isPoll;
          const canDelete = isMine || canModerate || (target.kind !== "conversation" && roles.isMod);
          const isEditing = editing?.id === m.id;
          // Server channels: the owner, Manage Messages and Horizon staff. DMs and groups: anyone in the chat. Not in forum posts.
          const canPin = target.kind === "conversation" || (target.kind === "channel" && (!!canModerate || roles.isMod));
          const repliesToMe = !!parent && !parent.bot_id && parent.author_id === uid && m.author_id !== uid;
          const pingsMe =
            repliesToMe ||
            (!!m.content &&
              (mentionsUser(m.content, me.username) || (!m.bot_id && mentionsEveryone(m.content) && mayPingEveryone(m.author_id))));

          const myReactionKeys = (reactions.data?.byMessage.get(m.id) ?? []).filter((r) => r.user_id === uid).map((r) => r.emoji);
          const reactWith = (p: ReactionPick) => {
            const key = "custom" in p ? p.custom.id : p.emoji;
            void react(m, p, myReactionKeys.includes(key));
          };
          const copyText = emojisAsText(m.content ?? "").trim();
          const openActions = () =>
            setActionsFor({
              name: nameFor(m),
              preview: copyText || (m.attachment_url ? attachmentLabel(m) : ""),
              serverId,
              myReactions: myReactionKeys,
              onReact: reactWith,
              onReply: () => startReply(m),
              onCopy: copyText
                ? () => {
                    navigator.clipboard?.writeText(copyText).then(
                      () => toast("Copied"),
                      () => toast.error("Couldn't copy that"),
                    );
                  }
                : undefined,
              onEdit: canEdit ? () => setEditing({ id: m.id, text: emojisAsText(m.content) }) : undefined,
              pinned: !!m.pinned_at,
              onPin: canPin ? () => void togglePin(m) : undefined,
              onReport: !m.bot_id && m.author_id !== uid ? () => setReporting({ id: m.id, name: nameFor(m) }) : undefined,
              onDelete: canDelete ? () => void remove(m) : undefined,
            });

          return (
            <div
              key={m.id}
              data-message-id={m.id}
              {...(isEditing ? {} : longPress(openActions))}
              className={cn(
                "group relative rounded-xl px-2 transition pointer-coarse:select-none [-webkit-touch-callout:none]",
                pingsMe ? "border-l-[3px] border-sun bg-sun/10 hover:bg-sun/15" : "hover:bg-accent/40",
                replyingTo?.id === m.id && "bg-primary/10 ring-1 ring-primary/40",
                flashId === m.id && "bg-primary/20 ring-2 ring-primary/60",
                grouped ? "py-0.5" : "mt-3 py-1.5",
              )}
            >
              {m.reply_to_id && (
                <ReplyQuote
                  parent={parent}
                  loading={quoted.isLoading}
                  name={parent ? nameFor(parent) : ""}
                  bot={parent ? botFor(parent.bot_id, customBots) : undefined}
                  onJump={() => jumpTo(m.reply_to_id!)}
                />
              )}
              <div className="flex gap-3">
              <div className="w-10 flex-none">
                {!grouped && (bot ? (
                  <span className="grid h-10 w-10 place-items-center rounded-full border border-border bg-sunk text-xl" aria-label={`${bot.name} bot`}>
                    {bot.emoji}
                  </span>
                ) : (
                  <button onClick={() => openProfile(m.author.id)}>
                    <Avatar user={m.author} size={40} />
                  </button>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <div className="flex flex-wrap items-center">
                    {bot ? (
                      <>
                        <span className="font-bold text-sun">{bot.name}</span>
                        <span className="ml-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">BOT</span>
                      </>
                    ) : (
                      <>
                        <button onClick={() => openProfile(m.author.id)} className="font-bold hover:underline" style={role ? { color: role.color } : undefined}>
                          <StyledName style={m.author.name_style}>{m.author.display_name}</StyledName>
                        </button>
                        {role && <span className="ml-1.5 rounded-md border border-border px-1.5 py-0.5 text-[9px] font-bold" style={{ color: role.color }}>{role.name}</span>}
                        <ChatLevelChip userId={m.author.id} />
                        <NameTags user={m.author} />
                        <BadgeIcons user={m.author} />
                      </>
                    )}
                    <time className="ml-2 text-[11px] text-muted-foreground">{fmtTime(m.created_at)}</time>
                    {m.pinned_at && <PinnedTag />}
                  </div>
                )}
                {isEditing ? (
                  <div className="my-1">
                    <textarea
                      autoFocus
                      aria-label="Edit message"
                      value={editing.text}
                      maxLength={2000}
                      rows={Math.min(8, editing.text.split("\n").length)}
                      onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                      onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") { e.preventDefault(); setEditing(null); }
                        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(m); }
                      }}
                      className="w-full resize-none rounded-xl border border-primary bg-sunk px-3 py-2 text-[15px] outline-none ring-[3px] ring-primary/25"
                    />
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      Enter to{" "}
                      <button type="button" onClick={() => saveEdit(m)} disabled={savingEdit} className="font-semibold text-primary hover:underline">save</button>
                      {" "}· Esc to{" "}
                      <button type="button" onClick={() => setEditing(null)} className="font-semibold text-primary hover:underline">cancel</button>
                    </div>
                  </div>
                ) : isPoll ? (
                  <PollCard question={m.content} poll={pollById.get(m.id)} loading={polls.isLoading} uid={uid} />
                ) : m.attachment_type === TRIVIA_TYPE && m.bot_id === TRIVIA_BOT.id ? (
                  <TriviaCard question={m.content} state={triviaById.get(m.id)} loading={trivia.isLoading} />
                ) : m.attachment_type === GIVEAWAY_TYPE && m.bot_id === GIVEAWAY_BOT.id ? (
                  <GiveawayCard title={m.content} state={giveawayById.get(m.id)} loading={giveaways.isLoading} uid={uid} />
                ) : (
                  <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                    <MessageText content={m.content} myUsername={me.username} lookup={byUsername} onOpen={openProfile} everyoneWorks={!m.bot_id && mayPingEveryone(m.author_id)} emojis={knownEmojis} />
                    {m.edited_at && (
                      <span className="ml-1 text-[11px] text-muted-foreground" title={`Edited ${fmtTime(m.edited_at)}`}>(edited)</span>
                    )}
                    {grouped && m.pinned_at && <PinnedTag />}
                  </div>
                )}
                {m.attachment_url && <Attachment m={m} />}
                <Reactions
                  groups={groupReactions(reactions.data?.byMessage.get(m.id) ?? [], uid)}
                  emojis={knownEmojis}
                  onToggle={(g) => react(m, g.emojiId ? { custom: { id: g.emojiId } } : { emoji: g.key }, g.mine)}
                />
              </div>
              </div>
              {!isEditing && (
                <div className="absolute right-2 top-1 hidden gap-1 group-hover:flex group-focus-within:flex has-[[data-state=open]]:flex">
                  <EmojiPicker
                    serverId={serverId}
                    side="left"
                    label="Add reaction"
                    onPick={reactWith}
                    trigger={
                      <button
                        type="button"
                        className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-foreground"
                        title="Add reaction"
                        aria-label="Add reaction"
                      >
                        <SmilePlus className="h-3.5 w-3.5" />
                      </button>
                    }
                  />
                  <button
                    onClick={() => startReply(m)}
                    className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-foreground"
                    title="Reply"
                    aria-label="Reply"
                  >
                    <Reply className="h-3.5 w-3.5" />
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => setEditing({ id: m.id, text: emojisAsText(m.content) })}
                      className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-foreground"
                      title="Edit message"
                      aria-label="Edit message"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canPin && (
                    <button
                      onClick={() => togglePin(m)}
                      className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-foreground"
                      title={m.pinned_at ? "Unpin message" : "Pin message"}
                      aria-label={m.pinned_at ? "Unpin message" : "Pin message"}
                    >
                      {m.pinned_at ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  {!m.bot_id && m.author_id !== uid && (
                    <button
                      onClick={() => setReporting({ id: m.id, name: nameFor(m) })}
                      className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-destructive"
                      title="Report message"
                      aria-label="Report message"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => remove(m)}
                      className="rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-destructive"
                      title="Delete message"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="relative px-3 pb-3 md:px-4 md:pb-4">
        {typingLine && optionCount === 0 && emojiSuggestions.length === 0 && (
          <div aria-live="polite" className="pointer-events-none absolute bottom-full left-4 z-10 mb-0.5 flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-0.5 text-xs font-medium text-muted-foreground backdrop-blur md:left-5">
            <span className="flex gap-0.5" aria-hidden>
              <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground" />
            </span>
            <span className="truncate">{typingLine}</span>
          </div>
        )}
        {emojiSuggestions.length > 0 && (
          <div role="listbox" aria-label="Pick an emoji" className="absolute inset-x-3 bottom-full z-20 mb-1 overflow-hidden rounded-2xl border border-border bg-panel p-1.5 shadow-lg md:inset-x-4">
            <div className="px-2 pb-1 pt-0.5 text-[11px] font-bold tracking-wider text-muted-foreground">EMOJIS MATCHING :{emojiQuery?.query}</div>
            {emojiSuggestions.map((e, i) => (
              <button
                key={e.id}
                role="option"
                aria-selected={i === emojiIndex}
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={() => pickEmojiSuggestion(e)}
                onMouseEnter={() => setEmojiIndex(i)}
                className={cn("flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm", i === emojiIndex ? "bg-accent" : "hover:bg-accent/60")}
              >
                <CustomEmoji emoji={e} size={24} />
                <span className="font-semibold">:{e.name}:</span>
                {e.server?.name && <span className="truncate text-xs text-muted-foreground">{e.server.name}</span>}
              </button>
            ))}
          </div>
        )}
        {optionCount > 0 && (
          <div role="listbox" aria-label="Mention someone" className="absolute inset-x-3 bottom-full z-20 mb-1 overflow-hidden rounded-2xl border border-border bg-panel p-1.5 shadow-lg md:inset-x-4">
            <div className="px-2 pb-1 pt-0.5 text-[11px] font-bold tracking-wider text-muted-foreground">MEMBERS</div>
            {showEveryone && (
              <button
                role="option"
                aria-selected={mentionIndex === 0}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickMention(EVERYONE)}
                onMouseEnter={() => setMentionIndex(0)}
                className={cn("flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm", mentionIndex === 0 ? "bg-accent" : "hover:bg-accent/60")}
              >
                <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-sun/25 text-sm font-bold text-sun">@</span>
                <span className="font-semibold">@everyone</span>
                <span className="truncate text-xs text-muted-foreground">Ping everyone in this server</span>
              </button>
            )}
            {suggestions.map((u, j) => { const i = j + (showEveryone ? 1 : 0); return (
              <button
                key={u.id}
                role="option"
                aria-selected={i === mentionIndex}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickMention(u.username)}
                onMouseEnter={() => setMentionIndex(i)}
                className={cn("flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm", i === mentionIndex ? "bg-accent" : "hover:bg-accent/60")}
              >
                <Avatar user={u} size={26} />
                <span className="min-w-0 truncate font-semibold"><StyledName style={u.name_style}>{u.display_name}</StyledName></span>
                <span className="truncate text-xs text-muted-foreground">@{u.username}</span>
              </button>
            ); })}
          </div>
        )}
        {replyingTo && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-panel px-3 py-2 text-sm">
            <CornerUpLeft className="h-4 w-4 flex-none text-primary" />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              Replying to <span className="font-semibold text-foreground">{nameFor(replyingTo)}</span>
              {replyingTo.content && <span className="ml-1.5">{emojisAsText(replyingTo.content)}</span>}
            </span>
            <button onClick={() => setReplyingTo(null)} aria-label="Cancel reply" title="Cancel reply" className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
          </div>
        )}
        {scheduleTarget && (
          <ScheduledBar uid={uid} target={scheduleTarget} encode={encodeForSend} />
        )}
        {file && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-panel px-3 py-2 text-sm">
            <FileText className="h-4 w-4 text-primary" />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <span className="text-xs text-muted-foreground">{fmtSize(file.size)}</span>
            <button onClick={() => setFile(null)} aria-label="Remove file" className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-sunk p-2 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/25">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > MAX_FILE_BYTES) { toast.error(`Files must be under ${MAX_FILE_LABEL}`); return; }
              setFile(f);
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="grid h-10 w-10 place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground"
            aria-label="Attach file"
            title="Attach a file"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            onClick={() => setPollOpen(true)}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground"
            aria-label="Create poll"
            title="Create a poll"
          >
            <BarChart3 className="h-4 w-4" />
          </button>
          {target.kind === "channel" && (
            <button
              onClick={() => setGiveawayOpen(true)}
              className="grid h-10 w-10 flex-none place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground"
              aria-label="Start a Glome giveaway"
              title="Start a Glome giveaway"
            >
              <Gift className="h-4 w-4" />
            </button>
          )}
          <GifStickerPicker onPickGif={sendGif} onPickSticker={sendSticker} serverId={serverId} disabled={sending} />
          <EmojiPicker onPick={insertEmoji} serverId={serverId} label="Emoji" />
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={2000}
            onChange={(e) => {
              setText(e.target.value);
              updateMention(e.target.value, e.target.selectionStart);
              if (e.target.value.trim()) notifyTyping();
              else notifyStopped();
            }}
            onSelect={(e) => updateMention(e.currentTarget.value, e.currentTarget.selectionStart)}
            onBlur={() => { setMention(null); setEmojiQuery(null); }}
            onKeyDown={(e) => {
              if (emojiSuggestions.length) {
                const n = emojiSuggestions.length;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  setEmojiIndex((i) => (i + step + n) % n);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  const pick = emojiSuggestions[Math.min(emojiIndex, n - 1)];
                  if (pick) pickEmojiSuggestion(pick);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setEmojiQuery(null);
                  return;
                }
              }
              if (optionCount) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  setMentionIndex((i) => (i + step + optionCount) % optionCount);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  const i = Math.min(mentionIndex, optionCount - 1);
                  if (showEveryone && i === 0) pickMention(EVERYONE);
                  else {
                    const pick = suggestions[i - (showEveryone ? 1 : 0)];
                    if (pick) pickMention(pick.username);
                  }
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMention(null);
                  return;
                }
              }
              if (e.key === "Escape" && replyingTo) {
                e.preventDefault();
                setReplyingTo(null);
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={placeholder}
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          />
          {scheduleTarget && (
            <ScheduleButton
              uid={uid}
              target={scheduleTarget}
              text={() => encodeForSend(text.trim())}
              hasFile={!!file}
              disabled={sending}
              onScheduled={() => {
                notifyStopped();
                setText("");
                setMention(null);
                setEmojiQuery(null);
              }}
            />
          )}
          <button
            onClick={send}
            disabled={(!text.trim() && !file) || sending}
            className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground transition disabled:opacity-40"
            aria-label="Send message"
          >
            <SendHorizonal className="h-4 w-4" />
          </button>
        </div>
      </div>
      <PollCreateDialog open={pollOpen} onOpenChange={setPollOpen} onPost={postPoll} />
      <GiveawayCreateDialog open={giveawayOpen} onOpenChange={setGiveawayOpen} onStart={postGiveaway} />
      <MessageActionsSheet actions={actionsFor} onClose={() => setActionsFor(null)} />
      <ReportDialog
        messageId={reporting?.id ?? null}
        authorName={reporting?.name ?? ""}
        open={!!reporting}
        onOpenChange={(open) => { if (!open) setReporting(null); }}
      />
    </>
  );
}

function PinnedTag() {
  return (
    <span className="ml-2 inline-flex items-center gap-0.5 rounded-md bg-sun/15 px-1.5 py-0.5 text-[10px] font-bold text-sun" title="Pinned message">
      <Pin className="h-2.5 w-2.5" /> PINNED
    </span>
  );
}

function MessageText({ content, myUsername, lookup, onOpen, everyoneWorks, emojis }: { content: string; myUsername: string; lookup: Map<string, HUser>; onOpen: (id: string) => void; everyoneWorks: boolean; emojis: Map<string, ServerEmoji> }) {
  if (!content) return null;
  if (!content.includes("<")) return <MentionText content={content} myUsername={myUsername} lookup={lookup} onOpen={onOpen} everyoneWorks={everyoneWorks} />;
  const big = isEmojiOnly(content);
  return (
    <>
      {splitEmojis(content).map((part, i) => {
        if (part.type === "text")
          return big ? null : <MentionText key={i} content={part.text} myUsername={myUsername} lookup={lookup} onOpen={onOpen} everyoneWorks={everyoneWorks} />;
        const e = emojis.get(part.id);
        // Deleted (or still loading) emojis show as their name.
        if (!e) return <span key={i}>:{part.name}:</span>;
        return <CustomEmoji key={i} emoji={e} size={big ? "big" : "inline"} className={big ? "mr-1" : "mx-px"} />;
      })}
    </>
  );
}

function MentionText({ content, myUsername, lookup, onOpen, everyoneWorks }: { content: string; myUsername: string; lookup: Map<string, HUser>; onOpen: (id: string) => void; everyoneWorks: boolean }) {
  if (!content || !content.includes("@")) return <>{content}</>;
  return (
    <>
      {splitMentions(content).map((part, i) => {
        if (part.type === "text") return <span key={i}>{part.text}</span>;
        if (part.type === "everyone")
          return everyoneWorks ? (
            <span key={i} className="rounded-md bg-sun/25 px-1 font-semibold text-sun">{part.text}</span>
          ) : (
            <span key={i}>{part.text}</span>
          );
        const user = lookup.get(part.username);
        const isMe = part.username === myUsername.toLowerCase();
        if (!user && !isMe) return <span key={i}>{part.text}</span>;
        const cls = cn("rounded-md px-1 font-semibold", isMe ? "bg-sun/25 text-sun" : "bg-primary/15 text-primary", user && "cursor-pointer hover:underline");
        return user ? (
          <button key={i} type="button" className={cls} onClick={() => onOpen(user.id)} title={`@${user.username}`}>
            @{user.display_name}
          </button>
        ) : (
          <span key={i} className={cls}>{part.text}</span>
        );
      })}
    </>
  );
}

/** The reaction chips under a message. Click one to add or take back your reaction. */
function Reactions({ groups, emojis, onToggle }: { groups: ReactionGroup[]; emojis: Map<string, ServerEmoji>; onToggle: (g: ReactionGroup) => void }) {
  if (!groups.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {groups.map((g) => {
        const custom = g.emojiId ? emojis.get(g.emojiId) : undefined;
        const label = custom ? `:${custom.name}:` : g.emojiId ? ":emoji:" : g.key;
        return (
          <button
            key={g.key}
            type="button"
            onClick={() => onToggle(g)}
            aria-pressed={g.mine}
            title={`${label} · ${g.count} ${g.count === 1 ? "reaction" : "reactions"}${g.mine ? " (click to remove yours)" : ""}`}
            className={cn(
              "flex h-7 items-center gap-1 rounded-lg border px-1.5 text-sm transition",
              g.mine ? "border-primary/60 bg-primary/15 text-primary" : "border-border bg-sunk hover:border-muted-foreground/50",
            )}
          >
            {custom ? <CustomEmoji emoji={custom} size={18} /> : g.emojiId ? <span className="text-xs">:?:</span> : <span className="text-base leading-none">{g.key}</span>}
            <span className="text-xs font-semibold tabular-nums">{g.count}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The small line above a reply that shows who and what it answers. Click it to jump to that message. */
function ReplyQuote({
  parent,
  loading,
  name,
  bot,
  onJump,
}: {
  parent: MessageRow | undefined;
  loading: boolean;
  name: string;
  bot: { name: string; emoji: string } | undefined;
  onJump: () => void;
}) {
  const shell = "mb-0.5 ml-5 flex min-w-0 items-center gap-1.5 pl-7 text-[13px] text-muted-foreground";
  // The curved line linking the quote to the reply's avatar below it.
  const curve = <span aria-hidden className="pointer-events-none absolute left-[27px] top-[13px] h-[11px] w-[22px] rounded-tl-lg border-l-2 border-t-2 border-border" />;
  if (!parent)
    return (
      <div className={shell}>
        {curve}
        <span className="italic">{loading ? "Loading message…" : "Original message was deleted"}</span>
      </div>
    );
  const preview = parent.attachment_type === POLL_TYPE
    ? `📊 ${parent.content}`
    : parent.attachment_type === TRIVIA_TYPE
    ? `🧠 ${parent.content}`
    : parent.attachment_type === GIVEAWAY_TYPE
    ? `🎁 ${parent.content}`
    : emojisAsText(parent.content ?? "").trim() || (parent.attachment_url ? attachmentLabel(parent) : "");
  return (
    <button type="button" onClick={onJump} className={cn(shell, "w-full text-left hover:text-foreground")} title="Jump to message" aria-label={`Replying to ${name}: ${preview}`}>
      {curve}
      {bot ? <span className="text-xs">{bot.emoji}</span> : <Avatar user={parent.author} size={16} />}
      <span className="flex-none font-semibold text-foreground/90">{bot ? bot.name : <StyledName style={parent.author.name_style}>{name}</StyledName>}</span>
      <span className="min-w-0 truncate">{preview}</span>
      {parent.edited_at && <span className="flex-none text-[11px]">(edited)</span>}
    </button>
  );
}

function fmtSize(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function Attachment({ m }: { m: MessageRow }) {
  const url = m.attachment_url!;
  const type = m.attachment_type ?? "";
  if (type === STICKER_TYPE)
    return <img src={url} alt={m.attachment_name ?? "sticker"} title={m.attachment_name ?? undefined} className="mt-1.5 block h-36 w-36 object-contain" loading="lazy" />;
  if (type === GIF_TYPE && isGiphyLink(url))
    return <img src={url} alt={m.attachment_name ?? "GIF"} title={m.attachment_name ?? undefined} className="mt-1.5 block max-h-72 max-w-full rounded-xl object-contain sm:max-w-sm" loading="lazy" />;
  if (type.startsWith("image/"))
    return (
      <a href={url} target="_blank" rel="noreferrer" className="mt-1.5 block w-fit">
        <img src={url} alt={m.attachment_name ?? "image"} className="max-h-80 max-w-full rounded-xl border border-border object-contain sm:max-w-md" loading="lazy" />
      </a>
    );
  if (type.startsWith("video/"))
    return <video src={url} controls className="mt-1.5 max-h-80 max-w-full rounded-xl border border-border sm:max-w-md" />;
  if (type.startsWith("audio/")) return <audio src={url} controls className="mt-1.5 max-w-full" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" download={m.attachment_name ?? undefined} className="mt-1.5 flex w-fit max-w-full items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2 text-sm">
      <FileText className="h-6 w-6 flex-none text-primary" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-primary">{m.attachment_name ?? "file"}</span>
        {m.attachment_size != null && <span className="text-xs text-muted-foreground">{fmtSize(m.attachment_size)}</span>}
      </span>
    </a>
  );
}

export function MemberList({ members, title = "MEMBERS", ownerId, serverRoles = [], roleAssignments = [] }: { members: HUser[]; title?: string; ownerId?: string | null | undefined; serverRoles?: ServerRole[]; roleAssignments?: RoleAssignment[] }) {
  const { statusOf, openProfile } = useHorizon();
  useCommunityCosmeticsVersion();
  const withStatus = members.map((m) => ({ m, s: statusOf(m) }));
  const online = withStatus.filter((x) => x.s !== "offline" && x.s !== "invisible");
  const offline = withStatus.filter((x) => x.s === "offline" || x.s === "invisible");
  const section = (label: string, rows: typeof withStatus) =>
    rows.length ? (
      <div className="mb-4">
        <div className="mb-1.5 px-2 text-[11px] font-bold tracking-wider text-muted-foreground">
          {label} — {rows.length}
        </div>
        {rows.map(({ m, s }) => {
          const communityPlate = getCommunityCosmetic(m.nameplate, "plate");
          const plate: { style: CSSProperties } | undefined = communityPlate
            ? {
                style: {
                  backgroundImage: `url(${communityPlate.image_url})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  color: "#fff",
                  textShadow: "0 1px 3px rgb(0 0 0 / 0.8)",
                },
              }
            : (findNameplate(m.nameplate) as { style: CSSProperties } | undefined);
          const role = highestRoleFor({ roles: serverRoles, assignments: roleAssignments }, m.id);
          return (
            <button
              key={m.id}
              onClick={() => openProfile(m.id)}
              className={cn(
                "mb-1 flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm font-semibold transition hover:brightness-110",
                !plate && "hover:bg-accent",
                (s === "offline" || s === "invisible") && "opacity-55",
              )}
              style={plate?.style as CSSProperties | undefined}
            >
              <Avatar user={m} size={30} status={s} />
              <span className="min-w-0 flex-1 truncate"><StyledName style={m.name_style}>{m.display_name}</StyledName></span>
              <ChatLevelChip userId={m.id} className="ml-0" />
              <BirthdayTag id={m.id} className="ml-0" />
              {ownerId === m.id && <span title="Server owner">👑</span>}
            </button>
          );
        })}
      </div>
    ) : null;
  return (
    <aside className="panel hidden w-60 flex-none flex-col overflow-y-auto p-3 lg:flex">
      <div className="mb-3 px-2 text-[11px] font-bold tracking-wider text-muted-foreground">{title}</div>
      {section("ONLINE", online)}
      {section("OFFLINE", offline)}
    </aside>
  );
}
