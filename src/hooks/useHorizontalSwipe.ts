import { useRef, type MouseEvent, type PointerEvent } from "react";

const MIN_DISTANCE_PX = 60;
const MAX_DURATION_MS = 700;

/**
 * Touch swipe left/right on a container that still scrolls vertically
 * (pair it with `touch-action: pan-y`). Clicks that end a swipe are swallowed
 * so a card under the finger does not open.
 */
export function useHorizontalSwipe(handlers: { onSwipeLeft: () => void; onSwipeRight: () => void }) {
  const startRef = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const swallowClickRef = useRef(false);

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse") return;
      startRef.current = { x: event.clientX, y: event.clientY, time: Date.now(), id: event.pointerId };
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const start = startRef.current;
      startRef.current = null;
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      const quick = Date.now() - start.time <= MAX_DURATION_MS;
      if (!quick || Math.abs(dx) < MIN_DISTANCE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      swallowClickRef.current = true;
      window.setTimeout(() => {
        swallowClickRef.current = false;
      }, 350);
      if (dx < 0) handlers.onSwipeLeft();
      else handlers.onSwipeRight();
    },
    onPointerCancel: () => {
      startRef.current = null;
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!swallowClickRef.current) return;
      swallowClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
