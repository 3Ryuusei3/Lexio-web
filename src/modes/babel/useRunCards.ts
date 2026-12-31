import { useMemo } from "react";

import useBabelStore from "../../store/useBabelStore";
import type { RunCards } from "./cardGains";
import { computeEffects } from "./cards";
import { runPoints } from "./economy";
import useEventRewards from "./useEventRewards";

/** Not over yet: no coins left nor bonus for no mistakes to share out */
const NO_END = { coins: 0, noErrors: false };

/** The cards of the run being played, with what they have given up to the
 *  last floor */
export default function useRunCards(): RunCards {
  const cards = useBabelStore((s) => s.cards);
  const floors = useBabelStore((s) => s.results);
  const events = useEventRewards();
  return useMemo(
    () => ({ cards, floors, events, score: NO_END, total: runPoints(floors, computeEffects(cards)), live: true }),
    [cards, floors, events],
  );
}
