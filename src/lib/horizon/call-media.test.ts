import { afterEach, describe, expect, it, vi } from "vitest";
import { getCallMedia } from "./call-media";

afterEach(() => vi.restoreAllMocks());

describe("call device access", () => {
  it("keeps microphone audio when camera permission is denied", async () => {
    const stream = { addTrack: vi.fn() };
    const denial = new DOMException("Denied", "NotAllowedError");
    const getUserMedia = vi.fn().mockResolvedValueOnce(stream).mockRejectedValueOnce(denial);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    const result = await getCallMedia(true);
    expect(result.stream).toBe(stream);
    expect(result.cameraError).toBe(denial);
    expect(getUserMedia.mock.calls[0]?.[0]).toMatchObject({ video: false });
    expect(getUserMedia.mock.calls[1]?.[0]).toMatchObject({ audio: false });
  });

  it("never requests the camera for voice calls", async () => {
    const stream = { addTrack: vi.fn() };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    expect((await getCallMedia(false)).stream).toBe(stream);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia.mock.calls[0]?.[0]).toMatchObject({ video: false });
  });

  it("does not request camera or enter a call when the microphone is denied", async () => {
    const denial = new DOMException("Denied", "NotAllowedError");
    const getUserMedia = vi.fn().mockRejectedValue(denial);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    await expect(getCallMedia(true)).rejects.toBe(denial);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("adds the acquired camera track to the microphone stream", async () => {
    const video = { kind: "video" };
    const stream = { addTrack: vi.fn() };
    const getUserMedia = vi.fn().mockResolvedValueOnce(stream).mockResolvedValueOnce({ getVideoTracks: () => [video] });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    const result = await getCallMedia(true);
    expect(result.cameraError).toBeNull();
    expect(stream.addTrack).toHaveBeenCalledWith(video);
  });
});