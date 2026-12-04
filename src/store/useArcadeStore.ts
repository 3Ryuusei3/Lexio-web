/**
 * INFINITO arcade: the run of the current game (points, streak, lives),
 * what the last round gave (the lobby shows it) and the seconds the round
 * being played has won or lost (LARGUITAS, CRISTAL). Not persisted.
 */
import { create } from "zustand";
import {
  newRun,
  settleRound,
  type ArcadeRun,
  type RoundOutcome,
  type RoundResultInput,
} from "../modes/arcade/run";

interface ArcadeState {
  run: ArcadeRun;
  last: RoundOutcome | null;
  /** When the game started (duration of the saved score) */
  startedAt: number;
  /** Seconds the round being played has won (or lost) on its clock */
  roundBonus: number;
  addRoundSeconds: (n: number) => void;
  reset: () => void;
  settle: (r: RoundResultInput) => RoundOutcome;
}

const useArcadeStore = create<ArcadeState>((set, get) => ({
  run: newRun(),
  last: null,
  startedAt: Date.now(),
  roundBonus: 0,
  addRoundSeconds: (n) => set({ roundBonus: get().roundBonus + n }),
  reset: () => set({ run: newRun(), last: null, startedAt: Date.now(), roundBonus: 0 }),
  settle: (r) => {
    const { run, outcome } = settleRound(get().run, r);
    // The next round's clock starts clean
    set({ run, last: outcome, roundBonus: 0 });
    return outcome;
  },
}));

export const resetArcadeRun = () => useArcadeStore.getState().reset();

export default useArcadeStore;
