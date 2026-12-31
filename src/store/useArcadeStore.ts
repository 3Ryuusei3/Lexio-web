/**
 * INFINITO arcade: the run of the current game (points, lives),
 * what the last round gave (the lobby shows it) and the seconds the round
 * being played has won or lost (LARGUITAS, CRISTAL). Not persisted.
 * Rooms: the host's is the real one; the phones keep a copy (see
 * modes/arcade/room), with the round's LEXIO bar as the host has it (live).
 */
import { create } from "zustand";
import {
  newRun,
  settleRound,
  type ArcadeRun,
  type RoundOutcome,
  type RoundResultInput,
} from "../modes/arcade/run";
import type { Hint } from "../modes/arcade/lexio";

/** Rooms: the round's LEXIO bar, MODO LEXIO and hints, as the host has them */
export interface ArcadeLive {
  round_id: number;
  fill: number;
  /** Where on it MODO LEXIO is (not sent by hosts on an older build) */
  mark?: number;
  /** MODO LEXIO running (until: this device's clock) */
  mode: {
    multiplier: number;
    until: number;
    super?: boolean;
    tier?: number;
    since?: number;
    sign?: boolean;
  } | null;
  hints: Hint[];
  lexioWords: Record<string, number>;
  /** (not sent by hosts on an older build) */
  lexioTiers?: Record<string, number>;
  /** Golden hints (their words count ×2; not sent by older hosts) */
  goldHints?: Hint[];
  /** SALVAVIDAS given (not sent by older hosts) */
  lifeline?: boolean;
  clockFx: { id: number; seconds: number } | null;
  /** Seconds the round has won or lost (LARGUITAS, CRISTAL) */
  bonus: number;
}

interface ArcadeState {
  run: ArcadeRun;
  last: RoundOutcome | null;
  /** Goes up with every round settled (a new `last`) */
  lastId: number;
  /** When the game started (duration of the saved score) */
  startedAt: number;
  /** Seconds the round being played has won (or lost) on its clock */
  roundBonus: number;
  /** Rooms: the round's bar as the host has it */
  live: ArcadeLive | null;
  /** Rooms, the phones: letters of the next board (the host's word) */
  roomLetters: number | null;
  /** The welcome before level 1 is up (rooms: the host's, sent to all) */
  welcome: boolean;
  /** MODO LEXIO's sign on screen: the round's clock shows `leftMs` until
   *  then, stopped (this device's clock; see GameScreen) */
  lexioPause: { until: number; leftMs: number } | null;
  addRoundSeconds: (n: number) => void;
  reset: () => void;
  settle: (r: RoundResultInput) => RoundOutcome;
}

const useArcadeStore = create<ArcadeState>((set, get) => ({
  run: newRun(),
  last: null,
  lastId: 0,
  startedAt: Date.now(),
  roundBonus: 0,
  live: null,
  roomLetters: null,
  welcome: false,
  lexioPause: null,
  addRoundSeconds: (n) => set({ roundBonus: get().roundBonus + n }),
  reset: () =>
    set({ run: newRun(), last: null, lastId: 0, startedAt: Date.now(), roundBonus: 0, live: null, roomLetters: null, welcome: false, lexioPause: null }),
  settle: (r) => {
    const { run, outcome } = settleRound(get().run, r);
    // The next round's clock starts clean
    set({ run, last: outcome, lastId: get().lastId + 1, roundBonus: 0 });
    return outcome;
  },
}));

export const resetArcadeRun = () => useArcadeStore.getState().reset();

export default useArcadeStore;
