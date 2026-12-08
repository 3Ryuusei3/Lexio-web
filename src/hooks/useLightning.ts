import { useEffect, useMemo, useState } from "react";

import {
  lightningPhase,
  lightningSchedule,
  nextLightningChange,
  type LightningPhase,
} from "../modes/arcade/lexio";

/**
 * RELÁMPAGO: where the lightning is (three strikes before the letters show,
 * see lightningSchedule). Counted from the round's start; re-renders only
 * when the phase changes.
 */
export default function useLightning(
  enabled: boolean,
  startedAt: number,
  /** ms from the round's start until the letters show */
  revealMs: number,
  /** Most strikes (BABEL, Tormenta with Tijeras: 2) */
  maxStrikes = 3,
): LightningPhase {
  const [phase, setPhase] = useState<LightningPhase>("none");
  const starts = useMemo(() => lightningSchedule(revealMs, maxStrikes), [revealMs, maxStrikes]);
  useEffect(() => {
    if (!enabled || starts.length === 0) {
      setPhase("none");
      return;
    }
    let id: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const elapsed = Date.now() - startedAt;
      setPhase(elapsed < 0 ? "none" : lightningPhase(elapsed, starts));
      const next = nextLightningChange(Math.max(0, elapsed), starts);
      if (next !== Infinity) id = setTimeout(tick, Math.max(16, next - elapsed));
    };
    tick();
    return () => clearTimeout(id);
  }, [enabled, startedAt, starts]);
  return phase;
}
