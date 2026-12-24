import { useEffect } from "react";

/**
 * The screen stays on while a game is open (thinking with the phone in hand,
 * or a main screen nobody touches, it went dark). The browser lets go of it
 * when the page is hidden: asked for again on coming back. Where it isn't
 * supported (iOS before 16.4) or allowed (low battery), nothing happens.
 */
export default function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let off = false;
    const ask = async () => {
      if (off || document.hidden || (lock && !lock.released)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (off) void got.release();
        else lock = got;
      } catch {
        /* not allowed now: the next time the page comes back */
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
