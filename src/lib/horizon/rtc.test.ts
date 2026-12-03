import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { PeerLink } from "./rtc";

class Stream {
  tracks: { id: string; kind: string }[] = [];
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((t) => t.kind === "audio"); }
  getVideoTracks() { return this.tracks.filter((t) => t.kind === "video"); }
  addTrack(track: { id: string; kind: string }) { this.tracks.push(track); }
  removeTrack(track: { id: string }) { this.tracks = this.tracks.filter((t) => t.id !== track.id); }
}
const sender = () => ({ replaceTrack: vi.fn().mockResolvedValue(undefined), setStreams: vi.fn() });
class Connection {
  signalingState = "stable";
  remoteDescription: RTCSessionDescriptionInit | null = null;
  localDescription = { toJSON: () => ({ type: "answer" }) };
  video = { sender: sender(), receiver: { track: { kind: "video" } }, direction: "recvonly" };
  addTrack = vi.fn(() => sender());
  addTransceiver = vi.fn(() => this.video);
  getTransceivers = () => [this.video];
  setRemoteDescription = vi.fn(async (d: RTCSessionDescriptionInit) => { this.remoteDescription = d; });
  setLocalDescription = vi.fn().mockResolvedValue(undefined);
  addIceCandidate = vi.fn().mockResolvedValue(undefined);
  close = vi.fn();
}

beforeEach(() => { vi.stubGlobal("MediaStream", Stream); vi.stubGlobal("RTCPeerConnection", Connection); });
afterEach(() => vi.unstubAllGlobals());
const local = () => new Stream() as unknown as MediaStream;
const channel = () => ({ send: vi.fn() }) as unknown as RealtimeChannel;

it("keeps audio and video in a single remote stream even without stream IDs", () => {
  const received = vi.fn();
  const peer = new PeerLink("a", "b", channel(), local(), received, vi.fn());
  const audio = { id: "mic", kind: "audio" };
  const video = { id: "camera", kind: "video" };
  peer.pc.ontrack?.({ track: audio, streams: [] } as unknown as RTCTrackEvent);
  peer.pc.ontrack?.({ track: video, streams: [] } as unknown as RTCTrackEvent);
  const stream = received.mock.calls[1]?.[0] as Stream;
  expect(stream.getAudioTracks()).toHaveLength(1);
  expect(stream.getVideoTracks()).toHaveLength(1);
  expect(received.mock.calls[0]?.[0]).toBe(stream);
});

it("answerer reuses the offered video sender rather than creating a silent duplicate", async () => {
  const peer = new PeerLink("b", "a", channel(), local(), vi.fn(), vi.fn());
  const pc = peer.pc as unknown as Connection;
  expect(pc.addTransceiver).not.toHaveBeenCalled();
  await peer.handle({ from: "a", to: "b", description: { type: "offer", sdp: "offer" } });
  const camera = { kind: "video" } as MediaStreamTrack;
  await peer.setVideo(camera, local());
  expect(pc.video.sender.replaceTrack).toHaveBeenLastCalledWith(camera);
  expect(pc.video.direction).toBe("sendrecv");
  expect(pc.addTransceiver).not.toHaveBeenCalled();
});

it("camera off and on reuse the reserved sender", async () => {
  const peer = new PeerLink("a", "b", channel(), local(), vi.fn(), vi.fn());
  const pc = peer.pc as unknown as Connection;
  const camera = { kind: "video" } as MediaStreamTrack;
  await peer.setVideo(camera, local());
  await peer.setVideo(null, local());
  await peer.setVideo(camera, local());
  expect(pc.addTransceiver).toHaveBeenCalledTimes(1);
  expect(pc.video.sender.replaceTrack.mock.calls.map((args) => args[0])).toEqual([camera, null, camera]);
});