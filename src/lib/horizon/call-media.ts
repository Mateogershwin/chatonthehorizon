const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const CAMERA: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" };

export function mediaError(error: unknown, device: "microphone" | "camera"): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return `Allow ${device} access in your browser's site permissions, then try again.`;
  if (name === "NotFoundError") return `No ${device} was found. Connect one and try again.`;
  if (name === "NotReadableError" || name === "AbortError") return `Your ${device} is busy. Close other apps using it, then try again.`;
  return `Couldn't access your ${device}. Check your device and browser permissions.`;
}

/** Ask for the microphone separately: a blocked camera must not block voice. */
export async function getCallMedia(video: boolean): Promise<{ stream: MediaStream; cameraError: unknown | null }> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure browser with microphone support.");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: false });
  if (!video) return { stream, cameraError: null };
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: CAMERA });
    camera.getVideoTracks().forEach((track) => stream.addTrack(track));
    return { stream, cameraError: null };
  } catch (cameraError) {
    return { stream, cameraError };
  }
}