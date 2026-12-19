import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Headphones, HeadphoneOff, Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { PeerLink, type SignalPayload } from "@/lib/horizon/rtc";
import { getCallMedia, mediaError } from "@/lib/horizon/call-media";
import { useHorizon } from "./app-context";

/**
 * Voice channels in servers.
 *
 * Everyone in a voice channel connects directly to everyone else (a "mesh"),
 * using the same WebRTC links as DM calls. Supabase Realtime carries the
 * connection messages, and a per-server presence list shows who is in which
 * voice channel. No database tables are involved: when someone closes the
 * tab, presence drops them automatically.
 */

/** A mesh gets heavy past this many people, so channels are capped. */
export const VOICE_LIMIT = 8;

export interface VoiceMember {
  channelId: string;
  muted: boolean;
  deafened: boolean;
}
/** userId -> where they are, for one server. */
export type VoiceRoster = Record<string, VoiceMember>;

export interface VoiceTarget {
  serverId: string;
  channelId: string;
  name: string;
}

interface VoiceCtx {
  current: VoiceTarget | null;
  joining: boolean;
  muted: boolean;
  deafened: boolean;
  rosters: Record<string, VoiceRoster>;
  join: (target: VoiceTarget) => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  /** Start listening to a server's voice roster; returns a stop function. */
  watchServer: (serverId: string) => () => void;
}

const Ctx = createContext<VoiceCtx | null>(null);

export function useVoice() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVoice must be used inside VoiceProvider");
  return c;
}

/** Live list of who is in each voice channel of a server. */
export function useVoiceRoster(serverId: string): VoiceRoster {
  const { watchServer, rosters } = useVoice();
  useEffect(() => watchServer(serverId), [serverId, watchServer]);
  return rosters[serverId] ?? {};
}

/** Pure helper: people in one voice channel, in a stable order. */
export function membersIn(roster: VoiceRoster, channelId: string): [string, VoiceMember][] {
  return Object.entries(roster)
    .filter(([, m]) => m.channelId === channelId)
    .sort(([a], [b]) => a.localeCompare(b));
}

/** Pure helper: read a Realtime presence state into a roster. */
export function parseRoster(state: Record<string, Partial<VoiceMember>[]>): VoiceRoster {
  const out: VoiceRoster = {};
  for (const [id, metas] of Object.entries(state)) {
    const m = metas[metas.length - 1];
    if (!m?.channelId) continue;
    out[id] = { channelId: m.channelId, muted: !!m.muted, deafened: !!m.deafened };
  }
  return out;
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { uid } = useHorizon();
  const [current, setCurrent] = useState<VoiceTarget | null>(null);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [rosters, setRosters] = useState<Record<string, VoiceRoster>>({});
  const [remote, setRemote] = useState<Record<string, MediaStream>>({});

  const currentRef = useRef<VoiceTarget | null>(null);
  const metaRef = useRef<VoiceMember | null>(null);
  const rosterChans = useRef(
    new Map<string, { ch: RealtimeChannel; refs: number; ready: boolean }>(),
  );
  const rosterRef = useRef<Record<string, VoiceRoster>>({});
  const signalRef = useRef<RealtimeChannel | null>(null);
  const peersRef = useRef(new Map<string, PeerLink>());
  const localRef = useRef<MediaStream | null>(null);
  const muteBeforeDeafen = useRef(false);
  const joiningRef = useRef(false);
  rosterRef.current = rosters;

  const pushMeta = useCallback((serverId: string) => {
    const entry = rosterChans.current.get(serverId);
    if (!entry?.ready) return;
    if (metaRef.current && currentRef.current?.serverId === serverId)
      void entry.ch.track(metaRef.current);
    else void entry.ch.untrack();
  }, []);

  const watchServer = useCallback(
    (serverId: string) => {
      let entry = rosterChans.current.get(serverId);
      if (!entry) {
        const ch = supabase.channel(`voice-roster:${serverId}`, {
          config: { presence: { key: uid } },
        });
        const created = { ch, refs: 0, ready: false };
        entry = created;
        rosterChans.current.set(serverId, created);
        ch.on("presence", { event: "sync" }, () => {
          const roster = parseRoster(ch.presenceState<Partial<VoiceMember>>());
          setRosters((r) => ({ ...r, [serverId]: roster }));
        });
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            created.ready = true;
            pushMeta(serverId);
          }
        });
      }
      entry.refs += 1;
      const held = entry;
      return () => {
        held.refs -= 1;
        if (held.refs > 0 || rosterChans.current.get(serverId) !== held) return;
        rosterChans.current.delete(serverId);
        void supabase.removeChannel(held.ch);
        setRosters((r) => {
          const { [serverId]: _gone, ...rest } = r;
          return rest;
        });
      };
    },
    [uid, pushMeta],
  );

  const releaseRef = useRef<(() => void) | null>(null);

  const leave = useCallback(() => {
    const was = currentRef.current;
    currentRef.current = null;
    metaRef.current = null;
    for (const p of peersRef.current.values()) p.close();
    peersRef.current.clear();
    if (signalRef.current) void supabase.removeChannel(signalRef.current);
    signalRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    if (was) pushMeta(was.serverId);
    releaseRef.current?.();
    releaseRef.current = null;
    setRemote({});
    setMuted(false);
    setDeafened(false);
    setCurrent(null);
  }, [pushMeta]);

  const ensurePeer = useCallback(
    (peerId: string) => {
      let p = peersRef.current.get(peerId);
      if (p) return p;
      const ch = signalRef.current;
      const local = localRef.current;
      if (!ch || !local) return null;
      p = new PeerLink(
        uid,
        peerId,
        ch,
        local,
        (s) => setRemote((r) => ({ ...r, [peerId]: s })),
        (state) => {
          if (state === "failed")
            toast.error(
              "Voice couldn't connect to someone on this network. Try another Wi-Fi or mobile data.",
            );
        },
      );
      peersRef.current.set(peerId, p);
      return p;
    },
    [uid],
  );

  const join = useCallback(
    async (target: VoiceTarget) => {
      if (joiningRef.current || currentRef.current?.channelId === target.channelId) return;
      const inRoom = membersIn(rosterRef.current[target.serverId] ?? {}, target.channelId).filter(
        ([id]) => id !== uid,
      );
      if (inRoom.length >= VOICE_LIMIT) {
        toast.error(`This voice channel is full (${VOICE_LIMIT} people max).`);
        return;
      }
      joiningRef.current = true;
      setJoining(true);
      try {
        const { stream } = await getCallMedia(false);
        if (currentRef.current) leave();
        localRef.current = stream;
        metaRef.current = { channelId: target.channelId, muted: false, deafened: false };
        currentRef.current = target;
        setCurrent(target);
        releaseRef.current = watchServer(target.serverId);
        pushMeta(target.serverId);

        const ch = supabase.channel(`voice:${target.channelId}`, {
          config: { presence: { key: uid }, broadcast: { self: false } },
        });
        signalRef.current = ch;
        ch.on("broadcast", { event: "signal" }, ({ payload }) => {
          const p = payload as SignalPayload;
          if (p.to !== uid || p.from === uid) return;
          void ensurePeer(p.from)?.handle(p);
        });
        ch.on("presence", { event: "sync" }, () => {
          const ids = Object.keys(ch.presenceState()).filter((id) => id !== uid);
          // The person with the "smaller" id starts each connection, so pairs never both dial.
          for (const id of ids) if (uid < id) ensurePeer(id);
          for (const [id, p] of peersRef.current) {
            if (ids.includes(id)) continue;
            p.close();
            peersRef.current.delete(id);
            setRemote((r) => {
              const { [id]: _gone, ...rest } = r;
              return rest;
            });
          }
        });
        ch.subscribe(async (status) => {
          if (status === "SUBSCRIBED") await ch.track({ at: Date.now() });
          if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && signalRef.current === ch) {
            toast.error("Couldn't connect to voice. Check your connection and try again.");
            leave();
          }
        });
      } catch (error) {
        toast.error(mediaError(error, "microphone"));
      } finally {
        joiningRef.current = false;
        setJoining(false);
      }
    },
    [uid, leave, watchServer, pushMeta, ensurePeer],
  );

  const setMic = useCallback((on: boolean) => {
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = on));
  }, []);

  const updateMeta = useCallback(
    (patch: Partial<VoiceMember>) => {
      if (!metaRef.current || !currentRef.current) return;
      metaRef.current = { ...metaRef.current, ...patch };
      pushMeta(currentRef.current.serverId);
    },
    [pushMeta],
  );

  const toggleMute = useCallback(() => {
    if (deafened) return;
    const next = !muted;
    setMic(!next);
    setMuted(next);
    updateMeta({ muted: next });
  }, [muted, deafened, setMic, updateMeta]);

  const toggleDeafen = useCallback(() => {
    const next = !deafened;
    if (next) muteBeforeDeafen.current = muted;
    const nextMuted = next || muteBeforeDeafen.current;
    setMic(!nextMuted);
    setDeafened(next);
    setMuted(nextMuted);
    updateMeta({ muted: nextMuted, deafened: next });
  }, [deafened, muted, setMic, updateMeta]);

  useEffect(
    () => () => {
      leave();
      for (const { ch } of rosterChans.current.values()) void supabase.removeChannel(ch);
      rosterChans.current.clear();
    },
    [leave],
  );

  return (
    <Ctx.Provider
      value={{
        current,
        joining,
        muted,
        deafened,
        rosters,
        join,
        leave,
        toggleMute,
        toggleDeafen,
        watchServer,
      }}
    >
      {children}
      {Object.entries(remote).map(([id, stream]) => (
        <RemoteAudio key={id} stream={stream} muted={deafened} />
      ))}
    </Ctx.Provider>
  );
}

function RemoteAudio({ stream, muted }: { stream: MediaStream; muted: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
    void ref.current?.play().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
}

/** Small "Voice connected" panel shown above the user bar while in a voice channel. */
export function VoiceStatusBar() {
  const voice = useContext(Ctx);
  if (!voice?.current) return null;
  const { current, muted, deafened, toggleMute, toggleDeafen, leave } = voice;
  const btn =
    "rounded-lg p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground";
  return (
    <div className="mx-2 mt-2 flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-2">
      <Volume2 className="h-4 w-4 flex-none text-emerald-400" />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-xs font-bold text-emerald-400">Voice connected</div>
        <div className="truncate text-xs text-muted-foreground">{current.name}</div>
      </div>
      <button
        className={cn(btn, muted && "text-destructive")}
        onClick={toggleMute}
        disabled={deafened}
        title={muted ? "Unmute" : "Mute"}
        aria-label={muted ? "Unmute" : "Mute"}
      >
        {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </button>
      <button
        className={cn(btn, deafened && "text-destructive")}
        onClick={toggleDeafen}
        title={deafened ? "Undeafen" : "Deafen"}
        aria-label={deafened ? "Undeafen" : "Deafen"}
      >
        {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
      </button>
      <button
        className={cn(btn, "hover:text-destructive")}
        onClick={leave}
        title="Leave voice"
        aria-label="Leave voice"
      >
        <PhoneOff className="h-4 w-4" />
      </button>
    </div>
  );
}
