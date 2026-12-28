import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { useGroupSize } from "../groupGoal";
import type { NextFloorContext } from "./nextFloor";

/** The run as the next floor's numbers need it */
export default function useNextFloorContext(): NextFloorContext {
  const cards = useBabelStore((s) => s.cards);
  const extraTime = useBabelStore((s) => s.extraTime);
  const carriedSeconds = useBabelStore((s) => s.carriedSeconds);
  const tide = useBabelStore((s) => s.tide);
  const umbrella = useBabelStore((s) => s.umbrellaPending);
  const bossWeak = useBabelStore((s) => s.bossWeak);
  const eventTier = useBabelStore((s) => s.eventTier);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const groupSize = useGroupSize();
  return { cards, extraTime, carriedSeconds, tide, umbrella, bossWeak, eventTier, difficulty, groupSize };
}
