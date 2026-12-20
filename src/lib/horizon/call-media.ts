const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
/**
 * Everyone sends their camera to everyone else directly, so each extra person multiplies
 * the work. 540p at up to 24 fps keeps calls smooth on ordinary laptops and phones.
 */
export const CAMERA: MediaTrackConstraints = {
  width: { ideal: 960 },
  height: { ideal: 540 },
  frameRate: { ideal: 24, max: 30 },
  facingMode: "user",
};

export function mediaError(error: unknown, device: "microphone" | "camera"): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return `Allow ${device} access in your browser's site permissions, then try again.`;
  if (name === "NotFoundError") return `No ${device} was found. Connect one and try again.`;
  if (name === "TimeoutError")
    return `Your ${device} didn't respond. Check for a permission prompt next to the address bar, or unplug it and plug it back in.`;
  if (name === "NotReadableError" || name === "AbortError")
    return device === "camera"
      ? `Your camera couldn't start (${name}). Your computer refused to open it: check Settings > Privacy & security > Camera ("Let desktop apps access your camera" on), and that no other app or browser window is using it. Try the Windows Camera app to see if it works there.`
      : `Your ${device} is busy. Close other apps using it, then try again.`;
  return `Couldn't access your ${device}${name ? ` (${name})` : ""}. Check your device and browser permissions.`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** getUserMedia that gives up if the camera never answers (a hung driver or an ignored prompt). */
function askCamera(video: MediaTrackConstraints | true): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      done = true;
      const e = new Error("The camera didn't respond.");
      e.name = "TimeoutError";
      reject(e);
    }, 12000);
    navigator.mediaDevices.getUserMedia({ audio: false, video }).then(
      (s) => {
        clearTimeout(timer);
        if (done) s.getTracks().forEach((t) => t.stop()); // arrived too late; let it go
        else resolve(s);
      },
      (e: unknown) => {
        clearTimeout(timer);
        if (!done) reject(e);
      },
    );
  });
}

/**
 * Turn the camera on, retrying when it's briefly busy.
 *
 * Windows releases a camera a moment after it's stopped, so turning it off and straight
 * back on used to fail with "busy". Some webcams also refuse the 720p request when another
 * app has them at another size. So on those errors it waits and tries again, then falls
 * back to whatever size the camera offers.
 */
export async function getCamera(): Promise<MediaStreamTrack> {
  const attempts: [number, MediaTrackConstraints | true][] = [
    [0, CAMERA],
    [600, CAMERA],
    [1200, true],
  ];
  let last: unknown = null;
  const retryable = (error: unknown) => {
    const name = error instanceof Error ? error.name : "";
    return ["NotReadableError", "AbortError", "OverconstrainedError", "TimeoutError"].includes(name);
  };
  const tryOnce = async (video: MediaTrackConstraints | true) => {
    const s = await askCamera(video);
    const t = s.getVideoTracks()[0];
    if (t) return t;
    s.getTracks().forEach((x) => x.stop());
    return null;
  };
  for (const [wait, video] of attempts) {
    if (wait) await sleep(wait);
    try {
      const t = await tryOnce(video);
      if (t) return t;
    } catch (error) {
      last = error;
      if (!retryable(error)) throw error;
      // A camera that never answers won't answer a second time either.
      if (error instanceof Error && error.name === "TimeoutError") break;
    }
  }
  // The browser's default camera may be one that can't start, such as a virtual camera
  // (OBS, NVIDIA Broadcast, Snap Camera) whose app isn't running. Try each other camera.
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === "videoinput" && d.deviceId,
    );
    for (const cam of cams) {
      try {
        const t = await tryOnce({ deviceId: { exact: cam.deviceId } });
        if (t) return t;
      } catch (error) {
        last = error;
      }
    }
  } catch {
    /* can't list cameras; report the first error */
  }
  console.warn("camera failed", last);
  throw last ?? new Error("no camera");
}

/** Ask for the microphone separately: a blocked camera must not block voice. */
export async function getCallMedia(video: boolean): Promise<{ stream: MediaStream; cameraError: unknown | null }> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure browser with microphone support.");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: false });
  if (!video) return { stream, cameraError: null };
  try {
    stream.addTrack(await getCamera());
    return { stream, cameraError: null };
  } catch (cameraError) {
    return { stream, cameraError };
  }
}