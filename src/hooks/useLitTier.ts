import { useEffect, useState } from "react";

import { lexioSignMs, TIER_LEXIO, TIER_SUPER } from "../modes/arcade/lexio";
import type { LexioRun } from "./useArcadeRound";

/** The board lights up a moment before its sign has quite gone */
const BEFORE_MS = 50;

/**
 * MODO LEXIO (1) or SÚPER LEXIO (2) as the board shows it (0: neither): the
 * bar, the box and the letters change once the sign has gone, not under it.
 * Already in it as the board comes up (a reload, a phone back in the room): at
 * once.
 */
export default function useLitTier(mode: LexioRun | null | undefined): number {
  const tier = mode ? Math.min(TIER_SUPER, mode.tier ?? (mode.super ? TIER_SUPER : TIER_LEXIO)) : 0;
  const [lit, setLit] = useState(tier);
  if (lit > tier) setLit(tier);
  const wait = lexioSignMs(!!mode?.sign) - BEFORE_MS;
  useEffect(() => {
    const id = setTimeout(() => setLit(tier), wait);
    return () => clearTimeout(id);
  }, [tier, wait]);
  return Math.min(lit, tier);
}
