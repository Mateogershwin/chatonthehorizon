import { useRef, type MouseEvent, type PointerEvent } from "react";

const HOLD_MS = 450;
const MOVE_PX = 10;

/**
 * Returns props for press-and-hold: holding a finger on a touch screen (or right-clicking
 * with a mouse) calls the given action. Moving the finger (scrolling) cancels it, and the tap that ends a long press doesn't
 * also click whatever was under the finger.
 */
export function useLongPress() {
  const action = useRef<() => void>(() => {});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  function cancel() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }

  function fire() {
    cancel();
    fired.current = true;
    if (typeof navigator !== "undefined") navigator.vibrate?.(10);
    action.current();
  }

  /** Spread the result on each element that can be held; one finger at a time shares the state. */
  return (onLongPress: () => void) => ({
    onPointerDown(e: PointerEvent) {
      fired.current = false;
      action.current = onLongPress;
      if (e.pointerType === "mouse") return;
      start.current = { x: e.clientX, y: e.clientY };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(fire, HOLD_MS);
    },
    onPointerMove(e: PointerEvent) {
      if (!start.current) return;
      if (
        Math.abs(e.clientX - start.current.x) > MOVE_PX ||
        Math.abs(e.clientY - start.current.y) > MOVE_PX
      )
        cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent) {
      // Keep the browser's own menu for links, text boxes and selected text.
      const el = e.target as HTMLElement;
      if (el.closest("a[href], input, textarea") || window.getSelection()?.toString()) {
        cancel();
        return;
      }
      e.preventDefault();
      action.current = onLongPress;
      if (!fired.current) fire();
    },
    onClickCapture(e: MouseEvent) {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  });
}
