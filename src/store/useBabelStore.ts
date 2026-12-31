import type { WordScores } from "../types/WordScore";
import { create } from "zustand";
import type { Hint } from "../modes/arcade/lexio";
import type { LexioRun } from "../hooks/useArcadeRound";

import type { TileSpecial } from "../types/ShuffledWordObject";

import type { OwnedCard } from "../modes/babel/cards";
import type { BossGuard, BossId } from "../modes/babel/bosses";
import type { FloorResult, ScoreBreakdown, ShopOffer } from "../modes/babel/economy";

/** Where a run is between floors (rooms show the screen from it) */
/** Something to show flying during a floor (all screens of a room see it):
 *  coins to the purse, seconds to the clock, points to the score, the
 *  thief's word… The host adds them; each screen plays the new ones. */
export interface BabelFx {
  id: number;
  kind: "coins" | "seconds" | "points";
  amount: number;
  /** The word that caused it (it flies from there) */
  word?: string;
  /** The card behind it (shown on the chip) */
  card?: string;
  /** Given when the floor starts (Interés, Hipoteca, Vértigo): played once
   *  the board is in, from its letters */
  start?: boolean;
}

export type BabelPhase =
  | "floor"
  | "choice"
  /** After a floor: where its points and coins come from (animated) */
  | "score"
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
/** The event's possible rewards (three of them each time) */
export type EventOption =
  | "bonus"
  | "grace"
  | "push"
  | "bossWeak"
  | "alchemy"
  | "sacrifice"
  | "golden"
  | "hotFloor"
  | "discount"
  | "tailwind"
  | "devilDeal";

/** How good the event's rewards come: normal, bronze, silver (what they gave
 *  before there was a test), gold */
export type EventTier = 0 | 1 | 2 | 3;
/** The games of the event's test (FIESTA's; see modes/babel/trial) */
export type BabelTrialGame = "existe" | "intrusa" | "correcta" | "desorden" | "parejas";
export interface BabelTrialRound {
  game: BabelTrialGame;
  /** The letters on view (¿EXISTE?: none) */
  letters?: string[];
  /** Words to choose from. DESORDEN: every one its letters make, the first
   *  the one shown if nobody finds it */
  options: string[];
  right: number;
}
export interface BabelTrial {
  /** loading: its words on the way · intro · play · over: the rewards */
  state: "loading" | "intro" | "play" | "over";
  /** One question of each game */
  rounds: BabelTrialRound[];
  /** Right answers of each player who has finished (solo: "me"; a room: only
   *  the ones with an older app, who play it at their own pace) */
  hits: Record<string, number>;
  /** A room plays them together: the one it's on (missing: alone, or a host
   *  with an older app, and each one goes at their own pace) … */
  at?: number;
  /** …whether its result is on view, until the captain or the host goes on… */
  shown?: boolean;
  /** …who has read its rules: it starts for everyone at once (missing: a host
   *  with an older app, each one starts it alone)… */
  ready?: Record<string, boolean>;
  /** …when it starts even if someone isn't ready, and when it does, on every
   *  screen (null: not yet; the host's clock, a phone's own once received)… */
  goAt?: number;
  startsAt?: number | null;
  /** …and each player's answers so far (true: right; by game) */
  answers?: Record<string, (boolean | null)[]>;
  /** …and what they come to */
  total: number;
}

/** Room: a chest opened, a card improved in the shop or the event, or the
 *  card the vote chose. Every screen shows its window when `n` changes (the
 *  captain's too) */
export type BabelReveal = (
  | { n: number; kind: "chest"; card: string | null }
  | {
      n: number;
      kind: "upgrade";
      card: string;
      relic?: boolean;
      /** Bendición: a second card improved, its hammer after the first */
      also?: string;
      /** It is Bendición's doing: its window says so */
      blessed?: boolean;
    }
  | {
      n: number;
      kind: "pick";
      card: string;
      votes: number;
      voters: number;
      /** Trato del diablo: the pact that comes with the card (an older app
       *  shows only the card) */
      pact?: string;
    }
  | { n: number; kind: "slots"; won: number; paid: number }
) & {
  /** The captain (or the host) closed it: it closes on every screen */
  closed?: boolean;
};

/** One thing in the run's log */
export interface BabelLogEntry {
  /** pick: a card or relic chosen (no id: none taken) · buy · reroll (shop: the new offers in
   *  `offered`; a choice's, none) · event (also the elite or normal path)
   *  · shop: what a shop opened with · upgrade: Herrero's card · swap:
   *  Trueque (id given, got received) · plan: a strategy card's choice */
  type: "pick" | "buy" | "reroll" | "event" | "shop" | "upgrade" | "swap" | "plan";
  floor: number;
  /** Card picked / card bought */
  id?: string;
  /** Shop item / event reward */
  item?: string;
  /** Cards or rewards offered (shop: the item, or card:<id>) */
  offered?: string[];
  /** Shop: each offer's price, as `offered` */
  prices?: number[];
  price?: number;
  /** What came of it: Tragaperras' coins, the chest's card ("" none),
   *  Trueque's new card, a strategy card's pick */
  got?: string | number;
  /** Event: how good its reward came, and the right answers of its test */
  tier?: number;
  hits?: number;
}

/** LEXIO on a floor (the bar of INFINITO, always on in BABEL): what
 *  every screen shows; the host's useBabelFloor runs it */
export interface BabelLexio {
  /** 0–1: the bar, and where on it MODO LEXIO is (not sent by hosts on an
   *  app from before December 2026) */
  fill: number;
  mark?: number;
  /** MODO or SÚPER LEXIO, until the floor ends (null: not yet) */
  mode: LexioRun | null;
  /** Words found in either: their multiplier and which one (their look) */
  words: Record<string, number>;
  tiers: Record<string, number>;
  /** Letters the steps showed */
  hints: Hint[];
}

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
  /** Whose minions wait on the elite floors, 4 and 8 (null: an older run,
   *  its boss's) */
  minions: BossId[] | null;
  /** Seconds carried to the next floor (Herencia) */
  carriedSeconds: number;
  /** Cards offered after the floor just passed */
  choice: string[] | null;
  /** None of the cards offered can be taken too (not with relics, nor in a
   *  room whose host has an older app) */
  canSkip: boolean;
  /** Card picked after the floor just passed (shown in its summary) */
  picked: string | null;
  /** The cards offered after the last floor and the ones taken (to look at
   *  them again from later screens) */
  lastChoice: string[] | null;
  lastPicked: string[];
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
  /** Amuleto: every card choice can be drawn again once */
  amuletPending: boolean;
  /** Amuleto: the choice open now was drawn again already… */
  choiceRerolled: boolean;
  /** …and it is an elite floor's (only rare and epic cards) */
  choiceRareOnly: boolean;
  /** Lingote, Corazón de piedra: multiplier more on this floor (counted
   *  when it starts) */
  floorMult: number;
  /** Mecenas: hint letters this floor starts with */
  patronHints: number;
  /** Austero: points of this floor's words that don't add (they counted
   *  for the goal) */
  floorWithheld: number;
  /** Fénix: the floor being played is a failed one played again */
  phoenixRetry: boolean;
  /** Pleno: the floor whose perfect play last gave a life (0: none) */
  cleanLast: number;
  /** Bendición: the next card picked (one that can be improved) comes
   *  improved */
  blessPending: boolean;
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
  /** Room event: the reward each player votes (the most voted is taken) */
  eventVotes: Record<string, string>;
  /** Playing the event's extra floor (short, easy; no card after it) */
  bonusFloor: boolean;
  /** Event rewards in play: Segundo aire (floors saved at 75 %), Talón de
   *  Aquiles (boss −20 %), Palabra de oro (a golden word each floor and
   *  this floor's), Piso en llamas (next floor ×1,5), Rebajas (shop at
   *  half price) */
  grace: number;
  bossWeak: boolean;
  goldenWords: boolean;
  goldenWord: string | null;
  /** Crossroads (ELITE_FLOORS): the path chosen in the antesala (null: not
   *  chosen yet, the floor doesn't start until it is)… */
  eliteNext: boolean | null;
  /** Room crossroads: the path each player votes (the most voted is
   *  `eliteNext`) */
  pathVotes: Record<string, boolean>;
  /** …and this floor is the elite one */
  elite: boolean;
  /** The elite floor was passed: the next card choice is rare / epic only */
  eliteReward: boolean;
  /** The elite floor was passed: a relic is chosen before that card */
  relicPending: boolean;
  /** The normal floor of a crossroads was passed: one of your cards is
   *  improved before the next choice… */
  forgePending: boolean;
  /** …and the choice open now is that one (`choice`: your cards that can be) */
  forging: boolean;
  /** The strategy screen before the antesala is done (its choices made) */
  planDone: boolean;
  /** Llave maestra: one thing of the next shop is free */
  freeItem: boolean;
  /** Tótem: the next floor failed at 50 % of its goal counts as passed */
  totem: boolean;
  /** Marea: floors passed with 20 s left (15 improved), the whole run */
  tide: number;
  /** Diana: this floor's shining words (the host draws them) */
  targetWords: string[] | null;
  /** Golden hints: the letters this floor's golden words found gave (how
   *  some missing words start); those words count ×2 (December 2026) */
  goldHints?: Hint[];
  /** SALVAVIDAS: the letters this floor gave with the time almost up and its
   *  goal not reached (modes/lifeline) */
  lifeline?: Hint[];
  /** Room, Regalo inesperado: the wrapped letters of this floor (the host
   *  draws them), the same for everyone */
  gifts?: Hint[];
  /** Room: taps everyone has given to each wrapped letter ("word:index",
   *  ./modes/babel/gifts). null: no shared presents (alone, or a host with
   *  an older app: each screen its own, as before) */
  giftTaps?: Record<string, number> | null;
  /** Empujón (event): every floor left starts with PUSH_WORDS words found… */
  push: boolean;
  /** …this floor's (the host draws them; they count for the goal and the
   *  points, but give no seconds nor coins from the cards) */
  pushedWords: string[] | null;
  /** Strategy cards, the options of the next floor (drawn in the antesala):
   *  Destino's two challenges, Forjador's three letters, Cartógrafo's two
   *  boards (the host makes them: they need the dictionary) */
  plan: {
    floor: number;
    fate?: string[];
    letters?: string[];
    maps?: { word: string; count: number }[];
  } | null;
  /** This floor's special tiles (a letter each: every word with it gives
   *  double points, a coin or seconds); null: not drawn yet */
  specialTiles: { letter: string; kind: TileSpecial }[] | null;
  /** The special tiles were explained (first time in the run) */
  tilesSeen: boolean;
  hotFloor: boolean;
  shopDiscount: boolean;
  /** The event's three rewards (drawn from ten when it opens) */
  eventOptions: EventOption[] | null;
  /** The event's game (null: none, only the rewards) */
  eventTrial: BabelTrial | null;
  /** What it was worth: how good the reward taken is, to the run's end */
  eventTier: EventTier;
  /** What was offered, picked and bought in the run (saved with the score,
   *  to balance the cards) */
  log: BabelLogEntry[];
  /** Room, before the boss: who said they're ready (player id → true) */
  ready: Record<string, boolean>;
  /** Comodín: the next choice gives two cards */
  wildcardPending: boolean;
  /** Paraguas: the next floor comes without challenges */
  umbrellaPending: boolean;
  /** Before the boss or an elite floor: its screen (what it does) is up */
  floorIntro: boolean;
  /** The run's welcome before floor 1 is up (rooms: the host starts) */
  welcome: boolean;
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
  /** Room: the captain who lost the connection (someone else is captain
   *  meanwhile): it's theirs again when they come back, unless it is given
   *  to someone by hand */
  captainAway: number | null;
  /** Room: card votes after a floor (player id → card id) */
  votes: Record<string, string>;
  /** Room: when the vote closes (local ms) */
  voteEndsAt: number;
  /** Seconds won or lost during the floor being played */
  floorBonus: number;
  /** Points the cards add on this floor beyond the words (Combo, Remate) */
  floorPoints: number;
  /** The same, card by card (the floor's score screen shows it) */
  floorPointsBy: Record<string, number>;
  /** Seconds and coins each card gave (or took) on this floor: the end of
   *  the run says what each one was worth (cardGains.ts) */
  floorSecondsBy: Record<string, number>;
  floorCoinsBy: Record<string, number>;
  /** Ladrón: found words covered again (until someone writes them again) */
  stolenWords: string[];
  /** Ladrón: the found word it is about to cover (it trembles first) */
  thiefWarn: string | null;
  /** Mano fría: words found while it lasted (they scored nothing) */
  coldWords: string[];
  /** Combo: words in a row without a mistake on this floor */
  combo: number;
  /** The word found last on this floor (Rima / Anagramista mark the words
   *  that would pay now, on every screen of a room) */
  lastWord: string | null;
  /** Racha: when its last words were found (the host's clock, ms) */
  streakTimes: number[];
  /** Crescendo: words in a row now and when the last came (Date.now) */
  crescendo: number;
  crescendoAt: number;
  /** What to show flying on this floor (last few) */
  fx: BabelFx[];
  /** Last chest opened / card improved (rooms: everyone sees it) */
  reveal: BabelReveal | null;
  /** Coins the words have given on this floor so far (Bolsillo, Cosecha):
   *  the purse shows them live, they join `coins` when the floor ends */
  liveCoins: number;
  /** Boss: life healed (El Eco, by wrong words; La Hidra, by itself) */
  bossHeal: number;
  /** What doesn't hurt the boss now (El Remolino's eye, El Camaleón) */
  bossGuard: BossGuard | null;
  /** The floor's words in the order they came, their points already counted
   *  with what the boss was guarded from then */
  guardSettled: string[];
  /** La Hidra is about to grow */
  growWarn: boolean;
  /** Wrong words in the floor being played (every player) */
  floorErrors: number;
  /** Points of the whole run */
  totalPoints: number;
  /** Seconds added to every floor (event after floor 6) */
  extraTime: number;
  /** Clock paused this floor (Congelar): its start moves this much */
  freezeShiftMs: number;
  /** While paused (local ms) the clock shows `frozenLeftMs` */
  frozenUntil: number;
  frozenLeftMs: number;
  /** LEXIO on the floor being played (null: not set yet) */
  lexio: BabelLexio | null;
  /** HIPER LEXIO came this run (once a run) */
  lexioHyperUsed: boolean;
  /** What LEXIO's steps added to this floor's words (in the run's points,
   *  not the goal) */
  floorLexio: number;
  /** …and what its cards did apart (Frenesí, Rebobinar), each its own */
  floorLexioBy: Record<string, number>;
  /** What Fiebre LEXIO took from this floor's words (from the run's points,
   *  not the goal) */
  floorFever: number;
  /** What each word found on the floor gave, all of it (cards, LEXIO, its
   *  prize): the points screen says it. Kept until the next floor */
  wordScores: WordScores;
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
  minions: null,
  carriedSeconds: 0,
  choice: null,
  canSkip: false,
  picked: null,
  lastChoice: null,
  lastPicked: [],
  shop: null,
  pendingPick: null,
  rerolls: 0,
  echoPending: false,
  scissorsPending: false,
  amuletPending: false,
  choiceRerolled: false,
  choiceRareOnly: false,
  floorMult: 0,
  patronHints: 0,
  floorWithheld: 0,
  phoenixRetry: false,
  cleanLast: 0,
  blessPending: false,
  magnifiers: 0,
  revealedWords: [],
  skipNext: false,
  visitedStops: [],
  seenShop: [],
  shopVotes: {},
  eventVotes: {},
  eventOptions: null,
  eventTrial: null,
  eventTier: 2,
  bonusFloor: false,
  grace: 0,
  bossWeak: false,
  goldenWords: false,
  goldenWord: null,
  specialTiles: null,
  tilesSeen: false,
  eliteNext: null,
  pathVotes: {},
  elite: false,
  eliteReward: false,
  relicPending: false,
  forgePending: false,
  forging: false,
  planDone: false,
  freeItem: false,
  totem: false,
  tide: 0,
  targetWords: null,
  push: false,
  pushedWords: null,
  plan: null,
  hotFloor: false,
  shopDiscount: false,
  log: [],
  ready: {},
  wildcardPending: false,
  umbrellaPending: false,
  floorIntro: false,
  welcome: false,
  notice: null,
  finished: false,
  won: false,
  score: null,
  startedAt: 0,
  durationMs: 0,
  multi: false,
  phase: "floor",
  captainId: null,
  captainAway: null,
  votes: {},
  voteEndsAt: 0,
  floorBonus: 0,
  floorPoints: 0,
  floorPointsBy: {},
  floorSecondsBy: {},
  floorCoinsBy: {},
  stolenWords: [],
  thiefWarn: null,
  coldWords: [],
  combo: 0,
  lastWord: null,
  streakTimes: [],
  crescendo: 0,
  crescendoAt: 0,
  fx: [],
  reveal: null,
  liveCoins: 0,
  bossHeal: 0,
  bossGuard: null,
  guardSettled: [],
  growWarn: false,
  floorErrors: 0,
  totalPoints: 0,
  extraTime: 0,
  freezeShiftMs: 0,
  frozenUntil: 0,
  frozenLeftMs: 0,
  lexio: null,
  lexioHyperUsed: false,
  goldHints: [],
  lifeline: [],
  gifts: [],
  giftTaps: null,
  floorLexio: 0,
  floorLexioBy: {},
  floorFever: 0,
  wordScores: {},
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
