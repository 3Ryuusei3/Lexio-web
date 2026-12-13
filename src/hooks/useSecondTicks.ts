import { useEffect, useState } from "react";

/**
 * "Now", for a label of whole seconds left until `until` (a Date.now() time):
 * re-renders only when that number changes, and once more when it reaches 0,
 * instead of several times a second (battery, on phones). Bars that empty
 * smoothly go by CSS, not by this.
 */
export default function useSecondTicks(until: number | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const left = until - t;
      if (left <= 0) return;
      // Just past the next whole second, so the rounded-up value has changed
      id = setTimeout(tick, (left % 1000 || 1000) + 5);
    };
    tick();
    // Background tabs throttle timers: catch up when coming back
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(id);
      tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [until]);
  return now;
}
