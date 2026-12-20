import { fireEvent, render, screen, waitFor, cleanup as unmount } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CallProvider, useCalls } from "./calls";

const mocks = vi.hoisted(() => {
  const channel = { on: vi.fn(), subscribe: vi.fn(), track: vi.fn(), presenceState: () => ({}), send: vi.fn() };
  return { channel, rpc: vi.fn(), getUserMedia: vi.fn(), toast: Object.assign(vi.fn(), { error: vi.fn() }) };
});
vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("./app-context", () => ({ useHorizon: () => ({ uid: "self", me: { display_name: "Test", avatar_url: null, decoration: null } }) }));
vi.mock("./cosmetics", () => ({ Avatar: () => null }));
vi.mock("@/lib/horizon/rtc", () => ({
  PeerLink: Object.assign(vi.fn(), { setVideoAll: vi.fn(async () => {}) }),
  startRingtone: () => () => {},
}));
vi.mock("@/lib/horizon/data", () => ({ useConversations: () => ({ data: [] }), conversationTitle: () => "Call", errMsg: () => "Error" }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  channel: () => mocks.channel,
  removeChannel: vi.fn(),
  rpc: mocks.rpc,
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: "call", conversation_id: "conv", started_by: "self", kind: "voice", status: "ringing" }, error: null }) }) }) }),
} }));

function Start() {
  const { startCall } = useCalls();
  return <button onClick={() => void startCall("conv", "voice")}>Start test call</button>;
}

function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CallProvider><Start /></CallProvider></QueryClientProvider>);
}

function track(kind: string) {
  return { kind, enabled: true, readyState: "live", stop: vi.fn() };
}

function stream(tracks: ReturnType<typeof track>[]) {
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((t) => t.kind === "audio"),
    getVideoTracks: () => tracks.filter((t) => t.kind === "video"),
    addTrack: (t: ReturnType<typeof track>) => tracks.push(t),
    removeTrack: (t: ReturnType<typeof track>) => { const i = tracks.indexOf(t); if (i >= 0) tracks.splice(i, 1); },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.channel.on.mockReturnValue(mocks.channel);
  mocks.channel.subscribe.mockReturnValue(mocks.channel);
  mocks.rpc.mockResolvedValue({ data: "call", error: null });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: mocks.getUserMedia } });
  vi.stubGlobal("MediaStream", class { getVideoTracks() { return []; } });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
});
afterEach(() => { unmount(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("mute and unmute actually disable and enable the microphone track", async () => {
  const mic = track("audio");
  mocks.getUserMedia.mockResolvedValue(stream([mic]));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  fireEvent.click(await screen.findByRole("button", { name: "Mute" }));
  expect(mic.enabled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Unmute" }));
  expect(mic.enabled).toBe(true);
});

it("undeafen restores the previously live microphone", async () => {
  const mic = track("audio");
  mocks.getUserMedia.mockResolvedValue(stream([mic]));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  fireEvent.click(await screen.findByRole("button", { name: "Deafen" }));
  expect(mic.enabled).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Undeafen" }));
  expect(mic.enabled).toBe(true);
});

it("undeafen preserves a microphone that was already muted", async () => {
  const mic = track("audio");
  mocks.getUserMedia.mockResolvedValue(stream([mic]));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  fireEvent.click(await screen.findByRole("button", { name: "Mute" }));
  fireEvent.click(screen.getByRole("button", { name: "Deafen" }));
  fireEvent.click(screen.getByRole("button", { name: "Undeafen" }));
  expect(mic.enabled).toBe(false);
});

it("camera off stops the device and leaves the microphone in the call", async () => {
  const mic = track("audio"), camera = track("video");
  const local = stream([mic]);
  mocks.getUserMedia.mockResolvedValueOnce(local).mockResolvedValueOnce(stream([camera]));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  fireEvent.click(await screen.findByRole("button", { name: "Turn camera on" }));
  fireEvent.click(await screen.findByRole("button", { name: "Turn camera off" }));
  await waitFor(() => expect(camera.stop).toHaveBeenCalledTimes(1));
  expect(local.getVideoTracks()).toHaveLength(0);
  expect(mic.enabled).toBe(true);
  expect(mic.stop).not.toHaveBeenCalled();
});

it("denied microphone does not ring another person or create a call", async () => {
  mocks.getUserMedia.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  await waitFor(() => expect(mocks.toast.error).toHaveBeenCalled());
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("hanging up releases both microphone and camera", async () => {
  const mic = track("audio"), camera = track("video");
  mocks.getUserMedia.mockResolvedValueOnce(stream([mic])).mockResolvedValueOnce(stream([camera]));
  mount();
  fireEvent.click(screen.getByText("Start test call"));
  fireEvent.click(await screen.findByRole("button", { name: "Turn camera on" }));
  await screen.findByRole("button", { name: "Turn camera off" });
  fireEvent.click(screen.getByRole("button", { name: "Leave call" }));
  expect(mic.stop).toHaveBeenCalled();
  expect(camera.stop).toHaveBeenCalled();
});