import { useEffect, useState } from "react";

type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/**
 * Put an element in browser full screen, or take it out if it already is.
 * Works inside another full-screen element too (a video tile inside a full-screen call).
 * iPhone Safari only allows full screen on a <video>, so pass one as a fallback when there is one.
 */
export function toggleFullscreen(el: HTMLElement | null, video?: HTMLVideoElement | null) {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement && (!el || document.fullscreenElement === el)) {
    void document.exitFullscreen().catch(() => {});
    return;
  }
  const fallback = () => (video as WebkitVideo | null | undefined)?.webkitEnterFullscreen?.();
  if (el?.requestFullscreen) void el.requestFullscreen().catch(fallback);
  else fallback();
}

/** Whether the browser can show an element full screen at all (false on iPhone). */
export function canFullscreen() {
  return typeof document !== "undefined" && !!document.fullscreenEnabled;
}

/** True while `el` is the element shown full screen. */
export function useIsFullscreen(el: HTMLElement | null) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setOn(!!el && document.fullscreenElement === el);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [el]);
  return on;
}
