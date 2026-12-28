import useBabelStore from "../../store/useBabelStore";
import { minionOf, type BossId } from "./bosses";
import { eliteTier } from "./floors";

/** Whose minion waits behind an elite floor's door (null: not a crossroads,
 *  or the boss isn't known) */
export default function useMinion(floor: number): BossId | null {
  const bossId = useBabelStore((s) => s.bossId);
  const minions = useBabelStore((s) => s.minions);
  return minionOf(bossId, minions, eliteTier(floor));
}
