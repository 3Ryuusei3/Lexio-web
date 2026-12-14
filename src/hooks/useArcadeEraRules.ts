import { useMemo } from "react";

import { eraOf } from "../modes/arcade/eras";
import { eraEffectsOf, eraRulesFor, newRulesAt, rulesKeyFor } from "../modes/arcade/eraRules";
import useArcadeStore from "../store/useArcadeStore";
import useGameStore from "../store/useGameStore";

/**
 * INFINITO arcade: the rules an era brings (one for, one against) and what
 * they change. By level (its era) or, with `byEra`, by the era itself.
 */
export default function useArcadeEraRules(level: number, byEra = false) {
  const seed = useArcadeStore((s) => s.run.ruleSeed);
  const players = useGameStore((s) => s.players);
  const roomCode = useGameStore((s) => s.roomCode);
  const era = byEra ? level : eraOf(level);
  return useMemo(() => {
    const key = rulesKeyFor(players === "multi", roomCode, seed);
    const rules = eraRulesFor(era, key);
    // (first time in this game: tagged NUEVO)
    return { era, rules, effects: eraEffectsOf(era, rules), fresh: newRulesAt(era, key) };
  }, [era, players, roomCode, seed]);
}
