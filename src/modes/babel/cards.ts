/**
 * BABEL cards. After each floor the player picks 1 of 4: at least an
 * advantage (ventaja) and a pact (pacto: harder, but multiplies the score).
 * Cards belong to families (AVARO, VELOZ…): the ones you take make the
 * cards of their family come more often, and each family has a finisher.
 * Every card is data; its effect is folded into BabelEffects, which the
 * floor setup, the game screen and the scoring read.
 */
import { GOLDEN_COINS, GOLDEN_SECONDS } from "../golden";
import type { MechanicKey } from "../types";

/** strategy (ESTRATEGIA): neither help nor punishment, a different floor,
 *  chosen before each one; no multiplier */
/** Apuesta (a strategy since December 2026; a pact before): before each
 *  floor, no bet or a share of its words to find, each with what the floor
 *  wins (× 1 + win) */
export const BET_TIERS: Record<string, { share: number; win: number; loss: number }> = {
  // (×1,5 / ×2 / ×3 until 28 December 2026: who finds every word on most
  // floors tripled them)
  b70: { share: 0.7, win: 0.25, loss: 1 - 1 / 1.25 },
  b85: { share: 0.85, win: 0.5, loss: 1 - 1 / 1.35 },
  b100: { share: 1, win: 1, loss: 1 - 1 / 1.5 },
};
export const BET_PICKS = ["pass", "b70", "b85", "b100"];
/** Destino: the mark at the end of its harder set's pick, and what that
 *  floor's words give more */
export const FATE_HARD = "!";
export const FATE_BONUS = 0.25;
/** Apuesta lost: the floor ÷1,25 (÷1,35 at 85 %, ÷1,5 at 100 %), as the
 *  share taken away */
export const BET_LOSS = 1 - 1 / 1.25;

export type CardKind = "advantage" | "pact" | "strategy" | "relic";
export type Rarity = "common" | "rare" | "epic";

export interface BabelEffects {
  /** Seconds added to every floor */
  timeBonus: number;
  /** Goal: % points added (negative = easier) */
  objectiveDelta: number;
  /** Floor time multiplier (Prisa: 0.8) */
  timeFactor: number;
  vowelMultiplier: number;
  /** 4-letter words */
  shortWordMultiplier: number;
  /** Shorter words don't count (Lengua larga: 5) */
  minWordLength: number;
  /** Share of the time left carried to the next floor */
  carryOverShare: number;
  secondsPerWord: number;
  /** Words of 7+ letters */
  secondsLongWord: number;
  /** Racha: seconds (and a hint) every STREAK_COMBOS combos */
  streakSeconds: number;
  /** Seconds lost per wrong word */
  wrongWordPenalty: number;
  removeMechanics: MechanicKey[];
  forceMechanics: MechanicKey[];
  /** Challenges less on each floor (Escudo: 1, mejorado 2) */
  shield: number;
  /** The challenge letters show as they are this % earlier */
  revealBonusPct: number;
  extraLetters: number;
  /** Coins per word found (Bolsillo: 1/3, mejorado 1/2) */
  coinsPerWord: number;
  coinMultiplier: number;
  hideWordLengths: boolean;
  noShuffle: boolean;
  /** Perfect floor +50 % of its points, otherwise −10 % */
  perfectBet: boolean;
  noShop: boolean;
  /** The pacts' multipliers, added up (1 + each one's extra) */
  scoreMultiplier: number;
  /** First letters of the longest word that show (Pista: 1, mejorada 2) */
  hint: number;
  /** % of the coins you have, at the start of each floor (Interés) */
  interestPct: number;
  /** Shop prices × this (Tienda cara) */
  shopPriceFactor: number;
  /** Seconds less on each floor than on the one before (Cansancio) */
  fatigueSeconds: number;
  /** Floor Cansancio was picked on (it counts from there) */
  fatigueSince: number;
  /** Words of 6+ letters (Erudito) */
  longWordMultiplier: number;
  /** Tesoro enterrado: the coins left at the end × this */
  coinValueFactor: number;
  /** Brújula mejorada: its hints keep coming while you find words */
  idleHintSteady: boolean;
  /** Each word in a row without a mistake +1 point more, up to this (Combo) */
  comboCap: number;
  /** Crescendo: each combo in a row worth this much more (0: no card) */
  crescendoStep: number;
  /** Crescendo: the most a word can add (+100 %; Eco +200 %) */
  crescendoMax: number;
  /** Remate: words in the last this-many ms count triple (0 = none) */
  finaleMs: number;
  /** Remate: what those words are worth (×3; Eco ×5) */
  finaleMultiplier: number;
  /** Coins per word of 6+ letters (Cosecha) */
  coinsPerLongWord: number;
  /** Arranque: the first words of each floor give a second per letter
   *  × this (0 = none)… */
  kickoffPerLetter: number;
  /** …for this many words */
  kickoffWords: number;
  /** The clock shows no seconds (Reloj roto) */
  hideClock: boolean;
  /** Every N ms a found word is covered again (Ladrón) */
  thiefEveryMs: number;
  /** Letters shuffle by themselves every N ms (Remolino) */
  shuffleEveryMs: number;
  /** Coins lost when each floor starts (old elite bonus: negative) */
  coinsPerFloor: number;
  /** Prisa: every this-many ms without a word… */
  hurryIdleMs: number;
  /** …these seconds go */
  hurrySeconds: number;
  /** Extra lives don't work (Sin red) */
  noLives: boolean;
  /** No boss blackouts (Linterna mejorada) */
  noBlackout: boolean;
  /** Points for each floor climbed (10, 20, 30…) × this (Escalador) */
  climbPointsFactor: number;
  /** Points more per coin earned (Hucha) */
  coinPointsBonus: number;
  /** Perfect floor bonus × this (Perfeccionista) */
  perfectBonusFactor: number;
  /** A perfect floor's points × this (Perfeccionista) */
  perfectFloorMultiplier: number;
  /** The seconds left give no points nor coins (Sin propina) */
  noTimeReward: boolean;
  /** More multiplier per floor passed (Viento a favor) */
  climbMultiplierBonus: number;
  /** More special tiles on each floor that has them (bonus) */
  extraTiles: number;
  /** Words of 7+ letters × this (Larguísimas, Lengua larga mejorada) */
  longerWordMultiplier: number;
  /** The hard letters (J, Ñ, Q, X, Z, K, W, Y, V) × this (Erudito) */
  hardLetterMultiplier: number;
  /** Brújula: a hint letter after this many ms without a word (0: the
   *  usual, IDLE_HINT_MS)… */
  idleHintMs: number;
  /** …up to this many a floor (0: the usual, IDLE_MAX_HINTS) */
  idleHintMax: number;
  /** The gift letter's words × this (2×1: ×2 / ×3; Venda: 0) */
  giftFactor: number;
  /** Venda: no hints for time (Brújula's, Soborno's either) */
  noIdleHints: boolean;
  /** Primer vistazo: the list's last word and this many at random show
   *  their first and last letters */
  firstLookWords: number;
  /** Regalo inesperado: a wrapped letter every so many ms (0: none) */
  surpriseEveryMs: number;
  /** Erudito on a board without hard letters: its most valuable letter
   *  counts as one (set by withBoard, never by a card) */
  scholarLetter: string;
  /** Prórroga: seconds when the clock reaches 0 short of the goal (once a floor) */
  secondWindSeconds: number;
  /** Seconds per word of 5+ letters (Contrarreloj mejorado) */
  secondsLen5: number;
  /** A whole word shows when each floor starts (Estático mejorado) */
  revealRandomWord: boolean;
  /** The longest words show their length anyway (Silencio mejorado) */
  showLongestLength: boolean;
  /** Seconds for every 5 words in a row without a mistake (Cristal mejorado) */
  cleanStreakSeconds: number;
  /** Apuesta: a floor won, its points × (1 + this) */
  betWin: number;
  /** Apuesta: the share of the floor's words it asks for */
  betShare: number;
  /** Wrong words of each floor that don't count (Falsario mejorado) */
  forgiveErrors: number;
  /** Coins for a floor passed with 10 s or more left (Prisa mejorada) */
  fastFinishCoins: number;
  /** Rayo: coins for a floor passed with its seconds left */
  boltCoins: number;
  /** Coins for every floor passed (Reloj roto mejorado) */
  floorPassCoins: number;
  /** Ladrón mejorado: a stolen word written again gives these seconds… */
  recoverSeconds: number;
  /** …and these coins */
  recoverCoins: number;
  /** Seconds each time the letters shuffle by themselves (Remolino mejorado) */
  shuffleSeconds: number;
  /** Points per extra life had or bought (Corazón roto mejorado) */
  livesToPoints: number;
  /** The first reroll of each shop is free (Tienda cara mejorada) */
  freeReroll: boolean;
  /** Cansancio doesn't count on elite floors nor the boss (mejorado) */
  fatigueSparesBig: boolean;
  /** Seconds per challenge of the floor, when it starts (Vértigo mejorado) */
  secondsPerChallenge: number;
  /** Estreno: the first this-many words of each floor… */
  openingWords: number;
  /** …score × this */
  openingMultiplier: number;
  /** Rima: a word ending like the one before (last 2 letters) × this */
  rhymeMultiplier: number;
  /** …and these seconds (mejorada) */
  rhymeSeconds: number;
  /** Cazador: the floor's longest word found gives these seconds… */
  hunterSeconds: number;
  /** …and these coins */
  hunterCoins: number;
  /** Cazador: points on top for the floor's longest word */
  hunterPoints: number;
  /** Anagramista: a word with the same letters as the one before × this */
  anagramMultiplier: number;
  /** …and these seconds (mejorada) */
  anagramSeconds: number;
  /** Golden words on each floor (one; Diana three, mejorada five): ×3
   *  points… */
  targetWords: number;
  /** …each one found gives these seconds… */
  targetSeconds: number;
  /** …and these coins */
  targetCoins: number;
  /** Diana: the golden words show their first letter */
  targetReveal: boolean;
  /** Diana: the golden words' prize × this */
  goldenFactor: number;
  /** Marea: goal % less for each floor passed with this many seconds
   *  left or more (not in a row: they add up for the whole run)… */
  tideSeconds: number;
  /** …this much each */
  tidePct: number;
  /** Pacts' challenges, only on odd floors (with Tijeras) */
  forceMechanicsOdd: MechanicKey[];
  /** One challenge more, only on odd floors (Vértigo with Tijeras) */
  extraChallengeOdd: number;
  /** Letters never shuffle, only on odd floors (Estático with Tijeras) */
  noShuffleOdd: boolean;
  /** Silencio with Tijeras: the first column shows its lengths */
  silenceFirstColumn: boolean;
  /** Apuesta: a floor not perfect loses this share of its points */
  betLoss: number;
  /** Purista with Tijeras: only the shop after floor 9 is gone */
  noLateShop: boolean;
  /** Reloj roto with Tijeras: the last this-many seconds do show */
  clockShowLast: number;
  /** Corazón roto with Tijeras: the first extra life still works */
  firstLifeWorks: boolean;
  /** Share of the points and coins the seconds left give (Sin propina
   *  with Tijeras: half) */
  timeRewardShare: number;
  /** Tormenta mejorada: seconds for each lightning strike */
  lightningSeconds: number;
  /** Most lightning strikes a floor (Tormenta with Tijeras: 2) */
  lightningStrikes: number;
  /** Orgullo: no SUBIR, the floor ends with every word or the clock… */
  noEarlyClimb: boolean;
  /** …unless this many seconds are left, or fewer (Tijeras: 20) */
  climbUnderSeconds: number;
  /** Coins for each word found after the goal (Orgullo mejorado) */
  afterGoalCoins: number;
  /** Mano fría: the words of a floor's first this-many ms score nothing… */
  coldMs: number;
  /** …but give their seconds (mejorada) */
  coldKeepsSeconds: boolean;
  /** Tiempo prestado: seconds each word found takes… */
  loanPerWord: number;
  /** …but not the words of this many letters or more (mejorado: 6) */
  loanSparesFrom: number;
  /** Jugada maestra: the words of this length group… */
  lengthPick: "" | "short" | "mid" | "long";
  /** …× this (masterPlayFactor) */
  lengthMultiplier: number;
  /** Forjador de palabras: the next board has this letter twice or more */
  boardLetter: string;
  /** …and what it pays (forgeCoins, forgePoints): improved, the easy ones
   *  too; × this (Eco) */
  forgeUp: boolean;
  forgeFactor: number;
  /** Cartógrafo: the next board's word */
  boardWord: string;
  /** Destino: the next floor's challenges ("a+b"; an old run: one), and
   *  the one turned down (old runs) */
  fatePick: string;
  fateReject: string;
  /** …and what the harder set gives the floor's words (0: the other one) */
  fateBonus: number;
  /** Combo: points more for each word in a row (3) */
  comboStep: number;
  /** Lingote: +×0,05 on a floor for every this many coins at its start */
  ingotEvery: number;
  /** Tesorero: +1 point a word for every this many coins you hold */
  treasurerEvery: number;
  /** Mecenas: a hint letter at a floor's start for every this many coins… */
  patronEvery: number;
  /** …up to this many */
  patronMax: number;
  /** Caja fuerte: % of the coins left when leaving the shop… */
  vaultPct: number;
  /** …up to this many */
  vaultMax: number;
  /** Usura: no buying that leaves you with fewer coins than this */
  minCoinsKept: number;
  /** Rayo: a floor passed with this many seconds left or more… */
  boltSeconds: number;
  /** …× this */
  boltMultiplier: number;
  /** …the card that gives it (Rayo): its row */
  boltCard: string;
  /** A toda prisa: the seconds left's points × this */
  timeRewardFactor: number;
  /** Domador: words × (1 + this × the floor's challenges) */
  tamerPerChallenge: number;
  /** Coleccionista: coins per challenge of a floor passed */
  collectorCoins: number;
  /** Adrenalina: words found before the challenges show × this */
  adrenalineMultiplier: number;
  /** Temerario mejorado: coins per challenge when a floor starts */
  challengeCoins: number;
  /** Corazón de piedra: +× this on a floor for each extra life at its start */
  livesMultiplier: number;
  /** Transfusión: the clock at 0 short of the goal spends an extra life for
   *  these seconds (once a floor) */
  transfusionSeconds: number;
  /** Fénix: a failed floor played again: these seconds… */
  phoenixSeconds: number;
  /** …and its points × this */
  phoenixMultiplier: number;
  /** Sangría: each shop takes an extra life (with Tijeras: only the last
   *  one)… */
  shopTakesLife: boolean;
  lateShopTakesLife: boolean;
  /** …and each one gives these points (mejorada) */
  bloodPoints: number;
  /** Equilibrista: the floor's points between its goal and this much more… */
  tightropeShare: number;
  /** …× this */
  tightropeMultiplier: number;
  /** Justo: climbing with the word that reached the goal × this */
  exactMultiplier: number;
  /** Techo: words after the goal score nothing, a coin every this many */
  ceilingCoinEvery: number;
  /** Austero: only the first this-many words of a floor add points… */
  austereWords: number;
  /** …the next ones give these seconds (mejorado) */
  austereSeconds: number;
  /** Pleno: a perfect floor gives an extra life, once every this many
   *  floors (1: every one) */
  cleanEvery: number;
  /** …or this many (Eco: 2) */
  cleanLives: number;
  /** Vértigo: challenges more on the boss's floor */
  bossExtraChallenges: number;
  // ── LEXIO (its bar is always on; these cards help it) ──
  /** What the LEXIO bar's marks ask for × this (Chispa smaller, Barra pesada bigger) */
  lexioBarFactor: number;
  /** Added to both multipliers (Fiebre LEXIO mejorada)… */
  lexioMultBonus: number;
  /** …the same, Frenesí's (apart: what the card gave) */
  lexioFrenzy: number;
  /** How much longer (Crescendo) or shorter (Barra pesada) a combo lasts
   *  than in INFINITO (modes/arcade/lexio, QUICK_MS) */
  comboMs: number;
  /** A coin every this many words found in MODO LEXIO (LEXIO dorado; 0: none)… */
  lexioCoinEvery: number;
  /** …or this many coins (Eco) */
  lexioCoins: number;
  /** The bar starts every floor this full, 0–1 (Chispa) */
  lexioStartCharge: number;
  /** Hint letters more as MODO LEXIO comes, and again with SÚPER (Chispa) */
  lexioArriveHints: number;
  /** Rebobinar: as MODO LEXIO comes, the words found before it are
   *  multiplied too… */
  lexioRewind: boolean;
  /** …by this much more (with Eco) */
  lexioRewindBonus: number;
  /** …and each of them gives these coins (mejorado) */
  lexioRewindCoins: number;
  /** Words found before MODO LEXIO score × this (Fiebre LEXIO) */
  lexioOffFactor: number;
  /** Peaje: a word that had a letter showing scores × this */
  tollFactor: number;
  tollSeconds: number;
  /** Seconds on the floor's clock for MODO and for SÚPER LEXIO (Crono LEXIO) */
  lexioClimbSeconds: number;
}

export const BASE_EFFECTS: BabelEffects = {
  timeBonus: 0,
  objectiveDelta: 0,
  timeFactor: 1,
  vowelMultiplier: 1,
  shortWordMultiplier: 1,
  minWordLength: 4,
  carryOverShare: 0,
  secondsPerWord: 0,
  secondsLongWord: 0,
  streakSeconds: 0,
  wrongWordPenalty: 0,
  removeMechanics: [],
  forceMechanics: [],
  shield: 0,
  revealBonusPct: 0,
  extraLetters: 0,
  coinsPerWord: 0,
  coinMultiplier: 1,
  hideWordLengths: false,
  noShuffle: false,
  perfectBet: false,
  noShop: false,
  scoreMultiplier: 1,
  hint: 0,
  interestPct: 0,
  shopPriceFactor: 1,
  fatigueSeconds: 0,
  fatigueSince: 0,
  longWordMultiplier: 1,
  coinValueFactor: 1,
  idleHintSteady: false,
  comboCap: 0,
  crescendoStep: 0,
  crescendoMax: 1,
  finaleMs: 0,
  finaleMultiplier: 3,
  coinsPerLongWord: 0,
  kickoffPerLetter: 0,
  kickoffWords: 0,
  hideClock: false,
  thiefEveryMs: 0,
  shuffleEveryMs: 0,
  coinsPerFloor: 0,
  hurryIdleMs: 0,
  hurrySeconds: 0,
  noLives: false,
  noBlackout: false,
  climbPointsFactor: 1,
  coinPointsBonus: 0,
  perfectBonusFactor: 1,
  perfectFloorMultiplier: 1,
  noTimeReward: false,
  extraTiles: 0,
  climbMultiplierBonus: 0,
  longerWordMultiplier: 1,
  hardLetterMultiplier: 1,
  scholarLetter: "",
  idleHintMs: 0,
  idleHintMax: 0,
  giftFactor: 1,
  noIdleHints: false,
  firstLookWords: 0,
  surpriseEveryMs: 0,
  tollFactor: 1,
  tollSeconds: 0,
  secondWindSeconds: 0,
  secondsLen5: 0,
  revealRandomWord: false,
  showLongestLength: false,
  cleanStreakSeconds: 0,
  betWin: 1,
  betShare: 0.7,
  forgiveErrors: 0,
  fastFinishCoins: 0,
  boltCoins: 0,
  floorPassCoins: 0,
  recoverSeconds: 0,
  recoverCoins: 0,
  shuffleSeconds: 0,
  livesToPoints: 0,
  freeReroll: false,
  fatigueSparesBig: false,
  secondsPerChallenge: 0,
  openingWords: 0,
  openingMultiplier: 1,
  rhymeMultiplier: 1,
  rhymeSeconds: 0,
  hunterSeconds: 0,
  hunterCoins: 0,
  hunterPoints: 0,
  anagramMultiplier: 1,
  anagramSeconds: 0,
  targetWords: 1,
  targetSeconds: GOLDEN_SECONDS,
  targetCoins: GOLDEN_COINS,
  targetReveal: false,
  goldenFactor: 1,
  tideSeconds: 0,
  tidePct: 0,
  forceMechanicsOdd: [],
  extraChallengeOdd: 0,
  noShuffleOdd: false,
  silenceFirstColumn: false,
  betLoss: BET_LOSS,
  noLateShop: false,
  clockShowLast: 0,
  firstLifeWorks: false,
  timeRewardShare: 1,
  lightningSeconds: 0,
  lightningStrikes: 3,
  noEarlyClimb: false,
  climbUnderSeconds: 0,
  afterGoalCoins: 0,
  coldMs: 0,
  coldKeepsSeconds: false,
  loanPerWord: 0,
  loanSparesFrom: 0,
  lengthPick: "",
  lengthMultiplier: 1,
  boardLetter: "",
  forgeUp: false,
  forgeFactor: 1,
  boardWord: "",
  fatePick: "",
  fateReject: "",
  fateBonus: 0,
  comboStep: 1,
  ingotEvery: 0,
  treasurerEvery: 0,
  patronEvery: 0,
  patronMax: 0,
  vaultPct: 0,
  vaultMax: 0,
  minCoinsKept: 0,
  boltSeconds: 0,
  boltMultiplier: 1,
  boltCard: "",
  timeRewardFactor: 1,
  tamerPerChallenge: 0,
  collectorCoins: 0,
  adrenalineMultiplier: 1,
  challengeCoins: 0,
  livesMultiplier: 0,
  transfusionSeconds: 0,
  phoenixSeconds: 0,
  phoenixMultiplier: 1,
  shopTakesLife: false,
  lateShopTakesLife: false,
  bloodPoints: 0,
  tightropeShare: 0,
  tightropeMultiplier: 1,
  exactMultiplier: 1,
  ceilingCoinEvery: 0,
  austereWords: 0,
  austereSeconds: 0,
  cleanEvery: 0,
  cleanLives: 1,
  bossExtraChallenges: 0,
  lexioBarFactor: 1,
  lexioMultBonus: 0,
  lexioFrenzy: 0,
  comboMs: 0,
  lexioCoinEvery: 0,
  lexioCoins: 1,
  lexioStartCharge: 0,
  lexioArriveHints: 0,
  lexioRewind: false,
  lexioRewindBonus: 0,
  lexioRewindCoins: 0,
  lexioOffFactor: 1,
  lexioClimbSeconds: 0,
};

/** The families: the way of playing a card goes with (relics only when
 *  they go with one: Cáliz and Llave maestra, AVARO) */
export type Family =
  | "avaro"
  | "veloz"
  | "retador"
  | "corazones"
  | "mesura"
  | "cadena"
  | "lexico"
  | "perfeccion"
  | "lexio"
  | "lince"
  | "estratega";
export const FAMILIES: Family[] = [
  "avaro",
  "veloz",
  "retador",
  "corazones",
  "mesura",
  "cadena",
  "lexico",
  "perfeccion",
  "lexio",
  "lince",
  "estratega",
];
/** Families that pull their cards and have a finisher */
/** MESURA: out since December 2026 (Techo, Equilibrista and Austero went;
 *  Remate and Mano fría moved). Kept in FAMILIES so old runs still draw its
 *  emblem, but it no longer counts nor pulls cards */
/** Six families since December 2026: CADENA went into LEXIO (Racha into
 *  VELOZ), PERFECCIÓN into LINCE (Destino into RETADOR), CORAZONES into AVARO */
/** LÉXICO too (December 2026): Cortitas to VELOZ, Larguísimas to LEXIO,
 *  Erudito to RETADOR, Lengua larga to ESTRATEGA */
export const RETIRED_FAMILIES: Family[] = ["mesura", "cadena", "perfeccion", "corazones", "lexico"];
/** ESTRATEGA (the strategy cards, Eco, Escudo; pacts Sin propina, Lengua
 *  larga and Mano fría: plan around them): a family
 *  since December 2026; before, APOYO was only a label (no pull, no
 *  Estandarte) and the strategy cards were spread over three families */
export const PLAY_FAMILIES = FAMILIES.filter((f) => !RETIRED_FAMILIES.includes(f));

/** Each card's family: one each since December 2026, so every card has its
 *  own identity (some had two before; retired cards keep theirs) */
export const CARD_FAMILIES: Record<string, Family[]> = {
  hourglass: ["veloz"],
  lowAim: ["veloz"],
  goldenVowels: ["lexico"],
  inheritance: ["veloz"],
  streak: ["veloz"],
  shorties: ["veloz"],
  longWords: ["lexio"],
  secondLife: ["avaro"],
  pocket: ["avaro"],
  magnet: ["veloz"],
  hint: ["perfeccion"],
  interest: ["avaro"],
  // (back in December 2026: nothing else saved a floor as its time ends)
  calm: ["veloz"],
  combo: ["lexio"],
  harvest: ["lexico"],
  kickoff: ["veloz"],
  scholar: ["retador"],
  climber: ["veloz"],
  piggyBank: ["avaro"],
  perfectionist: ["lince"],
  opening: ["veloz"],
  rhyme: ["lexio"],
  crescendo: ["lexio"],
  hunter: ["perfeccion", "avaro"],
  anagram: ["cadena"],
  // (LINCE since December 2026: the hint cards)
  target: ["lince"],
  compass: ["lince"],
  tide: ["veloz"],
  sacrifice: ["corazones"],
  rightSize: ["lexico"],
  fate: ["estratega"],
  masterPlay: ["estratega"],
  wordForge: ["estratega"],
  mapMaker: ["estratega"],
  hawkEye: ["estratega"],
  lantern: ["estratega"],
  shield: ["estratega"],
  finale: ["veloz"],
  echo: ["estratega"],
  scissors: ["estratega"],
  relicHeart: ["corazones"],
  relicGold: ["avaro"],
  relicChalice: ["avaro"],
  relicKey: ["avaro"],
  relicTotem: ["corazones"],
  againstClock: ["veloz"],
  greed: ["avaro"],
  blind: ["retador"],
  mirror: ["retador"],
  static: ["retador"],
  silence: ["perfeccion"],
  glass: ["lexio"],
  longTongue: ["estratega"],
  bet: ["estratega"],
  forger: ["retador"],
  hurry: ["veloz"],
  purist: ["avaro"],
  brokenClock: ["retador"],
  thiefPact: ["retador"],
  whirlPact: ["retador"],
  mortgage: ["avaro"],
  noLives: ["avaro"],
  pricey: ["avaro"],
  fatigue: ["veloz"],
  noTip: ["estratega"],
  vertigo: ["retador"],
  mask: ["retador"],
  storm: ["retador"],
  pride: ["lince"],
  cold: ["estratega"],
  loan: ["veloz"],
  // The new ones
  ingot: ["avaro"],
  treasurer: ["avaro"],
  patron: ["avaro"],
  twoForOne: ["lince"],
  firstLook: ["lince"],
  surprise: ["lince"],
  // (Venda: playing blind is a challenge, RETADOR; Peaje is LINCE's pact)
  blindfold: ["retador"],
  toll: ["lince"],
  vault: ["avaro"],
  usury: ["avaro"],
  hoard: ["avaro"],
  bolt: ["veloz"],
  rush: ["veloz"],
  shortcut: ["veloz"],
  comet: ["veloz"],
  tamer: ["retador"],
  collector: ["retador"],
  adrenaline: ["retador"],
  daredevil: ["retador"],
  arena: ["retador"],
  stoneheart: ["avaro"],
  transfusion: ["corazones"],
  phoenix: ["corazones"],
  bloodletting: ["avaro"],
  lionheart: ["corazones"],
  tightrope: ["mesura"],
  exact: ["mesura"],
  ceiling: ["mesura"],
  austere: ["mesura"],
  goldMeasure: ["mesura"],
  chainGold: ["cadena"],
  lexicon: ["lexico"],
  clean: ["avaro"],
  masterwork: ["perfeccion"],
  // LEXIO (the ladder of MODO LEXIO, always on in BABEL)
  spark: ["lexio"],
  longLexio: ["lexio"],
  chainWindow: ["lexio"],
  lexioGold: ["lexio"],
  warmUp: ["lexio"],
  frenzy: ["lexio"],
  lexioClock: ["lexio"],
  rewind: ["lexio"],
  fever: ["lexio"],
  heavyBar: ["lexio"],
  lexioCrown: ["lexio"],
};
export const cardFamilies = (id: string): Family[] => CARD_FAMILIES[id] ?? [];
/** Cards that need their families (the old finishers, Estandarte): they
 *  only come in a choice, never from the chest nor the Trato del diablo */
export const needsFamily = (id: string) => !!FINISHERS[id] || id === "emblem";

/** Rewards that merged cards now share, named after the card you own: the
 *  retired one first (old runs that still have it), then the one that gives
 *  it now (also the name when none is owned) */
export const MERGED_SOURCES = {
  /** Prisa mejorada, Rayo and old Atajo's coins */
  fastCoins: ["shortcut", "bolt", "hurry"],
  /** Domador mejorado (old Coleccionista) */
  challengeCoins: ["collector", "tamer"],
  /** LEXIO dorado's coins (Crono LEXIO's too for a while, December 2026) */
  lexioCoins: ["lexioGold", "lexioClock"],
  /** Imán's seconds a word, now Reloj de arena's */
  wordSeconds: ["magnet", "hourglass"],
  /** Anagramista, now Rima / Dominó */
  anagram: ["anagram", "rhyme"],
  /** Cazador (Diana mejorada had it until the golden words, December
   *  2026: now only old runs that still have it) */
  hunter: ["hunter"],
  /** Arranque, now Estreno */
  kickoff: ["kickoff", "opening"],
  /** Fénix, now inside Segunda vida mejorada */
  phoenix: ["phoenix", "secondLife"],
  /** Cosecha's coins, now Larguísimas' */
  harvest: ["harvest", "longWords"],
} as const;
export const sourceCard = (owned: { id: string }[], source: keyof typeof MERGED_SOURCES): string => {
  const ids: readonly string[] = MERGED_SOURCES[source];
  return ids.find((id) => owned.some((o) => o.id === id)) ?? ids[ids.length - 1];
};

/** Finishers: +× this for each card of their family you have (mejorados:
 *  FINISHER_UP); MESURA has fewer cards, so a bit more */
export const FINISHER = 0.15;
export const FINISHER_UP = 0.2;
export const FINISHER_SMALL = 0.2;
export const FINISHER_SMALL_UP = 0.25;
/** A finisher is only offered with this many cards of its family */
export const FINISHER_NEEDS = 2;
/** The finishers and their family */
export const FINISHERS: Record<string, Family> = {
  hoard: "avaro",
  comet: "veloz",
  arena: "retador",
  lionheart: "corazones",
  goldMeasure: "mesura",
  chainGold: "cadena",
  lexicon: "lexico",
  masterwork: "perfeccion",
  lexioCrown: "lexio",
};
export const finisherStep = (id: string, upgraded: boolean) =>
  FINISHERS[id] === "mesura"
    ? upgraded
      ? FINISHER_SMALL_UP
      : FINISHER_SMALL
    : upgraded
      ? FINISHER_UP
      : FINISHER;

/** Emblema: +× this for each card of your biggest family */
/** Dominó: a word that starts with the letter the one before ended with */
export const dominoes = (before: string, word: string) =>
  before.length > 0 && word.length > 0 && before[before.length - 1] === word[0];

/** "No cap" for the cards that had one (Combo, Brújula, Soborno): a plain
 *  number, so it survives a room's JSON */
export const NO_CAP = 999;

/** Racha: combos it takes (three words in a row) */
export const STREAK_COMBOS = 2;
export const EMBLEM_STEP = 0.15;
export const EMBLEM_STEP_UP = 0.2;
/** (`k`: ×2 with Eco) */
export const emblemStep = (upgraded: boolean, k = 1) => (upgraded ? EMBLEM_STEP_UP : EMBLEM_STEP) * k;
/** How many cards your biggest family has, among Emblema's (emblemFamilies) */
export const biggestFamily = (owned: { id: string }[]): number => {
  const counts = familyCounts(owned);
  return Math.max(0, ...emblemFamilies(owned).map((f) => counts[f]));
};
/** Emblema's families (December 2026): those you have at least an
 *  advantage and a pact of (only they count, and it only comes with one) */
export const emblemFamilies = (owned: { id: string }[]): Family[] =>
  PLAY_FAMILIES.filter(
    (f) =>
      owned.some((o) => CARD_BY_ID[o.id]?.kind === "advantage" && cardFamilies(o.id).includes(f)) &&
      owned.some((o) => CARD_BY_ID[o.id]?.kind === "pact" && cardFamilies(o.id).includes(f)),
  );
/** LINCE (the hint cards) come twice as often in the first choices (after
 *  floors 1 to 3): a hand to start with, then they compete as the rest */
export const LINCE_EARLY_FLOOR = 3;
export const LINCE_EARLY_PULL = 2;

/** How many cards of each family you have (a card of two families, old
 *  runs only, counts in both) */
export const familyCounts = (owned: { id: string }[]): Record<Family, number> => {
  const out = Object.fromEntries(FAMILIES.map((f) => [f, 0])) as Record<Family, number>;
  for (const o of owned) {
    if (isBonusCard(o.id)) continue;
    for (const f of cardFamilies(o.id)) out[f] += 1;
  }
  return out;
};

/** Your families: the ones you have most cards of (at least `min`; a
 *  tie gives several) */
export const topFamilies = (owned: { id: string }[], min = FINISHER_NEEDS): Family[] => {
  const counts = familyCounts(owned);
  const best = Math.max(...PLAY_FAMILIES.map((f) => counts[f]));
  return best < min ? [] : PLAY_FAMILIES.filter((f) => counts[f] === best);
};

export interface CardDefinition {
  id: string;
  kind: CardKind;
  rarity: Rarity;
  /** Score multiplier (pacts) */
  multiplier?: number;
  /** Advantages and strategy cards that can be improved once (Herrero,
   *  the crossroads' normal path): all the ones in play (asked for by the
   *  user, there is a test). Every pact can be too (its perk) */
  upgradable?: boolean;
  /** Applied when picked (not an ongoing effect) */
  instant?: "extraLife" | "echo" | "scissors" | "relic";
  /** Coins given when picked (Hipoteca) */
  coinsOnPick?: number;
  /** Has a number Eco can double (advantages, strategy) or halve (pacts):
   *  every card in play, so that Eco is never wasted (there is a test) */
  scalable?: boolean;
  /** Only offered / sold after floors up to this one (Cansancio: 3) */
  untilFloor?: number;
  /** Only offered after this floor or later (Ojo de halcón: 4) */
  minFloor?: number;
  /** Only an event gives it (never offered nor sold) */
  eventOnly?: boolean;
  /** An elite floor's bonus: given at random, stacks (k = how many), shown
   *  in its own BONUS list, never upgraded, swapped or cut */
  bonus?: boolean;
  /** `k`: ×2 with Eco, or ×0.5 a pact's punishment (Tijeras in old runs) ·
   *  `pick`: what a strategy card has chosen for the next floor */
  apply(e: BabelEffects, upgraded: boolean, k: number, pick?: string): BabelEffects;
}

/** Sacrificio (event): each extra life given adds this to the multiplier */
export const EVENT_SACRIFICE = 0.75;
export const EVENT_SACRIFICE_UP = 1;

/** Elite floors' bonuses, each time you get one: +3 s a floor, −3 % goal,
 *  +1 coin a floor, +1 special tile, +10 % of the time left carried,
 *  +25 % points for climbing */
export const BONUS_SECONDS = 3;
export const BONUS_GOAL = 3;
export const BONUS_CARRY = 0.1;
export const BONUS_CLIMB = 0.25;
export const BONUS_IDS = [
  "bonusTime",
  "bonusGoal",
  "bonusCoins",
  "bonusTiles",
  "bonusCarry",
  "bonusClimb",
] as const;
export const isBonusCard = (id: string) => (BONUS_IDS as readonly string[]).includes(id);
/** What a bonus gives now (they stack: k times); its text's {{n}} */
export const bonusAmount = (id: string, k: number) =>
  id === "bonusTime"
    ? BONUS_SECONDS * k
    : id === "bonusGoal"
      ? BONUS_GOAL * k
      : id === "bonusCarry"
        ? Math.round(BONUS_CARRY * k * 100)
        : id === "bonusClimb"
          ? Math.round(BONUS_CLIMB * k * 100)
          : k;
/** The cards that can be picked to remove / improve / sell (no bonuses) */
export const listedCards = <T extends { id: string }>(cards: T[]): T[] =>
  cards.filter((c) => !isBonusCard(c.id) && !isRelic(c.id));

/** Relics: after an elite floor won, 1 of 3 (instead of the old bonuses).
 *  Each acts when picked; the crowns stay in the hand, and Bendición too (crossed out once used) */
export const RELIC_IDS = [
  "relicCrown",
  "relicForge",
  "relicHeart",
  "relicGold",
  // Amuleto: only after the first elite floor · Bendición: only as a relic
  "relicAmulet",
  "relicBless",
  "relicChalice",
  "relicKey",
  "relicTotem",
  "relicThorns",
  "relicClock",
  "relicOracle",
  "relicBuried",
] as const;
/** Relics that stay in the hand (they act every floor) */
export const RELICS_KEPT = ["relicCrown", "relicThorns", "relicBuried"];
export const isRelic = (id: string) => CARD_BY_ID[id]?.kind === "relic";
/** Corona: multiplier for the run, each one */
export const RELIC_CROWN = 0.25;
/** Cofre de oro: coins */
export const RELIC_GOLD = 20;
/** Relics offered after an elite floor */
export const RELIC_CHOICE = 3;
/** Cáliz: your coins ×2, up to this many more */
export const RELIC_CHALICE_MAX = 30;
/** Cáliz: at least this many (December 2026: Cofre de oro inside it) */
export const RELIC_CHALICE_MIN = 15;
/** Tótem: a floor failed with this share of its goal counts as passed */
export const RELIC_TOTEM_SHARE = 0.5;
/** Corona de espinas: multiplier, and the goal % it adds */
export const RELIC_THORNS = 0.75;
export const RELIC_THORNS_GOAL = 5;
/** Reloj de bronce: freezes (old runs; Tesoro enterrado took its place) */
export const RELIC_CLOCK = 2;
/** Corona: coins it gives too */
export const RELIC_CROWN_COINS = 10;
/** Vértigo: the challenges show this % of the floor later */
export const VERTIGO_LATE_PCT = 10;

/** Jugada maestra: the words of the length group chosen × this (short
 *  words are most of a board's points, long ones the fewest). Up from ×1,25 /
 *  ×1,5 / ×2,5 on 30 December 2026 (asked for by the user: in real games it
 *  gave some 5 % of a floor's points) */
export const MASTER_PLAY: Record<"short" | "mid" | "long", number> = {
  short: 2,
  mid: 4,
  long: 8,
};
/** …improved */
export const MASTER_PLAY_UP: typeof MASTER_PLAY = { short: 2.5, mid: 5, long: 10 };
/** What a group is worth with this card (Eco, `k` 2: what it adds, twice) */
export const masterPlayFactor = (group: keyof typeof MASTER_PLAY, upgraded = false, k = 1) =>
  1 + ((upgraded ? MASTER_PLAY_UP : MASTER_PLAY)[group] - 1) * k;
/** Domador: the challenges the boss counts as, besides its floor's own */
export const TAMER_BOSS = 2;
export const tamerChallenges = (challenges: number, boss: boolean) => challenges + (boss ? TAMER_BOSS : 0);
/** Apuesta: what a floor won is × (1 + this): improved, +0,25 more; Eco, twice */
export const BET_UP = 0.25;
export const betWin = (tier: { win: number }, upgraded = false, k = 1) =>
  (tier.win + (upgraded ? BET_UP : 0)) * k;
/** Destino: what the harder set gives the floor's words: improved or with
 *  Eco, twice */
export const fateBonus = (upgraded = false, k = 1) => FATE_BONUS * (upgraded ? 2 : 1) * k;
/** Cartógrafo: boards to choose from: 2, improved 3, with Eco 4, both 5 */
export const mapCount = (o: { upgraded: boolean; power?: number } | undefined) =>
  o ? 2 * (o.power ?? 1) + (o.upgraded ? 1 : 0) : 0;
/** Strategy cards whose choice is made again before every floor (from
 *  options drawn for it): Destino, Forjador, Cartógrafo */
export const PLAN_PER_FLOOR = ["fate", "wordForge", "mapMaker"];
/** Cards that choose something before a floor */
export const PLAN_CARDS = ["rightSize", "masterPlay", "bet", ...PLAN_PER_FLOOR];
/** Those with their choice made: the antesala's ESTRATEGIA box */
export const pickedPlans = (cards: OwnedCard[]) =>
  cards.filter((c) => PLAN_CARDS.includes(c.id) && c.pick);


/** A pact improved: its multiplier stays (it gets a perk instead: each
 *  pact's `up`, text `perk`; or, as Barra pesada, it punishes less, text
 *  `descUp`) */
export const PACT_UPGRADE = 0;

/** Cards that cancel each other: one is never offered if you have the other */
export const CONFLICTS: [string, string][] = [
  // Venda takes away what these give
  ["blindfold", "twoForOne"],
  ["blindfold", "compass"],
  ["blindfold", "patron"],
  ["lantern", "blind"],
  ["lantern", "storm"],
  ["lantern", "hawkEye"],
  ["hawkEye", "forger"],
  ["shorties", "longTongue"],
  ["extraLetter", "stolen"],
  ["hawkEye", "mask"],
  ["opening", "cold"],
  ["mapMaker", "wordForge"],
  // (the best of two boards and, knowing its letters, its challenges too: too
  // much of the floor chosen; December 2026, the user's doubt)
  ["mapMaker", "fate"],
  ["mapMaker", "rightSize"],
  ["purist", "pricey"],
  ["whirlPact", "static"],
  ["noLives", "secondLife"],
  ["shield", "vertigo"],
  // (keeping lives vs losing them; points past the goal vs none)
  ["stoneheart", "bloodletting"],
  ["ceiling", "tightrope"],
  ["spark", "heavyBar"],
  ["noLives", "stoneheart"],
  ["noLives", "transfusion"],
  ["noLives", "phoenix"],
  ["noLives", "clean"],
  ["noLives", "bloodletting"],
  ["noTip", "rush"],
  ["purist", "vault"],
  ["purist", "usury"],
  ["purist", "bloodletting"],
];

const add = <K extends MechanicKey>(list: K[], key: K) =>
  list.includes(key) ? list : [...list, key];
/** A pact's challenge on every floor, or (Tijeras) only on odd ones */
const forced = (e: BabelEffects, key: MechanicKey, k: number): Partial<BabelEffects> =>
  k < 1
    ? { forceMechanicsOdd: add(e.forceMechanicsOdd, key) }
    : { forceMechanics: add(e.forceMechanics, key) };

export const CARDS: CardDefinition[] = [
  // ── Advantages ──────────────────────────────────────────────
  {
    id: "hourglass",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      timeBonus: e.timeBonus + (up ? 15 : 10) * k,
      // (Imán inside it since December 2026: every word +1 s)
      secondsPerWord: e.secondsPerWord + k,
    }),
  },
  {
    id: "lowAim",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      objectiveDelta: e.objectiveDelta - (up ? 12 : 8) * k,
    }),
  },
  {
    id: "goldenVowels",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, vowelMultiplier: 1 + (up ? 2 : 1) * k }),
  },
  {
    id: "inheritance",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      // (all the time left: the improved card adds +5 s a floor)
      carryOverShare: Math.min(1, k),
      timeBonus: e.timeBonus + (up ? 5 : 0),
    }),
  },
  {
    id: "streak",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, streakSeconds: (up ? 5 : 3) * k }),
  },
  {
    id: "hawkEye",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    // Never a hidden letter nor a fake one (mejorado: nor mirrored
    // letters); their challenges come from floor 5
    minFloor: 4,
    apply: (e, up) => {
      const both = add(add(e.removeMechanics, "hidden"), "fake");
      return { ...e, removeMechanics: up ? add(both, "mirrored") : both };
    },
  },
  {
    id: "lantern",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    // Never a dark letter nor lightning (mejorada: no boss blackouts)
    apply: (e, up) => ({
      ...e,
      removeMechanics: add(add(e.removeMechanics, "dark"), "lightning"),
      noBlackout: e.noBlackout || up,
    }),
  },
  {
    id: "detector",
    kind: "advantage",
    rarity: "common",
    // (no longer offered: old runs keep it)
    eventOnly: true,
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      revealBonusPct: Math.min(60, e.revealBonusPct + (up ? 45 : 30) * k),
    }),
  },
  {
    id: "shorties",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // 4-letter words ×2 (mejorada ×2,5; ×1,5 and ×2 until 30 December 2026)
    apply: (e, up, k) => ({ ...e, shortWordMultiplier: 1 + (up ? 2 : 1.5) * k }),
  },
  {
    id: "longWords",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // Words of 6+ letters (7+ before December 2026, when Cosecha joined
    // it): ×2, +5 s and 1 coin (mejorada ×3, +8 s and 2 coins)
    apply: (e, up, k) => ({
      ...e,
      secondsLongWord: e.secondsLongWord + (up ? 8 : 5) * k,
      longWordMultiplier: e.longWordMultiplier * (1 + (up ? 2 : 1) * k),
      coinsPerLongWord: e.coinsPerLongWord + (up ? 2 : 1) * k,
    }),
  },
  {
    id: "secondLife",
    kind: "advantage",
    rarity: "epic",
    instant: "extraLife",
    // Mejorada (Fénix inside it since December 2026): a failed floor played
    // again, +10 s and all its points ×1,25
    upgradable: true,
    scalable: true,
    apply: (e, up) =>
      up
        ? {
            ...e,
            phoenixSeconds: Math.max(e.phoenixSeconds, 10),
            phoenixMultiplier: Math.max(e.phoenixMultiplier, 1.25),
          }
        : e,
  },
  {
    id: "pocket",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      coinsPerWord: e.coinsPerWord + (up ? 1 / 2 : 1 / 3) * k,
    }),
  },
  {
    id: "magnet",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, secondsPerWord: e.secondsPerWord + (up ? 2 : 1) * k }),
  },
  {
    id: "shield",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, shield: e.shield + (up ? 2 : 1) * k }),
  },
  {
    id: "hint",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, hint: Math.max(e.hint, up ? 2 : 1) }),
  },
  {
    id: "interest",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // 20 % of your coins (at least 1), mejorado 30 %
    apply: (e, up, k) => ({ ...e, interestPct: (up ? 30 : 20) * k }),
  },
  {
    id: "calm",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Prórroga: the clock reaches 0 short of the goal → +10 s, once a floor
    // (mejorada +15 s)
    apply: (e, up, k) => ({ ...e, secondWindSeconds: (up ? 15 : 10) * k }),
  },
  {
    id: "combo",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    // Each word in a row +3 points more, up to +24 (mejorada +36)
    // (no cap since December 2026: NO_CAP stands for it, so Combo keeps
    // its old shape; mejorado +5 a word)
    apply: (e, up) => ({ ...e, comboCap: NO_CAP, comboStep: Math.max(e.comboStep, up ? 5 : 3) }),
  },
  {
    id: "finale",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // The words of the last 20 s count triple (mejorada: the last 30 s)
    // (Eco: ×5)
    apply: (e, up, k) => ({
      ...e,
      finaleMs: Math.max(e.finaleMs, up ? 30000 : 20000),
      finaleMultiplier: 1 + 2 * k,
    }),
  },
  {
    id: "harvest",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // (early boards have few 6+ letter words: not before the first shop)
    minFloor: 3,
    apply: (e, up, k) => ({
      ...e,
      coinsPerLongWord: e.coinsPerLongWord + (up ? 2 : 1) * k,
    }),
  },
  {
    id: "kickoff",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // The first 3 words of each floor (mejorada 5): a second per letter
    apply: (e, up, k) => ({
      ...e,
      kickoffPerLetter: e.kickoffPerLetter + k,
      kickoffWords: Math.max(e.kickoffWords, up ? 5 : 3),
    }),
  },
  {
    id: "scholar",
    kind: "advantage",
    rarity: "epic",
    upgradable: true,
    scalable: true,
    // The hard letters (J, Ñ, Q, X, Z, K, W, Y, V) ×3 (mejorada ×5)
    // (Vocales de oro inside it since December 2026: mejorado, the vowels ×2)
    apply: (e, up, k) => ({
      ...e,
      hardLetterMultiplier: 1 + (up ? 4 : 2) * k,
      vowelMultiplier: up ? Math.max(e.vowelMultiplier, 1 + k) : e.vowelMultiplier,
    }),
  },
  {
    id: "echo",
    kind: "advantage",
    rarity: "epic",
    instant: "echo",
    // The next card: an advantage counts double, a pact punishes half (Tijeras
    // inside it since December 2026) · mejorado: the next two (one more use)
    upgradable: true,
    apply: (e) => e,
  },
  {
    id: "scissors",
    kind: "advantage",
    rarity: "epic",
    instant: "scissors",
    // Mejorado: the next two pacts (as Eco)
    upgradable: true,
    apply: (e) => e,
  },
  {
    id: "climber",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // The points for climbing each floor (10, 20, 30…) ×2 (mejorada ×3)
    apply: (e, up, k) => ({
      ...e,
      climbPointsFactor: e.climbPointsFactor + (up ? 2 : 1) * k,
    }),
  },
  {
    id: "piggyBank",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Every coin earned gives 10 points more (mejorada 20)
    apply: (e, up, k) => ({
      ...e,
      coinPointsBonus: e.coinPointsBonus + (up ? 20 : 10) * k,
    }),
  },
  {
    id: "perfectionist",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // A perfect floor's bonus ×3 and the whole floor ×1,25 (mejorada ×5
    // and ×1,5)
    apply: (e, up, k) => ({
      ...e,
      perfectBonusFactor: e.perfectBonusFactor + (up ? 4 : 2) * k,
      perfectFloorMultiplier: e.perfectFloorMultiplier + (up ? 0.5 : 0.25) * k,
    }),
  },
  {
    id: "opening",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Estreno: the first word of each floor ×4 (mejorada: the first two)
    // (and Arranque's seconds since December 2026: the first 3 words, 5
    // mejorada, a second per letter)
    apply: (e, up, k) => ({
      ...e,
      openingWords: Math.max(e.openingWords, up ? 2 : 1),
      openingMultiplier: Math.max(e.openingMultiplier, 1 + 3 * k),
      kickoffPerLetter: e.kickoffPerLetter + k,
      kickoffWords: Math.max(e.kickoffWords, up ? 5 : 3),
    }),
  },
  {
    // 2×1: the gift letter shows in twice the words (mejorado ×3)
    id: "twoForOne",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, giftFactor: e.giftFactor * (1 + (up ? 2 : 1) * k) }),
  },
  {
    // Primer vistazo: as each floor starts, the longest word shows its first
    // two letters and its last, and 2 at random their first two (mejorado 4)
    id: "firstLook",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, firstLookWords: Math.max(e.firstLookWords, (up ? 4 : 2) * k) }),
  },
  {
    // Regalo inesperado: every 7 s (mejorado 5 s) on the smallest board a
    // wrapped letter lands on a missing word; it has to be tapped to show
    // (1 s less than before, for the ones wrapped three times)
    id: "surprise",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      surpriseEveryMs: Math.min(e.surpriseEveryMs || Infinity, (up ? 5000 : 7000) / k),
    }),
  },
  {
    // Crescendo: each word in a row worth 10 % more than the one before (up
    // to +100 %); 8 s without a word start it again (mejorado 15 %)
    id: "crescendo",
    kind: "advantage",
    rarity: "epic",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      crescendoStep: Math.max(e.crescendoStep, (up ? 0.15 : 0.1) * k),
      crescendoMax: Math.max(e.crescendoMax, k),
      // (a combo lasts 8 s)
      comboMs: e.comboMs + 2000,
    }),
  },
  {
    id: "rhyme",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // DOMINÓ since December 2026 (id kept for saved runs): a word that
    // starts with the letter the one before ended with, or with the same
    // letters as one already found, ×3 and +2 s (mejorado ×4 and +3 s);
    // the rhyme rule is gone
    // Rima: a word ending like the one before (last 2 letters) ×3 and
    // +2 s (mejorada: ×4 and +3 s)
    apply: (e, up, k) => ({
      ...e,
      rhymeMultiplier: Math.max(e.rhymeMultiplier, 1 + (up ? 3 : 2) * k),
      rhymeSeconds: e.rhymeSeconds + (up ? 3 : 2),
      // (Anagramista inside it since December 2026: a word with the same
      // letters as one found before pays the same)
      anagramMultiplier: Math.max(e.anagramMultiplier, 1 + (up ? 3 : 2) * k),
      anagramSeconds: e.anagramSeconds + (up ? 3 : 2),
    }),
  },
  {
    id: "hunter",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // Cazador: the floor's longest word, +50 points, +10 s and 3 coins
    // (mejorada 80 / 15 / 5)
    apply: (e, up, k) => ({
      ...e,
      hunterSeconds: e.hunterSeconds + (up ? 15 : 10) * k,
      hunterCoins: e.hunterCoins + (up ? 5 : 3) * k,
      hunterPoints: e.hunterPoints + (up ? 80 : 50) * k,
    }),
  },
  {
    id: "anagram",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // Anagramista: a word with the same letters as any found before on the
    // floor ×3 (not only the one just before: Rima is the one in a row;
    // mejorada: and +5 s)
    apply: (e, up, k) => ({
      ...e,
      anagramMultiplier: Math.max(e.anagramMultiplier, 1 + 2 * k),
      anagramSeconds: e.anagramSeconds + (up ? 5 : 0),
    }),
  },
  {
    id: "target",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Diana (December 2026, with the golden words: every floor has one):
    // three golden words (mejorada: five) that show their first letter,
    // +3 s and 2 coins each (before: one word ×2, +8 s, 2 coins; mejorada,
    // Cazador too). Their prize ×2 too since 28 December 2026 (nobody
    // picked her): not the golden hints' words
    apply: (e, up, k) => ({
      ...e,
      targetWords: Math.max(e.targetWords, up ? 5 : 3),
      targetSeconds: Math.max(e.targetSeconds, 3 * k),
      targetCoins: Math.max(e.targetCoins, 2 * k),
      targetReveal: true,
      goldenFactor: Math.max(e.goldenFactor, 1 + k),
    }),
  },
  {
    id: "compass",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // Brújula: the hint letter comes after 5 s without a word (mejorada
    // 4 s), with no cap a floor
    apply: (e, up, k) => ({
      ...e,
      idleHintMs: Math.min(e.idleHintMs || Infinity, (up ? 4000 : 5000) / k),
      idleHintMax: NO_CAP,
    }),
  },
  {
    id: "tide",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // Marea: each floor passed with 20 s left or more, the next floors'
    // goal −2 % (mejorada: 15 s and −3 %; it adds up for the whole run)
    apply: (e, up, k) => ({
      ...e,
      tideSeconds: e.tideSeconds ? Math.min(e.tideSeconds, up ? 15 : 20) : up ? 15 : 20,
      tidePct: e.tidePct + (up ? 3 : 2) * k,
      // (Mira baja inside it since December 2026: the goal −5 % from the
      // start, mejorada −8 %)
      objectiveDelta: e.objectiveDelta - (up ? 8 : 5) * k,
    }),
  },
  // ── Families' advantages (December 2026) ──────────────────
  // AVARO
  {
    // Lingote: +×0,05 on a floor for every 10 coins at its start (mejorado 8)
    id: "ingot",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({ ...e, ingotEvery: up ? 8 : 10 }),
  },
  {
    // Tesorero: every word +1 point for every 5 coins you hold (mejorado 3)
    id: "treasurer",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // (and Hucha's since December 2026: every coin earned +10 points,
    // mejorado +20)
    apply: (e, up, k) => ({
      ...e,
      treasurerEvery: (up ? 3 : 5) / k,
      coinPointsBonus: e.coinPointsBonus + (up ? 20 : 10) * k,
    }),
  },
  {
    // Mecenas: a hint letter at a floor's start for every 10 coins, up to 3
    // (mejorado: every 6, up to 4)
    id: "patron",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Soborno (Mecenas until December 2026): a hint for every 7 coins (5
    // mejorado; 6 / 5 and 10 / 6 before), no cap
    apply: (e, up, k) => ({ ...e, patronEvery: (up ? 5 : 7) / k, patronMax: NO_CAP }),
  },
  {
    // Caja fuerte: leaving the shop, +20 % of the coins left, up to 15
    // (mejorada 30 %, up to 25)
    id: "vault",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      vaultPct: e.vaultPct + (up ? 30 : 20) * k,
      vaultMax: Math.max(e.vaultMax, (up ? 25 : 15) * k),
    }),
  },
  // VELOZ
  {
    // Rayo: a floor passed with 30 s or more left, all its points ×1,5
    // (mejorado: 25 s, ×1,75)
    id: "bolt",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    // (since December 2026 at 20 s, mejorado 15, and with Atajo's coins:
    // +3, mejorado +5)
    apply: (e, up) => ({
      ...e,
      boltSeconds: up ? 15 : 20,
      boltCard: "bolt",
      boltMultiplier: up ? 1.75 : 1.5,
      boltCoins: e.boltCoins + (up ? 5 : 3),
    }),
  },
  {
    // A toda prisa: each second left, 8 points instead of 2 (mejorada, 12)
    id: "rush",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // (one single idea since 28 December 2026: before, the seconds and the
    // climbing ×2 and, with 20 s left, the whole floor ×1,25; nobody
    // understood it, and a × is what pacts give)
    apply: (e, up, k) => ({
      ...e,
      timeRewardFactor: e.timeRewardFactor + (up ? 5 : 3) * k,
    }),
  },
  {
    // Atajo: a floor passed with 10 s or more left, +3 coins (mejorado +5)
    id: "shortcut",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, fastFinishCoins: e.fastFinishCoins + (up ? 5 : 3) * k }),
  },
  // RETADOR
  {
    // Domador: words × (1 + 0,35 for each challenge of the floor) (mejorado
    // 0,5); the boss counts as TAMER_BOSS more. (0,2 and 0,3 until 30
    // December 2026: in real games some 8 % of a floor's points, and nothing
    // against a boss without challenges)
    id: "tamer",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // (mejorado, Coleccionista too: a floor passed, +2 coins per challenge)
    apply: (e, up, k) => ({
      ...e,
      tamerPerChallenge: (up ? 0.5 : 0.35) * k,
      collectorCoins: e.collectorCoins + (up ? 2 : 0) * k,
    }),
  },
  {
    // Coleccionista: a floor passed, +2 coins per challenge it had (mejorado 3)
    id: "collector",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, collectorCoins: e.collectorCoins + (up ? 3 : 2) * k }),
  },
  {
    // Adrenalina: words found before the challenges show ×2 (mejorada ×2,5)
    id: "adrenaline",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, adrenalineMultiplier: 1 + (up ? 1.5 : 1) * k }),
  },
  // CORAZONES
  {
    // Corazón de piedra: +×0,15 on a floor for each extra life at its start
    // (mejorado ×0,2)
    id: "stoneheart",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, livesMultiplier: e.livesMultiplier + (up ? 0.2 : 0.15) * k }),
  },
  {
    // Transfusión: the clock at 0 short of the goal spends an extra life
    // for +30 s, once a floor (mejorada +45 s)
    id: "transfusion",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, transfusionSeconds: (up ? 45 : 30) * k }),
  },
  {
    // Fénix: a failed floor played again, +10 s and all its points ×1,25
    // (mejorado +15 s, ×1,5)
    id: "phoenix",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({
      ...e,
      phoenixSeconds: up ? 15 : 10,
      phoenixMultiplier: up ? 1.5 : 1.25,
    }),
  },
  // MESURA
  {
    // Equilibrista: a floor ended between its goal and 15 % more, all its
    // points ×2; past that, nothing (mejorado: 20 %, ×2,5)
    id: "tightrope",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({
      ...e,
      tightropeShare: up ? 0.2 : 0.15,
      tightropeMultiplier: up ? 2.5 : 2,
    }),
  },
  {
    // Justo: climbing with the word that reached the goal, all the floor's
    // points ×1,5 (mejorado ×1,75)
    id: "exact",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, exactMultiplier: up ? 1.75 : 1.5 }),
  },
  {
    // Techo: words after the goal score nothing, a coin every 2 (mejorado:
    // every one)
    id: "ceiling",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, ceilingCoinEvery: up ? 1 : 2 }),
  },
  // PERFECCIÓN (and CORAZONES)
  {
    // Pleno: a perfect floor gives an extra life, once every 2 floors
    // (mejorado: every one)
    id: "clean",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, cleanEvery: up ? 1 : 2, cleanLives: k }),
  },
  // LEXIO: its bar (MODO / SÚPER LEXIO) is always on in BABEL; these make
  // it easier or stronger
  {
    // Chispa: the LEXIO bar starts every floor 30 % full and MODO and SÚPER
    // LEXIO give 2 hints more each (mejorada 45 %; it asked for 20 %
    // less, which hardly showed: December 2026, the user)
    id: "spark",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      lexioStartCharge: Math.max(e.lexioStartCharge, (up ? 0.45 : 0.3) * k),
      lexioArriveHints: e.lexioArriveHints + Math.round(2 * k),
    }),
  },
  {
    // LEXIO largo and Enlace (retired): the steps lasted longer and words
    // chained from further; with no clock nor combos, a lighter bar
    id: "longLexio",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, lexioBarFactor: e.lexioBarFactor * (up ? 0.8 : 0.9) }),
  },
  {
    id: "chainWindow",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, lexioBarFactor: e.lexioBarFactor * (up ? 0.8 : 0.9) }),
  },
  {
    // LEXIO dorado: a coin every 2 words found in MODO LEXIO (mejorado every
    // word: the steps come often)
    id: "lexioGold",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, lexioCoinEvery: up ? 1 : 2 }),
  },
  {
    // Precalentado: every floor starts with the bar 20 % full (mejorado 40 %)
    id: "warmUp",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({ ...e, lexioStartCharge: Math.max(e.lexioStartCharge, up ? 0.4 : 0.2) }),
  },
  {
    // Frenesí: MODO LEXIO ×3 and SÚPER LEXIO ×4 (mejorado ×4 and ×5; Eco,
    // one more: twice would be ×6 and ×7)
    id: "frenzy",
    kind: "advantage",
    rarity: "epic",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, lexioFrenzy: e.lexioFrenzy + (up ? 2 : 1) + (k > 1 ? 1 : 0) }),
  },
  {
    // Rebobinar: as MODO LEXIO comes, the words found before it are
    // multiplied too, by Frenesí's if you have it (the user: no cap).
    // Mejorado: a coin for each of them (some 7 a floor, as Bolsillo
    // mejorado; SÚPER LEXIO's multiplier was too much: the user). Eco: half
    // a point more for them
    id: "rewind",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      lexioRewind: true,
      lexioRewindBonus: k > 1 ? 0.5 : 0,
      lexioRewindCoins: up ? 1 : 0,
    }),
  },
  {
    // Crono LEXIO (retired: Rebobinar instead): +5 s on the floor's clock as MODO LEXIO comes, and again
    // with SÚPER LEXIO (mejorado +8)
    id: "lexioClock",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // (no coins since December 2026: it said too much, the user)
    apply: (e, up, k) => ({ ...e, lexioClimbSeconds: e.lexioClimbSeconds + (up ? 8 : 5) * k }),
  },
  // Finishers (retired for Emblema, kept for old runs): +×0,15 for each
  // card of the family you have (the multiplier is added in computeEffects)
  ...Object.keys(FINISHERS).map(
    (id): CardDefinition => ({
      id,
      kind: "advantage",
      rarity: "epic",
      upgradable: true,
      apply: (e) => e,
    }),
  ),
  // Emblema: the one finisher now (December 2026: one per family before):
  // +×0,15 for each card of your biggest family among emblemFamilies
  // (mejorado ×0,2, EMBLEM_STEP; added in computeEffects; only offered
  // with an advantage and a pact of one family)
  {
    id: "emblem",
    kind: "advantage",
    rarity: "epic",
    upgradable: true,
    scalable: true,
    apply: (e) => e,
  },
  // Only from the event
  {
    // Viento a favor: every floor passed adds ×0,05 more (×0,13 instead of
    // ×0,08; mejorado ×0,18)
    id: "tailwind",
    kind: "advantage",
    rarity: "rare",
    eventOnly: true,
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      climbMultiplierBonus: e.climbMultiplierBonus + (up ? 0.1 : 0.05) * k,
    }),
  },
  {
    // Sacrificio: the extra lives given, +0,5 to the multiplier each (k;
    // mejorado +0,75)
    id: "sacrifice",
    kind: "advantage",
    rarity: "epic",
    eventOnly: true,
    upgradable: true,
    apply: (e, up, k) => ({
      ...e,
      scoreMultiplier:
        Math.round((e.scoreMultiplier + (up ? EVENT_SACRIFICE_UP : EVENT_SACRIFICE) * k) * 100) /
        100,
    }),
  },
  // ── Strategy: a different board, neither better nor worse ─────
  {
    // Medida justa: before each floor, a letter more, one less or none
    id: "rightSize",
    kind: "strategy",
    rarity: "rare",
    apply: (e, _up, _k, pick) => ({
      ...e,
      extraLetters: e.extraLetters + (pick === "more" ? 1 : pick === "less" ? -1 : 0),
    }),
  },
  {
    // Destino: the next floor's challenges, 1 of 2 sets ("a+b"; the harder
    // one ends in FATE_HARD: its words +25 %. An old
    // run's pick: "chosen>other")
    id: "fate",
    kind: "strategy",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k, pick) => {
      const [chosen, other] = (pick ?? "").split(">");
      if (!chosen) return e;
      const hard = chosen.endsWith(FATE_HARD);
      return {
        ...e,
        fatePick: hard ? chosen.slice(0, -FATE_HARD.length) : chosen,
        fateReject: other ?? "",
        fateBonus: hard ? fateBonus(up, k) : 0,
      };
    },
  },
  {
    // Jugada maestra: before each floor, short ×2 / mid ×4 / long ×8
    id: "masterPlay",
    kind: "strategy",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k, pick) =>
      pick === "short" || pick === "mid" || pick === "long"
        ? { ...e, lengthPick: pick, lengthMultiplier: masterPlayFactor(pick, up, k) }
        : e,
  },
  {
    // Forjador de palabras: 1 of 3 letters, the next board has it twice
    id: "wordForge",
    kind: "strategy",
    rarity: "epic",
    upgradable: true,
    scalable: true,
    // (what each letter pays: forgeCoins, forgePoints)
    apply: (e, up, k, pick) => ({ ...e, forgeUp: up, forgeFactor: k, ...(pick ? { boardLetter: pick } : {}) }),
  },
  {
    // Cartógrafo: the next board, 1 of 2 (their letters and words seen)
    id: "mapMaker",
    kind: "strategy",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // (how many boards: mapCount)
    apply: (e, _up, _k, pick) => (pick ? { ...e, boardWord: pick } : e),
  },
  // (old runs: Medida justa does both now)
  {
    id: "extraLetter",
    kind: "strategy",
    rarity: "rare",
    eventOnly: true,
    // (more letters, more words to reach the goal)
    apply: (e) => ({ ...e, extraLetters: e.extraLetters + 1 }),
  },
  {
    id: "stolen",
    kind: "strategy",
    rarity: "rare",
    eventOnly: true,
    // (fewer letters, fewer words: each one weighs more on the goal)
    apply: (e) => ({ ...e, extraLetters: e.extraLetters - 1 }),
  },
  // ── Relics (an elite floor won: 1 of 3) ─────────────────────
  {
    id: "relicCrown",
    kind: "relic",
    rarity: "epic",
    eventOnly: true,
    instant: "relic",
    // (k: how many crowns)
    apply: (e, _up, k) => ({
      ...e,
      scoreMultiplier: Math.round((e.scoreMultiplier + RELIC_CROWN * k) * 100) / 100,
    }),
  },
  { id: "relicForge", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicHeart", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicGold", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicAmulet", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicBless", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicChalice", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicKey", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicTotem", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  {
    // Corona de espinas: stays in the hand (k: how many)
    id: "relicThorns",
    kind: "relic",
    rarity: "epic",
    eventOnly: true,
    instant: "relic",
    apply: (e, _up, k) => ({
      ...e,
      scoreMultiplier: Math.round((e.scoreMultiplier + RELIC_THORNS * k) * 100) / 100,
      objectiveDelta: e.objectiveDelta + RELIC_THORNS_GOAL * k,
    }),
  },
  { id: "relicClock", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  { id: "relicOracle", kind: "relic", rarity: "epic", eventOnly: true, instant: "relic", apply: (e) => e },
  {
    // Tesoro enterrado: stays in the hand; the coins left at the end are
    // worth double (k: how many)
    id: "relicBuried",
    kind: "relic",
    rarity: "epic",
    eventOnly: true,
    instant: "relic",
    apply: (e, _up, k) => ({ ...e, coinValueFactor: e.coinValueFactor + k }),
  },
  // ── Bonuses (old elite floors' rewards; runs saved with them) ──
  {
    id: "bonusTime",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      timeBonus: e.timeBonus + BONUS_SECONDS * k,
    }),
  },
  {
    id: "bonusGoal",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      objectiveDelta: e.objectiveDelta - BONUS_GOAL * k,
    }),
  },
  {
    id: "bonusCoins",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, coinsPerFloor: e.coinsPerFloor - k }),
  },
  {
    id: "bonusTiles",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, extraTiles: e.extraTiles + k }),
  },
  {
    id: "bonusCarry",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      carryOverShare: Math.min(1, Math.round((e.carryOverShare + BONUS_CARRY * k) * 100) / 100),
    }),
  },
  {
    id: "bonusClimb",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      climbPointsFactor: Math.round((e.climbPointsFactor + BONUS_CLIMB * k) * 100) / 100,
    }),
  },
  // ── Pacts (their multiplier is never halved) ────────────────
  {
    id: "againstClock",
    kind: "pact",
    rarity: "common",
    // (−10 s is about −13 % of a floor; ×1,75 until 28 December 2026)
    multiplier: 2,
    scalable: true,
    // Mejorado: every word of 5+ letters gives 1 s back
    apply: (e, up, k) => ({
      ...e,
      // (−10 s; Tijeras −6 s, not quite half: a whole second)
      timeBonus: e.timeBonus - (k < 1 ? 6 : 10),
      secondsLen5: e.secondsLen5 + (up ? 1 : 0),
    }),
  },
  {
    id: "greed",
    kind: "pact",
    rarity: "common",
    // (goal +10 % is a lot: the coins alone didn't pay for it)
    multiplier: 1.5,
    scalable: true,
    // Mejorado: coins ×2 instead of ×1,5
    apply: (e, up, k) => ({
      ...e,
      objectiveDelta: e.objectiveDelta + Math.round(10 * k),
      coinMultiplier: e.coinMultiplier * (up ? 2 : 1.5),
    }),
  },
  {
    id: "blind",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: the dark letter (and the other challenges) show earlier ·
    // Tijeras: only on odd floors
    apply: (e, up, k) => ({
      ...e,
      ...forced(e, "dark", k),
      revealBonusPct: up ? Math.min(60, e.revealBonusPct + 25) : e.revealBonusPct,
    }),
  },
  {
    id: "mirror",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: every word found +0,5 s · Tijeras: only on odd floors
    apply: (e, up, k) => ({
      ...e,
      ...forced(e, "mirrored", k),
      secondsPerWord: e.secondsPerWord + (up ? 0.5 : 0),
    }),
  },
  {
    id: "static",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: a whole word at random shows when each floor starts ·
    // Tijeras: only on odd floors
    apply: (e, up, k) => ({
      ...e,
      ...(k < 1 ? { noShuffleOdd: true } : { noShuffle: true }),
      revealRandomWord: e.revealRandomWord || up,
    }),
  },
  {
    id: "silence",
    kind: "pact",
    rarity: "epic",
    multiplier: 2,
    scalable: true,
    // Mejorado: the longest words do show their length · Tijeras: the
    // first column does
    apply: (e, up, k) => ({
      ...e,
      hideWordLengths: true,
      showLongestLength: e.showLongestLength || up,
      silenceFirstColumn: e.silenceFirstColumn || k < 1,
    }),
  },
  {
    // Peaje: a word that had a letter showing when found (the gift letter,
    // a hint, a card's) gives half its points (Tijeras: three quarters) ·
    // mejorado: those words give +1 s
    id: "toll",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      // (a quarter less, Tijeras an eighth; half before)
      tollFactor: e.tollFactor * (k >= 1 ? 0.75 : 0.875),
      tollSeconds: e.tollSeconds + (up ? 1 : 0),
    }),
  },
  {
    // Venda: no gift letter and no hints for time (Tijeras: only the gift
    // letter goes) · mejorada: every word +1 s
    id: "blindfold",
    kind: "pact",
    rarity: "epic",
    multiplier: 2,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      giftFactor: 0,
      noIdleHints: e.noIdleHints || k >= 1,
      secondsPerWord: e.secondsPerWord + (up ? 1 : 0),
    }),
  },
  {
    id: "glass",
    kind: "pact",
    rarity: "rare",
    // (each mistake costs seconds: typing fast hurts, so it pays a lot)
    multiplier: 2,
    scalable: true,
    // 1 s a mistake (Tijeras 0,5 s) · mejorado: 5 words in a row
    // without a mistake give 3 s back
    apply: (e, up, k) => ({
      ...e,
      wrongWordPenalty: e.wrongWordPenalty + Math.round(100 * k) / 100,
      cleanStreakSeconds: e.cleanStreakSeconds + (up ? 3 : 0),
    }),
  },
  {
    id: "longTongue",
    kind: "pact",
    rarity: "epic",
    // (the goal only counts the words that score, see useBabelFloor)
    // (early floors are mostly 4-letter words)
    multiplier: 2,
    scalable: true,
    // Mejorado: words of 7+ letters ×2 · Tijeras: 4-letter words score half
    apply: (e, up, k) => ({
      ...e,
      ...(k < 1
        ? { shortWordMultiplier: e.shortWordMultiplier * 0.5 }
        : { minWordLength: 5 }),
      longerWordMultiplier: e.longerWordMultiplier * (up ? 2 : 1),
    }),
  },
  {
    // Apuesta: before each floor, no bet or 70 % / 85 % / 100 % of its
    // words: the whole floor ×1,25 / ×1,5 / ×2, ÷1,25 / ÷1,35 / ÷1,5 if not (a pact until
    // December 2026)
    id: "bet",
    kind: "strategy",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k, pick) => {
      const tier = pick ? BET_TIERS[pick] : undefined;
      return tier
        ? { ...e, perfectBet: true, betShare: tier.share, betWin: betWin(tier, up, k), betLoss: tier.loss }
        : e;
    },
  },
  {
    id: "forger",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: the first 2 wrong words of each floor don't count ·
    // Tijeras: only on odd floors
    apply: (e, up, k) => ({
      ...e,
      ...forced(e, "fake", k),
      forgiveErrors: e.forgiveErrors + (up ? 2 : 0),
    }),
  },
  {
    id: "hurry",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    // Every 8 s without a word, −3 s (Tijeras −1,5 s) · mejorado: a floor
    // passed with 10 s or more left gives +3 coins
    apply: (e, up, k) => ({
      ...e,
      hurryIdleMs: 8000,
      hurrySeconds: e.hurrySeconds + Math.round(3 * k * 10) / 10,
      fastFinishCoins: e.fastFinishCoins + (up ? 3 : 0),
    }),
  },
  {
    id: "purist",
    kind: "pact",
    rarity: "epic",
    multiplier: 2,
    scalable: true,
    // Mejorado (only the event can): +1 extra life, given when improved ·
    // Tijeras: only the second shop is gone
    apply: (e, _up, k) => (k < 1 ? { ...e, noLateShop: true } : { ...e, noShop: true }),
  },
  {
    id: "brokenClock",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: every floor passed +2 coins · Tijeras: the last 10 s show
    apply: (e, up, k) => ({
      ...e,
      hideClock: true,
      clockShowLast: k < 1 ? 10 : e.clockShowLast,
      floorPassCoins: e.floorPassCoins + (up ? 2 : 0),
    }),
  },
  {
    id: "thiefPact",
    kind: "pact",
    rarity: "rare",
    // (the covered word goes dark, letters and all: you must find it again)
    multiplier: 1.75,
    scalable: true,
    // A word every 10 s · Tijeras: half the punishment, every 20 s · mejorado: a stolen
    // word written again gives 3 s and a coin
    apply: (e, up, k) => ({
      ...e,
      thiefEveryMs: Math.round(10000 / k),
      recoverSeconds: e.recoverSeconds + (up ? 3 : 0),
      recoverCoins: e.recoverCoins + (up ? 1 : 0),
    }),
  },
  {
    id: "whirlPact",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Mejorado: every time the letters shuffle by themselves, +1 s
    apply: (e, up, k) => ({
      ...e,
      shuffleEveryMs: Math.round(5000 / k),
      shuffleSeconds: e.shuffleSeconds + (up ? 1 : 0),
    }),
  },
  {
    id: "mortgage",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    coinsOnPick: 25,
    scalable: true,
    // Hipoteca (with Usura inside since December 2026): +25 coins now, and
    // no buying that leaves you with 10 coins or less (Tijeras 5) ·
    // mejorada: every floor passed +2 coins (old runs' payments: gone)
    apply: (e, up, k) => ({
      ...e,
      minCoinsKept: Math.max(e.minCoinsKept, k < 1 ? 6 : 11),
      floorPassCoins: e.floorPassCoins + (up ? 2 : 0),
    }),
  },
  {
    id: "noLives",
    kind: "pact",
    rarity: "epic",
    multiplier: 2,
    scalable: true,
    // Mejorado: every extra life you have or buy becomes 100 points (the
    // shop sells them again) · Tijeras: the first extra life still works ·
    // also the goal +3 % (Tijeras +2 %): without it, not needing lives made
    // it free
    apply: (e, up, k) => ({
      ...e,
      noLives: true,
      objectiveDelta: e.objectiveDelta + Math.round(3 * k + 0.01),
      livesToPoints: up ? 100 : e.livesToPoints,
      firstLifeWorks: e.firstLifeWorks || k < 1,
    }),
  },
  {
    id: "pricey",
    kind: "pact",
    rarity: "common",
    multiplier: 1.5,
    scalable: true,
    // Mejorado: the first reroll of each shop is free
    apply: (e, up, k) => ({
      ...e,
      // (prices ×1,5; Tijeras ×1,25)
      shopPriceFactor: e.shopPriceFactor * (1 + 0.5 * k),
      freeReroll: e.freeReroll || up,
    }),
  },
  {
    id: "fatigue",
    kind: "pact",
    rarity: "common",
    // (it adds up: from floor 2, the 9th has 21 s less)
    multiplier: 1.5,
    // (it adds up: only offered up to the first shop, floor 3)
    untilFloor: 3,
    scalable: true,
    // Mejorado: not on elite floors nor the boss
    apply: (e, up, k) => ({
      ...e,
      fatigueSeconds: e.fatigueSeconds + 3 * k,
      fatigueSparesBig: e.fatigueSparesBig || up,
    }),
  },
  {
    id: "noTip",
    kind: "pact",
    rarity: "common",
    multiplier: 1.35,
    scalable: true,
    // The seconds left give no points nor coins (the boss's still do) ·
    // mejorado: a quarter of them go to the next floor · Tijeras: half
    apply: (e, up, k) => ({
      ...e,
      ...(k < 1 ? { timeRewardShare: e.timeRewardShare * 0.5 } : { noTimeReward: true }),
      carryOverShare: e.carryOverShare + (up ? 0.25 : 0),
    }),
  },
  {
    id: "vertigo",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    // One challenge more on every floor, the boss's too, and they show
    // later · mejorado: +3 s for each challenge a floor has · Tijeras: only
    // on odd floors (not the boss: floor 10)
    apply: (e, up, k) => ({
      ...e,
      ...(k < 1
        ? { extraChallengeOdd: e.extraChallengeOdd + 1 }
        : { shield: e.shield - 1, bossExtraChallenges: e.bossExtraChallenges + 1 }),
      revealBonusPct: e.revealBonusPct - VERTIGO_LATE_PCT,
      secondsPerChallenge: e.secondsPerChallenge + (up ? 3 : 0),
    }),
  },
  {
    id: "mask",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    scalable: true,
    // Máscara: always a hidden letter · mejorado: it shows earlier ·
    // Tijeras: only on odd floors
    apply: (e, up, k) => ({
      ...e,
      ...forced(e, "hidden", k),
      revealBonusPct: up ? Math.min(60, e.revealBonusPct + 25) : e.revealBonusPct,
    }),
  },
  {
    id: "storm",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.25,
    scalable: true,
    // Tormenta: always lightning · mejorado: each strike +2 s · Tijeras:
    // only on odd floors, and it strikes twice
    apply: (e, up, k) => ({
      ...e,
      ...forced(e, "lightning", k),
      lightningStrikes: k < 1 ? Math.min(e.lightningStrikes, 2) : e.lightningStrikes,
      lightningSeconds: e.lightningSeconds + (up ? 2 : 0),
    }),
  },
  {
    id: "pride",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.35,
    scalable: true,
    // Orgullo: no SUBIR (every word or the clock ends the floor) ·
    // mejorado: each word after the goal +1 coin · Tijeras: SUBIR with
    // 20 s left or fewer
    apply: (e, up, k) => ({
      ...e,
      noEarlyClimb: true,
      climbUnderSeconds: k < 1 ? Math.max(e.climbUnderSeconds, 20) : e.climbUnderSeconds,
      afterGoalCoins: e.afterGoalCoins + (up ? 1 : 0),
    }),
  },
  {
    id: "cold",
    kind: "pact",
    rarity: "common",
    multiplier: 1.5,
    scalable: true,
    // Mano fría: the words of a floor's first 10 s score nothing (Tijeras
    // 5 s) · mejorada: they still give their seconds
    apply: (e, up, k) => ({
      ...e,
      coldMs: Math.max(e.coldMs, Math.round(10000 * k)),
      coldKeepsSeconds: e.coldKeepsSeconds || up,
    }),
  },
  // ── LEXIO's pacts ──
  {
    // Fiebre LEXIO: before MODO LEXIO words score half (Tijeras ×0,75) ·
    // mejorada: MODO and SÚPER LEXIO multiply 0,25 more
    id: "fever",
    kind: "pact",
    rarity: "rare",
    multiplier: 2,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      lexioOffFactor: Math.min(e.lexioOffFactor, 1 - 0.5 * k),
      lexioMultBonus: e.lexioMultBonus + (up ? 0.25 : 0),
    }),
  },
  {
    // Barra pesada: the LEXIO bar asks for 20 % more and a combo lasts 4 s
    // (Tijeras 10 % and 5 s) · mejorada: 15 % and 5 s (Tijeras 5 %, a usual
    // combo). No perk: it only punishes less (chosen by the user)
    id: "heavyBar",
    kind: "pact",
    rarity: "common",
    multiplier: 1.5,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      lexioBarFactor: e.lexioBarFactor * (1 + 0.2 * k - (up ? 0.05 : 0)),
      comboMs: e.comboMs - 2000 * k + (up ? 1000 : 0),
    }),
  },
  // ── Families' pacts (December 2026) ──
  {
    // Usura: no buying that leaves you with under 15 coins (Tijeras 8) ·
    // mejorada: every floor passed +2 coins
    id: "usury",
    kind: "pact",
    rarity: "common",
    multiplier: 1.35,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      minCoinsKept: Math.max(e.minCoinsKept, k < 1 ? 8 : 15),
      floorPassCoins: e.floorPassCoins + (up ? 2 : 0),
    }),
  },
  {
    // Temerario: −4 s for each challenge of the floor when it starts
    // (Tijeras −2 s) · mejorado: −3 s
    id: "daredevil",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      // (mejorado: −3 s instead of −4)
      secondsPerChallenge: e.secondsPerChallenge - Math.round((up ? 3 : 4) * k),
    }),
  },
  {
    // Sangría: each shop takes an extra life, or 15 coins without one
    // (Tijeras: only the last shop) · mejorada: each life taken so gives 50
    // points
    id: "bloodletting",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      ...(k < 1 ? { lateShopTakesLife: true } : { shopTakesLife: true }),
      bloodPoints: e.bloodPoints + (up ? 50 : 0),
    }),
  },
  {
    // Austero: only the first 10 words of each floor add points (the next
    // ones still count for the goal; Tijeras: the first 15) · mejorado: the
    // next ones give 1 s each
    id: "austere",
    kind: "pact",
    rarity: "rare",
    multiplier: 2,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      austereWords: k < 1 ? 15 : 10,
      austereSeconds: e.austereSeconds + (up ? 1 : 0),
    }),
  },
  {
    id: "loan",
    kind: "pact",
    // (epic, ×2 and +20 s until 28 December 2026: 12 to 16 words are found
    // on a floor, so it always gave time. With 10 s, the tenth word has paid
    // it back and the next ones cost: ×1,75, asked for by the user)
    rarity: "rare",
    multiplier: 1.75,
    scalable: true,
    // Tiempo prestado: +10 s each floor, each word found −1 s (Tijeras
    // −0,5 s) · mejorado: words of 6+ letters take nothing
    apply: (e, up, k) => ({
      ...e,
      timeBonus: e.timeBonus + 10,
      loanPerWord: e.loanPerWord + k,
      loanSparesFrom: up ? 6 : e.loanSparesFrom,
    }),
  },
];

export const CARD_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  CARDS.map((c) => [c.id, c]),
);

export interface OwnedCard {
  id: string;
  upgraded: boolean;
  /** ×2: picked with Eco · ×0.5: a pact picked with Tijeras */
  power?: number;
  /** Floor it was picked after (Cansancio counts from there) */
  since?: number;
  /** Every floor it was picked after, if more than once (since January 2027;
   *  see takenFloors) */
  taken?: number[];
  /** One-use cards (Segunda vida, Eco, Tijeras): how many you got… */
  count?: number;
  /** …and how many are used up (all used: shown crossed out) */
  spent?: number;
  /** A strategy card: what was chosen for the next floor */
  pick?: string;
}

/** Cards that act once and stay in your hand as a reminder */
export const isInstant = (id: string) => !!CARD_BY_ID[id]?.instant;

/** One-use cards still to use (Segunda vida: lives left from it) */
export const unspent = (o: OwnedCard) => (o.count ?? 1) - (o.spent ?? 0);

/** The pact's multiplier, with its improvement */
export const cardMultiplier = (o: OwnedCard): number => {
  const m = CARD_BY_ID[o.id]?.multiplier ?? 1;
  return o.upgraded && CARD_BY_ID[o.id]?.kind === "pact"
    ? Math.round((m + PACT_UPGRADE) * 100) / 100
    : m;
};

/** Can it be improved (Herrero, the normal path)? Every pact, advantage and
 *  strategy card in play (some retired ones can't; never a relic) */
export const canUpgrade = (o: OwnedCard): boolean => {
  const c = CARD_BY_ID[o.id];
  return !!c && !o.upgraded && (c.kind === "pact" || (c.kind !== "relic" && !!c.upgradable));
};

/** The effects on a given floor: the Tijeras' "odd floors only" ones
 *  become whole on odd floors, vanish on even ones */
export const floorEffects = (e: BabelEffects, floor: number): BabelEffects => {
  if (floor % 2 === 0) return e;
  if (!e.forceMechanicsOdd.length && !e.extraChallengeOdd && !e.noShuffleOdd) return e;
  return {
    ...e,
    forceMechanics: e.forceMechanicsOdd.reduce(add, e.forceMechanics),
    shield: e.shield - e.extraChallengeOdd,
    noShuffle: e.noShuffle || e.noShuffleOdd,
  };
};

/** Jugada maestra: the length group a word is in */
export const lengthGroup = (n: number): BabelEffects["lengthPick"] =>
  n <= 4 ? "short" : n <= 6 ? "mid" : "long";

/** Ids that clash with these cards (never offered together) */
export const conflictsWith = (ids: string[]): Set<string> => {
  const out = new Set<string>();
  for (const [a, b] of CONFLICTS) {
    if (ids.includes(a)) out.add(b);
    if (ids.includes(b)) out.add(a);
  }
  return out;
};

/** Every owned card folded into one set of effects */
export const computeEffects = (owned: OwnedCard[]): BabelEffects => {
  const e = foldCards(owned);
  // Finishers: +× for each card of their family (themselves too)
  const finishers = owned.filter((o) => FINISHERS[o.id]);
  const emblem = owned.find((o) => o.id === "emblem");
  if (finishers.length === 0 && !emblem) return e;
  const counts = familyCounts(owned);
  const extra =
    finishers.reduce((s, o) => s + finisherStep(o.id, o.upgraded) * counts[FINISHERS[o.id]], 0) +
    (emblem ? emblemStep(emblem.upgraded, emblem.power) * biggestFamily(owned) : 0);
  return { ...e, scoreMultiplier: Math.round((e.scoreMultiplier + extra) * 100) / 100 };
};

/** A finisher's multiplier now (what its card says) */
export const finisherBonus = (owned: OwnedCard[], id: string): number => {
  const o = owned.find((c) => c.id === id);
  if (o && id === "emblem") return Math.round(emblemStep(o.upgraded, o.power) * biggestFamily(owned) * 100) / 100;
  if (!o || !FINISHERS[id]) return 0;
  return Math.round(finisherStep(id, o.upgraded) * familyCounts(owned)[FINISHERS[id]] * 100) / 100;
};

const foldCards = (owned: OwnedCard[]): BabelEffects =>
  owned.reduce((e, o) => {
    const card = CARD_BY_ID[o.id];
    if (!card) return e;
    // (k: Eco / Tijeras' power, or how many of a relic)
    const next = card.apply(e, o.upgraded, o.power ?? o.count ?? 1, o.pick);
    if (o.id === "fatigue" && !e.fatigueSince) next.fatigueSince = o.since ?? 0;
    // Pacts add up (×1,3 and ×1,4 → ×1,7), they don't multiply each other
    return card.kind === "pact"
      ? {
          ...next,
          scoreMultiplier: Math.round((next.scoreMultiplier + cardMultiplier(o) - 1) * 100) / 100,
        }
      : next;
  }, BASE_EFFECTS);

const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 60,
  rare: 30,
  epic: 10,
};

/** Families pull their cards from this floor's choice on (the first
 *  floors show a bit of everything) */
export const FAMILY_PULL_FROM = 3;
/** A card's weight × (1 + this × the cards you have of its family)… */
export const FAMILY_PULL = 0.75;
/** …up to × this */
export const FAMILY_PULL_MAX = 3;

/** How much more often a card comes for the families you have */
export const familyPull = (id: string, counts: Record<Family, number>): number => {
  const n = Math.max(0, ...cardFamilies(id).map((f) => counts[f]));
  return Math.min(FAMILY_PULL_MAX, 1 + FAMILY_PULL * n);
};

/** Weighted pick of a card of this kind the player doesn't have yet */
export const drawCard = (
  kind: CardKind,
  owned: OwnedCard[],
  exclude: string[] = [],
  rand: () => number = Math.random,
  /** Eco / Tijeras only where another card comes after · rareOnly: no
   *  commons (the event's card) · family: only cards of it */
  opts: { allowInstantNext?: boolean; rareOnly?: boolean; floor?: number; family?: Family } = {},
): CardDefinition | null => {
  const counts = familyCounts(owned);
  // (one-use cards can come again; what they did is done)
  const ownedIds = new Set(owned.filter((o) => !isInstant(o.id)).map((o) => o.id));
  // Nothing that would cancel a card you have (or one already offered)
  const clash = conflictsWith([...ownedIds, ...exclude]);
  const pool = CARDS.filter(
    (c) =>
      c.kind === kind &&
      !c.eventOnly &&
      (!opts.rareOnly || c.rarity !== "common") &&
      (opts.floor === undefined || c.untilFloor === undefined || opts.floor <= c.untilFloor) &&
      (opts.floor === undefined || c.minFloor === undefined || opts.floor >= c.minFloor) &&
      !ownedIds.has(c.id) &&
      !exclude.includes(c.id) &&
      !clash.has(c.id) &&
      // (a finisher only with 2 cards of its family)
      (!FINISHERS[c.id] || counts[FINISHERS[c.id]] >= FINISHER_NEEDS) &&
      (c.id !== "emblem" || emblemFamilies(owned).length > 0) &&
      (!opts.family || cardFamilies(c.id).includes(opts.family)) &&
      (opts.allowInstantNext || (c.instant !== "echo" && c.instant !== "scissors")),
  );
  if (pool.length === 0) return null;
  // (from floor 3, your families pull their cards)
  const pull = opts.floor !== undefined && opts.floor >= FAMILY_PULL_FROM;
  const early = opts.floor !== undefined && opts.floor <= LINCE_EARLY_FLOOR;
  const weight = (c: CardDefinition) =>
    RARITY_WEIGHT[c.rarity] *
    (pull ? familyPull(c.id, counts) : 1) *
    (early && cardFamilies(c.id).includes("lince") ? LINCE_EARLY_PULL : 1);
  const total = pool.reduce((s, c) => s + weight(c), 0);
  let r = rand() * total;
  for (const c of pool) {
    r -= weight(c);
    if (r <= 0) return c;
  }
  return pool[pool.length - 1];
};

/** Cards offered after a floor (four until December 2026: too much to read
 *  on a phone) */
export const CHOICE_SIZE = 3;
/** None of them (its vote / choice id) */
export const SKIP_CARD = "skip";
/** How often the card left to chance is a strategy one (0.2 with four
 *  cards, two of them left to chance: this keeps them coming as often) */
export const STRATEGY_CHANCE = 0.36;

/** The cards offered after a floor: an advantage, a pact, one of your
 *  family (once you have 2 cards of one) and the rest at random (usually
 *  an advantage). When one kind runs out, the other fills in. */
export const drawChoice = (
  owned: OwnedCard[],
  rand: () => number = Math.random,
  opts: {
    /** Eco / Tijeras can come (another choice comes after this one) */
    allowInstantNext?: boolean;
    /** An elite floor's card: only rare and epic ones */
    rareOnly?: boolean;
    /** The floor just passed (some cards only come early) */
    floor?: number;
    /** Not these (Amuleto: the cards it changed) */
    exclude?: string[];
  } = {},
): string[] => {
  const draw = {
    allowInstantNext: opts.allowInstantNext,
    rareOnly: opts.rareOnly,
    floor: opts.floor,
  };
  const picks: CardDefinition[] = [];
  const ids = () => [...picks.map((c) => c.id), ...(opts.exclude ?? [])];
  const add = (kind: CardKind) => {
    const other: CardKind = kind === "advantage" ? "pact" : "advantage";
    const card =
      drawCard(kind, owned, ids(), rand, draw) ?? drawCard(other, owned, ids(), rand, draw);
    if (card) picks.push(card);
  };
  add("advantage");
  add("pact");
  // Your family: one of its cards surely (a tie: one of them)
  const top = topFamilies(owned);
  if (top.length && !picks.some((c) => top.some((f) => cardFamilies(c.id).includes(f)))) {
    const family = top[Math.floor(rand() * top.length)];
    const kinds: CardKind[] = rand() < 0.65 ? ["advantage", "pact"] : ["pact", "advantage"];
    const card =
      drawCard(kinds[0], owned, ids(), rand, { ...draw, family }) ??
      drawCard(kinds[1], owned, ids(), rand, { ...draw, family }) ??
      // (ESTRATEGA: its strategy cards when its advantages and pact are taken)
      drawCard("strategy", owned, ids(), rand, { ...draw, family });
    if (card) picks.push(card);
  }
  while (picks.length < CHOICE_SIZE) {
    const before = picks.length;
    // (sometimes a strategy card: a different board)
    add(rand() < STRATEGY_CHANCE ? "strategy" : rand() < 0.56 ? "advantage" : "pact");
    if (picks.length === before) break;
  }
  return picks.map((c) => c.id);
};

/** Cards out of the game since December 2026 (too many alike: joined into
 *  others or gone). Old runs that have them keep them working; they are
 *  never offered, sold nor given again, and their drawings stay for later
 *  (not in the profile's icons) */
export const RETIRED_CARDS = [
  // the family finishers: Emblema now
  "hoard", "comet", "arena", "lionheart", "goldMeasure", "chainGold", "lexicon", "masterwork", "lexioCrown",
  // always-one-challenge pacts (Vértigo does it) · Estático (Remolino)
  "blind", "mask", "forger", "storm",
  // Escudo · Estreno · Rayo · Interés · Tesorero · Prórroga · Equilibrista ·
  // Diana · Rima · Chispa · Jugada maestra · Cáliz · Bendición · Contrarreloj
  "lantern", "hawkEye", "kickoff", "shortcut", "vault", "ingot", "transfusion", "exact",
  "hint", "hunter", "anagram", "warmUp", "relicGold", "relicForge", "fatigue",
  // the MESURA family (Remate → VELOZ, Mano fría → RETADOR)
  "tightrope", "ceiling", "austere",
  // second round (Eco · Tesorero · Hipoteca · Reloj de arena · Marea · A toda
  // prisa · Vértigo · Segunda vida · Erudito · Larguísimas · Chispa; Reloj
  // de bronce → Tesoro enterrado; Sacrificio, gone)
  "scissors", "piggyBank", "usury", "magnet", "lowAim", "climber", "mirror", "phoenix",
  "goldenVowels", "harvest", "longLexio", "chainWindow", "relicClock", "sacrifice",
  // six families (Herencia: A toda prisa · Marea: Rayo · Combo: Crescendo ·
  // Medida justa: Cartógrafo · Tienda cara, Bolsillo, Corazón roto ·
  // Coleccionista: Domador mejorado · Bruma: the boss's fog)
  "inheritance", "tide", "combo", "rightSize", "pricey", "pocket", "noLives", "collector", "silence",
  // (Sangría: lives in AVARO now · Rayo: A toda prisa · LEXIO dorado: Crono LEXIO)
  "bloodletting", "bolt", "lexioGold",
  // (Temerario: Contrarreloj by challenges, nearly free on the first floors)
  "daredevil",
  // (Bien envuelto: Venda already is the pact about hints)
  "toll",
  // (Crono LEXIO: little for a card)
  "lexioClock",
];
for (const c of CARDS) if (RETIRED_CARDS.includes(c.id)) c.eventOnly = true;

/** Erudito: the letters worth ×3 */
export const HARD_LETTERS = "jñqxzkwyv";

/** Erudito on a board without hard letters: its letter worth the most
 *  points (a tie: the first in alphabetical order, so every screen of a
 *  room gets the same one; "" if the board has hard letters) */
export const scholarLetterFor = (
  board: string,
  pointsPerLetter: Record<string, number>,
): string => {
  const letters = [...new Set(board.toLowerCase().split(""))];
  if (letters.length === 0 || letters.some((l) => HARD_LETTERS.includes(l))) return "";
  return letters.sort(
    (a, b) => (pointsPerLetter[b] ?? 0) - (pointsPerLetter[a] ?? 0) || (a < b ? -1 : a > b ? 1 : 0),
  )[0];
};

/** The effects on this board: Erudito's letter when it has no hard ones */
export const withBoard = (
  e: BabelEffects,
  board: string,
  pointsPerLetter: Record<string, number>,
): BabelEffects => {
  if (e.hardLetterMultiplier <= 1) return e;
  const scholarLetter = scholarLetterFor(board, pointsPerLetter);
  return scholarLetter === e.scholarLetter ? e : { ...e, scholarLetter };
};

/** Points of a found word with the cards' multipliers */
export const babelWordPoints = (
  word: string,
  pointsPerLetter: Record<string, number>,
  e: BabelEffects,
): number => {
  if (word.length < e.minWordLength) return 0;
  const VOWELS = "aeiouáéíóú";
  const letters = word
    .split("")
    .reduce(
      (s, l) =>
        s +
        (pointsPerLetter[l] ?? 0) *
          (VOWELS.includes(l) ? e.vowelMultiplier : 1) *
          (HARD_LETTERS.includes(l) || l === e.scholarLetter ? e.hardLetterMultiplier : 1),
      0,
    );
  const byLength =
    (word.length === 4 ? e.shortWordMultiplier : word.length >= 6 ? e.longWordMultiplier : 1) *
    (word.length >= 7 ? e.longerWordMultiplier : 1) *
    (e.lengthPick && lengthGroup(word.length) === e.lengthPick ? e.lengthMultiplier : 1);
  // (×1,5 and ½ can leave halves: whole points)
  return Math.round(letters * byLength);
};
