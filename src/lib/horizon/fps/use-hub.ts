/** Joins one of Duskfire's lobbies, so the people in it see each other walk around. */
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { HubGame } from "./hub-game";
import { HUBS, HUB_CAP, packMove, readMove, type Card } from "./hub-net";

const SEND_MS = 125;

/** How many people are here, you included. 0 while we're not connected. */
export function useHub(
  uid: string | null | undefined,
  game: React.RefObject<HubGame | null>,
  ready: boolean,
  card: Card,
) {
  const [hub, setHub] = useState(1);
  const [here, setHere] = useState(0);
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const live = useRef(card);
  live.current = card;
  const since = useRef(0);

  useEffect(() => {
    if (!uid || !ready || hub > HUBS) return;
    const ch = supabase.channel(`duskfire:lobby-${hub}`, {
      config: { presence: { key: uid }, broadcast: { self: false } },
    });
    let on = false;
    since.current = Date.now();
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, { at?: unknown; card?: unknown }[]>;
      const all = Object.entries(state)
        .map(([id, metas]) => ({ id, card: metas[0]?.card, at: Number(metas[0]?.at) || 0 }))
        .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
      // too many people: the last ones in move on to the next lobby
      if (all.findIndex((p) => p.id === uid) >= HUB_CAP) {
        setHub((n) => n + 1);
        return;
      }
      const others = all.slice(0, HUB_CAP).filter((p) => p.id !== uid);
      const g = game.current;
      for (const id of g?.people ?? []) if (!others.some((p) => p.id === id)) g?.leave(id);
      for (const p of others) g?.person(p.id, p.card);
      setHere(others.length + 1);
    });
    ch.on("broadcast", { event: "m" }, ({ payload }) => {
      const r = readMove(payload);
      if (r && r.id !== uid) game.current?.moved(r.id, r.move);
    });
    ch.subscribe((s) => {
      on = s === "SUBSCRIBED";
      if (on) void ch.track({ card: live.current, at: since.current });
      else setHere(0);
    });
    channel.current = ch;

    // a few times a second while you move, and once a second when you stand still
    let last = "";
    let lastAt = 0;
    const timer = window.setInterval(() => {
      const g = game.current;
      if (!on || !g) return;
      const msg = packMove(uid, g.whereabouts());
      const key = JSON.stringify(msg);
      const now = Date.now();
      if (key === last && now - lastAt < 1000) return;
      last = key;
      lastAt = now;
      void ch.send({ type: "broadcast", event: "m", payload: msg });
    }, SEND_MS);
    const g = game.current;
    return () => {
      window.clearInterval(timer);
      channel.current = null;
      setHere(0);
      for (const id of g?.people ?? []) g?.leave(id);
      void supabase.removeChannel(ch);
    };
  }, [uid, ready, hub, game]);

  // new weapon, skin or level
  useEffect(() => {
    if (!here) return;
    // wait for a pause, so trying on lots of hats doesn't send every one of them
    const t = setTimeout(() => {
      void channel.current?.track({ card, at: since.current });
    }, 500);
    return () => clearTimeout(t);
    // only when what you wear changes, not each time someone walks in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card]);

  return here;
}
