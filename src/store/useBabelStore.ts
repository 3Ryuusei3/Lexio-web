import { create } from "zustand";

import type { OwnedCard } from "../modes/babel/cards";
import type { BossId } from "../modes/babel/bosses";
import type { FloorResult, ScoreBreakdown, ShopOffer } from "../modes/babel/economy";

/** Where a run is between floors (rooms show the screen from it) */
export type BabelPhase =
  | "floor"
  | "choice"
  | "summary"
  | "next"
  | "shop"
  | "event"
  | "life"
  | "starting"
  | "finished";

/**
 * A BABEL run. Lives only in memory: a reload ends the run. In a room the
 * host's store is the real one; it is sent to everyone (see modes/babel/room)
 * and the players' stores are copies.
 */
export interface BabelRunState {
  floor: number;
  coins: number;
  /** Extra lives: a failed floor is played again */
  lives: number;
  cards: OwnedCard[];
  /** "Congelar" bought at the shop: +10 s when used during a floor */
  freezes: number;
  results: FloorResult[];
  /** Wrong words in the whole run */
  errors: number;
  bossId: BossId | null;
  /** Sage (floor 9 shop): the two bosses to choose from */
  bossOptions: BossId[] | null;
  /** Seconds carried to the next floor (Herencia) */
  carriedSeconds: number;
  /** Cards offered after the floor just passed */
  choice: string[] | null;
  /** Card picked after the floor just passed (shown in its summary) */
  picked: string | null;
  shop: ShopOffer[] | null;
  /** Waiting for the player to pick one of their cards: drop a pact
   *  (Exorcista), improve one (Herrero, evento), swap one (Trueque) */
  pendingPick: "exorcist" | "blacksmith" | "swap" | "upgrade" | null;
  /** "Cambiar objetos" used in this shop (each one costs one more) */
  rerolls: number;
  /** Eco: the next advantage picked counts double */
  echoPending: boolean;
  /** Tijeras: the next pact picked punishes half */
  scissorsPending: boolean;
  /** Amuleto: the next card choice has 4 cards, one rare at least */
  amuletPending: boolean;
  /** Lupa: uses left (shows a whole word during a floor) */
  magnifiers: number;
  /** Words shown by the Lupa on this floor */
  revealedWords: string[];
  /** Escalera: the next floor is skipped */
  skipNext: boolean;
  /** Stops visited (the floor they come after): the tower ticks them */
  visitedStops: number[];
  /** What the shops have offered in this run (offerSeenKey): new things
   *  come first */
  seenShop: string[];
  /** Room shop: what each player would buy (offer key), for the captain */
  shopVotes: Record<string, string>;
  /** Comodín: the next choice gives two cards */
  wildcardPending: boolean;
  /** Paraguas: the next floor comes without challenges */
  umbrellaPending: boolean;
  /** Last thing that happened, shown once (e.g. "+1 vida usada") */
  notice: string | null;
  finished: boolean;
  won: boolean;
  score: ScoreBreakdown | null;
  startedAt: number;
  durationMs: number;
  /** Played in a room (shared run) */
  multi: boolean;
  phase: BabelPhase;
  /** Room: the only player who uses the cards' powers (congelar, subir) */
  captainId: number | null;
  /** Room: card votes after a floor (player id → card id) */
  votes: Record<string, string>;
  /** Room: when the vote closes (local ms) */
  voteEndsAt: number;
  /** Seconds won or lost during the floor being played */
  floorBonus: number;
  /** Points the cards add on this floor beyond the words (Combo, Remate) */
  floorPoints: number;
  /** Boss (El Eco): life healed by wrong words */
  bossHeal: number;
  /** Wrong words in the floor being played (every player) */
  floorErrors: number;
  /** Points of the whole run */
  totalPoints: number;
  /** Seconds added to every floor (event after floor 6) */
  extraTime: number;
  /** Clock paused this floor (Congelar, Calma): its start moves this much */
  freezeShiftMs: number;
  /** While paused (local ms) the clock shows `frozenLeftMs` */
  frozenUntil: number;
  frozenLeftMs: number;
}

export const INITIAL_RUN: BabelRunState = {
  floor: 1,
  coins: 0,
  lives: 0,
  cards: [],
  freezes: 0,
  results: [],
  errors: 0,
  bossId: null,
  bossOptions: null,
  carriedSeconds: 0,
  choice: null,
  picked: null,
  shop: null,
  pendingPick: null,
  rerolls: 0,
  echoPending: false,
  scissorsPending: false,
  amuletPending: false,
  magnifiers: 0,
  revealedWords: [],
  skipNext: false,
  visitedStops: [],
  seenShop: [],
  shopVotes: {},
  wildcardPending: false,
  umbrellaPending: false,
  notice: null,
  finished: false,
  won: false,
  score: null,
  startedAt: 0,
  durationMs: 0,
  multi: false,
  phase: "floor",
  captainId: null,
  votes: {},
  voteEndsAt: 0,
  floorBonus: 0,
  floorPoints: 0,
  bossHeal: 0,
  floorErrors: 0,
  totalPoints: 0,
  extraTime: 0,
  freezeShiftMs: 0,
  frozenUntil: 0,
  frozenLeftMs: 0,
};

interface BabelStore extends BabelRunState {
  patch: (p: Partial<BabelRunState>) => void;
  reset: () => void;
}

const useBabelStore = create<BabelStore>()((set) => ({
  ...INITIAL_RUN,
  patch: (p) => set(p),
  reset: () => set({ ...INITIAL_RUN, startedAt: Date.now() }),
}));

export default useBabelStore;
