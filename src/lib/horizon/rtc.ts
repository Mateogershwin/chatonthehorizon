import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Public STUN servers find a direct route between browsers. Some networks (school or
 * work Wi-Fi, some mobile data) block direct routes; a TURN server relays the media
 * then. Set VITE_TURN_URLS (comma separated), VITE_TURN_USERNAME and VITE_TURN_CREDENTIAL
 * in Vercel to add one.
 */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ...turnServers(),
];

function turnServers(): RTCIceServer[] {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const urls = (env["VITE_TURN_URLS"] ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (!urls.length) return [];
  return [{ urls, username: env["VITE_TURN_USERNAME"] ?? "", credential: env["VITE_TURN_CREDENTIAL"] ?? "" }];
}

export interface SignalPayload {
  from: string;
  to: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

/**
 * One WebRTC connection to one other person, using the "perfect negotiation"
 * pattern so both sides can add tracks at any time without clashing.
 */
export class PeerLink {
  pc: RTCPeerConnection;
  private makingOffer = false;
  private ignoreOffer = false;
  private settingRemoteAnswer = false;
  private pending: RTCIceCandidateInit[] = [];
  private readonly polite: boolean;
  private videoSender: RTCRtpSender | null = null;
  private attachedLocal = false;
  private videoTrack: MediaStreamTrack | null;
  private disconnectTimer: number | null = null;

  constructor(
    private readonly me: string,
    readonly peer: string,
    private readonly channel: RealtimeChannel,
    private readonly local: MediaStream,
    onStream: (s: MediaStream) => void,
    onState: (s: RTCPeerConnectionState) => void,
  ) {
    this.polite = me > peer;
    this.videoTrack = local.getVideoTracks()[0] ?? null;
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    // Only the initiator allocates tracks before the offer. The answerer reuses
    // its offered transceivers instead of creating duplicate, silent tracks.
    if (!this.polite) {
      for (const t of local.getAudioTracks()) this.pc.addTrack(t, local);
      const video = local.getVideoTracks()[0];
      this.videoSender = this.pc.addTransceiver(video ?? "video", { direction: "sendrecv", streams: [local] }).sender;
      this.attachedLocal = true;
    }
    const received = new MediaStream();
    this.pc.ontrack = (e) => {
      if (!received.getTracks().some((track) => track.id === e.track.id)) received.addTrack(e.track);
      onStream(received);
      e.track.onunmute = () => onStream(received);
      e.track.onmute = () => onStream(received);
      e.track.onended = () => { received.removeTrack(e.track); onStream(received); };
    };
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ candidate: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => {
      onState(this.pc.connectionState);
      if (this.disconnectTimer) window.clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
      if (this.pc.connectionState === "failed") this.pc.restartIce();
      // A brief network blip ("disconnected") often never recovers by itself, freezing video.
      if (this.pc.connectionState === "disconnected")
        this.disconnectTimer = window.setTimeout(() => {
          if (this.pc.connectionState === "disconnected") this.pc.restartIce();
        }, 4000);
    };
    this.pc.onnegotiationneeded = async () => {
      if (this.polite && !this.pc.remoteDescription) return;
      try {
        this.makingOffer = true;
        await this.pc.setLocalDescription();
        if (this.pc.localDescription) this.send({ description: this.pc.localDescription.toJSON() });
      } catch (e) {
        console.warn("negotiation failed", e);
      } finally {
        this.makingOffer = false;
      }
    };
  }

  private send(p: Omit<SignalPayload, "from" | "to">) {
    void this.channel.send({ type: "broadcast", event: "signal", payload: { ...p, from: this.me, to: this.peer } });
  }

  async handle(p: SignalPayload) {
    try {
      if (p.description) {
        const d = p.description;
        const ready = !this.makingOffer && (this.pc.signalingState === "stable" || this.settingRemoteAnswer);
        const collision = d.type === "offer" && !ready;
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;
        this.settingRemoteAnswer = d.type === "answer";
        await this.pc.setRemoteDescription(d);
        this.settingRemoteAnswer = false;
        if (!this.attachedLocal) {
          for (const track of this.local.getAudioTracks()) this.pc.addTrack(track, this.local);
          const video = this.pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
          if (video) {
            video.direction = "sendrecv";
            this.videoSender = video.sender;
            this.videoSender.setStreams(this.local);
            await this.videoSender.replaceTrack(this.videoTrack);
          }
          this.attachedLocal = true;
        }
        for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
        if (d.type === "offer") {
          await this.pc.setLocalDescription();
          if (this.pc.localDescription) this.send({ description: this.pc.localDescription.toJSON() });
        }
      } else if (p.candidate) {
        if (!this.pc.remoteDescription) {
          this.pending.push(p.candidate);
          return;
        }
        await this.pc.addIceCandidate(p.candidate).catch((e) => {
          if (!this.ignoreOffer) console.warn(e);
        });
      }
    } catch (e) {
      console.warn("signal error", e);
    } finally {
      this.settingRemoteAnswer = false;
    }
  }

  /** Swap (or add) the outgoing video track — used for camera and screen share. */
  async setVideo(track: MediaStreamTrack | null, stream: MediaStream) {
    this.videoTrack = track;
    if (!this.videoSender || this.pc.connectionState === "closed") return;
    // A connection that is stuck mid-negotiation, or one that just closed, can make
    // replaceTrack hang or throw. That used to freeze the camera button for everyone,
    // so one bad link is skipped after a few seconds instead.
    try {
      this.videoSender.setStreams(stream);
      await Promise.race([
        this.videoSender.replaceTrack(track),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch (e) {
      console.warn("couldn't swap video for", this.peer, e);
    }
  }

  /** Swap the outgoing video on many links at once, never waiting on a stuck one. */
  static async setVideoAll(links: Iterable<PeerLink>, track: MediaStreamTrack | null, stream: MediaStream) {
    await Promise.all([...links].map((p) => p.setVideo(track, stream)));
  }

  close() {
    if (this.disconnectTimer) window.clearTimeout(this.disconnectTimer);
    this.pc.ontrack = null;
    this.pc.onicecandidate = null;
    this.pc.onnegotiationneeded = null;
    this.pc.onconnectionstatechange = null;
    this.pc.close();
  }
}

/** Little two-tone ringing sound made in the browser (no audio files needed). */
export function startRingtone(kind: "incoming" | "outgoing"): () => void {
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContext();
  } catch {
    return () => {};
  }
  const c = ctx;
  const play = () => {
    const notes = kind === "incoming" ? [784, 988, 784, 988] : [440, 0, 440];
    notes.forEach((f, i) => {
      if (!f) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = c.currentTime + i * 0.18;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.02);
      g.gain.linearRampToValueAtTime(0, t + 0.16);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.17);
    });
  };
  play();
  const id = window.setInterval(play, kind === "incoming" ? 1800 : 2600);
  return () => {
    window.clearInterval(id);
    void c.close().catch(() => {});
  };
}
