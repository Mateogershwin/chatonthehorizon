/**
 * Horizon World lobbies: up to 16 real people share a copy of the world and see each other.
 * Uses Supabase realtime (presence for who's here, broadcast for where they are), so nothing
 * is stored in the database.
 */
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cleanLook, type Look } from "./avatar";
import type { NetState } from "./players";
import type { CityScene } from "./scene";

export const LOBBIES = ["1", "2", "3", "4", "5", "6"];
export const LOBBY_CAP = 16;
/** Quick things to say. Only these, so lobbies stay friendly for everyone. */
export const SAYINGS = [
  "Hi! 👋",
  "Follow me!",
  "Race you!",
  "Nice!",
  "Want to fly a plane?",
  "Meet at the Ferris wheel!",
  "Let's go shopping!",
  "Thanks!",
  "Bye! 👋",
];
const SEND_MS = 125;
const KINDS: NetState["kind"][] = ["walk", "drive", "fly"];

type Meta = { name?: unknown; look?: unknown; at?: unknown };

/** Checks a position message from someone else. Returns null if it doesn't look right. */
export function readState(payload: unknown): { id: string; state: NetState } | null {
  const p = payload as { id?: unknown; s?: unknown; p?: unknown } | null;
  if (!p || typeof p.id !== "string" || !Array.isArray(p.s) || p.s.length !== 6) return null;
  const [x, y, z, yaw, kind, moving] = p.s as unknown[];
  const nums = [x, y, z, yaw].map(Number);
  if (nums.some((n) => !Number.isFinite(n) || Math.abs(n) > 10000)) return null;
  const k = KINDS[Number(kind)];
  if (!k) return null;
  const place = typeof p.p === "string" && /^[a-z0-9:-]{1,64}$/.test(p.p) ? p.p : null;
  if (!place) return null;
  return {
    id: p.id.slice(0, 64),
    state: {
      x: nums[0]!,
      y: nums[1]!,
      z: nums[2]!,
      yaw: nums[3]!,
      kind: k,
      place,
      moving: !!moving,
    },
  };
}

/** Packs your position for sending (short, since it goes out 8 times a second). */
export function packState(id: string, s: NetState) {
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    id,
    s: [r(s.x), r(s.y), r(s.z), r(s.yaw), KINDS.indexOf(s.kind), s.moving ? 1 : 0],
    p: s.place,
  };
}

/**
 * Joins a lobby while `lobby` is set. Other players appear in the scene. Returns how many
 * people are here (you included) and a function to say one of the SAYINGS.
 */
export function useLobby(opts: {
  lobby: string | null;
  uid: string | null | undefined;
  name: string;
  look: Look;
  scene: React.RefObject<CityScene | null>;
  onFull: () => void;
}) {
  const { lobby, uid } = opts;
  const [people, setPeople] = useState<string[]>([]);
  const [status, setStatus] = useState<"off" | "joining" | "on" | "error">("off");
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const live = useRef({ name: opts.name, look: opts.look, onFull: opts.onFull });
  live.current = { name: opts.name, look: opts.look, onFull: opts.onFull };
  const joinedAt = useRef(0);

  useEffect(() => {
    setPeople([]);
    if (!lobby || !uid) {
      setStatus("off");
      return;
    }
    setStatus("joining");
    const players = () => opts.scene.current?.players;
    const ch = supabase.channel(`horizon-world:lobby-${lobby}`, {
      config: { presence: { key: uid }, broadcast: { self: false } },
    });
    let ready = false;
    joinedAt.current = Date.now();

    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, Meta[]>;
      const here: { id: string; name: string; at: number }[] = [];
      for (const [id, metas] of Object.entries(state)) {
        const m = metas[0];
        if (!m) continue;
        const name =
          typeof m.name === "string" && m.name.trim() ? m.name.trim().slice(0, 32) : "Player";
        here.push({ id, name, at: Number(m.at) || 0 });
        if (id !== uid) players()?.upsert(id, name, cleanLook(m.look));
      }
      const ids = new Set(here.map((h) => h.id));
      for (const id of [...(players()?.ids() ?? [])]) if (!ids.has(id)) players()?.remove(id);
      here.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
      setPeople(here.map((h) => h.name));
      // too many people: the last ones in move on to another lobby
      const mine = here.findIndex((h) => h.id === uid);
      if (mine >= LOBBY_CAP) live.current.onFull();
    });
    ch.on("broadcast", { event: "s" }, ({ payload }) => {
      const r = readState(payload);
      if (r && r.id !== uid) players()?.state(r.id, r.state);
    });
    ch.on("broadcast", { event: "say" }, ({ payload }) => {
      const p = payload as { id?: unknown; i?: unknown } | null;
      const text = SAYINGS[Number(p?.i)];
      if (typeof p?.id === "string" && text) players()?.say(p.id, text);
    });
    ch.subscribe((s) => {
      if (s === "SUBSCRIBED") {
        ready = true;
        setStatus("on");
        void ch.track({
          name: live.current.name,
          look: live.current.look,
          at: joinedAt.current,
        });
      } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
        setStatus("error");
      }
    });
    chRef.current = ch;

    // send where you are a few times a second (and at least once a second when standing still)
    let last = "";
    let lastAt = 0;
    const id = window.setInterval(() => {
      if (!ready) return;
      const s = opts.scene.current?.netState();
      if (!s) return;
      const msg = packState(uid, s);
      const key = JSON.stringify(msg);
      const now = Date.now();
      if (key === last && now - lastAt < 1000) return;
      last = key;
      lastAt = now;
      void ch.send({ type: "broadcast", event: "s", payload: msg });
    }, SEND_MS);

    return () => {
      window.clearInterval(id);
      chRef.current = null;
      opts.scene.current?.players.clear();
      void supabase.removeChannel(ch);
    };
    // the scene ref and callbacks are read through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, uid]);

  // tell everyone when you change your outfit or name
  useEffect(() => {
    const ch = chRef.current;
    if (!ch || status !== "on") return;
    void ch.track({ name: opts.name, look: opts.look, at: joinedAt.current });
  }, [opts.name, opts.look, status]);

  const say = (i: number) => {
    const ch = chRef.current;
    if (!ch || !uid || !SAYINGS[i]) return;
    void ch.send({ type: "broadcast", event: "say", payload: { id: uid, i } });
  };

  return { people, status, say };
}
