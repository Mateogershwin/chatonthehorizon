import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * "Steve is typing…" for DMs, channels and forum posts.
 * Uses a Supabase realtime broadcast channel per chat, so nothing is stored in the database.
 */

/** How often a typing person re-announces themselves. */
export const TYPING_PING_MS = 2500;
/** How long someone stays "typing" after their last ping. */
export const TYPING_TTL_MS = 6000;

export type Typist = { id: string; name: string; until: number };

/** Builds the line under the chat box, or "" when nobody is typing. */
export function typingText(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} are typing…`;
  return "Several people are typing…";
}

/** Drops people whose last ping is too old. Returns the same map when nothing changed. */
export function pruneTypists(map: Record<string, Typist>, now: number): Record<string, Typist> {
  let changed = false;
  const next: Record<string, Typist> = {};
  for (const [id, t] of Object.entries(map)) {
    if (t.until > now) next[id] = t;
    else changed = true;
  }
  return changed ? next : map;
}

type Payload = { id?: unknown; name?: unknown; stop?: unknown };

/**
 * Joins the typing channel for one chat.
 * `notifyTyping()` is called on every keystroke (it throttles itself), `notifyStopped()` after sending.
 */
export function useTyping(chatKey: string, uid: string, myName: string) {
  const [typists, setTypists] = useState<Record<string, Typist>>({});
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const readyRef = useRef(false);
  const lastPing = useRef(0);
  const nameRef = useRef(myName);
  nameRef.current = myName;

  useEffect(() => {
    setTypists({});
    lastPing.current = 0;
    readyRef.current = false;
    if (!uid) return;
    const ch = supabase.channel(`typing:${chatKey}`, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "typing" }, ({ payload }: { payload: Payload }) => {
      const id = typeof payload?.id === "string" ? payload.id : "";
      if (!id || id === uid) return;
      if (payload.stop) {
        setTypists((prev) => {
          if (!prev[id]) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
        return;
      }
      const name =
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.slice(0, 64)
          : "Someone";
      setTypists((prev) => ({ ...prev, [id]: { id, name, until: Date.now() + TYPING_TTL_MS } }));
    });
    ch.subscribe((status) => {
      readyRef.current = status === "SUBSCRIBED";
    });
    channelRef.current = ch;
    return () => {
      if (readyRef.current && lastPing.current)
        void ch.send({ type: "broadcast", event: "typing", payload: { id: uid, stop: true } });
      readyRef.current = false;
      channelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [chatKey, uid]);

  // Expire people who stopped typing without sending (closed the tab, cleared the box, etc).
  const hasTypists = Object.keys(typists).length > 0;
  useEffect(() => {
    if (!hasTypists) return;
    const t = setInterval(() => setTypists((prev) => pruneTypists(prev, Date.now())), 1000);
    return () => clearInterval(t);
  }, [hasTypists]);

  const notifyTyping = useCallback(() => {
    const ch = channelRef.current;
    if (!ch || !readyRef.current) return;
    const now = Date.now();
    if (now - lastPing.current < TYPING_PING_MS) return;
    lastPing.current = now;
    void ch.send({
      type: "broadcast",
      event: "typing",
      payload: { id: uid, name: nameRef.current },
    });
  }, [uid]);

  const notifyStopped = useCallback(() => {
    const ch = channelRef.current;
    if (!lastPing.current) return;
    lastPing.current = 0;
    if (!ch || !readyRef.current) return;
    void ch.send({ type: "broadcast", event: "typing", payload: { id: uid, stop: true } });
  }, [uid]);

  const names = Object.values(typists)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => t.name);

  return { typingLine: typingText(names), notifyTyping, notifyStopped };
}
