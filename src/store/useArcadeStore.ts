/**
 * INFINITO arcade: the run of the current game (points, streak, lives) and
 * what the last round gave (the lobby shows it). Not persisted.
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
  reset: () => void;
  settle: (r: RoundResultInput) => RoundOutcome;
}

const useArcadeStore = create<ArcadeState>((set, get) => ({
  run: newRun(),
  last: null,
  startedAt: Date.now(),
  reset: () => set({ run: newRun(), last: null, startedAt: Date.now() }),
  settle: (r) => {
    const { run, outcome } = settleRound(get().run, r);
    set({ run, last: outcome });
    return outcome;
  },
}));

export const resetArcadeRun = () => useArcadeStore.getState().reset();

export default useArcadeStore;
