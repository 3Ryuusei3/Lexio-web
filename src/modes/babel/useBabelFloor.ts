/**
 * One BABEL floor while it is played: points with the cards, the goal (or
 * the boss's life), time won or lost by words, the boss's rules, and when
 * the floor ends. GameScreen uses it only in BABEL.
 */
import { withReason, wordScore } from "../../domain/wordReasons";
import type { WordReason, WordScores } from "../../types/WordScore";
import { GOLD_HINTS, GOLD_HINTS_DIANA, boardPointsOf, goldHintBonus, goldHintWords, goldenBonus, goldenWordsOf, pickGoldHints } from "../golden";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tryClimb } from "./climbConfirm";
import { useTranslation } from "react-i18next";

import { LAST_WORD_MS, LIFE_END_MS, SCREEN_SIGN_MS, TIME_UP_MS, getLanguageConstants } from "../../constant";
import useGameStore from "../../store/useGameStore";
import { eventPower } from "./eventRewards";
import useMinion from "./useMinion";
import useBabelStore from "../../store/useBabelStore";
import Word from "../../types/Word";

import {
  BASE_EFFECTS,
  RELIC_TOTEM_SHARE,
  STREAK_COMBOS,
  dominoes,
  babelWordPoints,
  computeEffects,
  floorEffects,
  withBoard,
  sourceCard,
  tamerChallenges,
} from "./cards";
import {
  BOSS_BY_ID,
  GROW_WARN_MS,
  dimOne,
  relight,
  bossPhase,
  eliteRules,
  guardedLengths,
  guardedShare,
  hydraGrowth,
  BAT_OFF_MS,
  BAT_WARN_MS,
  pickEye,
  type BossGuard,
  type BossRules,
} from "./bosses";
import { BOSS_FLOOR, eliteGoalFactor, eliteTier, floorGoalCap, revealPct } from "./floors";
import { playPerfect, preloadSfx, sfx } from "../../utils/sfx";
import {
  completeFloor,
  failFloor,
  FREEZE_SECONDS,
  pauseClock,
  failFate,
  pushFx,
  recoverStolenWord,
  spendLife,
  EVENT_GOLDEN_COINS,
  EVENT_GOLDEN_POINTS,
  EVENT_GRACE_SHARE,
  setBabelFloorApi,
  setBabelWrongWordHandler,
  type FloorOutcome,
} from "./controller";
import { addGains } from "./cardGains";
import { wordCoins, type FloorPointsFrom } from "./economy";
import {
  boardCharge,
  emptyLexio,
  lexioFill,
  lexioMark,
  lexioMarks,
  lexioMultiplier,
  lexioOnWord,
  isCombo,
  QUICK_MS,
  quickFill,
  lexioStarts,
  pickHint,
  pickWordStarts,
  allowedHints,
  WORDS_PER_HINT,
  lexioSignMs,
  LEXIO_KEEPS_MS,
  LEXIO_STEPS,
  TIER_SUPER,
  type Hint,
  type LexioState,
  type LexioTuning,
} from "../arcade/lexio";
import type { LexioRun } from "../../hooks/useArcadeRound";
import type { BabelLexio } from "../../store/useBabelStore";
import { useLevelConfig } from "..";
import { groupGoalDelta, hintShare, shareOf, shareStep, useGroupSize } from "../groupGoal";
import type { BabelEffects, OwnedCard } from "./cards";
import {
  drawSpecialTiles,
  tileRewards,
  tilesForFloor,
  TILE_X2_ID,
} from "./tiles";
import { showToast } from "../../atoms/Toast";
import { lifelineDue, lifelineSound, lifelineWords, pickLifeline } from "../lifeline";
import { WORDLIST_COLUMNS } from "../../utils/wordColumns";
import { usePlayLanguage } from "../../i18n/playLanguage";

/** Cristal mejorado: words in a row for its seconds */
const CLEAN_STREAK = 5;
/** Ladrón (boss and pact): no words taken with less time than this left */
const THIEF_QUIET_MS = 10000;
/** Ladrón (pact): how long the word trembles before it is covered */
const THIEF_WARN_MS = 1000;
/** The special tiles are explained the first times they show (device) */
const TILES_SEEN_KEY = "lexio-babel-tiles-seen";
const TILES_EXPLAINED = 2;
/** Tesorero: at most this many points a word (hoarding pays, up to a point) */
/** Tesorero: no cap since December 2026 (it was +4) */
export const TREASURER_MAX = Infinity;
/** What MODO and SÚPER LEXIO multiply by on a floor: INFINITO's, plus what
 *  the cards add (Frenesí; Fiebre LEXIO and Barra pesada, mejoradas) */
export const babelLexioSteps = (
  e: Pick<BabelEffects, "lexioMultBonus" | "lexioFrenzy">,
): [number, number] => [
  LEXIO_STEPS[0] + e.lexioMultBonus + e.lexioFrenzy,
  LEXIO_STEPS[1] + e.lexioMultBonus + e.lexioFrenzy,
];

interface Params {
  active: boolean;
  /** Peaje: the words with a letter showing on the scoring screen (read
   *  when a word scores) */
  hintedWords: { readonly current: string[] };
  /** The scoring screen's letters on view (gift, cards, hints, LEXIO's),
   *  the letters no hint may show (hidden, fake) and the words in the fog:
   *  LEXIO's letters and the ones for words found don't land on them */
  hintView?: { readonly current: HintView };
  /** Only the host (or the solo player) ends floors and applies the rules;
   *  in a room the phones just show the same numbers */
  observer?: boolean;
  words: Word[];
  possibleWords: string[];
  /** Goal points from the floor's objective (boss: its life) */
  goalPoints: number;
  timeLeftMs: number;
  /** The floor's whole time now (with the seconds won or lost), ms */
  durationMs: number;
  /** Round clock reached zero */
  timeUp: boolean;
  inputWord: string;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  clearInput: () => void;
}

/** Seconds won or lost during the floor (in the run: rooms share them) */
/** The goal grows with what the cards add to the board's words: this share
 *  of it on a normal floor… */
export const GOAL_BOOST = 0.25;
/** …and this against the boss */
export const GOAL_BOOST_BOSS = 0.5;

/** `by`: whose they are, card by card (the end of the run says it) */
export const addSeconds = (n: number, by: Record<string, number>) => {
  const run = useBabelStore.getState();
  run.patch({
    floorBonus: run.floorBonus + n,
    floorSecondsBy: addGains(run.floorSecondsBy ?? {}, by),
  });
};

export interface BabelLook {
  goldVowels: boolean;
  tangled: boolean;
  /** Words shorter than this give no points */
  minScoringLength: number;
  /** Lengths whose words are worth more (4: Cortitas, 6: 6+ Larguísimas) */
  bonusShort: boolean;
  bonusLong: boolean;
}

export interface BabelFloorState {
  isBoss: boolean;
  points: number;
  goal: number;
  goalReached: boolean;
  /** Boss life left, % */
  bossLifePct: number;
  bossPhase: 0 | 1 | 2;
  bossRules: BossRules | null;
  /** An elite floor: the part of the boss's power it has (all the floor) */
  eliteRules: BossRules | null;
  /** The rules in play now: the boss's phase or the elite's (they stop
   *  once the goal is reached) */
  rules: BossRules | null;
  shuffleMs: number | null;
  /** Reloj roto: the clock without its seconds */
  hideClock: boolean;
  /** A letter after a while without a word (hooks/useIdleHints; the
   *  screen adds them) */
  hints?: { word: string; index: number }[];
  /** Pista: how many first letters of the longest word show */
  hintLetters: number;
  /** El Apagón: the tiles dark now (bosses.tileKeys; null: not its floor) */
  dimmed: string[] | null;
  /** El Ladrón: the board's places it has taken for now */
  stolenTiles: number[] | null;
  /** El Remolino's eye, El Camaleón: the words that don't count now */
  guard: BossGuard | null;
  /** La Hidra (its elites): about to grow */
  growWarn: boolean;
  /** El Murciélago: coming, hanging or flying away (until when, for its
   *  countdown) and the tiles it has upside down */
  bat: BatState | null;
  upsideTiles: number[] | null;
  /** …and these words of the list with them (from phase 2) */
  upsideWords?: string[];
  hideWordLengths: boolean;
  /** An elite's fog: only the list's last N columns (0: none); Silencio
   *  mejorado / with Tijeras: exactly these columns */
  fogColumns: number | number[];
  /** Boss silencer: ms until the next word can be sent */
  cooldownUntil: number;
  canClimb: boolean;
  climb: () => void;
  freezes: number;
  freeze: () => void;
  /** Lupa: uses left, and the words it has shown */
  magnifiers: number;
  reveal: () => void;
  revealedWords: string[];
  /** Pista: the word whose first letter shows */
  hintWord: string | null;
  /** The gift letter's words × this (2×1, Venda) */
  giftFactor: number;
  /** Wrapped letters waiting for a tap (Regalo inesperado; in a room, some
   *  of the hints received too), and opening one */
  wrapped?: { word: string; index: number; left: number; taps?: number }[];
  /** Regalo inesperado's letters already opened (this screen's only) */
  openedGifts?: { word: string; index: number }[];
  onUnwrap?: (word: string, index: number) => void;
  /** What the cards change on the board and the list, so it shows:
   *  Vocales de oro (golden vowels), Estático (every letter tangled),
   *  Lengua larga (short words don't score), Cortitas / Larguísimas */
  look: BabelLook;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /** The floor is ending with its sign (climbed, time up passed or not);
   *  the clock stops and nothing more counts */
  ending: "done" | "time" | "lose" | "life" | "over" | null;
  /** The boss's new phase (2 or 3), while its sign crosses the screen */
  bossSign: { phase: number; id: number } | null;
  /** Prórroga just saved the floor: its sign crosses the screen */
  calmSign: { seconds: number; id: number } | null;
  /** What the cards have going on right now, for the marks on the input:
   *  Mano fría's wait, Remate's last seconds, Combo and Racha */
  status: BabelStatus;
  /** End the run now (give up) */
  outcomeNow: () => FloorOutcome;
}

export interface BabelStatus {
  /** Prórroga still to come on this floor: the clock at 0 short of the
   *  goal isn't the end (no "¡se acabó!", the input stays on) */
  calmReady: boolean;
  /** Mano fría: its whole wait and what is left of it (0: none, or over) */
  coldMs: number;
  coldLeftMs: number;
  /** Remate: its seconds are on (words ×3) */
  finale: boolean;
  /** Combo: the most a word can add (0: no Combo)… */
  comboCap: number;
  /** …and what each word in a row adds */
  comboStep: number;
  /** Crescendo: what each word in a row adds (0: no Crescendo) */
  crescendoStep: number;
  /** …up to this (1: +100 %) */
  crescendoMax: number;
  /** Remate: what its words are worth (×3) */
  finaleMultiplier: number;
  /** Racha: combos it takes (0: no Racha) */
  streakCombos: number;
  /** How long a combo lasts, and whether it still counts in SÚPER LEXIO
   *  (Racha, Crescendo) */
  comboMs: number;
  comboKeeps: boolean;
  /** Erudito on a board without hard letters: the letter that counts as
   *  one (its mark shows it) */
  scholarLetter: string;
}

export interface BatState {
  stage: "coming" | "hang" | "off";
  until: number;
}

/** The card behind most of an amount (the one its chip shows) */
export interface HintView {
  shown: Hint[];
  secretLetters: string;
  blockedWords?: string[];
  /** The whole list is in the fog (no letter can be seen) */
  listHidden?: boolean;
}

const mainCard = (by: Record<string, number>): string | undefined =>
  Object.entries(by).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0];

export default function useBabelFloor({
  hintedWords,
  hintView,
  active,
  observer = false,
  words,
  possibleWords,
  goalPoints,
  timeLeftMs,
  durationMs,
  timeUp,
  inputWord,
  handleKeyDown,
  clearInput,
}: Params): BabelFloorState {
  const { i18n } = useTranslation();
  const playLanguage = usePlayLanguage();
  const { POINTS_PER_LETTER } = getLanguageConstants(playLanguage);
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const bossId = useBabelStore((s) => s.bossId);
  const specialTiles = useBabelStore((s) => s.specialTiles);
  const elite = useBabelStore((s) => s.elite);
  const freezes = useBabelStore((s) => s.freezes);
  // (Tijeras: some pacts only on odd floors · Erudito: a board without
  // hard letters has its most valuable letter as one)
  const boardWord = useGameStore((s) => s.randomWord);
  const effects = useMemo(
    () =>
      withBoard(
        floorEffects(computeEffects(cards), floor),
        boardWord,
        POINTS_PER_LETTER as Record<string, number>,
      ),
    [cards, floor, boardWord, POINTS_PER_LETTER],
  );
  const isBoss = active && floor >= BOSS_FLOOR;
  const boss = isBoss && bossId ? BOSS_BY_ID[bossId] : null;

  const errors = useBabelStore((s) => s.floorErrors);
  const heal = useBabelStore((s) => s.bossHeal);
  const [dimmed, setDimmed] = useState<string[] | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const recentRef = useRef<number[]>([]);
  /** Racha: times it has paid on this floor */
  const streakPaidRef = useRef(0);
  const endedRef = useRef(false);
  /** Words found when the goal was first reached */
  const wordsAtGoalRef = useRef<number | null>(null);

  const found = words.filter((w) => w.guessed);
  const foundRef = useRef(found);
  foundRef.current = found;
  // Combo / Remate: points the cards add as words come (in the run)
  const floorPoints = useBabelStore((s) => s.floorPoints);
  // (a word the boss is guarded from never counts, not even for the moment
  // until the run says so: it passed the goal, or a phase, for an instant)
  const bossGuard = useBabelStore((s) => s.bossGuard ?? null);
  const guardSettled = useBabelStore((s) => s.guardSettled);
  const points = useMemo(
    () =>
      floorPoints +
      found.reduce((s, w) => {
        const p = babelWordPoints(w.word, POINTS_PER_LETTER, effects);
        return bossGuard && !guardSettled?.includes(w.word)
          ? s + p - Math.round(p * guardedShare(w.word, bossGuard, Date.now()))
          : s + p;
      }, 0),
    [found, POINTS_PER_LETTER, effects, floorPoints, bossGuard, guardSettled],
  );
  // The goal grows with what the cards add to every word (Vocales de oro,
  // Cortitas…): a quarter of it on a normal floor, half against the boss.
  // Otherwise a few words would do (cards that take points away don't
  // lower it)
  // Words that can't score (Lengua larga: under 5 letters) leave the goal:
  // it is the same share of what can still be scored
  const { cardBoost, scoringShare } = useMemo(() => {
    const raw = possibleWords.reduce(
      (s, w) => s + babelWordPoints(w, POINTS_PER_LETTER, BASE_EFFECTS),
      0,
    );
    const scoringRaw = possibleWords.reduce(
      (s, w) =>
        s +
        (w.length >= effects.minWordLength
          ? babelWordPoints(w, POINTS_PER_LETTER, BASE_EFFECTS)
          : 0),
      0,
    );
    // (a ×2 special tile counts like a card: what it adds to the words)
    const withCards = possibleWords.reduce((s, w) => {
      const p = babelWordPoints(w, POINTS_PER_LETTER, effects);
      return s + (tileRewards(w, specialTiles).double ? 2 * p : p);
    }, 0);
    return {
      cardBoost: scoringRaw > 0 ? Math.max(1, withCards / scoringRaw) : 1,
      scoringShare: raw > 0 ? scoringRaw / raw : 1,
    };
  }, [possibleWords, POINTS_PER_LETTER, effects, specialTiles]);
  // A very rich board doesn't ask for much more than usual (floorGoalCap);
  // the boss and the event's extra floor keep theirs
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const bonusFloor = useBabelStore((s) => s.bonusFloor);
  const groupPlayers = useGroupSize();
  const { objectivePct } = useLevelConfig();
  // Elite floor: a part of a boss's power (bosses.ELITE_RULES), its
  // minion's: not the run's own boss (bosses.drawMinions)
  const minion = useMinion(floor);
  const eliteBase =
    active && elite && !bonusFloor && !isBoss && minion
      ? eliteRules(minion, eliteTier(floor))
      : null;
  const baseGoal =
    isBoss || bonusFloor
      ? goalPoints
      : Math.min(goalPoints, floorGoalCap(floor, gameDifficulty, groupGoalDelta(groupPlayers)));
  const scaledGoal = Math.ceil(
    baseGoal * scoringShare * (1 + (cardBoost - 1) * (isBoss ? GOAL_BOOST_BOSS : GOAL_BOOST)),
  );
  // Elite floor (crossroads): a higher goal (its Eco raises it with each
  // wrong or repeated word: `heal`, a part of a point at a time)
  const eliteGoal = scaledGoal * eliteGoalFactor(objectivePct, groupPlayers);
  const goal = isBoss
    ? scaledGoal + heal
    : elite && !bonusFloor
      ? Math.ceil(eliteGoal + heal - 1e-9)
      : scaledGoal;
  // Tótem (since December 2026): the next floor that reaches half its
  // goal counts as passed then (SUBIR shows), not only when time runs out
  const totem = useBabelStore((s) => s.totem);
  const totemNow = active && !isBoss && !bonusFloor && totem && goal > 0 && points >= goal * RELIC_TOTEM_SHARE;
  const goalReached = active && goal > 0 && (points >= goal || totemNow);
  const bossLifePct = isBoss
    ? Math.max(0, Math.round(((goal - points) / Math.max(1, goal)) * 100))
    : 0;
  const phase = bossPhase(bossLifePct);
  // Beaten: its tricks stop (you may keep finding words for points)
  const bossRules = boss && !goalReached ? boss.phases[phase] : null;
  // (an elite's too)
  const rules = bossRules ?? (eliteBase && !goalReached ? eliteBase : null);
  const allFound = words.length > 0 && found.length === words.length;
  const allFoundRef = useRef(allFound);
  allFoundRef.current = allFound;

  if (goalReached && wordsAtGoalRef.current === null) {
    wordsAtGoalRef.current = found.length;
  }

  const outcomeNow = useCallback(
    (): FloorOutcome => ({
      words,
      points,
      timeLeft: Math.floor(timeLeftMs / 1000),
      wordsFound: found.length,
      longWordsFound: found.filter((w) => w.word.length >= 6).length,
      wordsBeyondGoal:
        wordsAtGoalRef.current === null ? 0 : Math.max(0, found.length - wordsAtGoalRef.current),
      perfect: allFound,
      errors,
      goal,
      pointsFrom: pointsFrom(
        words.filter((w) => w.guessed).map((w) => w.word),
        cards,
        POINTS_PER_LETTER,
        useBabelStore.getState().floorPointsBy,
        boardWord,
      ),
    }),
    [words, points, timeLeftMs, found.length, allFound, errors, goal, cards, POINTS_PER_LETTER, boardWord],
  );

  const end = useCallback(
    (passed: boolean) => {
      if (endedRef.current) return;
      endedRef.current = true;
      const outcome = outcomeNow();
      // (Tótem: used if the floor passed short of its real goal)
      const r = useBabelStore.getState();
      if (passed && r.totem && outcome.goal && outcome.points < outcome.goal) {
        r.patch({ totem: false, notice: "relicTotemUsed" });
      }
      if (passed) completeFloor(outcome);
      else failFloor(outcome);
    },
    [outcomeNow],
  );

  // Palabra de oro (event): one word of this floor is golden (the host
  // picks it; every screen of a room sees the same)
  useEffect(() => {
    if (!active || observer || words.length === 0) return;
    const run = useBabelStore.getState();
    if (!run.goldenWords || run.goldenWord || run.bonusFloor) return;
    run.patch({ goldenWord: words[Math.floor(Math.random() * words.length)].word });
  }, [active, observer, words]);

  // The floor's golden words (one; Diana three, mejorada five; the host
  // draws them, every screen of a room sees the same)
  useEffect(() => {
    if (!active || observer || words.length === 0 || !effects.targetWords) return;
    const run = useBabelStore.getState();
    if (run.targetWords !== null || run.bonusFloor) return;
    const open = words.filter((w) => !w.guessed).map((w) => w.word);
    run.patch({ targetWords: goldenWordsOf(open, effects.targetWords, String(Math.random())) });
  }, [active, observer, words, effects.targetWords]);

  // Empujón (event): two words of the floor start with their first two
  // letters shown (the host draws them; every screen shows the same hints,
  // see GameScreen; until December 2026 they came found, and a room's
  // phones did not always mark them)
  useEffect(() => {
    if (!active || observer || words.length === 0) return;
    const run = useBabelStore.getState();
    if (!run.push || run.pushedWords !== null || run.bonusFloor) return;
    // (Diana's words and the longest ones last: they have their own reward)
    const longest = words.reduce((m, w) => Math.max(m, w.word.length), 0);
    const special = (w: string) => !!run.targetWords?.includes(w) || w.length === longest;
    const pool = words
      .filter((w) => !w.guessed)
      .map((w) => ({ w: w.word, k: Math.random() + (special(w.word) ? 1 : 0) }))
      .sort((a, b) => a.k - b.k);
    // (never every word: something is left to find)
    const n = Math.min(eventPower("push", run.eventTier), Math.max(0, pool.length - 1));
    run.patch({ pushedWords: pool.slice(0, n).map(({ w }) => w) });
  }, [active, observer, words]);

  // Special tiles: the host draws this floor's (a room's screens see the
  // same); none on the first floor nor against the boss
  useEffect(() => {
    if (!active || observer || words.length === 0) return;
    const run = useBabelStore.getState();
    if (run.specialTiles !== null) return;
    const { randomWord, hiddenLetterIndex } = useGameStore.getState();
    run.patch({
      specialTiles: drawSpecialTiles(
        randomWord,
        hiddenLetterIndex,
        possibleWords,
        tilesForFloor(run.floor, run.bonusFloor, computeEffects(run.cards).extraTiles),
        run.bonusFloor,
      ),
    });
  }, [active, observer, words, possibleWords]);

  // The first times special tiles show on this device: what they give
  useEffect(() => {
    if (!active || !specialTiles?.length) return;
    let seen = 0;
    try {
      seen = Number(localStorage.getItem(TILES_SEEN_KEY) ?? 0);
      if (seen >= TILES_EXPLAINED) return;
      localStorage.setItem(TILES_SEEN_KEY, String(seen + 1));
    } catch {
      /* no storage: explain every time */
    }
    showToast(i18n.t("babel.tilesIntro"), "info", 5000);
  }, [active, specialTiles, i18n]);

  // When the floor ends by itself. Every word found: the last one's
  // animation first (the clock is stopped meanwhile, see GameScreen)
  const endRef = useRef(end);
  endRef.current = end;
  const allFoundTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ending, setEnding] = useState<"done" | "time" | "lose" | "life" | "over" | null>(null);
  /** Prórroga: already used on this floor */
  const secondWindRef = useRef(false);
  /** Transfusión: already used on this floor */
  const transfusionRef = useRef(false);
  const livesNow = useBabelStore((s) => s.lives);
  useEffect(() => {
    if (!active || observer || endedRef.current) return;
    // The boss too: beaten, you can keep writing until you finish it
    if (allFound) {
      if (!allFoundTimer.current) {
        // The whole floor: the fanfare now (the boss has its own sound)
        if (!isBoss) playPerfect();
        allFoundTimer.current = setTimeout(() => endRef.current(true), LAST_WORD_MS);
      }
    } else if (
      timeUp &&
      !allFoundTimer.current &&
      !goalReached &&
      effects.secondWindSeconds > 0 &&
      !secondWindRef.current
    ) {
      // Prórroga: short of the goal, a few seconds more (once a floor)
      secondWindRef.current = true;
      addSeconds(effects.secondWindSeconds, { calm: effects.secondWindSeconds });
      pushFx([{ kind: "seconds", amount: effects.secondWindSeconds, card: "calm" }]);
      sfx("speedUp");
      // Its sign crosses the screen: the clock waits for it
      pauseClock(SCREEN_SIGN_MS / 1000, effects.secondWindSeconds * 1000);
    } else if (
      timeUp &&
      !allFoundTimer.current &&
      !goalReached &&
      !isBoss &&
      effects.transfusionSeconds > 0 &&
      !transfusionRef.current &&
      spendLife()
    ) {
      // Transfusión: an extra life spent for seconds (once a floor), with
      // Prórroga's sign
      transfusionRef.current = true;
      addSeconds(effects.transfusionSeconds, { transfusion: effects.transfusionSeconds });
      pushFx([{ kind: "seconds", amount: effects.transfusionSeconds, card: "transfusion" }]);
      sfx("speedUp");
      pauseClock(SCREEN_SIGN_MS / 1000, effects.transfusionSeconds * 1000);
    } else if (timeUp && !allFoundTimer.current) {
      // Time's up: "¡se acabó!" for a moment, then the floor ends.
      // Segundo aire (event): short of the goal but past 75 % of it, it
      // counts as passed (once)
      const run = useBabelStore.getState();
      const saved =
        !goalReached && !isBoss && run.grace > 0 && points >= goal * EVENT_GRACE_SHARE;
      if (saved) run.patch({ grace: run.grace - 1, notice: "eventGraceUsed" });
      // (Tótem: goalReached already counts it, see above)
      const passed = goalReached || saved;
      // Failed: what comes says it (an extra life, the end of the run)
      const fate = passed ? null : failFate();
      setEnding(passed ? "time" : fate === "life" ? "life" : fate === "end" ? "over" : "lose");
      allFoundTimer.current = setTimeout(
        () => endRef.current(passed),
        fate === "life" ? LIFE_END_MS : TIME_UP_MS,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, observer, goalReached, allFound, timeUp, end]);
  useEffect(
    () => () => {
      if (allFoundTimer.current) clearTimeout(allFoundTimer.current);
    },
    [],
  );

  // Orgullo: no SUBIR (with Tijeras: in the last 20 s). Not once the floor
  // ends by itself (every word found, or the time up): its last moments
  // are only the fanfare / "¡se acabó!"
  const canClimbNow =
    goalReached &&
    !allFound &&
    !timeUp &&
    !ending &&
    (!effects.noEarlyClimb ||
      (effects.climbUnderSeconds > 0 && timeLeftMs <= effects.climbUnderSeconds * 1000));
  const climb = useCallback(() => {
    if (!observer && canClimbNow && !allFoundTimer.current) {
      // (the boss beaten has its own sound)
      if (!isBoss) sfx("climb");
      // Its sign crosses the screen (clock stopped, see GameScreen), then
      // the floor ends
      setEnding("done");
      allFoundTimer.current = setTimeout(() => endRef.current(true), LAST_WORD_MS);
    }
  }, [observer, canClimbNow, isBoss]);

  // Sounds of the floor (the host's screen; the phones are silent):
  // the boss shows up, each word hurts it, it changes phase, it falls;
  // an elite floor starts
  useEffect(() => {
    if (!active || observer) return;
    preloadSfx("climb", "coin", "card", "buy", "eliteWin", ...(isBoss ? (["bossHit", "bossPhase", "bossDown"] as const) : []));
    if (isBoss) sfx("bossIntro");
    else if (elite) sfx("elite");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, observer]);
  const foundCountRef = useRef(found.length);
  useEffect(() => {
    const before = foundCountRef.current;
    foundCountRef.current = found.length;
    if (!active || observer || !isBoss || found.length <= before || goalReached) return;
    // (nothing of it counted: it is guarded from those words)
    const { bossGuard: guard, guardSettled: settled } = useBabelStore.getState();
    const hurts = found.some((w) => !settled?.includes(w.word) && guardedShare(w.word, guard, Date.now()) < 1);
    sfx(hurts ? "bossHit" : "miss");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.length]);
  // The boss's new phase: its sign crosses the screen (everyone sees it)
  // and, meanwhile, the clock stops (as Congelar; the one who plays the run)
  const phaseRef = useRef(phase);
  const [bossSign, setBossSign] = useState<{ phase: number; id: number } | null>(null);
  useEffect(() => {
    // (each phase once: El Eco and La Hidra can go back to the one before)
    const before = points > 0 ? phaseRef.current : phase;
    phaseRef.current = Math.max(before, phase) as 0 | 1 | 2;
    if (!active || !isBoss || phase <= before || goalReached || endedRef.current) return;
    if (!observer) {
      sfx("bossPhase");
      pauseClock(SCREEN_SIGN_MS / 1000, timeLeftRef.current);
    }
    setBossSign({ phase: phase + 1, id: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (!bossSign) return;
    const id = setTimeout(() => setBossSign(null), SCREEN_SIGN_MS);
    return () => clearTimeout(id);
  }, [bossSign]);
  useEffect(() => {
    if (active && !observer && isBoss && goalReached) sfx("bossDown");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalReached]);

  // El Apagón (the boss, its elites): the letters go dark one by one, and
  // each word found lights its own again
  const dimMs = (!effects.noBlackout && rules?.dimEveryMs) || 0;
  const dimKeep = rules?.dimKeep ?? 3;
  useEffect(() => {
    if (!dimMs) return;
    setDimmed((dark) => dark ?? []);
    const id = setInterval(
      () => setDimmed((dark) => dimOne(useGameStore.getState().randomWord, dark ?? [], dimKeep)),
      dimMs,
    );
    return () => clearInterval(id);
  }, [dimMs, dimKeep]);
  useEffect(() => {
    if (dimMs === 0) setDimmed(null);
  }, [dimMs]);
  const litRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const now = foundRef.current.map((w) => w.word);
    const fresh = now.filter((w) => !litRef.current.has(w));
    litRef.current = new Set(now);
    if (fresh.length) setDimmed((dark) => dark && fresh.reduce(relight, dark));
  }, [found.length]);

  // El Ladrón (the boss, its elites): takes tiles off the board for a
  // while; their letters still count, they just can't be seen
  const [stolenTiles, setStolenTiles] = useState<number[] | null>(null);
  useEffect(() => {
    if (!rules?.stealEveryMs) return;
    const lasts = rules.stealForMs ?? 3000;
    const count = rules.stealCount ?? 1;
    let back: ReturnType<typeof setTimeout> | null = null;
    const id = setInterval(() => {
      const n = useGameStore.getState().randomWord.length;
      const all = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
      setStolenTiles(all.slice(0, Math.min(count, Math.max(0, n - 2))));
      back = setTimeout(() => setStolenTiles(null), lasts);
    }, rules.stealEveryMs);
    return () => {
      clearInterval(id);
      if (back) clearTimeout(back);
      setStolenTiles(null);
    };
  }, [rules?.stealEveryMs, rules?.stealForMs, rules?.stealCount]);

  // El Murciélago (the boss, its elites): it is seen coming, then hangs and
  // the letters with it, then the list's too (`upsideWords`: one list per
  // turn, for its memo), and at the end it doesn't leave
  const hangMs = rules?.hangEveryMs ?? 0;
  const hangForMs = rules?.hangForMs ?? 3000;
  const hangRows = !!rules?.hangRows;
  const hangAlways = !!rules?.hangAlways;
  const [bat, setBat] = useState<BatState | null>(null);
  const [upsideTiles, setUpsideTiles] = useState<number[] | null>(null);
  const [upsideWords, setUpsideWords] = useState<string[]>();
  useEffect(() => {
    if (!hangMs && !hangAlways) return;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const after = (ms: number, fn: () => void) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const back = () => {
      setUpsideTiles(null);
      setUpsideWords(undefined);
    };
    const turn = () => {
      setBat({ stage: "hang", until: hangAlways ? 0 : Date.now() + hangForMs });
      setUpsideTiles([...useGameStore.getState().randomWord].map((_, i) => i));
      if (hangRows) setUpsideWords(wordsRef.current.map((w) => w.word));
      if (!observer) sfx("minion", { volume: 0.5, rate: 1.5 });
      if (hangAlways) return;
      after(hangForMs, () => {
        back();
        setBat({ stage: "off", until: 0 });
        after(BAT_OFF_MS, () => setBat(null));
      });
      after(hangMs - BAT_WARN_MS, come);
    };
    const come = () => {
      setBat({ stage: "coming", until: Date.now() + BAT_WARN_MS });
      after(BAT_WARN_MS, turn);
    };
    // (the last phase: it comes at once, and stays)
    after(hangAlways ? 0 : hangMs - BAT_WARN_MS, come);
    return () => {
      timers.forEach(clearTimeout);
      setBat(null);
      back();
    };
  }, [hangMs, hangForMs, hangRows, hangAlways, observer]);

  // The Ladrón pact, and the boss: covers a found word again every few seconds
  const thiefMs = active ? Math.min(...[effects.thiefEveryMs, rules?.stealWordMs].filter((ms): ms is number => !!ms), Infinity) : 0;
  // (nothing is taken in the last seconds: no time left to write it again)
  const thiefTimeRef = useRef(timeLeftMs);
  thiefTimeRef.current = timeLeftMs;
  // The covered words are in the run, so every screen of a room covers them
  // and anyone who writes one again gets it back
  useEffect(() => {
    if (!thiefMs || thiefMs === Infinity || observer) return;
    let take: ReturnType<typeof setTimeout> | null = null;
    const id = setInterval(() => {
      // (nothing is taken once every word is found: the floor is ending)
      if (foundRef.current.length === 0 || allFoundRef.current) return;
      if (thiefTimeRef.current < THIEF_QUIET_MS) return;
      const run = useBabelStore.getState();
      const list = foundRef.current.filter((w) => !run.stolenWords.includes(w.word));
      if (list.length === 0) return;
      const word = list[Math.floor(Math.random() * list.length)].word;
      // The word trembles a moment before it goes (every screen sees it)
      run.patch({ thiefWarn: word });
      if (take) clearTimeout(take);
      take = setTimeout(() => {
        const now = useBabelStore.getState();
        if (now.thiefWarn !== word) return;
        const still =
          !allFoundRef.current &&
          foundRef.current.some((w) => w.word === word) &&
          !now.stolenWords.includes(word);
        now.patch({
          thiefWarn: null,
          ...(still ? { stolenWords: [...now.stolenWords, word] } : {}),
        });
      }, THIEF_WARN_MS);
    }, thiefMs);
    return () => {
      clearInterval(id);
      if (take) clearTimeout(take);
      if (useBabelStore.getState().thiefWarn) useBabelStore.getState().patch({ thiefWarn: null });
    };
  }, [thiefMs, observer]);

  /**
   * Every word found (by anyone in a room; the host applies it): time from
   * the cards (Imán, Larguísimas, Racha, Arranque) and points (Combo,
   * Remate). Each word once per floor, even if the thief covers it again.
   */
  const seenWordsRef = useRef<Set<string>>(new Set());
  const comboRef = useRef(0);
  /** Crescendo: words in a row and when the last one came */
  const crescendoRef = useRef({ n: 0, at: 0 });
  /** Cristal mejorado: words in a row without a mistake */
  const cleanRef = useRef(0);
  /** Falsario mejorado: wrong words forgiven on this floor */
  const forgivenRef = useRef(0);
  /** Rima / Anagramista: the word found just before */
  const lastWordRef = useRef<string | null>(null);
  /** Cazador: the longest word already paid on this floor */
  const huntedRef = useRef(false);
  const longestLen = useMemo(
    () => possibleWords.reduce((m, w) => Math.max(m, w.length), 0),
    [possibleWords],
  );
  const timeLeftNowRef = useRef(timeLeftMs);
  timeLeftNowRef.current = timeLeftMs;
  const durationNowRef = useRef(durationMs);
  durationNowRef.current = durationMs;
  /** Techo: words found past the goal (a coin every few) */
  const ceilingRef = useRef(0);
  // ── LEXIO: the bar of INFINITO, always on (the cards tune it) ──
  /** The bar (null: the floor hasn't set it yet) */
  const lexioRef = useRef<LexioState | null>(null);
  /** Rebobinar: the words found before MODO LEXIO on this floor, each with
   *  the points it would have multiplied */
  const rewindRef = useRef(new Map<string, number>());
  /** LEXIO dorado: words found in MODO LEXIO on this floor */
  const lexioGoldRef = useRef(0);
  /** Words found before MODO LEXIO on this floor (every few, a letter) */
  const plainWordsRef = useRef(0);
  /** Of those letters, the ones still to give (the fog left no word to
   *  show them on: they come when it lifts, with the next word) */
  const plainPendingRef = useRef(0);
  /** Words found in MODO LEXIO on this floor (each one, a letter) */
  const modeWordsRef = useRef(0);
  /** When each player found their last word (a quick one fills the bar more) */
  const lastByRef = useRef(new Map<string, number>());
  const comboMs = QUICK_MS + effects.comboMs;
  const lexioTuning = useMemo<LexioTuning>(
    () => ({
      barFactor: effects.lexioBarFactor,
      start: effects.lexioStartCharge,
    }),
    [effects.lexioBarFactor, effects.lexioStartCharge],
  );
  const boardWords = possibleWords.length;
  // (rooms: everyone's words fill it, so it asks for more, as in INFINITO)
  const lexioPlayers = groupPlayers;
  // (many heads: fewer letters for free, ../groupGoal)
  const share = hintShare(lexioPlayers);
  const marks = useMemo(
    () => lexioMarks(boardCharge(possibleWords), lexioPlayers, lexioTuning),
    [possibleWords, lexioPlayers, lexioTuning],
  );
  /** What every screen shows of it (rooms: it goes with the run) */
  const publishLexio = useCallback(
    (state: LexioState, mode: LexioRun | null, more: Partial<BabelLexio> = {}) => {
      const prev = useBabelStore.getState().lexio;
      useBabelStore.getState().patch({
        lexio: {
          fill: lexioFill(state, marks),
          mark: lexioMark(marks),
          mode,
          words: prev?.words ?? {},
          tiers: prev?.tiers ?? {},
          hints: prev?.hints ?? [],
          ...more,
        },
      });
    },
    [marks],
  );
  const lexioSteps = babelLexioSteps(effects);
  const lexioRunOf = (state: LexioState, since: number): LexioRun => ({
    multiplier: lexioMultiplier(state.tier, lexioSteps),
    until: since + LEXIO_KEEPS_MS,
    tier: state.tier,
    super: state.tier >= TIER_SUPER,
    since,
    // (its sign: SÚPER LEXIO, the big one)
    sign: state.tier >= TIER_SUPER,
  });
  // The floor starts: an empty bar (Chispa: part of it charged)
  useEffect(() => {
    if (!active || observer || boardWords === 0 || lexioRef.current) return;
    const s = emptyLexio(marks, lexioTuning);
    lexioRef.current = s;
    publishLexio(s, null, { words: {}, tiers: {}, hints: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, observer, boardWords]);
  // SALVAVIDAS: the last seconds without the goal, some words started (once a
  // floor; not with Venda; with the whole list in the fog, when it lifts)
  const lifeline =
    active && !observer && boardWords > 0 && goal > 0 && !effects.noIdleHints && lifelineDue(timeLeftMs, goalReached);
  const lifelineSecond = lifeline ? Math.ceil(timeLeftMs / 1000) : 0;
  useEffect(() => {
    const st = useBabelStore.getState();
    const view = hintView?.current;
    if (!lifeline || st.lifeline?.length || view?.listHidden) return;
    const given = pickLifeline(
      possibleWords.filter((w) => !found.some((f) => f.word === w) && !view?.blockedWords?.includes(w)),
      [...(view?.shown ?? []), ...(st.lexio?.hints ?? [])],
      shareOf(lifelineWords(boardWords), share),
      new Set((view?.secretLetters ?? "").toLowerCase()),
    );
    if (!given.length) return;
    st.patch({ lifeline: given });
    lifelineSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifeline, lifelineSecond]);
  // (Adrenalina: when the challenges show)
  const revealAt = revealPct(floor, gameDifficulty, effects);
  useEffect(() => {
    if (!active) {
      seenWordsRef.current = new Set();
      comboRef.current = 0;
      crescendoRef.current = { n: 0, at: 0 };
      cleanRef.current = 0;
      forgivenRef.current = 0;
      lastWordRef.current = null;
      huntedRef.current = false;
      recentRef.current = [];
      streakPaidRef.current = 0;
      ceilingRef.current = 0;
      lexioRef.current = null;
      lexioGoldRef.current = 0;
      rewindRef.current.clear();
      plainWordsRef.current = 0;
      plainPendingRef.current = 0;
      modeWordsRef.current = 0;
      lastByRef.current.clear();
      return;
    }
    if (observer) return;
    const run = useBabelStore.getState();
    // Bolsillo / Cosecha: the purse grows as words come (a coin flies from
    // the word that gave it)
    const earned = found;
    const live = wordCoins(
      earned.length,
      earned.filter((w) => w.word.length >= 6).length,
      effects,
    );
    if (live !== run.liveCoins) {
      if (live > run.liveCoins) {
        const last = found[found.length - 1]?.word;
        pushFx([
          {
            kind: "coins",
            amount: live - run.liveCoins,
            word: last,
            card:
              effects.coinsPerLongWord && (last?.length ?? 0) >= 6
                ? run.cards.some((c) => c.id === "harvest")
                  ? "harvest"
                  : "longWords"
                : "pocket",
          },
        ]);
      }
      run.patch({ liveCoins: live });
    }
    const fresh = found.filter((w) => !seenWordsRef.current.has(w.word));
    if (fresh.length === 0) return;
    let seconds = 0;
    let goldenCoins = 0;
    // (the same, card by card)
    let secondsBy: Record<string, number> = {};
    let coinsBy: Record<string, number> = {};
    let withheld = 0;
    // (Fiebre LEXIO: what it takes, from the run's points only)
    let feverLost = 0;
    // (Domador, Adrenalina: the floor's challenges)
    const challenges = Object.values(useGameStore.getState().gameMechanics ?? {}).filter(
      (on) => on === true,
    ).length;
    const tamed = tamerChallenges(challenges, isBoss);
    const extraBy: Record<string, number> = {};
    const fx: Parameters<typeof pushFx>[0] = [];
    const now = Date.now();
    // (Mano fría: how long the floor has been on)
    const elapsedMs =
      (useGameStore.getState().gameTime + run.floorBonus) * 1000 - timeLeftNowRef.current;
    const coldNow = effects.coldMs > 0 && elapsedMs < effects.coldMs;
    const coldFound: string[] = [];
    // LEXIO: the words of this batch
    let lexio = lexioRef.current ?? emptyLexio();
    let lexioStarted = 0;
    let lexioClimbed = 0;
    let lexioPoints = 0;
    let lexioBy: Record<string, number> = {};
    let lexioModeWords = 0;
    // (words found before it: every few, a hint letter; Venda, none)
    let plainHints = 0;
    // (Racha: one each time it pays)
    let streakHints = 0;
    const lexioWordsNow: Record<string, number> = {};
    const wordScores: WordScores = {};
    const lexioTiersNow: Record<string, number> = {};
    // (a joined card names the effect of the card it took in, unless an
    // old run still has that one: sourceCard)
    // (golden words: Diana's sign on their chips when she brings them)
    const goldenSource = effects.targetReveal ? "target" : "golden";
    // (golden hints: each golden word found gives some; their words count ×2)
    let goldenFound = 0;
    const goldHinted = goldHintWords(run.goldHints ?? []);
    // (their prizes: a share of what the board is worth, as in INFINITO)
    const boardPts = boardPointsOf(possibleWords, POINTS_PER_LETTER);
    const prizeOf = (word: string) =>
      run.targetWords?.includes(word)
        ? goldenBonus(boardPts) * effects.goldenFactor
        : goldHinted.includes(word)
          ? goldHintBonus(boardPts)
          : 0;
    // (words that come together aren't quick by each other)
    const lastBy = new Map(lastByRef.current);
    for (const w of fresh) {
      let signMs = 0;
      // (El Remolino's eye, El Camaleón: a guarded word gives no points, or
      // half of them; its seconds and coins stay)
      const guarded = guardedShare(w.word, run.bossGuard, now);
      const cold = coldNow || guarded >= 1;
      if (cold) coldFound.push(w.word);
      // What this word gives, card by card (each chip shows the main one)
      let s = 0;
      const secBy: Record<string, number> = {};
      const coinBy: Record<string, number> = {};
      const ptsBy: Record<string, number> = {};
      const sec = (id: string, n: number) => {
        if (!n) return;
        s += n;
        secBy[id] = (secBy[id] ?? 0) + n;
      };
      const coin = (id: string, n: number) => {
        if (!n) return;
        goldenCoins += n;
        coinBy[id] = (coinBy[id] ?? 0) + n;
      };
      const nth = seenWordsRef.current.size;
      seenWordsRef.current.add(w.word);
      const before = lastWordRef.current;
      lastWordRef.current = w.word;
      if (useBabelStore.getState().lastWord !== w.word) {
        useBabelStore.getState().patch({ lastWord: w.word });
      }
      const wordPts = babelWordPoints(w.word, POINTS_PER_LETTER, effects);
      // COMBO: soon after the same player's last one
      const by = w.guessedByName ?? "";
      const combo = isCombo(lastBy.get(by), now, comboMs);
      // LEXIO: this word's multiplier, then the bar (the one that reaches a
      // mark counts as it was found: before it)
      const lexioStep = lexio.tier;
      const lexioMult = lexioMultiplier(lexioStep, lexioSteps);
      if (lexioStep === 0 && !effects.noIdleHints) {
        plainWordsRef.current += 1;
        plainHints += shareStep(plainWordsRef.current - 1, 1, share / WORDS_PER_HINT);
      }
      if (lexioStep > 0) {
        lexioWordsNow[w.word] = lexioMult;
        lexioTiersNow[w.word] = lexioStep;
        lexioModeWords++;
        // LEXIO dorado: a coin every few words found in MODO LEXIO
        if (effects.lexioCoinEvery) {
          lexioGoldRef.current += 1;
          if (lexioGoldRef.current % effects.lexioCoinEvery === 0) {
            coin(sourceCard(run.cards, "lexioCoins"), effects.lexioCoins);
          }
        }
      }
      {
        lastByRef.current.set(by, now);
        const r = lexioOnWord(lexio, w.word.length * quickFill(lastBy.get(by), now, comboMs), marks);
        lexio = r.state;
        if (r.tierUp) {
          lexioStarted = r.tierUp;
          // (the sign stops the clock: a combo's time too)
          lastByRef.current.forEach((at, who) =>
            lastByRef.current.set(who, at + lexioSignMs(lexio.tier >= TIER_SUPER)),
          );
          signMs = lexioSignMs(lexio.tier >= TIER_SUPER);
        }
        lexioClimbed += r.climbed;
        // Crono LEXIO: seconds for each one reached
        sec("lexioClock", effects.lexioClimbSeconds * r.climbed);
      }
      // Seconds this word gives (Imán, Larguísimas, Arranque, Racha)
      sec(sourceCard(run.cards, "wordSeconds"), effects.secondsPerWord);
      // Dominó (the Rima card): it starts with the letter the one before
      // ended with · Anagramista: the same letters
      const rhymes = effects.rhymeMultiplier > 1 && !!before && dominoes(before, w.word);
      // (Anagramista: any word found before on the floor, not only the last)
      const sorted = [...w.word].sort().join("");
      const anagram =
        effects.anagramMultiplier > 1 &&
        found.some(
          (o) =>
            o.word !== w.word &&
            seenWordsRef.current.has(o.word) &&
            o.word.length === w.word.length &&
            [...o.word].sort().join("") === sorted,
        );
      if (rhymes) sec("rhyme", effects.rhymeSeconds);
      if (anagram) sec(sourceCard(run.cards, "anagram"), effects.anagramSeconds);
      // Cazador: the floor's longest word (once; its points below)
      let hunted = false;
      if (effects.hunterSeconds && w.word.length === longestLen && !huntedRef.current) {
        huntedRef.current = true;
        hunted = true;
        sec(sourceCard(run.cards, "hunter"), effects.hunterSeconds);
        coin(sourceCard(run.cards, "hunter"), effects.hunterCoins);
      }
      // A golden word (Diana's: more)
      if (run.targetWords?.includes(w.word)) {
        sec(goldenSource, effects.targetSeconds);
        coin(goldenSource, effects.targetCoins);
        goldenFound++;
      }
      // Orgullo mejorado: a coin for each word after the goal
      if (
        effects.afterGoalCoins &&
        wordsAtGoalRef.current !== null &&
        nth >= wordsAtGoalRef.current
      ) {
        coin("pride", effects.afterGoalCoins);
      }
      // Tiempo prestado: every word takes a second (mejorado: not 6+)
      if (
        effects.loanPerWord &&
        !(effects.loanSparesFrom && w.word.length >= effects.loanSparesFrom)
      ) {
        sec("loan", -effects.loanPerWord);
      }
      if (w.word.length >= 6) sec("longWords", effects.secondsLongWord);
      // Contrarreloj mejorado
      if (w.word.length >= 5) sec("againstClock", effects.secondsLen5);
      // Cristal mejorado: every 5 words in a row without a mistake
      cleanRef.current += 1;
      if (effects.cleanStreakSeconds && cleanRef.current % CLEAN_STREAK === 0) {
        sec("glass", effects.cleanStreakSeconds);
      }
      if (nth < effects.kickoffWords) sec(sourceCard(run.cards, "kickoff"), w.word.length * effects.kickoffPerLetter);
      // Estreno: its words also give a second per letter
      if (nth < effects.openingWords) sec("opening", w.word.length);
      // (Racha: every few combos, a hint too)
      if (effects.streakSeconds && combo) {
        recentRef.current = [...recentRef.current, now];
        if (recentRef.current.length >= STREAK_COMBOS) {
          sec("streak", effects.streakSeconds);
          streakHints++;
          recentRef.current = [];
        }
      }
      // Special tiles: +2 s, a coin, its points again
      const tile = tileRewards(w.word, run.specialTiles);
      sec("time", tile.seconds);
      coin("coins", tile.coins);
      // Mano fría: the first seconds' words give nothing (mejorada: their
      // seconds stay)
      if (coldNow && !effects.coldKeepsSeconds) s = Math.min(0, s);
      else secondsBy = addGains(secondsBy, secBy);
      coinsBy = addGains(coinsBy, coinBy);
      if (s) {
        // (what took them, if they went; else what gave most)
        const lost = Object.fromEntries(Object.entries(secBy).filter(([, n]) => n < 0));
        fx.push({
          kind: "seconds",
          amount: s,
          word: w.word,
          card: mainCard(s < 0 ? lost : secBy),
        });
      }
      seconds += s;
      // Points on top (Combo, Remate, Estreno, Rima, Anagramista)
      let p = 0;
      const pts = (id: string, n: number) => {
        if (!n) return;
        extraBy[id] = (extraBy[id] ?? 0) + n;
        ptsBy[id] = (ptsBy[id] ?? 0) + n;
        p += n;
      };
      if (cold) pts(coldNow ? "cold" : "bossGuard", -wordPts);
      const times = (id: string, m: number) => pts(id, Math.round((m - 1) * wordPts));
      if (!cold && nth < effects.openingWords) times("opening", effects.openingMultiplier);
      if (!cold && rhymes) times("rhyme", effects.rhymeMultiplier);
      if (!cold && anagram) times(sourceCard(run.cards, "anagram"), effects.anagramMultiplier);
      if (!cold && hunted) pts(sourceCard(run.cards, "hunter"), effects.hunterPoints);
      // Tesorero: a point for every few coins you hold
      if (!cold && effects.treasurerEvery) {
        pts(
          "treasurer",
          Math.min(TREASURER_MAX, Math.floor(useBabelStore.getState().coins / effects.treasurerEvery)),
        );
      }
      // Domador: more for each challenge of the floor (the boss is some too)
      if (!cold && effects.tamerPerChallenge && tamed > 0) {
        times("tamer", 1 + effects.tamerPerChallenge * tamed);
      }
      // Adrenalina: found before the challenges show
      if (
        !cold &&
        effects.adrenalineMultiplier > 1 &&
        challenges > 0 &&
        timeLeftNowRef.current / Math.max(1, durationNowRef.current) > revealAt / 100
      ) {
        times("adrenaline", effects.adrenalineMultiplier);
      }
      // A golden word, and a golden hint's word: their prize
      if (!cold && run.targetWords?.includes(w.word)) pts(goldenSource, prizeOf(w.word));
      else if (!cold && goldHinted.includes(w.word)) pts("golden", prizeOf(w.word));
      if (effects.comboCap) {
        const more = Math.min(comboRef.current * effects.comboStep, effects.comboCap);
        comboRef.current += 1;
        pts("combo", more);
      }
      // Crescendo: +10 % for each combo in a row (up to +100 %). Rooms:
      // everyone's make it grow, and it ends when none comes in time
      if (effects.crescendoStep) {
        const c = crescendoRef.current;
        const n = combo ? c.n + 1 : isCombo(c.at || undefined, now, comboMs) ? c.n : 0;
        if (!cold) times("crescendo", 1 + Math.min(effects.crescendoMax, n * effects.crescendoStep));
        crescendoRef.current = { n, at: now + signMs };
      }
      // Palabra de oro (event): coins and points
      if (w.word === run.goldenWord) {
        pts("golden", EVENT_GOLDEN_POINTS);
        coin("golden", EVENT_GOLDEN_COINS);
      }
      if (tile.double) pts(TILE_X2_ID, babelWordPoints(w.word, POINTS_PER_LETTER, effects));
      // Remate: ×3 (its points twice more; Eco, ×5)
      if (effects.finaleMs && timeLeftNowRef.current <= effects.finaleMs) {
        pts("finale", (effects.finaleMultiplier - 1) * babelWordPoints(w.word, POINTS_PER_LETTER, effects));
      }
      // Techo: past the goal a word scores nothing (a coin every few)
      const afterGoal = wordsAtGoalRef.current !== null && nth >= wordsAtGoalRef.current;
      if (afterGoal && effects.ceilingCoinEvery) {
        pts("ceiling", -(wordPts + p));
        ceilingRef.current += 1;
        if (ceilingRef.current % effects.ceilingCoinEvery === 0) coin("ceiling", 1);
      }
      // Austero: past its first words, they count for the goal but add
      // nothing to the score (mejorado: a second each)
      // (what it adds to the run's points besides `p`)
      let apart = 0;
      const apartBy: WordReason[] = [];
      if (effects.austereWords && nth >= effects.austereWords) {
        withheld += Math.max(0, wordPts + p);
        apart -= Math.max(0, wordPts + p);
        apartBy.push(["austere", -Math.max(0, wordPts + p)]);
        if (effects.austereSeconds) {
          seconds += effects.austereSeconds;
          fx.push({ kind: "seconds", amount: effects.austereSeconds, word: w.word, card: "austere" });
        }
      }
      // Peaje: a word that had a letter showing gives less (mejorado: +1 s)
      if (!cold && effects.tollFactor < 1 && hintedWords.current.includes(w.word)) {
        pts("toll", -Math.round((1 - effects.tollFactor) * (wordPts + p)));
        if (effects.tollSeconds) {
          seconds += effects.tollSeconds;
          fx.push({ kind: "seconds", amount: effects.tollSeconds, word: w.word, card: "toll" });
        }
      }
      // Fiebre LEXIO: before MODO LEXIO a word scores less, in the run's
      // points only (the goal counts it whole, like Austero's words)
      if (!cold && lexioStep === 0 && effects.lexioOffFactor < 1) {
        const lost = Math.round((1 - effects.lexioOffFactor) * wordPts);
        if (lost) {
          feverLost += lost;
          apart -= lost;
          apartBy.push(["fever", -lost]);
          fx.push({ kind: "points", amount: -lost, word: w.word, card: "fever" });
        }
      }
      // LEXIO: its multiplier on the word's points (in the run's
      // points, not the goal, as in INFINITO; nothing where Techo or Austero
      // take the word's points). A golden word's prize too, as in INFINITO
      const multiplied =
        !cold && !(afterGoal && effects.ceilingCoinEvery) && !(effects.austereWords && nth >= effects.austereWords);
      const lexioBase = wordPts + prizeOf(w.word);
      if (multiplied && lexioStep === 0) rewindRef.current.set(w.word, lexioBase);
      if (multiplied && lexioStep > 0) {
        const all = Math.round((lexioMult - 1) * lexioBase);
        // (Frenesí's part, apart: what the card gave)
        const frenzy = Math.round(effects.lexioFrenzy * lexioBase);
        const extraLexio = all - frenzy;
        if (all) {
          lexioPoints += extraLexio;
          apart += all;
          apartBy.push([`lexio${lexioStep}`, extraLexio, lexioMult - effects.lexioFrenzy]);
          if (frenzy) {
            lexioBy = addGains(lexioBy, { frenzy });
            apartBy.push(["frenzy", frenzy]);
          }
          fx.push({ kind: "points", amount: all, word: w.word, card: frenzy ? "frenzy" : "lexio" });
        }
      }
      if (!cold && guarded > 0) pts("bossGuard", -Math.round(guarded * (wordPts + p)));
      {
        // Where they come from: its letters, what each card changed in them
        // and what was added or taken, each with its name
        const golden = !!run.targetWords?.includes(w.word);
        const own = pointsFrom([w.word], run.cards, POINTS_PER_LETTER, {}, boardWord);
        wordScores[w.word] = wordScore(
          Math.round(wordPts + p + apart),
          [
            ["letters", own.base],
            ...Object.entries(own.cards).map(([id, n]): WordReason => [id, Math.round(n)]),
            ...Object.entries(ptsBy).map(([id, n]): WordReason => [id === "golden" && !golden && w.word !== run.goldenWord ? "goldHint" : id, n]),
            ...apartBy,
          ],
          golden,
          (run.goldHints ?? []).filter((h) => h.word === w.word).map((h) => h.index),
        );
      }
      if (p) {
        const lost = Object.fromEntries(Object.entries(ptsBy).filter(([, n]) => n < 0));
        fx.push({ kind: "points", amount: p, word: w.word, card: mainCard(p < 0 ? lost : ptsBy) });
      }
      // (a word's coins in one chip)
      const coins = Object.values(coinBy).reduce((a, b) => a + b, 0);
      if (coins) fx.push({ kind: "coins", amount: coins, word: w.word, card: mainCard(coinBy) });
    }
    // Rebobinar: MODO LEXIO has just come, and the words found before it are
    // multiplied too (mejorado: a coin for each)
    if (effects.lexioRewind && lexioStarted && rewindRef.current.size) {
      const kept = useBabelStore.getState().wordScores;
      const to = lexioMultiplier(1, lexioSteps) + effects.lexioRewindBonus;
      const at = fresh[fresh.length - 1].word;
      let rewind = 0;
      for (const [word, base] of rewindRef.current) {
        const n = Math.round((to - 1) * base);
        lexioWordsNow[word] = to;
        lexioTiersNow[word] = 1;
        const score = wordScores[word] ?? kept[word];
        if (score) wordScores[word] = withReason(score, "rewind", n);
        rewind += n;
      }
      const coins = rewindRef.current.size * effects.lexioRewindCoins;
      rewindRef.current.clear();
      lexioBy = addGains(lexioBy, { rewind });
      fx.push({ kind: "points", amount: rewind, word: at, card: "rewind" });
      if (coins) {
        goldenCoins += coins;
        coinsBy = addGains(coinsBy, { rewind: coins });
        fx.push({ kind: "coins", amount: coins, word: at, card: "rewind" });
      }
    }
    {
      const r = useBabelStore.getState();
      r.patch({ wordScores: { ...r.wordScores, ...wordScores } });
    }
    if (seconds) addSeconds(seconds, secondsBy);
    if (withheld) {
      const r = useBabelStore.getState();
      r.patch({ floorWithheld: (r.floorWithheld ?? 0) + withheld });
    }
    if (feverLost) {
      const r = useBabelStore.getState();
      r.patch({ floorFever: (r.floorFever ?? 0) + feverLost });
    }
    if (goldenCoins) {
      const r = useBabelStore.getState();
      r.patch({ coins: r.coins + goldenCoins, floorCoinsBy: addGains(r.floorCoinsBy ?? {}, coinsBy) });
    }
    if (isBoss || eliteBase)
      useBabelStore.getState().patch({
        guardSettled: [...(run.guardSettled ?? []), ...fresh.map((w) => w.word)],
        growWarn: false,
      });
    const extra = Object.values(extraBy).reduce((a, b) => a + b, 0);
    if (extra) {
      const by = { ...run.floorPointsBy };
      for (const [id, n] of Object.entries(extraBy)) by[id] = (by[id] ?? 0) + n;
      useBabelStore.getState().patch({ floorPoints: run.floorPoints + extra, floorPointsBy: by });
    }
    pushFx(fx);
    // LEXIO: the bar, MODO LEXIO and its letters, for every screen
    lexioRef.current = lexio;
    {
      const st = useBabelStore.getState();
      const prev = st.lexio;
      const words = { ...(prev?.words ?? {}), ...lexioWordsNow };
      const tiers = { ...(prev?.tiers ?? {}), ...lexioTiersNow };
      let hints: Hint[] = prev?.hints ?? [];
      const freshWords = fresh.map((f) => f.word);
      const pool = possibleWords.filter(
        (pw) => !found.some((f) => f.word === pw) && !freshWords.includes(pw),
      );
      // (never on a letter the screen shows already, nor a secret one;
      // words in the fog only when no other is left)
      const view = hintView?.current;
      const banned = new Set((view?.secretLetters ?? "").toLowerCase());
      const shown = () => (view?.shown.length ? [...view.shown, ...hints] : hints);
      const clear = view?.blockedWords?.length
        ? pool.filter((pw) => !view.blockedWords!.includes(pw))
        : pool;
      // (never on a word in the fog: nobody sees it, and Bien envuelto
      // would charge for it)
      const letter = () => (view?.listHidden ? null : pickHint(clear, shown(), Math.random, banned));
      let mode: LexioRun | null = prev?.mode ?? null;
      if (lexioStarted) {
        mode = lexioRunOf(lexio, now);
        pauseClock(lexioSignMs(!!mode.sign) / 1000, timeLeftNowRef.current);
        // SÚPER LEXIO shows how some missing words start
        const starts = shareOf(lexioStarts(lexioStarted), share);
        if (starts > 0) hints = [...hints, ...allowedHints(pickWordStarts(pool, shown(), starts), banned)];
        // Chispa: some letters more, with each of them
        for (let i = shareOf(effects.lexioArriveHints, share) * lexioClimbed; i > 0; i--) {
          const h = letter();
          if (h) hints = [...hints, h];
        }
      }
      // MODO LEXIO: every word found in it gives a letter; before it, every
      // WORDS_PER_HINT words (a group, its share)
      const modeLetters = shareStep(modeWordsRef.current, lexioModeWords, share);
      modeWordsRef.current += lexioModeWords;
      for (let i = 0; i < modeLetters; i++) {
        const h = letter();
        if (h) hints = [...hints, h];
      }
      plainPendingRef.current += plainHints + shareStep(streakPaidRef.current, streakHints, share);
      streakPaidRef.current += streakHints;
      while (plainPendingRef.current > 0) {
        const h = letter();
        if (!h) break;
        hints = [...hints, h];
        plainPendingRef.current -= 1;
      }
      publishLexio(lexio, mode, { words, tiers, hints });
      // Golden hints: every golden word found shows how GOLD_HINTS missing
      // words start (DIANA's, one each: she brings 3 or 5), never a golden
      // word nor one in the fog; for every screen (the run)
      if (goldenFound > 0 && !view?.listHidden) {
        const given = pickGoldHints(
          clear,
          shown(),
          shareOf(goldenFound * (effects.targetReveal ? GOLD_HINTS_DIANA : GOLD_HINTS), share),
          [...(run.targetWords ?? []), ...goldHinted],
          banned,
        );
        if (given.length) st.patch({ goldHints: [...(st.goldHints ?? []), ...given] });
      }
      if (lexioPoints) {
        const r = useBabelStore.getState();
        r.patch({ floorLexio: (r.floorLexio ?? 0) + lexioPoints });
      }
      if (Object.keys(lexioBy).length) {
        const r = useBabelStore.getState();
        r.patch({ floorLexioBy: addGains(r.floorLexioBy ?? {}, lexioBy) });
      }
    }
    // What the marks on the input show (every screen of a room): Combo,
    // Racha and the words Mano fría left without points
    const st = useBabelStore.getState();
    const streakTimes = effects.streakSeconds ? recentRef.current : [];
    if (
      st.combo !== comboRef.current ||
      st.crescendoAt !== crescendoRef.current.at ||
      coldFound.length ||
      st.streakTimes.length !== streakTimes.length ||
      st.streakTimes.some((t, i) => t !== streakTimes[i])
    ) {
      st.patch({
        combo: comboRef.current,
        crescendo: crescendoRef.current.n,
        crescendoAt: crescendoRef.current.at,
        streakTimes,
        ...(coldFound.length ? { coldWords: [...st.coldWords, ...coldFound] } : {}),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, observer, found.length]);

  /** El Eco: what a wrong or repeated word adds to the goal (the boss: a
   *  share of its life, whole points; its elites: a share of the floor's
   *  goal, it adds up) */
  const echoHeal = useCallback(
    () =>
      rules?.healOnWrongPct
        ? Math.round((goalPoints * rules.healOnWrongPct) / 100)
        : rules?.goalUpOnWrongPct
          ? (eliteGoal * rules.goalUpOnWrongPct) / 100
          : 0,
    [rules, goalPoints, eliteGoal],
  );

  /** A wrong word (anyone's): penalties of the cards, the boss's heal */
  const wrongWord = useCallback(() => {
    // Falsario mejorado: the first ones of the floor don't count at all
    if (forgivenRef.current < effects.forgiveErrors) {
      forgivenRef.current += 1;
      return;
    }
    comboRef.current = 0;
    cleanRef.current = 0;
    const run = useBabelStore.getState();
    const healBy = echoHeal();
    run.patch({
      floorErrors: run.floorErrors + 1,
      combo: 0,
      ...(healBy ? { bossHeal: run.bossHeal + healBy } : {}),
    });
    if (effects.wrongWordPenalty) {
      addSeconds(-effects.wrongWordPenalty, { glass: -effects.wrongWordPenalty });
      pushFx([{ kind: "seconds", amount: -effects.wrongWordPenalty, card: "glass" }]);
    }
  }, [echoHeal, effects.wrongWordPenalty, effects.forgiveErrors]);

  const wrapKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "Enter") {
        handleKeyDown(e);
        return;
      }
      // (the floor is ending: nothing more counts)
      if (allFoundTimer.current) return;
      const word = inputWord.trim();
      // Empty Enter with the goal reached: climb (twice, like the button)
      if (!word) {
        if (canClimbNow) tryClimb(climb);
        return;
      }
      const now = Date.now();
      if (now < cooldownUntil) return; // silencer: wait
      if (rules?.cooldownMs) setCooldownUntil(now + rules.cooldownMs);

      const valid = possibleWords.includes(word);
      // Ladrón: a covered word written again comes back
      if (valid && useBabelStore.getState().stolenWords.includes(word)) {
        recoverStolenWord(word);
        clearInput();
        return;
      }
      const already = words.some((w) => w.word === word && w.guessed);
      if (!valid || already) {
        if (!valid) wrongWord();
        else {
          // El Eco also heals with repeated words
          const healBy = echoHeal();
          const run = useBabelStore.getState();
          if (healBy) run.patch({ bossHeal: run.bossHeal + healBy });
        }
        clearInput();
        return;
      }

      // A good word: what the cards give for it comes below (any player's)
      handleKeyDown(e);
    },
    [
      handleKeyDown,
      canClimbNow,
      inputWord,
      climb,
      cooldownUntil,
      rules,
      possibleWords,
      words,
      clearInput,
      wrongWord,
      echoHeal,
    ],
  );

  // Congelar: the clock stops FREEZE_SECONDS (it shows the same time)
  const timeLeftRef = useRef(timeLeftMs);
  timeLeftRef.current = timeLeftMs;
  const freeze = useCallback(() => {
    const run = useBabelStore.getState();
    if (run.freezes <= 0 || endedRef.current) return;
    run.patch({ freezes: run.freezes - 1 });
    pauseClock(FREEZE_SECONDS, timeLeftRef.current);
  }, []);

  // Lupa: a whole word shows on the board (it still has to be typed)
  const magnifiers = useBabelStore((s) => s.magnifiers);
  const revealedWords = useBabelStore((s) => s.revealedWords);
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const reveal = useCallback(() => {
    const run = useBabelStore.getState();
    if (run.magnifiers <= 0 || endedRef.current) return;
    const hidden = wordsRef.current.filter(
      (w) => !w.guessed && !run.revealedWords.includes(w.word),
    );
    if (hidden.length === 0) return;
    // The longest ones first: they are the hardest to see
    const longest = Math.max(...hidden.map((w) => w.word.length));
    const pool = hidden.filter((w) => w.word.length === longest);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    run.patch({
      magnifiers: run.magnifiers - 1,
      revealedWords: [...run.revealedWords, pick.word],
    });
  }, []);
  // Pista: the first letter of the longest word
  const hintWord = useMemo(() => {
    if (!effects.hint || words.length === 0) return null;
    const longest = Math.max(...words.map((w) => w.word.length));
    return words.find((w) => w.word.length === longest)?.word ?? null;
  }, [effects.hint, words]);

  // Silencio mejorado: the longest words' column shows their lengths (not
  // when a boss or an elite fogs the list)
  // (with Tijeras: the first column, the shortest words)
  const silenceClears =
    effects.hideWordLengths &&
    (effects.showLongestLength || effects.silenceFirstColumn) &&
    !rules?.hideWordLengths;
  const silenceFog = Array.from({ length: WORDLIST_COLUMNS }, (_, i) => i).filter(
    (i) =>
      !(effects.silenceFirstColumn && i === 0) &&
      !(effects.showLongestLength && i === WORDLIST_COLUMNS - 1),
  );

  // Estático mejorado: a whole word at random shows when the floor starts
  const revealDoneRef = useRef(false);
  useEffect(() => {
    if (!active || observer || revealDoneRef.current || words.length === 0) return;
    revealDoneRef.current = true;
    if (!effects.revealRandomWord) return;
    const run = useBabelStore.getState();
    const hidden = words.filter((w) => !w.guessed && !run.revealedWords.includes(w.word));
    if (hidden.length === 0) return;
    const pick = hidden[Math.floor(Math.random() * hidden.length)].word;
    run.patch({ revealedWords: [...run.revealedWords, pick] });
  }, [active, observer, words, effects.revealRandomWord]);

  // Prisa: every 8 s without a word, some seconds go (the clock has to be
  // running: not before it starts, frozen, nor once the floor is ending)
  const hurryMs = active && !observer && effects.hurrySeconds > 0 ? effects.hurryIdleMs : 0;
  const hurryLastRef = useRef(Date.now());
  useEffect(() => {
    hurryLastRef.current = Date.now();
  }, [found.length, hurryMs]);
  const hurryLiveRef = useRef({ timeLeftMs, durationMs, ending: false });
  hurryLiveRef.current = { timeLeftMs, durationMs, ending: endedRef.current || allFound };
  useEffect(() => {
    if (!hurryMs) return;
    const id = setInterval(() => {
      const live = hurryLiveRef.current;
      const run = useBabelStore.getState();
      const now = Date.now();
      // (not running: the countdown before it, Congelar, the floor over)
      if (live.ending || live.timeLeftMs <= 0 || live.timeLeftMs >= live.durationMs || run.frozenUntil > now) {
        hurryLastRef.current = now;
        return;
      }
      if (now - hurryLastRef.current < hurryMs) return;
      hurryLastRef.current = now;
      addSeconds(-effects.hurrySeconds, { hurry: -effects.hurrySeconds });
      pushFx([{ kind: "seconds", amount: -effects.hurrySeconds, card: "hurry" }]);
    }, 250);
    return () => clearInterval(id);
  }, [hurryMs, effects.hurrySeconds]);

  // El Remolino (its elites): its eye opens on a letter for a while; its
  // words don't count meanwhile. In the run, for every screen of a room
  const eyeMs = (active && !observer && rules?.eyeEveryMs) || 0;
  const eyeForMs = rules?.eyeForMs ?? 0;
  const guardShare = rules?.guardShare ?? 1;
  const eyeLastRef = useRef("");
  useEffect(() => {
    if (!eyeMs) return;
    let shut: ReturnType<typeof setTimeout> | null = null;
    const { patch } = useBabelStore.getState();
    const id = setInterval(() => {
      const pending = wordsRef.current.filter((w) => !w.guessed).map((w) => w.word);
      const letter = pending.length
        ? pickEye(pending, eyeLastRef.current, Math.random, (hintView?.current?.secretLetters ?? "").toLowerCase())
        : "";
      if (!letter || endedRef.current) return;
      eyeLastRef.current = letter;
      sfx("minion", { volume: 0.4, rate: 1.3 });
      patch({
        bossGuard: { letters: [letter], lengths: [], share: guardShare, at: Date.now(), before: { letters: [], lengths: [] } },
      });
      shut = setTimeout(() => patch({ bossGuard: null }), eyeForMs);
    }, eyeMs);
    return () => {
      clearInterval(id);
      if (shut) clearTimeout(shut);
      if (useBabelStore.getState().bossGuard) patch({ bossGuard: null });
    };
  }, [eyeMs, eyeForMs, guardShare]);

  // El Camaleón (its elites): the colour of the last words' lengths
  const guardCount = (active && !observer && rules?.guardAfter) || 0;
  const settledCount = guardSettled?.length ?? 0;
  useEffect(() => {
    if (!guardCount) return;
    const run = useBabelStore.getState();
    const lengths = guardedLengths(
      run.guardSettled ?? [],
      wordsRef.current.filter((w) => !w.guessed).map((w) => w.word),
      guardCount,
    );
    const was = run.bossGuard;
    if (was?.share === guardShare && was.lengths.join() === lengths.join()) return;
    run.patch({
      bossGuard: lengths.length
        ? { letters: [], lengths, share: guardShare, at: Date.now(), before: { letters: [], lengths: was?.lengths ?? [] } }
        : null,
    });
  }, [guardCount, guardShare, settledCount]);
  useEffect(() => {
    if (!guardCount) return;
    return () => useBabelStore.getState().patch({ bossGuard: null });
  }, [guardCount === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // La Hidra (its elites): some seconds without a word and it grows back (the
  // clock has to be running, as with Prisa); a warning before
  const growMs = (active && !observer && rules?.growEveryMs) || 0;
  const growPct = rules?.growPct ?? 0;
  const growLastRef = useRef(Date.now());
  useEffect(() => {
    growLastRef.current = Date.now();
  }, [found.length, growMs]);
  const growLiveRef = useRef({ life: 0, points: 0 });
  growLiveRef.current = { life: isBoss ? scaledGoal : eliteGoal, points };
  useEffect(() => {
    if (!growMs) return;
    const id = setInterval(() => {
      const live = hurryLiveRef.current;
      const run = useBabelStore.getState();
      const now = Date.now();
      if (live.ending || live.timeLeftMs <= 0 || live.timeLeftMs >= live.durationMs || run.frozenUntil > now) {
        growLastRef.current = now;
        return;
      }
      const { life, points: hit } = growLiveRef.current;
      const raw = hydraGrowth(life, growPct, run.bossHeal, hit);
      const grows = isBoss ? Math.round(raw) : raw;
      const idle = now - growLastRef.current;
      // (nothing to grow back yet: no warning)
      const warn = grows > 0 && idle >= growMs - GROW_WARN_MS && idle < growMs;
      if (warn !== !!run.growWarn) run.patch({ growWarn: warn });
      if (idle < growMs) return;
      growLastRef.current = now;
      if (grows <= 0) return;
      run.patch({ bossHeal: run.bossHeal + grows, growWarn: false });
      sfx("bossPhase", { volume: 0.5, rate: 1.4 });
    }, 250);
    return () => {
      clearInterval(id);
      if (useBabelStore.getState().growWarn) useBabelStore.getState().patch({ growWarn: false });
    };
  }, [growMs, growPct, isBoss]);
  const growWarn = useBabelStore((s) => !!s.growWarn);

  // Remolino mejorado: +1 s each time the letters shuffle by themselves
  // (the pact's shuffle: not with Estático nor when a boss shuffles)
  const whirlMs =
    active && !observer && !effects.noShuffle && !rules?.shuffleEveryMs && effects.shuffleSeconds
      ? effects.shuffleEveryMs
      : 0;
  useEffect(() => {
    if (!whirlMs) return;
    const id = setInterval(() => {
      addSeconds(effects.shuffleSeconds, { whirlPact: effects.shuffleSeconds });
      pushFx([{ kind: "seconds", amount: effects.shuffleSeconds, card: "whirlPact" }]);
    }, whirlMs);
    return () => clearInterval(id);
  }, [whirlMs, effects.shuffleSeconds]);

  // Room host: the captain's powers and everyone's wrong words arrive as
  // actions (see controller.handleAction)
  useEffect(() => {
    if (!active || observer) return;
    setBabelFloorApi({ climb, freeze, reveal });
    setBabelWrongWordHandler(wrongWord);
    return () => {
      setBabelFloorApi(null);
      setBabelWrongWordHandler(null);
    };
  }, [active, observer, climb, freeze, reveal, wrongWord]);

  // Prórroga: its sign, on every screen (the host's chip says when)
  const fxList = useBabelStore((s) => s.fx);
  const calmSeenRef = useRef(0);
  const [calmSign, setCalmSign] = useState<{ seconds: number; id: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    const last = fxList.filter((f) => f.card === "calm" || f.card === "transfusion").pop();
    if (!last || last.id === calmSeenRef.current) return;
    calmSeenRef.current = last.id;
    // (not one from before this screen opened)
    if (Date.now() - last.id / 100 > 3000) return;
    setCalmSign({ seconds: last.amount, id: last.id });
  }, [active, fxList]);
  useEffect(() => {
    if (!calmSign) return;
    const id = setTimeout(() => setCalmSign(null), SCREEN_SIGN_MS);
    return () => clearTimeout(id);
  }, [calmSign]);

  // Mano fría: what is left of its wait (the clock's own time, so it stops
  // with it)
  const coldLeftMs =
    active && effects.coldMs > 0 && !ending
      ? Math.max(0, effects.coldMs - Math.max(0, durationMs - timeLeftMs))
      : 0;
  // Its end: the frost breaks (a sound; the phones of a room are silent)
  const coldOnRef = useRef(false);
  useEffect(() => {
    const was = coldOnRef.current;
    coldOnRef.current = coldLeftMs > 0;
    if (was && coldLeftMs <= 0 && active && !observer && !endedRef.current) sfx("go");
  }, [coldLeftMs, active, observer]);

  return {
    calmSign,
    status: {
      // (the ref turns once it is used: the clock's next 0 is the end)
      calmReady:
        active &&
        !goalReached &&
        ((effects.secondWindSeconds > 0 && !secondWindRef.current) ||
          (effects.transfusionSeconds > 0 &&
            !transfusionRef.current &&
            !isBoss &&
            livesNow > 0 &&
            (!effects.noLives || effects.firstLifeWorks))),
      coldMs: active ? effects.coldMs : 0,
      coldLeftMs,
      finale:
        active &&
        effects.finaleMs > 0 &&
        !ending &&
        !allFound &&
        timeLeftMs > 0 &&
        timeLeftMs <= effects.finaleMs,
      comboCap: effects.comboCap,
      comboStep: effects.comboStep,
      crescendoStep: effects.crescendoStep,
      crescendoMax: effects.crescendoMax,
      finaleMultiplier: effects.finaleMultiplier,
      streakCombos: effects.streakSeconds ? STREAK_COMBOS : 0,
      comboMs,
      comboKeeps: effects.streakSeconds > 0 || effects.crescendoStep > 0,
      scholarLetter: active ? effects.scholarLetter : "",
    },
    isBoss,
    points,
    goal,
    goalReached,
    bossLifePct,
    bossPhase: phase,
    bossRules,
    eliteRules: eliteBase,
    rules,
    // The boss's whirl (an elite's), or the Remolino pact's; with Estático
    // nothing shuffles, not even the boss
    shuffleMs: effects.noShuffle ? null : rules?.shuffleEveryMs ?? (effects.shuffleEveryMs || null),
    // Reloj roto (with Tijeras: its last 10 s show)
    hideClock:
      effects.hideClock &&
      !(effects.clockShowLast > 0 && timeLeftMs <= effects.clockShowLast * 1000),
    hintLetters: effects.hint,
    dimmed: active && !goalReached ? dimmed : null,
    stolenTiles,
    guard: active && !goalReached ? bossGuard : null,
    growWarn: active && !goalReached && growWarn,
    bat: active && !goalReached ? bat : null,
    upsideTiles,
    upsideWords,
    // The whole list (Silencio, the boss) or an elite's columns. Silencio
    // mejorado: all but the last column (the longest words show)
    hideWordLengths:
      (effects.hideWordLengths && !silenceClears) ||
      (!!rules?.hideWordLengths && !rules.fogColumns),
    fogColumns: silenceClears
      ? silenceFog
      : !effects.hideWordLengths && rules?.hideWordLengths && rules.fogColumns
        ? rules.fogColumns
        : 0,
    cooldownUntil,
    canClimb: canClimbNow,
    ending,
    bossSign,
    climb,
    freezes,
    freeze,
    magnifiers,
    reveal,
    revealedWords,
    hintWord,
    giftFactor: effects.giftFactor * share,
    look: {
      goldVowels: effects.vowelMultiplier > 1,
      tangled: effects.noShuffle,
      minScoringLength: effects.minWordLength,
      bonusShort: effects.shortWordMultiplier > 1,
      bonusLong: effects.longerWordMultiplier > 1,
    },
    handleKeyDown: wrapKeyDown,
    outcomeNow,
  };
}

/**
 * Where a floor's points came from: the letters alone, then each card in
 * the order they were taken (what it changed in the words: Vocales de oro,
 * Cortitas, Lengua larga…), then what cards add on top (Combo, Remate).
 */
export const pointsFrom = (
  words: string[],
  cards: OwnedCard[],
  pointsPerLetter: Record<string, number>,
  extra: Record<string, number>,
  /** The floor's board word (Erudito's letter on a board without hard ones) */
  board = "",
): FloorPointsFrom => {
  const sum = (e: ReturnType<typeof computeEffects>) =>
    words.reduce((s, w) => s + babelWordPoints(w, pointsPerLetter, e), 0);
  const base = sum(BASE_EFFECTS);
  const byCard: Record<string, number> = {};
  let before = base;
  for (let i = 0; i < cards.length; i++) {
    const now = sum(withBoard(computeEffects(cards.slice(0, i + 1)), board, pointsPerLetter));
    if (now !== before) byCard[cards[i].id] = (byCard[cards[i].id] ?? 0) + now - before;
    before = now;
  }
  return { base, cards: byCard, extra: { ...extra } };
};
