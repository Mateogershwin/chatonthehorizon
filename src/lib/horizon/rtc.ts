import type { RealtimeChannel } from "@supabase/supabase-js";

/** Public STUN servers used to find a direct route between browsers. */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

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
  private pending: RTCIceCandidateInit[] = [];
  private readonly polite: boolean;

  constructor(
    private readonly me: string,
    readonly peer: string,
    private readonly channel: RealtimeChannel,
    local: MediaStream,
    onStream: (s: MediaStream) => void,
    onState: (s: RTCPeerConnectionState) => void,
  ) {
    this.polite = me > peer;
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    for (const t of local.getTracks()) this.pc.addTrack(t, local);
    this.pc.ontrack = (e) => {
      const s = e.streams[0] ?? new MediaStream([e.track]);
      onStream(s);
    };
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ candidate: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => onState(this.pc.connectionState);
    this.pc.onnegotiationneeded = async () => {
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
        const collision = d.type === "offer" && (this.makingOffer || this.pc.signalingState !== "stable");
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;
        await this.pc.setRemoteDescription(d);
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
    }
  }

  /** Swap (or add) the outgoing video track — used for camera and screen share. */
  async setVideo(track: MediaStreamTrack | null, stream: MediaStream) {
    const sender = this.pc.getSenders().find((s) => s.track?.kind === "video" || (s.track === null && s.dtmf === null && s !== this.audioSender()));
    if (sender) await sender.replaceTrack(track);
    else if (track) this.pc.addTrack(track, stream);
  }

  private audioSender() {
    return this.pc.getSenders().find((s) => s.track?.kind === "audio");
  }

  close() {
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
