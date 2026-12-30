import { useEffect, useRef } from "react";

import { msUntilQuiet, preloadSfx, sfx } from "../utils/sfx";

/** Semitones above the first line's note, line by line (a major scale) */
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];

/** Round breakdowns already heard: looked at again, they stay quiet */
const heard = new Set<unknown>();

/**
 * The round's points counted line by line (INFINITO arcade, BABEL): a tick
 * per line, each higher and a little louder, then the total. Only the first
 * time a round's breakdown shows (`key` names it); a tap that shows it all
 * stops the ticks and goes to the total.
 */
export default function useTallySound(key: unknown, shown: number, steps: number, skipped: boolean) {
  // Decided when the screen opens: a breakdown seen before stays quiet
  const quiet = useRef<boolean | null>(null);
  if (quiet.current === null) {
    quiet.current = key == null || heard.has(key);
    if (key != null) heard.add(key);
  }
  const played = useRef(0);
  const totalDone = useRef(false);
  const cancel = useRef<() => void>();

  useEffect(() => {
    if (!quiet.current) preloadSfx("tally", "tallyTotal");
    return () => cancel.current?.();
  }, []);

  useEffect(() => {
    if (quiet.current || totalDone.current) return;
    if (shown >= steps) {
      totalDone.current = true;
      // (not over the round's fanfare: when it has passed)
      cancel.current = afterFanfare(0, () => sfx("tallyTotal", { volume: 0.55 }));
      return;
    }
    if (skipped || shown <= played.current) return;
    played.current = shown;
    if (msUntilQuiet() > 0) return;
    const i = Math.min(shown - 1, SCALE.length - 1);
    sfx("tally", {
      volume: Math.min(0.6, 0.25 + 0.04 * i),
      rate: Math.pow(2, SCALE[i] / 12),
    });
  }, [shown, steps, skipped]);
}

/**
 * A delay under the round's fanfare: `ms`, and longer while the round's fanfare is
 * still loud (the count starts once it has passed). Cancel with the result.
 */
export function afterFanfare(ms: number, then: () => void): () => void {
  let id = setTimeout(function go() {
    const wait = msUntilQuiet();
    if (wait > 0) id = setTimeout(go, wait);
    else then();
  }, ms);
  return () => clearTimeout(id);
}
