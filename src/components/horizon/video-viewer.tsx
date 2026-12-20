import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Show one video track in a <video> element, reliably.
 *
 * - The element only gets the video track, never the audio, so phones (iPhone especially)
 *   always allow it to autoplay. Sound plays through separate hidden audio elements.
 * - When the other person turns their camera off and on again, or swaps it for a shared
 *   screen, the track goes quiet ("muted") and then comes back. Some browsers pause the
 *   video when that happens and never resume, which left tiles black, so it's restarted.
 */
export function useTrackVideo(
  ref: RefObject<HTMLVideoElement | null>,
  track: MediaStreamTrack | null,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!track) {
      el.srcObject = null;
      return;
    }
    const cur = el.srcObject as MediaStream | null;
    if (!cur || cur.getVideoTracks()[0] !== track) el.srcObject = new MediaStream([track]);
    const play = () => void el.play().catch(() => {});
    play();
    track.addEventListener("unmute", play);
    el.addEventListener("loadedmetadata", play);
    el.addEventListener("pause", play);
    // Some browsers stall without firing anything; nudge it every few seconds while it's stuck.
    const id = window.setInterval(() => {
      if (el.paused || el.readyState < 2) play();
    }, 3000);
    return () => {
      track.removeEventListener("unmute", play);
      el.removeEventListener("loadedmetadata", play);
      el.removeEventListener("pause", play);
      window.clearInterval(id);
    };
  }, [ref, track]);
}

/**
 * A video (camera or shared screen) shown over the whole screen, with an X to close it.
 *
 * It covers the browser window straight away, and also asks the browser for real full
 * screen where that's allowed (computers, Android). On iPhone, where web pages can't go
 * full screen, the window-sized view is what you get. Esc, the X, or leaving the browser's
 * full screen all close it.
 */
export function VideoViewer({
  stream,
  name,
  mirror,
  onClose,
}: {
  stream: MediaStream;
  name: string;
  mirror?: boolean;
  onClose: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const videoTrack = stream.getVideoTracks()[0] ?? null;
  useTrackVideo(videoRef, videoTrack);

  useEffect(() => {
    const box = boxRef.current;
    let entered = false;
    const onChange = () => {
      if (document.fullscreenElement === box) entered = true;
      else if (entered) closeRef.current(); // left the browser's full screen (Esc, swipe, etc.)
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    if (box?.requestFullscreen && document.fullscreenEnabled)
      void box.requestFullscreen().catch(() => {});
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
      if (document.fullscreenElement === box) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  // The video track ending (they stopped sharing) closes the viewer.
  useEffect(() => {
    if (!videoTrack) return;
    const end = () => closeRef.current();
    videoTrack.addEventListener("ended", end);
    return () => videoTrack.removeEventListener("ended", end);
  }, [videoTrack]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={boxRef}
      role="dialog"
      aria-label={`${name}, full screen`}
      // The viewer sits inside a clickable tile in React's tree, so keep its clicks from reopening it.
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[200] bg-black"
    >
      {/* Sound plays elsewhere, so this copy of the video stays muted. */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={cn("absolute inset-0 h-full w-full object-contain", mirror && "-scale-x-100")}
      />
      <button
        onClick={onClose}
        className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/30 backdrop-blur hover:bg-black/80"
        style={{ marginTop: "env(safe-area-inset-top)" }}
        aria-label="Close full screen"
        title="Close"
      >
        <X className="h-6 w-6" />
      </button>
      <div
        className="absolute bottom-3 left-3 max-w-[80%] truncate rounded-lg bg-black/60 px-2.5 py-1 text-sm font-semibold text-white"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        {name}
      </div>
    </div>,
    document.body,
  );
}
