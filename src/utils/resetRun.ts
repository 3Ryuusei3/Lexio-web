import { NO_MECHANICS } from "../constant/noMechanics";
import { getMode } from "../modes";
import { resetArcadeRun } from "../store/useArcadeStore";
import useGameStore from "../store/useGameStore";

/** Everything the run had back to its start (points, level, clock…). Not the
 *  round's word: a rematch has already picked the next one */
export function resetRun() {
  const s = useGameStore.getState();
  s.setTotalPoints(0);
  s.setLevel(1);
  s.setGameMechanics({ ...NO_MECHANICS });
  s.setGameTime(getMode(s.gameMode).startTime);
  s.setNumberOfPerfectRounds(0);
  s.setNumberOfRounds(0);
  s.setLevelsToAdvance(0);
  s.setPreviousRoundsWords([]);
  resetArcadeRun();
}
