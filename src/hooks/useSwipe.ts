import { useRef, type TouchEvent } from "react";

/** A sideways swipe this long moves the carousel */
const SWIPE_PX = 45;

/** A finger across a carousel: 1 to the next one, -1 to the one before */
export default function useSwipe(onSwipe: (step: -1 | 1) => void) {
  const from = useRef<number | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = e.touches[0].clientX;
    },
    onTouchEnd: (e: TouchEvent) => {
      if (from.current === null) return;
      const dx = e.changedTouches[0].clientX - from.current;
      from.current = null;
      if (Math.abs(dx) >= SWIPE_PX) onSwipe(dx < 0 ? 1 : -1);
    },
  };
}
