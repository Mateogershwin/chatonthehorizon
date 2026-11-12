import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SendHorizonal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Avatar, BadgeIcons, NameTags, StyledName } from "./cosmetics";
import { useHorizon } from "./app-context";
import { errMsg, useMessages, type ChatTarget, type HUser, type MessageRow } from "@/lib/horizon/data";
import { findNameplate } from "@/lib/cosmetics";

function fmtTime(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? `Today at ${t}` : `${d.toLocaleDateString()} ${t}`;
}

export function ChatView({
  target,
  placeholder,
  canModerate,
  empty,
}: {
  target: ChatTarget;
  placeholder: string;
  canModerate?: boolean | undefined;
  empty?: ReactNode | undefined;
}) {
  const { uid, openProfile, isAdmin } = useHorizon();
  const messages = useMessages(target);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.data?.length, target.id]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [target.id]);

  async function send() {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    const row = target.kind === "channel" ? { channel_id: target.id } : { conversation_id: target.id };
    const { error } = await supabase.from("messages").insert({ ...row, author_id: uid, content: content.slice(0, 2000) });
    setSending(false);
    if (error) { toast.error(errMsg(error)); return; }
    setText("");
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
  }

  async function remove(m: MessageRow) {
    const { error } = await supabase.from("messages").delete().eq("id", m.id);
    if (error) { toast.error(errMsg(error)); return; }
    qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
  }

  const list = messages.data ?? [];

  return (
    <>
      <div ref={scroller} className="flex-1 overflow-y-auto px-3 py-4 md:px-5">
        {messages.isLoading && <div className="mt-10 text-center text-sm text-muted-foreground">Loading messages…</div>}
        {!messages.isLoading && !list.length && (
          <div className="mt-16 text-center text-muted-foreground">{empty ?? "No messages yet. Say hi 👋"}</div>
        )}
        {list.map((m, i) => {
          const prev = list[i - 1];
          const grouped =
            prev && prev.author_id === m.author_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60 * 1000;
          const canDelete = m.author_id === uid;

          return (
            <div key={m.id} className={cn("group relative flex gap-3 rounded-xl px-2 transition hover:bg-accent/40", grouped ? "py-0.5" : "mt-3 py-1.5")}>
              <div className="w-10 flex-none">
                {!grouped && (
                  <button onClick={() => openProfile(m.author.id)}>
                    <Avatar user={m.author} size={40} />
                  </button>
                )}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <div className="flex flex-wrap items-center">
                    <button onClick={() => openProfile(m.author.id)} className="font-bold hover:underline">
                      <StyledName style={m.author.name_style}>{m.author.display_name}</StyledName>
                    </button>
                    <NameTags user={m.author} />
                    <BadgeIcons user={m.author} />
                    <time className="ml-2 text-[11px] text-muted-foreground">{fmtTime(m.created_at)}</time>
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.content}</div>
              </div>
              {canDelete && (
                <button
                  onClick={() => remove(m)}
                  className="absolute right-2 top-1 hidden rounded-lg border border-border bg-panel p-1.5 text-muted-foreground hover:text-destructive group-hover:block"
                  title="Delete message"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="px-3 pb-3 md:px-4 md:pb-4">
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-sunk p-2 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/25">
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={placeholder}
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          />
          <button
            onClick={send}
            disabled={!text.trim() || sending}
            className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground transition disabled:opacity-40"
            aria-label="Send message"
          >
            <SendHorizonal className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}

export function MemberList({ members, title = "MEMBERS", ownerId }: { members: HUser[]; title?: string; ownerId?: string | null | undefined }) {
  const { statusOf, openProfile } = useHorizon();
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
          const plate = findNameplate(m.nameplate);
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
