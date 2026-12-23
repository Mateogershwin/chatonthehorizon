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
import {
  Headphones,
  HeadphoneOff,
  Loader2,
  Maximize,
  Maximize2,
  Mic,
  MicOff,
  Minimize,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { sendVoiceMinute } from "@/lib/horizon/frostfall";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { PeerLink, type SignalPayload } from "@/lib/horizon/rtc";
import { getCallMedia, getCamera, mediaError } from "@/lib/horizon/call-media";
import { canFullscreen, toggleFullscreen, useIsFullscreen } from "@/lib/horizon/fullscreen";
import { useHorizon } from "./app-context";
import { VideoViewer, useTrackVideo } from "./video-viewer";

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
  cam: boolean;
  /** Sharing their screen (sent instead of their camera while it lasts). */
  sharing: boolean;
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
  camOn: boolean;
  /** The camera is being turned on or off right now. */
  camStarting: boolean;
  sharing: boolean;
  /** Your own microphone (and camera) stream while connected. */
  local: MediaStream | null;
  /** Other people's streams, by user id. */
  remote: Record<string, MediaStream>;
  rosters: Record<string, VoiceRoster>;
  join: (target: VoiceTarget) => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  toggleCam: () => Promise<void>;
  toggleShare: () => Promise<void>;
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
    out[id] = {
      channelId: m.channelId,
      muted: !!m.muted,
      deafened: !!m.deafened,
      cam: !!m.cam,
      sharing: !!m.sharing,
    };
  }
  return out;
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { uid } = useHorizon();
  const [current, setCurrent] = useState<VoiceTarget | null>(null);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [camStarting, setCamStarting] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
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
  const camRef = useRef<MediaStreamTrack | null>(null);
  const camBusyRef = useRef(false);
  const screenRef = useRef<MediaStreamTrack | null>(null);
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
    camRef.current?.stop();
    camRef.current = null;
    if (screenRef.current) screenRef.current.onended = null;
    screenRef.current?.stop();
    screenRef.current = null;
    localRef.current = null;
    setLocal(null);
    setCamOn(false);
    setSharing(false);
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
        setLocal(stream);
        metaRef.current = {
          channelId: target.channelId,
          muted: false,
          deafened: false,
          cam: false,
          sharing: false,
        };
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

  /**
   * Each person sends one video: their shared screen if they're sharing, otherwise their camera.
   * The local stream holds only that track, so people who join later get it straight away.
   */
  const applyVideo = useCallback(async (stream: MediaStream) => {
    const active = screenRef.current ?? camRef.current;
    for (const t of stream.getVideoTracks()) if (t !== active) stream.removeTrack(t);
    if (active && !stream.getVideoTracks().includes(active)) stream.addTrack(active);
    await PeerLink.setVideoAll(peersRef.current.values(), active, stream);
    setLocal(stream);
  }, []);

  const toggleCam = useCallback(async () => {
    const stream = localRef.current;
    if (!stream || camBusyRef.current) return;
    camBusyRef.current = true;
    setCamStarting(true);
    try {
      if (camRef.current) {
        const t = camRef.current;
        camRef.current = null;
        await applyVideo(stream);
        t.stop();
        setCamOn(false);
        updateMeta({ cam: false });
      } else {
        const t = await getCamera();
        if (localRef.current !== stream) {
          t.stop();
          return;
        }
        camRef.current = t;
        await applyVideo(stream);
        setCamOn(true);
        updateMeta({ cam: true });
      }
    } catch (error) {
      toast.error(mediaError(error, "camera"));
    } finally {
      camBusyRef.current = false;
      setCamStarting(false);
    }
  }, [updateMeta, applyVideo]);

  const stopShare = useCallback(async () => {
    const t = screenRef.current;
    if (!t) return;
    t.onended = null;
    screenRef.current = null;
    t.stop();
    setSharing(false);
    updateMeta({ sharing: false });
    if (localRef.current) await applyVideo(localRef.current);
  }, [updateMeta, applyVideo]);

  const toggleShare = useCallback(async () => {
    const stream = localRef.current;
    if (!stream) return;
    if (screenRef.current) return stopShare();
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error(
        "This browser can't share its screen. Try a computer browser like Chrome or Edge.",
      );
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const t = s.getVideoTracks()[0];
      if (!t || localRef.current !== stream) {
        s.getTracks().forEach((x) => x.stop());
        return;
      }
      screenRef.current = t;
      t.onended = () => void stopShare(); // the browser's own "Stop sharing" button
      await applyVideo(stream);
      setSharing(true);
      updateMeta({ sharing: true });
    } catch {
      /* the user closed the screen picker */
    }
  }, [stopShare, updateMeta, applyVideo]);

  useEffect(
    () => () => {
      leave();
      for (const { ch } of rosterChans.current.values()) void supabase.removeChannel(ch);
      rosterChans.current.clear();
    },
    [leave],
  );

  // Minutes in voice count towards a Frostfall Festival quest.
  const channelId = current?.channelId;
  useEffect(() => {
    if (!channelId) return;
    const timer = setInterval(() => void sendVoiceMinute(channelId), 60_000);
    return () => clearInterval(timer);
  }, [channelId]);

  return (
    <Ctx.Provider
      value={{
        current,
        joining,
        muted,
        deafened,
        camOn,
        camStarting,
        sharing,
        local,
        remote,
        rosters,
        join,
        leave,
        toggleMute,
        toggleDeafen,
        toggleCam,
        toggleShare,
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
  const {
    current,
    muted,
    deafened,
    camOn,
    camStarting,
    sharing,
    toggleMute,
    toggleDeafen,
    toggleCam,
    toggleShare,
    leave,
  } = voice;
  const btn =
    "rounded-lg p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground";
  return (
    <div className="mx-2 mt-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-2">
      {/* Name on its own row, buttons underneath, so they never overlap in a narrow sidebar. */}
      <div className="flex items-center gap-2">
        <Volume2 className="h-4 w-4 flex-none text-emerald-400" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-xs font-bold text-emerald-400">Voice connected</div>
          <div className="truncate text-xs text-muted-foreground">{current.name}</div>
        </div>
        <button
          className={cn(btn, "flex-none hover:text-destructive")}
          onClick={leave}
          title="Leave voice"
          aria-label="Leave voice"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-1.5 flex items-center justify-around gap-1">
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
          className={cn(btn, camOn && "text-emerald-400")}
          onClick={() => void toggleCam()}
          disabled={camStarting}
          title={camStarting ? "Starting camera…" : camOn ? "Turn camera off" : "Turn camera on"}
          aria-label={camOn ? "Turn camera off" : "Turn camera on"}
        >
          {camStarting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : camOn ? (
            <Video className="h-4 w-4" />
          ) : (
            <VideoOff className="h-4 w-4" />
          )}
        </button>
        {canShareScreen() && (
          <button
            className={cn(btn, sharing && "text-emerald-400")}
            onClick={() => void toggleShare()}
            title={sharing ? "Stop sharing" : "Share your screen"}
            aria-label={sharing ? "Stop sharing" : "Share your screen"}
          >
            {sharing ? <MonitorX className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );
}

function canShareScreen() {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
}

interface Tile {
  id: string;
  name: string;
  avatar: ReactNode;
  member: VoiceMember;
  stream: MediaStream | null;
  /** A shared screen: shown whole (letterboxed) instead of cropped. */
  screen: boolean;
  mirror: boolean;
}

function VoiceTile({ tile, className }: { tile: Tile; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [viewing, setViewing] = useState(false);
  const { stream, member: m } = tile;
  const videoTrack = stream?.getVideoTracks().find((t) => t.readyState === "live") ?? null;
  // Re-read the track on every render: it can change inside the same stream object.
  useTrackVideo(videoRef, videoTrack);
  const open = () => setViewing(true);
  return (
    <div
      onClick={stream ? open : undefined}
      title={stream ? "Tap to view full screen" : undefined}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border",
        stream && "cursor-zoom-in",
        tile.screen && stream ? "bg-black" : "bg-sunk",
        className,
      )}
    >
      {stream ? (
        // Sound plays through the hidden audio elements, so the video itself stays muted.
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            "absolute inset-0 h-full w-full",
            tile.screen ? "object-contain" : "object-cover",
            tile.mirror && "-scale-x-100",
          )}
        />
      ) : (
        <div className="grid h-full place-items-center">{tile.avatar}</div>
      )}
      {viewing && stream && (
        <VideoViewer
          stream={stream}
          name={tile.name}
          mirror={tile.mirror}
          onClose={() => setViewing(false)}
        />
      )}
      {stream && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          className="absolute right-2 top-2 rounded-lg bg-black/60 p-1.5 text-white hover:bg-black/80"
          title="Full screen"
          aria-label={`Show ${tile.name} full screen`}
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      )}
      <div className="absolute bottom-2 left-2 flex max-w-[80%] items-center gap-1.5 rounded-lg bg-black/60 px-2 py-1 text-xs font-semibold text-white">
        {tile.screen && stream && (
          <MonitorUp
            className="h-3.5 w-3.5 flex-none text-emerald-400"
            aria-label="Sharing screen"
          />
        )}
        <span className="truncate">{tile.name}</span>
        {m.deafened ? (
          <HeadphoneOff className="h-3.5 w-3.5 flex-none text-red-400" aria-label="Deafened" />
        ) : (
          m.muted && <MicOff className="h-3.5 w-3.5 flex-none text-red-400" aria-label="Muted" />
        )}
      </div>
    </div>
  );
}

export interface VoiceRoomPerson {
  id: string;
  name: string;
  avatar: ReactNode;
}

/**
 * The main panel for a voice channel: one tile per person in it, showing their
 * camera or shared screen when on and their picture when off. A shared screen
 * takes the big spot, with everyone else in a strip underneath.
 */
export function VoiceRoom({
  target,
  people,
}: {
  target: VoiceTarget;
  /** Looks up a person's name and picture. */
  people: (id: string) => VoiceRoomPerson;
}) {
  const { uid } = useHorizon();
  const voice = useVoice();
  const roster = useVoiceRoster(target.serverId);
  const [roomEl, setRoomEl] = useState<HTMLDivElement | null>(null);
  const roomFull = useIsFullscreen(roomEl);
  const joined = voice.current?.channelId === target.channelId;
  const inRoom = membersIn(roster, target.channelId);
  // Show yourself straight away after joining, before presence catches up.
  if (joined && !inRoom.some(([id]) => id === uid)) {
    inRoom.unshift([
      uid,
      {
        channelId: target.channelId,
        muted: voice.muted,
        deafened: voice.deafened,
        cam: voice.camOn,
        sharing: voice.sharing,
      },
    ]);
  }
  const tiles: Tile[] = inRoom.map(([id, m]) => {
    const me = id === uid;
    const videoOn = me ? voice.camOn || voice.sharing : m.cam || m.sharing;
    const screen = me ? voice.sharing : m.sharing;
    const stream = videoOn ? ((me ? voice.local : voice.remote[id]) ?? null) : null;
    const person = people(id);
    return {
      id,
      name: me ? `${person.name} (you)` : person.name,
      avatar: person.avatar,
      member: m,
      stream,
      screen,
      mirror: me && !screen,
    };
  });
  // Someone else's shared screen gets the big spot; your own only if nobody else is sharing.
  const stage =
    tiles.find((t) => t.id !== uid && t.screen && t.stream) ??
    tiles.find((t) => t.id === uid && t.screen && t.stream) ??
    null;
  const others = stage ? tiles.filter((t) => t !== stage) : [];
  const full = !joined && inRoom.length >= VOICE_LIMIT;
  const cols =
    inRoom.length <= 1
      ? "grid-cols-1"
      : inRoom.length <= 4
        ? "sm:grid-cols-2"
        : "sm:grid-cols-2 lg:grid-cols-3";
  const btn = "grid h-12 w-12 place-items-center rounded-full transition";

  return (
    <div ref={setRoomEl} className="flex min-h-0 flex-1 flex-col bg-background">
      {canFullscreen() && (
        <div className="flex justify-end px-4 pt-3">
          <button
            onClick={() => toggleFullscreen(roomEl)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
            title={roomFull ? "Exit full screen" : "Full screen"}
          >
            {roomFull ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            {roomFull ? "Exit full screen" : "Full screen"}
          </button>
        </div>
      )}
      {stage ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
          <VoiceTile key={stage.id} tile={stage} className="min-h-0 flex-1" />
          {others.length > 0 && (
            <div className="flex h-28 shrink-0 gap-3 overflow-x-auto">
              {others.map((t) => (
                <VoiceTile key={t.id} tile={t} className="aspect-video h-full shrink-0" />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {inRoom.length === 0 ? (
            <div className="grid h-full place-items-center text-center text-muted-foreground">
              <div>
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sunk">
                  <Volume2 className="h-8 w-8" />
                </div>
                <p className="mt-3 text-lg font-bold text-foreground">Nobody's here yet</p>
                <p className="text-sm">
                  Join to start talking. Turn your camera on or share your screen to be seen.
                </p>
              </div>
            </div>
          ) : (
            <div className={cn("mx-auto grid grid-cols-1 gap-3", cols, !roomFull && "max-w-5xl")}>
              {tiles.map((t) => (
                <VoiceTile key={t.id} tile={t} className="aspect-video" />
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex items-center justify-center gap-3 border-t border-border p-3">
        {joined ? (
          <>
            <button
              className={cn(
                btn,
                voice.muted ? "bg-destructive text-white" : "bg-sunk hover:bg-accent",
              )}
              onClick={voice.toggleMute}
              disabled={voice.deafened}
              title={voice.muted ? "Unmute" : "Mute"}
              aria-label={voice.muted ? "Unmute" : "Mute"}
            >
              {voice.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button
              className={cn(
                btn,
                voice.camOn ? "bg-emerald-600 text-white" : "bg-sunk hover:bg-accent",
              )}
              onClick={() => void voice.toggleCam()}
              disabled={voice.camStarting}
              title={
                voice.camStarting
                  ? "Starting camera…"
                  : voice.camOn
                    ? "Turn camera off"
                    : "Turn camera on"
              }
              aria-label={voice.camOn ? "Turn camera off" : "Turn camera on"}
            >
              {voice.camStarting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : voice.camOn ? (
                <Video className="h-5 w-5" />
              ) : (
                <VideoOff className="h-5 w-5" />
              )}
            </button>
            {canShareScreen() && (
              <button
                className={cn(
                  btn,
                  voice.sharing ? "bg-emerald-600 text-white" : "bg-sunk hover:bg-accent",
                )}
                onClick={() => void voice.toggleShare()}
                title={voice.sharing ? "Stop sharing" : "Share your screen"}
                aria-label={voice.sharing ? "Stop sharing" : "Share your screen"}
              >
                {voice.sharing ? (
                  <MonitorX className="h-5 w-5" />
                ) : (
                  <MonitorUp className="h-5 w-5" />
                )}
              </button>
            )}
            <button
              className={cn(
                btn,
                voice.deafened ? "bg-destructive text-white" : "bg-sunk hover:bg-accent",
              )}
              onClick={voice.toggleDeafen}
              title={voice.deafened ? "Undeafen" : "Deafen"}
              aria-label={voice.deafened ? "Undeafen" : "Deafen"}
            >
              {voice.deafened ? (
                <HeadphoneOff className="h-5 w-5" />
              ) : (
                <Headphones className="h-5 w-5" />
              )}
            </button>
            <button
              className={cn(btn, "bg-destructive text-white hover:brightness-110")}
              onClick={voice.leave}
              title="Leave voice"
              aria-label="Leave voice"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </>
        ) : (
          <button
            className="rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
            onClick={() => void voice.join(target)}
            disabled={full || voice.joining}
          >
            {full ? `Full (${VOICE_LIMIT} people max)` : voice.joining ? "Joining…" : "Join voice"}
          </button>
        )}
      </div>
    </div>
  );
}
