import useBabelStore from "../../store/useBabelStore";
import type { BossId } from "./bosses";
import { BOSS_FLOOR, eliteTier } from "./floors";
import useMinion from "./useMinion";

/** Who waits on the floor being played or just scored, and its face's level
 *  (BossIcon): 0 the minion (floor 4), 1 the elite (floor 8), 2 the boss */
export default function useFloorGuard(): { who: BossId | null; level: 0 | 1 | 2 } {
  const floor = useBabelStore((s) => s.floor);
  const bossId = useBabelStore((s) => s.bossId);
  const minion = useMinion(floor);
  return floor < BOSS_FLOOR && minion ? { who: minion, level: eliteTier(floor) === 0 ? 0 : 1 } : { who: bossId, level: 2 };
}
