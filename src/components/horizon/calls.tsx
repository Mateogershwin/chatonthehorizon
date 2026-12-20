import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  Expand, Maximize, Maximize2, Mic, MicOff, Minimize, Minimize2, MonitorUp, MonitorX, Phone, PhoneOff, Shrink, Video, VideoOff, Volume2, VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { conversationTitle, errMsg, useConversations, type ConversationRow, type HUser } from "@/lib/horizon/data";
import { PeerLink, startRingtone, type SignalPayload } from "@/lib/horizon/rtc";
import { CAMERA, getCallMedia, mediaError } from "@/lib/horizon/call-media";
import { canFullscreen, toggleFullscreen, useIsFullscreen } from "@/lib/horizon/fullscreen";
import { Button } from "@/components/ui/button";
import { useHorizon } from "./app-context";
import { Avatar } from "./cosmetics";
import { VideoViewer } from "./video-viewer";

export type CallKind = "voice" | "video";
export interface CallInfo {
  id: string;
  conversation_id: string;
  started_by: string;
  kind: CallKind;
  status: "ringing" | "active" | "ended";
  created_at: string;
}
interface PeerMeta {
  muted: boolean;
  cam: boolean;
  sharing: boolean;
}

interface CallCtx {
  current: CallInfo | null;
  startCall: (conversationId: string, kind: CallKind) => Promise<void>;
  joinCall: (call: CallInfo, kind?: CallKind) => Promise<void>;
  hangUp: () => Promise<void>;
}
const Ctx = createContext<CallCtx | null>(null);

export function useCalls() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCalls must be used inside CallProvider");
  return c;
}

const RING_MS = 45_000;

/** The running (not ended) call in a conversation, if any. */
export function useActiveCall(conversationId: string) {
  return useQuery({
    queryKey: ["active-call", conversationId],
    queryFn: async () => {
      const since = new Date(Date.now() - 8 * 3600_000).toISOString();
      const { data, error } = await supabase
        .from("calls")
        .select("id, conversation_id, started_by, kind, status, created_at")
        .eq("conversation_id", conversationId)
        .neq("status", "ended")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const row = (data?.[0] ?? null) as CallInfo | null;
      if (row && row.status === "ringing" && Date.now() - new Date(row.created_at).getTime() > RING_MS * 2) return null;
      return row;
    },
  });
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const convos = useConversations(uid);

  const [current, setCurrent] = useState<CallInfo | null>(null);
  const [incoming, setIncoming] = useState<CallInfo | null>(null);
  const [remote, setRemote] = useState<Record<string, MediaStream>>({});
  const [present, setPresent] = useState<Record<string, PeerMeta>>({});
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const currentRef = useRef<CallInfo | null>(null);
  const incomingRef = useRef<CallInfo | null>(null);
  const presentRef = useRef<Record<string, PeerMeta>>({});
  const channelRef = useRef<RealtimeChannel | null>(null);
  const peersRef = useRef(new Map<string, PeerLink>());
  const localRef = useRef<MediaStream | null>(null);
  const camRef = useRef<MediaStreamTrack | null>(null);
  const screenRef = useRef<MediaStreamTrack | null>(null);
  const metaRef = useRef<PeerMeta>({ muted: false, cam: false, sharing: false });
  const activatedRef = useRef(false);
  const joiningRef = useRef(false);
  const cameraBusyRef = useRef(false);
  const muteBeforeDeafen = useRef(false);

  currentRef.current = current;
  incomingRef.current = incoming;
  presentRef.current = present;

  const conversationOf = useCallback(
    (id: string | undefined) => convos.data?.find((c) => c.id === id) ?? null,
    [convos.data],
  );

  const cleanup = useCallback(() => {
    currentRef.current = null;
    for (const p of peersRef.current.values()) p.close();
    peersRef.current.clear();
    if (channelRef.current) void supabase.removeChannel(channelRef.current);
    channelRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop());
    camRef.current?.stop();
    screenRef.current?.stop();
    localRef.current = null;
    camRef.current = null;
    screenRef.current = null;
    activatedRef.current = false;
    metaRef.current = { muted: false, cam: false, sharing: false };
    setRemote({});
    setPresent({});
    setMuted(false);
    setDeafened(false);
    setCamOn(false);
    setSharing(false);
    setMinimized(false);
    setConnectedAt(null);
    setCurrent(null);
  }, []);

  const pushMeta = useCallback((patch: Partial<PeerMeta>) => {
    metaRef.current = { ...metaRef.current, ...patch };
    void channelRef.current?.track(metaRef.current);
  }, []);

  const ensurePeer = useCallback(
    (peerId: string) => {
      let p = peersRef.current.get(peerId);
      if (p) return p;
      const ch = channelRef.current;
      const local = localRef.current;
      if (!ch || !local) return null;
      p = new PeerLink(
        uid,
        peerId,
        ch,
        local,
        (s) => {
          setRemote((r) => ({ ...r, [peerId]: s }));
          s.onaddtrack = () => setTick((t) => t + 1);
          s.onremovetrack = () => setTick((t) => t + 1);
          setTick((t) => t + 1);
        },
        (state) => {
          setTick((t) => t + 1);
          if (state === "connected") setConnectedAt((since) => since ?? Date.now());
          if (state === "failed") toast.error("Audio and video couldn't connect on this network. Try another Wi-Fi or mobile data connection.");
        },
      );
      peersRef.current.set(peerId, p);
      if (screenRef.current) void p.setVideo(screenRef.current, local);
      return p;
    },
    [uid],
  );

  const connectCall = useCallback(
    async (call: CallInfo, stream: MediaStream) => {
      if (currentRef.current?.id === call.id) return;
      if (currentRef.current) cleanup();
      localRef.current = stream;
      camRef.current = stream.getVideoTracks()[0] ?? null;
      metaRef.current = { muted: false, cam: !!camRef.current, sharing: false };
      setCamOn(!!camRef.current);
      setIncoming(null);
      currentRef.current = call;
      setCurrent(call);

      const ch = supabase.channel(`call:${call.id}`, { config: { presence: { key: uid }, broadcast: { self: false } } });
      channelRef.current = ch;
      ch.on("broadcast", { event: "signal" }, ({ payload }) => {
        const p = payload as SignalPayload;
        if (p.to !== uid || p.from === uid) return;
        void ensurePeer(p.from)?.handle(p);
      });
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<PeerMeta>();
        const next: Record<string, PeerMeta> = {};
        for (const [id, metas] of Object.entries(state)) {
          if (id === uid || !metas.length) continue;
          const m = metas[metas.length - 1];
          if (!m) continue;
          next[id] = { muted: !!m.muted, cam: !!m.cam, sharing: !!m.sharing };
        }
        setPresent(next);
        const ids = Object.keys(next);
        for (const id of ids) if (uid < id) ensurePeer(id);
        for (const [id, p] of peersRef.current) {
          if (!next[id]) {
            p.close();
            peersRef.current.delete(id);
            setRemote((r) => {
              const { [id]: _gone, ...rest } = r;
              return rest;
            });
          }
        }
        if (ids.length && !activatedRef.current) {
          activatedRef.current = true;
          void supabase.rpc("mark_call_active", { _call: call.id });
        }
      });
      ch.subscribe(async (status) => {
        if (status === "SUBSCRIBED") await ch.track(metaRef.current);
        if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && channelRef.current === ch) {
          toast.error("Couldn't connect the call. Check your connection and try again.");
          cleanup();
          if (call.started_by === uid) void supabase.rpc("end_call", { _call: call.id });
        }
      });
    },
    [uid, cleanup, ensurePeer],
  );

  const joinCall = useCallback(async (call: CallInfo, kind?: CallKind) => {
    if (joiningRef.current || currentRef.current) return;
    joiningRef.current = true;
    try {
      const { stream, cameraError } = await getCallMedia((kind ?? call.kind) === "video");
      if (cameraError) toast(`Joined with voice only. ${mediaError(cameraError, "camera")}`);
      await connectCall(call, stream);
    } catch (error) {
      toast.error(mediaError(error, "microphone"));
    } finally {
      joiningRef.current = false;
    }
  }, [connectCall]);

  const startCall = useCallback(
    async (conversationId: string, kind: CallKind) => {
      if (joiningRef.current || currentRef.current) return;
      joiningRef.current = true;
      let stream: MediaStream | null = null;
      try {
      const media = await getCallMedia(kind === "video");
      stream = media.stream;
      if (media.cameraError) toast(`Calling with voice only. ${mediaError(media.cameraError, "camera")}`);
      const { data: id, error } = await supabase.rpc("start_call", { _conv: conversationId, _kind: kind });
      if (error || !id) {
        toast.error(errMsg(error));
        return;
      }
      const { data: row, error: e2 } = await supabase
        .from("calls")
        .select("id, conversation_id, started_by, kind, status, created_at")
        .eq("id", id)
        .single();
      if (e2 || !row) {
        toast.error(errMsg(e2));
        return;
      }
      await connectCall(row as CallInfo, stream);
      stream = null;
      qc.invalidateQueries({ queryKey: ["active-call", conversationId] });
      } catch (error) {
        toast.error(mediaError(error, "microphone"));
      } finally {
        stream?.getTracks().forEach((track) => track.stop());
        joiningRef.current = false;
      }
    },
    [connectCall, qc],
  );

  const hangUp = useCallback(async () => {
    const call = currentRef.current;
    if (!call) return;
    const conv = conversationOf(call.conversation_id);
    const others = Object.keys(presentRef.current).length;
    cleanup();
    if (!conv?.is_group || others === 0) await supabase.rpc("end_call", { _call: call.id });
    qc.invalidateQueries({ queryKey: ["active-call", call.conversation_id] });
  }, [cleanup, conversationOf, qc]);

  // Ringing + call state updates
  useEffect(() => {
    const ch = supabase
      .channel(`calls-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "calls" }, (payload) => {
        const row = payload.new as CallInfo | undefined;
        if (!row?.id) return;
        qc.invalidateQueries({ queryKey: ["active-call", row.conversation_id] });
        if (payload.eventType === "INSERT" && row.started_by !== uid && row.status === "ringing" && !currentRef.current) {
          setIncoming(row);
        }
        if (row.status === "ended") {
          if (incomingRef.current?.id === row.id) setIncoming(null);
          if (currentRef.current?.id === row.id) {
            cleanup();
            toast("Call ended");
          }
        }
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [uid, qc, cleanup]);

  // Incoming ringtone + auto-dismiss
  useEffect(() => {
    if (!incoming) return;
    const stop = startRingtone("incoming");
    const t = window.setTimeout(() => setIncoming(null), RING_MS);
    return () => {
      stop();
      window.clearTimeout(t);
    };
  }, [incoming]);

  // Outgoing ringback while nobody has joined yet
  const waiting = !!current && !connectedAt;
  useEffect(() => {
    if (!waiting || !current) return;
    const stop = current.started_by === uid ? startRingtone("outgoing") : () => {};
    const t = window.setTimeout(() => {
      if (current.started_by === uid && !Object.keys(presentRef.current).length) {
        toast("No answer");
        void hangUp();
      }
    }, RING_MS);
    return () => {
      stop();
      window.clearTimeout(t);
    };
  }, [waiting, current, uid, hangUp]);

  // Leave cleanly when the tab closes
  useEffect(() => {
    const onUnload = () => {
      const call = currentRef.current;
      if (call && !Object.keys(presentRef.current).length) void supabase.rpc("end_call", { _call: call.id });
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);
  useEffect(() => () => cleanup(), [cleanup]);

  // ----- controls -----
  const toggleMute = () => {
    if (deafened) return;
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    pushMeta({ muted: next });
  };
  const toggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    if (next) muteBeforeDeafen.current = muted;
    const nextMuted = next || muteBeforeDeafen.current;
    localRef.current?.getAudioTracks().forEach((track) => { track.enabled = !nextMuted; });
    setMuted(nextMuted);
    pushMeta({ muted: nextMuted });
  };
  const toggleCam = async () => {
    const local = localRef.current;
    if (!local || cameraBusyRef.current) return;
    cameraBusyRef.current = true;
    try {
    if (camRef.current) {
      const t = camRef.current;
      if (!screenRef.current) for (const p of peersRef.current.values()) await p.setVideo(null, local);
      t.stop();
      local.removeTrack(t);
      camRef.current = null;
      setCamOn(false);
      pushMeta({ cam: false });
    } else {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: CAMERA });
        if (localRef.current !== local) { s.getTracks().forEach((track) => track.stop()); return; }
        const t = s.getVideoTracks()[0];
        if (!t) throw new Error("no camera");
        local.addTrack(t);
        camRef.current = t;
        if (!screenRef.current) for (const p of peersRef.current.values()) await p.setVideo(t, local);
        setCamOn(true);
        pushMeta({ cam: true });
      } catch (error) {
        toast.error(mediaError(error, "camera"));
      }
    }
    setTick((x) => x + 1);
    } catch {
      toast.error("Couldn't update the camera connection. Try again.");
    } finally {
      cameraBusyRef.current = false;
    }
  };
  const stopShare = useCallback(async () => {
    const local = localRef.current;
    const t = screenRef.current;
    if (!t) return;
    t.stop();
    screenRef.current = null;
    setSharing(false);
    pushMeta({ sharing: false });
    if (local) for (const p of peersRef.current.values()) await p.setVideo(camRef.current, local);
  }, [pushMeta]);
  const toggleShare = async () => {
    const local = localRef.current;
    if (!local) return;
    if (screenRef.current) return stopShare();
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (localRef.current !== local) { s.getTracks().forEach((track) => track.stop()); return; }
      const t = s.getVideoTracks()[0];
      if (!t) return;
      screenRef.current = t;
      t.onended = () => void stopShare();
      for (const p of peersRef.current.values()) await p.setVideo(t, local);
      setSharing(true);
      pushMeta({ sharing: true });
    } catch {
      /* user cancelled the picker */
    }
  };

  const value = useMemo<CallCtx>(() => ({ current, startCall, joinCall, hangUp }), [current, startCall, joinCall, hangUp]);
  const conv = conversationOf(current?.conversation_id);

  return (
    <Ctx.Provider value={value}>
      {children}
      {incoming && (
        <IncomingCall
          call={incoming}
          conv={conversationOf(incoming.conversation_id)}
          onAccept={(k) => void joinCall(incoming, k)}
          onDecline={() => {
            const c = conversationOf(incoming.conversation_id);
            setIncoming(null);
            if (!c?.is_group) void supabase.rpc("end_call", { _call: incoming.id });
          }}
        />
      )}
      {current && (
        <CallPanel
          key={current.id}
          call={current}
          conv={conv}
          tick={tick}
          local={localRef.current}
          screen={screenRef.current}
          remote={remote}
          present={present}
          muted={muted}
          deafened={deafened}
          camOn={camOn}
          sharing={sharing}
          minimized={minimized}
          connectedAt={connectedAt}
          onMinimize={setMinimized}
          onMute={toggleMute}
          onDeafen={toggleDeafen}
          onCam={() => void toggleCam()}
          onShare={() => void toggleShare()}
          onHangUp={() => void hangUp()}
        />
      )}
    </Ctx.Provider>
  );
}

// ---------- Incoming call card ----------
function IncomingCall({
  call, conv, onAccept, onDecline,
}: {
  call: CallInfo;
  conv: ConversationRow | null;
  onAccept: (k: CallKind) => void;
  onDecline: () => void;
}) {
  const { uid } = useHorizon();
  const caller = conv?.members.find((m) => m.id === call.started_by);
  const title = conv ? conversationTitle(conv, uid) : "Someone";
  return (
    <div className="fixed inset-x-3 top-3 z-[60] mx-auto max-w-sm animate-in slide-in-from-top-4 fade-in" role="alertdialog" aria-label="Incoming call">
      <div className="panel flex flex-col items-center gap-3 rounded-3xl border border-primary/50 p-5 text-center shadow-sun">
        <div className="relative">
          <span className="absolute inset-0 animate-ping rounded-full bg-online/30" />
          {caller ? <Avatar user={caller} size={72} /> : <Phone className="h-12 w-12" />}
        </div>
        <div>
          <div className="font-display text-lg font-bold">{caller?.display_name ?? title}</div>
          <div className="text-sm text-muted-foreground">
            Incoming {call.kind === "video" ? "video" : "voice"} call{conv?.is_group ? ` · ${title}` : ""}
          </div>
        </div>
        <div className="flex gap-3">
          <RoundBtn label="Decline" tone="danger" onClick={onDecline}>
            <PhoneOff className="h-5 w-5" />
          </RoundBtn>
          <RoundBtn label="Accept with voice" tone="good" onClick={() => onAccept("voice")}>
            <Phone className="h-5 w-5" />
          </RoundBtn>
          {call.kind === "video" && (
            <RoundBtn label="Accept with video" tone="good" onClick={() => onAccept("video")}>
              <Video className="h-5 w-5" />
            </RoundBtn>
          )}
        </div>
      </div>
    </div>
  );
}

function RoundBtn({
  children, label, onClick, tone = "plain", active, disabled,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  tone?: "plain" | "good" | "danger";
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "grid h-12 w-12 place-items-center rounded-full transition hover:-translate-y-0.5",
        tone === "good" && "bg-online text-primary-foreground",
        tone === "danger" && "bg-dnd text-destructive-foreground",
        tone === "plain" && (active ? "bg-foreground text-background" : "bg-sunk text-foreground hover:bg-accent"),
      )}
    >
      {children}
    </Button>
  );
}

// ---------- Active call panel ----------
function useElapsed(since: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!since) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [since]);
  if (!since) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function useSpeaking(stream: MediaStream | null, enabled: boolean) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    if (!stream || !enabled || !stream.getAudioTracks().length) {
      setSpeaking(false);
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const id = window.setInterval(() => {
      an.getByteFrequencyData(buf);
      let sum = 0;
      for (const v of buf) sum += v;
      setSpeaking(sum / buf.length > 14);
    }, 150);
    return () => {
      window.clearInterval(id);
      void ctx.close().catch(() => {});
    };
  }, [stream, enabled]);
  return speaking;
}

function CallPanel(props: {
  call: CallInfo;
  conv: ConversationRow | null;
  tick: number;
  local: MediaStream | null;
  screen: MediaStreamTrack | null;
  remote: Record<string, MediaStream>;
  present: Record<string, PeerMeta>;
  muted: boolean;
  deafened: boolean;
  camOn: boolean;
  sharing: boolean;
  minimized: boolean;
  connectedAt: number | null;
  onMinimize: (v: boolean) => void;
  onMute: () => void;
  onDeafen: () => void;
  onCam: () => void;
  onShare: () => void;
  onHangUp: () => void;
}) {
  const { uid, me } = useHorizon();
  const { call, conv, present, remote, minimized } = props;
  const elapsed = useElapsed(props.connectedAt);
  const title = conv ? conversationTitle(conv, uid) : "Call";
  const peopleIds = Object.keys(present);
  const userOf = (id: string): Pick<HUser, "display_name" | "avatar_url" | "decoration"> =>
    conv?.members.find((m) => m.id === id) ?? { display_name: "Someone", avatar_url: null, decoration: null };
  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const status = elapsed ?? (call.started_by === uid && peopleIds.length === 0 ? "Ringing…" : "Connecting…");

  const selfVideo = props.screen ?? (props.camOn ? props.local?.getVideoTracks()[0] ?? null : null);

  const tiles: TileProps[] = [
    {
      id: "me",
      name: `${me.display_name} (you)`,
      user: me,
      track: selfVideo,
      audio: props.local,
      muted: props.muted,
      mirror: !props.screen,
      screen: !!props.screen,
      tick: props.tick,
    },
    ...peopleIds.map((id): TileProps => {
      const meta = present[id] ?? { muted: false, cam: false, sharing: false };
      const s = remote[id] ?? null;
      const v = s?.getVideoTracks().find((t) => t.readyState === "live" && !t.muted) ?? null;
      return {
        id,
        name: userOf(id).display_name,
        user: userOf(id),
        track: meta.cam || meta.sharing ? v : null,
        audio: s,
        muted: meta.muted,
        screen: meta.sharing,
        tick: props.tick,
      };
    }),
  ];
  // Someone else's shared screen gets the big spot; your own share only does if nobody else is sharing.
  const stage =
    tiles.find((t) => t.id !== "me" && t.screen && t.track) ?? tiles.find((t) => t.id === "me" && t.screen && t.track) ?? null;
  const others = stage ? tiles.filter((t) => t !== stage) : [];
  // The panel fills the window while a screen is being watched, unless the user shrinks it.
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const watching = !!stage && stage.id !== "me";
  useEffect(() => {
    if (!watching) setExpanded(null);
  }, [watching]);
  const big = expanded ?? watching;
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null);
  const panelFull = useIsFullscreen(panelEl);

  const controls = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <RoundBtn label={props.muted ? "Unmute" : "Mute"} onClick={props.onMute} active={props.muted} disabled={props.deafened}>
        {props.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
      </RoundBtn>
      <RoundBtn label={props.deafened ? "Undeafen" : "Deafen"} onClick={props.onDeafen} active={props.deafened}>
        {props.deafened ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </RoundBtn>
      <RoundBtn label={props.camOn ? "Turn camera off" : "Turn camera on"} onClick={props.onCam} active={props.camOn}>
        {props.camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
      </RoundBtn>
      {canShare && (
        <RoundBtn label={props.sharing ? "Stop sharing" : "Share your screen"} onClick={props.onShare} active={props.sharing}>
          {props.sharing ? <MonitorX className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
        </RoundBtn>
      )}
      <RoundBtn label="Leave call" tone="danger" onClick={props.onHangUp}>
        <PhoneOff className="h-5 w-5" />
      </RoundBtn>
    </div>
  );

  return (
    <>
      {/* Remote audio always plays, even when the panel is minimised */}
      {peopleIds.map((id) => (
        <RemoteAudio key={id} stream={remote[id] ?? null} muted={props.deafened} tick={props.tick} />
      ))}
      {minimized ? (
        <div className="fixed bottom-3 right-3 z-50 flex items-center gap-2 rounded-2xl border border-online/50 bg-panel p-2 pl-3 shadow-sun">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-online" />
          <div className="mr-1 leading-tight">
            <div className="max-w-[10rem] truncate text-sm font-bold">{title}</div>
            <div className="text-xs text-muted-foreground">{status}</div>
          </div>
          <button onClick={props.onMute} className="rounded-lg p-2 hover:bg-accent" aria-label={props.muted ? "Unmute" : "Mute"}>
            {props.muted ? <MicOff className="h-4 w-4 text-dnd" /> : <Mic className="h-4 w-4" />}
          </button>
          <button onClick={() => props.onMinimize(false)} className="rounded-lg p-2 hover:bg-accent" aria-label="Open call">
            <Maximize2 className="h-4 w-4" />
          </button>
          <button onClick={props.onHangUp} className="rounded-lg bg-dnd p-2 text-destructive-foreground" aria-label="Leave call">
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          ref={setPanelEl}
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden border border-primary/40 bg-background/95 shadow-sun backdrop-blur",
            big
              ? "inset-0 rounded-none"
              : "inset-2 rounded-3xl md:inset-auto md:bottom-4 md:right-4 md:h-[min(620px,calc(100dvh-2rem))] md:w-[min(720px,calc(100vw-2rem))]",
          )}
        >
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            {call.kind === "video" ? <Video className="h-5 w-5 text-online" /> : <Phone className="h-5 w-5 text-online" />}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate font-display font-bold">{title}</div>
              <div className="text-xs text-muted-foreground">
                {status} · {peopleIds.length + 1} in call
              </div>
            </div>
            <button
              onClick={() => setExpanded(!big)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label={big ? "Make call smaller" : "Make call bigger"}
              title={big ? "Make call smaller" : "Make call bigger"}
            >
              {big ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </button>
            {canFullscreen() && (
              <button
                onClick={() => toggleFullscreen(panelEl)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={panelFull ? "Exit full screen" : "Full screen"}
                title={panelFull ? "Exit full screen" : "Full screen"}
              >
                {panelFull ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </button>
            )}
            <button onClick={() => props.onMinimize(true)} className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Minimise call">
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>
          {stage ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
              <Tile key={stage.id} {...stage} className="min-h-0 flex-1" />
              {others.length > 0 && (
                <div className="flex h-28 shrink-0 gap-2 overflow-x-auto">
                  {others.map((t) => (
                    <Tile key={t.id} {...t} className="aspect-video h-full min-h-0 shrink-0" />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={cn(
                "grid flex-1 auto-rows-fr gap-2 overflow-y-auto p-3",
                peopleIds.length === 0 ? "grid-cols-1" : peopleIds.length < 3 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2",
              )}
            >
              {tiles.map((t) => (
                <Tile key={t.id} {...t} className="min-h-[140px]" />
              ))}
              {peopleIds.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">
                  {call.started_by === uid ? "Waiting for someone to pick up…" : "Connecting you to the call…"}
                </p>
              )}
            </div>
          )}
          <div className="border-t border-border p-3">{controls}</div>
        </div>
      )}
    </>
  );
}

function RemoteAudio({ stream, muted, tick }: { stream: MediaStream | null; muted: boolean; tick: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  const play = useCallback(() => {
    const el = ref.current;
    if (el && stream && !muted) void el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream, muted]);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
    play();
  }, [stream, play, tick]);
  return <>
    <audio ref={ref} autoPlay muted={muted} className="hidden" />
    {blocked && !muted && <Button className="fixed bottom-20 right-5 z-[60]" onClick={play}><Volume2 /> Enable call audio</Button>}
  </>;
}

type TileProps = {
  id: string;
  name: string;
  user: Pick<HUser, "display_name" | "avatar_url" | "decoration">;
  track: MediaStreamTrack | null;
  audio: MediaStream | null;
  muted: boolean;
  mirror?: boolean;
  /** A shared screen: shown whole (letterboxed) instead of cropped to fill the tile. */
  screen?: boolean;
  tick: number;
};

function Tile({
  name, user, track, audio, muted, mirror, screen, tick, className,
}: TileProps & { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [viewing, setViewing] = useState(false);
  const viewStream = useMemo(() => (track ? new MediaStream([track]) : null), [track]);
  const speaking = useSpeaking(audio, !muted);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (track) {
      const cur = el.srcObject as MediaStream | null;
      if (!cur || cur.getVideoTracks()[0] !== track) el.srcObject = new MediaStream([track]);
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [track, tick]);
  const open = () => setViewing(true);
  return (
    <div
      onClick={track ? open : undefined}
      title={track ? "Tap to view full screen" : undefined}
      className={cn(
        "group relative grid place-items-center overflow-hidden rounded-2xl border-2 transition",
        track && "cursor-zoom-in",
        screen && track ? "bg-black" : "bg-sunk",
        speaking ? "border-online shadow-[0_0_18px_var(--online)]" : "border-transparent",
        className,
      )}
    >
      <video
        ref={ref}
        muted
        playsInline
        autoPlay
        className={cn(
          "absolute inset-0 h-full w-full",
          screen ? "object-contain" : "object-cover",
          !track && "hidden",
          mirror && "-scale-x-100",
        )}
      />
      {!track && <Avatar user={user} size={84} />}
      {viewing && viewStream && (
        <VideoViewer stream={viewStream} name={name} mirror={!!mirror} onClose={() => setViewing(false)} />
      )}
      {track && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          className="absolute right-2 top-2 rounded-lg bg-background/75 p-1.5 backdrop-blur hover:bg-background"
          aria-label={`Show ${name} full screen`}
          title="Full screen"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      )}
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg bg-background/75 px-2 py-1 text-xs font-semibold backdrop-blur">
        {muted && <MicOff className="h-3.5 w-3.5 text-dnd" />}
        {screen && track && <MonitorUp className="h-3.5 w-3.5 text-online" />}
        <span className="max-w-[12rem] truncate">{name}</span>
      </div>
    </div>
  );
}
