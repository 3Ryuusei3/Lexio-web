import { useEffect, useState } from "react";

import useGameFields from "../store/useGameFields";

/** Before the 3: the screen comes in and settles (no number yet) */
export const COUNTDOWN_LEAD_MS = 700;
/** Each number */
const STEP_MS = 1000;
/** "¡YA!" stays this long before the game (single player) */
const GO_MS = 900;

/**
 * The countdown before a round: a short lead (the screen comes in), then
 * 3, 2, 1 one second each and "¡YA!".
 * - step: 3, 2, 1; null during the lead; 0 = "¡YA!"
 * - Steps follow each other (none is skipped if the phone stalls a moment),
 *   timed from when the screen is first painted, not from when it mounted.
 * - onCount: called when the 3 shows (the countdown sound starts there).
 * Single player: the game starts after "¡YA!". Rooms: the screen moves on
 * when the room does (see GameLoading).
 */
const useCountdown = (onCount?: () => void) => {
  const { setMode, roomCode } = useGameFields("setMode", "roomCode");
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let start = 0;
    // Each step at its time from the start (no drift); a late one still
    // shows, the next one keeps its time
    const schedule = (next: number) => {
      const at = start + COUNTDOWN_LEAD_MS + (3 - next) * STEP_MS;
      timer = setTimeout(
        () => {
          if (cancelled) return;
          setStep(next);
          if (next === 3) onCount?.();
          if (next > 0) schedule(next - 1);
          else if (!roomCode) timer = setTimeout(() => setMode("game"), GO_MS);
        },
        Math.max(0, at - performance.now()),
      );
    };
    // From the first frame on screen
    const raf = requestAnimationFrame(() => {
      start = performance.now();
      schedule(3);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
    // Once per screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return step;
};

export default useCountdown;
