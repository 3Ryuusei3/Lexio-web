import { useEffect, useState } from "react";

import {
  lightningPhase,
  nextLightningChange,
  type LightningPhase,
} from "../modes/arcade/lexio";

/**
 * RELÁMPAGO: where the lightning is in its cycle (every 15 s it warns, the
 * word list goes dark, then the cells of its letter). Counted from the
 * round's start; re-renders only when the phase changes.
 */
export default function useLightning(
  enabled: boolean,
  startedAt: number,
): LightningPhase {
  const [phase, setPhase] = useState<LightningPhase>("none");
  useEffect(() => {
    if (!enabled) {
      setPhase("none");
      return;
    }
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const elapsed = Date.now() - startedAt;
      setPhase(elapsed < 0 ? "none" : lightningPhase(elapsed));
      const next = elapsed < 0 ? 0 : nextLightningChange(elapsed);
      id = setTimeout(tick, Math.max(16, next - elapsed));
    };
    tick();
    return () => clearTimeout(id);
  }, [enabled, startedAt]);
  return phase;
}
