import { useMemo } from "react";

import useBabelStore from "../../store/useBabelStore";
import { eventRewards } from "./eventRewards";

/** The run's event rewards still with it (shown with your cards) */
export default function useEventRewards() {
  const log = useBabelStore((s) => s.log);
  const results = useBabelStore((s) => s.results);
  return useMemo(() => eventRewards(log, results), [log, results]);
}

/** How many "your cards" says: cards and event rewards */
export const useCardCount = () => useBabelStore((s) => s.cards.length) + useEventRewards().length;
