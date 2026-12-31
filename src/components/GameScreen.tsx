import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  noteAttempt,
  noteHints,
  noteLexio,
  noteLiveWords,
  noteReveal,
  noteRoundClock,
  noteRoundPoints,
  noteWordScores,
} from "../history/recorder";
import { seeded, useGiftHints, useGiftLetters } from "../utils/giftHints";
import ScreenSign from "../atoms/ScreenSign";
import { useTranslation } from "react-i18next";

import PlayerGameView from "./game/PlayerGameView";
import HostGameView from "./game/HostGameView";

import useShuffledWord from "./../hooks/useShuffledWord";
import { markSpecialTiles } from "../modes/babel/tiles";
import useInputWords from "./../hooks/useInputWords";
import useProgressBar from "./../hooks/useProgressBar";
import useGameEngine from "../hooks/useGameEngine";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import { eventPower } from "../modes/babel/eventRewards";
import useBabelStore from "../store/useBabelStore";
import BabelFxLayer from "../atoms/BabelFxLayer";
import { dbDifficulty, useActiveMode, useLevelConfig } from "../modes";
import { BOARD_WORDS } from "../modes/infinite";
import useBabelFloor, {
  addSeconds as addBabelSeconds,
  babelLexioMultiplier,
  type HintView,
} from "../modes/babel/useBabelFloor";
import { babelWordPoints, computeEffects, dominoes, withBoard } from "../modes/babel/cards";
import { finishRun, pushFx } from "../modes/babel/controller";
import { BOSS_FLOOR } from "../modes/babel/floors";
import { useLeaderPress, useLeaderStep } from "../realtime/roomLeader";
import { resetClimbConfirm, tryClimb } from "../modes/babel/climbConfirm";
import { activeMechanics, arcadeRoundTime } from "../modes/arcade";
import { eraOf, levelInEra, perfectHintsFor } from "../modes/arcade/eras";
import { boardPointsOf, goldHintBonus, goldHintWords, goldenBonus, goldenWordsOf } from "../modes/golden";
import useGoldHintsSound from "../hooks/useGoldHintsSound";
import { allowedHints, lexioSignMs, uniqueHints, type Hint } from "../modes/arcade/lexio";
import { failFate } from "../modes/arcade/run";
import { arcadeWordScores } from "../modes/arcade/wordScores";
import type { WordScores } from "../types/WordScore";
import useArcadeStore from "../store/useArcadeStore";
import useLightning from "../hooks/useLightning";
import { WORDLIST_COLUMNS, wordColumn } from "../utils/wordColumns";
import useIdleHints, { IDLE_MAX_HINTS } from "../hooks/useIdleHints";
import { giftKey, giftLayers, hintLayers, splitWrapped } from "../modes/babel/gifts";
import { hintShare, shareOf, useGroupSize } from "../modes/groupGoal";
import { sendBabelAction } from "../modes/babel/room";
import { lifelineDue } from "../modes/lifeline";
import useArcadeRound, { type ArcadeRoundState } from "../hooks/useArcadeRound";
import { sendArcadeAction, setArcadeActionHandler } from "../modes/arcade/room";
import useArcadeEraRules from "../hooks/useArcadeEraRules";
import { saveArcadeScore } from "../modes/arcade/save";

import { insertScoreWithNextId } from "../services/rooms";
import { soloPlayName } from "../utils/soloName";
import { saveDailyChallengeScore } from "../services/dailyChallenge";
import { dailyPerfectBonus } from "../modes/daily/board";
import { clearLiveDaily, noteLiveDaily } from "../modes/daily/live";
import useDailyRound from "../modes/daily/useDailyRound";

import {
  LAST_WORD_MS,
  ROUND_INTRO_MS,
  TIME_UP_MS,
  LIFE_END_MS,
  RUNNING_OUT_OF_TIME_PERCENTAGE,
  getLanguageConstants,
} from "../constant";

import hitSound from "../assets/sounds/hit.mp3";
import goalSound from "../assets/sounds/goal.mp3";
import revealSound from "../assets/sounds/reveal.mp3";
import endSound from "../assets/sounds/end.mp3";
import {
  finishRoundToLobby,
  finishRoundToLost,
  setRoomPlayerCount,
  withRetry,
} from "../services/multiplayer";
import {
  roomRealtime,
  useRoomRealtimeStore,
  selectCurrentRoundWords,
  serverIsoToLocalMs,
  type RtBoard,
} from "../realtime/roomRealtime";
import { showToast } from "../atoms/Toast";
import { playSound, playSoundFrom, preloadSound, stopSound } from "../utils/sound";
import { playPerfect, preloadSfx, sfx } from "../utils/sfx";
import { setMusicBoost } from "../hooks/useGameMusic";
import { usePlayLanguage } from "../i18n/playLanguage";

/** Regalo inesperado: the wait between letters on the smallest board; the
 *  biggest (twice the words) gets them twice as often */
const surpriseEveryMs = (baseMs: number, boardWords: number) =>
  baseMs ? Math.round((baseMs * BOARD_WORDS.MIN) / Math.max(BOARD_WORDS.MIN, boardWords)) : undefined;

/** The shared presents are explained the first times they show (device) */
const GIFTS_SEEN_KEY = "lexio-babel-gifts-seen";
const GIFTS_EXPLAINED = 2;
/** No letters (a steady empty list for the hooks' dependencies) */
const NO_HINTS: Hint[] = [];
/** Host: cada cuánto reenvía sus letras (cubre móviles que (re)conectan) */
const BOARD_RESEND_MS = 4000;
/** end.mp3: the clock's last 3 s, its final hit on 0 */
const END_SOUND_MS = 3000;
/** How far out of step with the clock it may go before it jumps (s) */
const END_SOUND_DRIFT_S = 0.3;

/** How a round ends (besides the perfect one): finished early, time up
 *  with the goal, failed and what it brings (a life, the end; BABEL's
 *  event floor, nothing: lose) */
type EndSign = "done" | "time" | "lose" | "life" | "over";

const NO_WORDS: string[] = [];

export default function GameScreen() {
  const { i18n, t } = useTranslation();
  const playLanguage = usePlayLanguage();
  const {
    mode,
    playerName,
    role,
    players,
    roomCode,
    playerId,
    setMode,
    gameTime,
    randomWord,
    possibleWords,
    totalPoints,
    setTotalPoints,
    setLastRoundPoints,
    level,
    setLevel,
    levelsToAdvance,
    setLevelsToAdvance,
    setLastLevelWords,
    lastLevelWords,
    gameMechanics,
    gameDifficulty,
    volume,
    numberOfRounds,
    numberOfPerfectRounds,
    setPreviousRoundsWords,
    currentChallengeNumber,
    dailyBoard,
  } = useGameFields(
    "mode",
    "playerName",
    "role",
    "players",
    "roomCode",
    "playerId",
    "setMode",
    "gameTime",
    "randomWord",
    "possibleWords",
    "totalPoints",
    "setTotalPoints",
    "setLastRoundPoints",
    "level",
    "setLevel",
    "levelsToAdvance",
    "setLevelsToAdvance",
    "setLastLevelWords",
    "lastLevelWords",
    "gameMechanics",
    "gameDifficulty",
    "volume",
    "numberOfRounds",
    "numberOfPerfectRounds",
    "setPreviousRoundsWords",
    "currentChallengeNumber",
    "dailyBoard",
  );

  const isPlayer = players === "multi" && role === "player";
  const effectiveVolume = isPlayer ? 0 : volume;

  // Rules of this level come from the game mode (room players: the level
  // the host's board says, theirs may still be the last one)
  const gameMode = useActiveMode();
  const rtBoardLevel = useRoomRealtimeStore((s) =>
    s.board && s.round && s.board.round_id === s.round.id ? s.board.level : null,
  );
  const playLevel = isPlayer && rtBoardLevel ? rtBoardLevel : level;
  const levelConfig = useLevelConfig(playLevel);
  const showLettersPercentage = levelConfig.showLettersPct;
  const { objectivePct } = levelConfig;

  // Multijugador: todos los dispositivos cuentan desde la hora de inicio de la
  // ronda en el servidor y con la misma duración (la que fijó el host).
  const rtRound = useRoomRealtimeStore((s) => s.round);
  const clockOffsetMs = useRoomRealtimeStore((s) => s.clockOffsetMs);
  const isMulti = players === "multi";
  // BABEL: words and cards win or lose seconds during the floor, so the
  // clock keeps a fixed start and the duration grows or shrinks
  // (rooms too: the host's run is shared; its seconds come with it)
  const isBabel = gameMode.id === "babel";
  // INFINITO arcade: points per round and lives (useArcadeStore);
  // the era's rules (one for, one against) and the seconds the round has
  // won or lost with them (alone)
  const isArcade = gameMode.id === "arcade";
  // Daily challenge: its board says everything (letters in every order,
  // golden word, hints), so everyone plays the same one
  const isDaily = gameMode.id === "daily" && !isMulti;
  const arcadeEra = useArcadeEraRules(playLevel);
  const arcadeFx = arcadeEra.effects;
  // (rooms: the host's seconds, which come with its bar)
  const arcadeLive = useArcadeStore((s) =>
    isArcade && isPlayer && s.live && s.live.round_id === rtRound?.id ? s.live : null,
  );
  const arcadeRoundBonus = useArcadeStore((s) =>
    !isArcade ? 0 : isPlayer ? (arcadeLive?.bonus ?? 0) : s.roundBonus,
  );
  const babelBonus = useBabelStore((st) => st.floorBonus);
  // Congelar: the clock's start moves on; meanwhile it shows the
  // time it had when it stopped
  const freezeShiftMs = useBabelStore((st) => (isBabel ? st.freezeShiftMs : 0));
  const frozenUntil = useBabelStore((st) => st.frozenUntil);
  const frozenLeftMs = useBabelStore((st) => st.frozenLeftMs);
  // INFINITO: MODO LEXIO / SÚPER LEXIO's sign stops the clock a moment
  // (its start moves on, as Congelar's; see the effect by shownArcadeRound)
  const [lexioShiftMs, setLexioShiftMs] = useState(0);
  const lexioPause = useArcadeStore((s) => (isArcade ? s.lexioPause : null));
  // (read as the round starts: the level before got the perfect prize)
  const [arcadePerfectNext] = useState(() => !!useArcadeStore.getState().run.perfectNext);
  // The clock starts after the round's intro (the letters dropping in);
  // rooms: everyone from the server's start, plus the same intro
  const [mountedAt] = useState(() => Date.now());
  // (arcade: rooms get the era's extra seconds, and a group's shorter
  // clock, from the host's duration)
  const groupPlayers = useGroupSize();
  const baseDuration =
    isMulti && rtRound?.duration_seconds
      ? rtRound.duration_seconds
      : isArcade
        ? arcadeRoundTime(level, gameTime, arcadeFx, groupPlayers)
        : gameTime;
  const roundDuration = isBabel
    ? Math.max(1, baseDuration + babelBonus)
    : isArcade
      ? Math.max(1, baseDuration + arcadeRoundBonus)
      : baseDuration;
  const roundStartedAtMs =
    (isMulti && rtRound?.started_at
      ? serverIsoToLocalMs(rtRound.started_at, clockOffsetMs) + freezeShiftMs
      : mountedAt + freezeShiftMs) + ROUND_INTRO_MS + lexioShiftMs;
  // The clock only re-renders on whole seconds and when crossing these
  // percentages (bar colour, letter reveal): the bar itself animates in CSS.
  // Players reveal at the host's threshold, which arrives with the board.
  const rtBoardRevealPct = useRoomRealtimeStore(
    (s) => s.board?.show_letters_percentage,
  );
  const {
    percentage: rawPercentage,
    timeLeft: rawTimeLeft,
    startedAt,
    durationMs,
  } = useProgressBar(
    roundDuration,
    roundStartedAtMs,
    [
      RUNNING_OUT_OF_TIME_PERCENTAGE,
      showLettersPercentage,
      ...(rtBoardRevealPct != null ? [rtBoardRevealPct] : []),
    ],
  );
  const clockFrozen = isBabel && Date.now() < frozenUntil;
  const lexioPaused = !!lexioPause && Date.now() < lexioPause.until;
  // Every word found: the clock stops there (the last word's animation
  // plays, then the round ends)
  const [doneAt, setDoneAt] = useState<number | null>(null);
  // The round ends with a sign (besides the perfect one): finished early,
  // time up with the goal, or failed, saying what comes (BABEL: its own,
  // babel.ending)
  const [endSign, setEndSign] = useState<EndSign | null>(null);
  // Rooms, the phones: their own time up (decided once: the run's copy
  // changes when the host settles it)
  const [phoneEndSign, setPhoneEndSign] = useState<EndSign | null>(null);
  // Failed: INFINITO, a life or the end of the run (as settleRound will
  // decide); CLÁSICO, the end of the game
  const failSign = (): EndSign =>
    isArcade ? failFate(useArcadeStore.getState().run) : "over";
  const failSignRef = useRef(failSign);
  failSignRef.current = failSign;
  const stoppedLeftMs =
    doneAt !== null ? Math.min(durationMs, Math.max(0, startedAt + durationMs - doneAt)) : null;
  const timeLeft =
    stoppedLeftMs ??
    (clockFrozen
      ? Math.min(rawTimeLeft, frozenLeftMs)
      : lexioPaused && lexioPause
        ? Math.min(rawTimeLeft, lexioPause.leftMs)
        : rawTimeLeft);
  const percentage =
    stoppedLeftMs !== null || clockFrozen || lexioPaused
      ? Math.max(0, Math.min(100, (timeLeft / durationMs) * 100))
      : rawPercentage;
  const {
    inputWord,
    words: typedWords,
    correctWords: typedCorrectWords,
    handleChange,
    handleKeyDown,
    markWordGuessed,
    clearInput,
  } = useInputWords(possibleWords);
  const daily = useDailyRound({
    board: isDaily ? dailyBoard : null,
    startedAt,
    running: doneAt === null && percentage > 0,
    found: typedCorrectWords,
    volume: effectiveVolume,
  });
  // INFINITO: the board's golden words (×3 in points, goal and LEXIO bar,
  // +2 s; one, three with PALABRAS DORADAS; seeded by the board: the same
  // on every screen of a room). BABEL's come with the run (targetWords,
  // the host's draw; its points in useBabelFloor)
  const arcadeGoldenCount = arcadeFx.goldenWords;
  const goldenWords = useMemo(
    () =>
      isArcade
        ? goldenWordsOf(possibleWords, arcadeGoldenCount)
        : isDaily && dailyBoard
          ? [dailyBoard.golden]
          : NO_WORDS,
    [isArcade, isDaily, dailyBoard, possibleWords, arcadeGoldenCount],
  );
  // What a golden word and a golden hint's word give on top of their points:
  // a share of the board's points (the same on every screen of a room)
  const boardPoints = useMemo(
    () =>
      boardPointsOf(
        possibleWords,
        getLanguageConstants(playLanguage).POINTS_PER_LETTER as Record<string, number>,
      ),
    [possibleWords, playLanguage],
  );
  // (BABEL's Diana doubles it)
  const goldenFactor = useBabelStore((st) => (isBabel ? computeEffects(st.cards).goldenFactor : 1));
  const goldenPrize = goldenBonus(boardPoints) * goldenFactor;
  const goldHintPrize = goldHintBonus(boardPoints);
  // Golden hints: the letters the golden words found gave (how some missing
  // words start); those words count ×2. INFINITO: the round's hook gives
  // them (rooms: the host's, with its bar); BABEL: the run (the host's)
  const [arcadeGoldHints, setArcadeGoldHints] = useState<Hint[]>(NO_HINTS);
  const babelGoldHints = useBabelStore((st) => (isBabel ? st.goldHints : undefined));
  const babelLifeline = useBabelStore((st) => (isBabel ? st.lifeline : undefined));
  const goldHints = isArcade
    ? isPlayer
      ? (arcadeLive?.goldHints ?? NO_HINTS)
      : arcadeGoldHints
    : isBabel
      ? (babelGoldHints ?? NO_HINTS)
      : daily.goldHints;
  const goldWords = useMemo(() => (goldHints.length ? goldHintWords(goldHints) : NO_WORDS), [goldHints]);
  // (INFINITO and the daily score them here; BABEL, in useBabelFloor)
  const arcadeGoldWords = isArcade || isDaily ? goldWords : NO_WORDS;
  useGoldHintsSound(goldWords.length);
  // BABEL, Ladrón: the words it covered (in the run, so every screen of a
  // room covers the same ones) count as not found until written again
  const stolenWords = useBabelStore((st) => st.stolenWords);
  // Palabra de oro (event): its slot shines (which one, not what it says)
  const babelGoldenWord = useBabelStore((st) => st.goldenWord);
  // The floor's golden words (one; Diana three or five): the same
  const targetWords = useBabelStore((st) => st.targetWords);
  // Ladrón: the word about to go trembles · Mano fría: its words, frosted
  const thiefWarn = useBabelStore((st) => st.thiefWarn);
  const coldWords = useBabelStore((st) => st.coldWords);
  // Rima / Anagramista: the words still to find that would pay now
  const lastWord = useBabelStore((st) => st.lastWord ?? null);
  const babelCards = useBabelStore((st) => st.cards);
  const cueWords = useMemo(() => {
    if (!isBabel || !lastWord) return null;
    const e = computeEffects(babelCards);
    if (e.rhymeMultiplier <= 1 && e.anagramMultiplier <= 1) return null;
    // (Anagramista: the same letters as any word found on the floor)
    const sortedFound = new Set(
      typedWords.filter((w) => w.guessed).map((w) => [...w.word].sort().join("")),
    );
    const out = new Set<string>();
    for (const w of typedWords) {
      if (w.guessed || w.word === lastWord) continue;
      // (Dominó: it starts with the letter the last one ended with)
      const rhymes = e.rhymeMultiplier > 1 && dominoes(lastWord, w.word);
      const anagram = e.anagramMultiplier > 1 && sortedFound.has([...w.word].sort().join(""));
      if (rhymes || anagram) out.add(w.word);
    }
    return out.size ? out : null;
  }, [isBabel, lastWord, babelCards, typedWords]);
  const baseWords = useMemo(
    () =>
      (isArcade || isDaily) && goldenWords.length > 0
        ? typedWords.map((w) => (goldenWords.includes(w.word) ? { ...w, golden: true, bonus: goldenPrize } : w))
        : isBabel &&
      (stolenWords.length > 0 ||
        babelGoldenWord ||
        targetWords?.length ||
        thiefWarn ||
        cueWords ||
        coldWords.length > 0)
        ? typedWords.map((w) =>
            stolenWords.includes(w.word)
              ? { ...w, guessed: false, guessedByName: undefined, stolen: true }
              : {
                  ...w,
                  ...(targetWords?.includes(w.word)
                    ? { golden: true, bonus: goldenPrize }
                    : w.word === babelGoldenWord
                      ? { golden: true }
                      : {}),
                  ...(w.word === thiefWarn && w.guessed ? { warned: true } : {}),
                  ...(coldWords.includes(w.word) && w.guessed ? { cold: true } : {}),
                  ...(cueWords?.has(w.word) && !w.guessed ? { cue: true } : {}),
                },
          )
        : typedWords,
    [isArcade, isDaily, goldenWords, goldenPrize, isBabel, stolenWords, babelGoldenWord, targetWords, thiefWarn, coldWords, cueWords, typedWords],
  );
  // (golden hints: their words' prize, their letters gold)
  const words = useMemo(
    () =>
      goldWords.length === 0
        ? baseWords
        : baseWords.map((w) =>
            goldWords.includes(w.word) && !w.golden
              ? {
                  ...w,
                  bonus: goldHintPrize,
                  goldHintAt: goldHints.filter((h) => h.word === w.word).map((h) => h.index),
                }
              : w,
          ),
    [baseWords, goldWords, goldHints, goldHintPrize],
  );
  const correctWords = useMemo(
    () =>
      isBabel && stolenWords.length > 0
        ? typedCorrectWords.filter((w) => !stolenWords.includes(w))
        : typedCorrectWords,
    [isBabel, stolenWords, typedCorrectWords],
  );
  const allWordsFound = words.length > 0 && words.every((w) => w.guessed);
  useEffect(() => {
    if (allWordsFound && doneAt === null && rawTimeLeft > 0) setDoneAt(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allWordsFound]);
  const gameEngine = useGameEngine();

  // Calcular estadísticas del nivel usando GameEngine
  const levelStats = useMemo(() => {
    return gameEngine.getCurrentLevelStats(
      possibleWords,
      correctWords,
      objectivePct,
      [
        { words: goldenWords, extra: goldenPrize },
        { words: arcadeGoldWords, extra: goldHintPrize },
      ],
    );
  }, [possibleWords, correctWords, gameEngine, objectivePct, goldenWords, arcadeGoldWords, goldenPrize, goldHintPrize]);
  // What the golden words and their golden hints' words added on top of
  // their letters (their prizes)
  const goldenExtra = useMemo(
    () =>
      correctWords.reduce(
        (sum, w) =>
          sum + (goldenWords.includes(w) ? goldenPrize : arcadeGoldWords.includes(w) ? goldHintPrize : 0),
        0,
      ),
    [goldenWords, arcadeGoldWords, correctWords, goldenPrize, goldHintPrize],
  );


  // Peaje: the words with a letter showing on this screen (the gift letter,
  // hints, cards'; not Regalo inesperado's), read when a word scores
  const hintedWordsRef = useRef<string[]>([]);
  // …and every letter on view, for LEXIO's letters and the ones for words
  // found (they don't land on a letter already there)
  const hintViewRef = useRef<HintView>({ shown: [], secretLetters: "" });
  // BABEL floor: points with the cards, boss, climbing, time by words
  const babel = useBabelFloor({
    hintedWords: hintedWordsRef,
    hintView: hintViewRef,
    active: isBabel,
    // Room players only show the host's floor
    observer: isPlayer,
    words,
    possibleWords,
    goalPoints: levelStats.goalPoints,
    timeLeftMs: timeLeft,
    durationMs,
    timeUp: percentage === 0,
    inputWord,
    handleKeyDown,
    clearInput,
  });
  // BABEL: climbed (SUBIR / CONQUISTAR): the clock stops while its sign
  // crosses the screen
  useEffect(() => {
    if (babel.ending === "done" && doneAt === null) setDoneAt(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [babel.ending]);

  const rawShuffledWordObject = useShuffledWord(
    randomWord,
    gameMechanics,
    (isBabel && babel.shuffleMs) || levelConfig.shuffleIntervalMs,
    percentage > 0 && !isDaily,
    possibleWords,
    lastLevelWords,
    levelsToAdvance,
    effectiveVolume,
    isArcade && !isMulti,
  );
  // BABEL: the floor's special tiles marked on the board (×2, $, +2 s)
  const specialTiles = useBabelStore((st) => st.specialTiles);
  const shuffledWordObject = useMemo(
    () =>
      isDaily
        ? daily.tiles
        : isBabel
          ? markSpecialTiles(rawShuffledWordObject, specialTiles)
          : rawShuffledWordObject,
    [isDaily, daily.tiles, isBabel, rawShuffledWordObject, specialTiles],
  );

  // Host multijugador: los móviles muestran exactamente sus letras
  const isMultiHost = players === "multi" && role === "host";
  // Room without main screen: the host plays from this device like a player
  const hostPlays = useGameStore((s) => s.hostPlays) && isMultiHost;
  const rtRoundId = rtRound?.id ?? null;
  const board = useMemo<RtBoard | null>(
    () =>
      isMultiHost && rtRoundId && shuffledWordObject.length > 0
        ? {
            round_id: rtRoundId,
            letters: shuffledWordObject,
            mechanics: gameMechanics,
            show_letters_percentage: showLettersPercentage,
            level,
            difficulty: dbDifficulty(gameMode.id, gameDifficulty),
            daily_original_difficulty:
              gameMode.id === "daily" ? gameDifficulty : null,
            host_plays: hostPlays,
          }
        : null,
    [
      isMultiHost,
      hostPlays,
      rtRoundId,
      shuffledWordObject,
      gameMechanics,
      showLettersPercentage,
      level,
      gameDifficulty,
      gameMode.id,
    ],
  );
  // Reenviar también en cuanto alguien (re)conecta
  const onlineKeys = useRoomRealtimeStore((s) =>
    Object.keys(s.online).sort().join(","),
  );
  useEffect(() => {
    if (!board) return;
    roomRealtime.sendBoard(board);
    const id = setInterval(
      () => roomRealtime.sendBoard(board),
      BOARD_RESEND_MS,
    );
    return () => clearInterval(id);
  }, [board, onlineKeys]);

  const { currentPoints, levelPoints, hasReachedGoal } = levelStats;
  // What the HUD shows: BABEL counts the cards' multipliers (and the boss
  // its life)
  const goalPoints = isBabel ? babel.goal : levelStats.goalPoints;
  const shownPoints = isBabel ? babel.points : currentPoints;
  const correctWordsPoints = useCallback(() => shownPoints, [shownPoints]);

  /** A word's letters, with nothing else */
  const letterPoints = useMemo(() => {
    const points = getLanguageConstants(playLanguage).POINTS_PER_LETTER as Record<string, number>;
    return (w: string) => w.split("").reduce((sum, l) => sum + (points[l] ?? 0), 0);
  }, [playLanguage]);
  // Points of each word (its row shows them): BABEL with the cards
  const wordPoints = useMemo(() => {
    const POINTS_PER_LETTER = getLanguageConstants(playLanguage)
      .POINTS_PER_LETTER as Record<string, number>;
    const effects = withBoard(computeEffects(babelCards), randomWord ?? "", POINTS_PER_LETTER);
    return (w: string) =>
      isBabel
        ? babelWordPoints(w, POINTS_PER_LETTER, effects) +
          // (golden words and golden hints' words: their prize)
          (targetWords?.includes(w) ? goldenPrize : goldWords.includes(w) ? goldHintPrize : 0)
        : w.split("").reduce((sum, l) => sum + (POINTS_PER_LETTER[l] ?? 0), 0) +
          // (INFINITO's golden words and their golden hints' words: their
          // prize; MODO LEXIO multiplies it too)
          (goldenWords.includes(w) ? goldenPrize : arcadeGoldWords.includes(w) ? goldHintPrize : 0);
  }, [isBabel, babelCards, playLanguage, randomWord, goldenWords, arcadeGoldWords, goldenPrize, goldHintPrize, targetWords, goldWords]);
  const babelStormSeconds = useMemo(
    () => (isBabel ? computeEffects(babelCards).lightningSeconds : 0),
    [isBabel, babelCards],
  );
  // Tormenta with Tijeras: two strikes
  const babelStrikes = useMemo(
    () => (isBabel ? computeEffects(babelCards).lightningStrikes : 3),
    [isBabel, babelCards],
  );

  // INFINITO arcade: the LEXIO bar, MODO LEXIO and the hint letters (rooms:
  // the host's, charged by everyone's words; the phones show what it sends)
  const xLetter = useMemo(
    () => shuffledWordObject.find((l) => l.isLexioX)?.letter ?? null,
    [shuffledWordObject],
  );
  // No hint shows the hidden tile's letter nor the fake one's
  const arcadeSecretLetters = useMemo(
    () =>
      [
        ...new Set(
          shuffledWordObject
            .filter((l) => l.isFake || (l.isHidden && gameMechanics.hidden))
            .map((l) => l.letter.toLowerCase()),
        ),
      ]
        .sort()
        .join(""),
    [shuffledWordObject, gameMechanics.hidden],
  );
  // The gift letter alone (every mode): the other hints don't land on it
  // (INFINITO and BABEL: fewer words show it the more people play)
  const giftShare = isBabel ? babel.giftFactor : isArcade ? hintShare(groupPlayers) : 1;
  const giftLetters = useGiftLetters(
    shuffledWordObject,
    words,
    gameMechanics.hidden,
    giftShare,
  );
  const babelGift = isBabel ? giftLetters : NO_HINTS;
  // BABEL: a hint letter after a while without a word
  // (an elite's fog by thirds of the list: its words can't show a hint;
  // see WordList)
  const babelFoggedWords = useMemo(() => {
    const fog = babel.fogColumns;
    if (!isBabel || (Array.isArray(fog) ? fog.length === 0 : !fog)) return undefined;
    return words
      .filter((_, i) => {
        const c = wordColumn(i, words.length);
        return Array.isArray(fog) ? fog.includes(c) : c >= WORDLIST_COLUMNS - fog;
      })
      .map((w) => w.word);
  }, [isBabel, babel.fogColumns, words]);
  const babelFx = useMemo(() => computeEffects(babelCards), [babelCards]);
  // Cazador: the longest word shows its first letter · Diana: its shining
  // words too (never a secret letter: the first one that isn't)
  const pushedNow = useBabelStore((st) => st.pushedWords ?? null);
  const eventTier = useBabelStore((st) => st.eventTier);
  const cardHints = useMemo(() => {
    if (!isBabel) return [];
    const picked: string[] = [];
    // (Cazador: a longest word still to find, the first in alphabetical
    // order, so every screen of a room shows the same; none once one is
    // found: its reward is gone)
    if (babelFx.hunterSeconds) {
      const longest = possibleWords.reduce((m, w) => Math.max(m, w.length), 0);
      const open = words.filter((w) => w.word.length === longest);
      const word = open.some((w) => w.guessed)
        ? undefined
        : open.map((w) => w.word).sort()[0];
      if (word) picked.push(word);
    }
    // (Diana's golden words; the floor's one alone doesn't)
    if (babelFx.targetReveal) for (const w of targetWords ?? []) if (!picked.includes(w)) picked.push(w);
    const secret = new Set(arcadeSecretLetters.toLowerCase());
    const firstOpen = picked.flatMap((word) => {
      const index = [...word].findIndex((l) => !secret.has(l));
      return index < 0 ? [] : [{ word, index }];
    });
    // Empujón: its words' first letters, one or two by the event's medal
    // (never a secret one: the first that aren't)
    const pushedHints = (pushedNow ?? []).flatMap((word) =>
      [...word]
        .map((l, index) => ({ word, index, l }))
        .filter(({ l }) => !secret.has(l))
        .slice(0, eventPower("pushLetters", eventTier))
        .map(({ word: w, index }) => ({ word: w, index })),
    );
    // Golden hints (the golden words found gave them; never a secret letter)
    const golden = allowedHints(babelGoldHints ?? [], secret);
    // SALVAVIDAS (modes/lifeline)
    const saving = allowedHints(babelLifeline ?? [], secret);
    return [...firstOpen, ...pushedHints, ...golden, ...saving];
  }, [isBabel, babelFx.hunterSeconds, babelFx.targetReveal, possibleWords, words, targetWords, arcadeSecretLetters, pushedNow, eventTier, babelGoldHints, babelLifeline]);
  // Primer vistazo: the longest word (the list's last) shows its first two
  // letters and its last one, and some at random (seeded by the board: every
  // screen the same) their first two
  const firstLookHints = useMemo(() => {
    const firstLook: Hint[] = [];
    if (!isBabel || babelFx.firstLookWords <= 0 || possibleWords.length === 0) return firstLook;
    const secret = new Set(arcadeSecretLetters.toLowerCase());
    const sorted = [...possibleWords].sort((a, b) => a.length - b.length || a.localeCompare(b));
    const last = sorted[sorted.length - 1];
    const rand = seeded(`look:${sorted.join(",")}`);
    const others = sorted
      .slice(0, -1)
      .map((w) => ({ w, r: rand() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, babelFx.firstLookWords)
      .map(({ w }) => w);
    const places = (word: string) => (word === last ? [0, 1, word.length - 1] : [0, 1]);
    for (const word of [last, ...others])
      for (const index of places(word))
        if (!secret.has(word[index])) firstLook.push({ word, index });
    return firstLook;
  }, [isBabel, babelFx.firstLookWords, possibleWords, arcadeSecretLetters]);
  // LEXIO (always on in BABEL): the letters its steps showed (never a
  // secret one)
  const babelLexio = useBabelStore((st) => (isBabel ? st.lexio : null));
  const lexioHints = useMemo(
    () => allowedHints(babelLexio?.hints ?? [], new Set(arcadeSecretLetters.toLowerCase())),
    [babelLexio?.hints, arcadeSecretLetters],
  );
  // (what the list shows already: no hint by time lands on it. Only the
  // letters every screen of a room works out alone from the board, the
  // gift's and Primer vistazo's: the hint is seeded, and letters that come
  // through the room (LEXIO's, cards') can reach a phone a moment late, so
  // each screen would pick another one. Those avoid the time hints
  // instead: the host picks them, see useBabelFloor's hintView)
  const babelShownBefore = useMemo(
    () => [...babelGift, ...firstLookHints],
    [babelGift, firstLookHints],
  );
  const babelPatronHints = useBabelStore((st) => (isBabel ? st.patronHints : 0));
  const idleHints = useIdleHints({
    // (not while the whole list is in the fog: they couldn't be seen)
    // (Venda: none)
    enabled: isBabel && !babel.hideWordLengths && !babelFx.noIdleHints,
    over: doneAt !== null || percentage === 0 || !!babel.ending,
    possibleWords,
    correctWords,
    secretLetters: arcadeSecretLetters,
    blockedWords: babelFoggedWords,
    // Brújula: sooner, and more a floor
    everyMs: babelFx.idleHintMs || undefined,
    // (many players: fewer)
    maxHints: babelFx.idleHintMax || shareOf(IDLE_MAX_HINTS, hintShare(groupPlayers)),
    steady: babelFx.idleHintSteady,
    // Mecenas: its letters as the floor starts (counted then, see prepareFloor)
    startHints: babelPatronHints,
    alsoShown: babelShownBefore,
  });
  // Rooms: the presents are everybody's (modes/babel/gifts): the taps go
  // with the run. null: alone, or a host with an older app
  const giftTaps = useBabelStore((st) => (isBabel && players === "multi" ? (st.giftTaps ?? null) : null));
  const roomGifts = useBabelStore((st) => st.gifts ?? NO_HINTS);
  const sharedGifts = giftTaps !== null;
  // Taps given on this screen to each wrapped letter ("word:index"); a new
  // board, none. (In a room, on top of the run's until the host answers)
  const [myTaps, setMyTaps] = useState<Record<string, number>>({});
  const surpriseBoard = possibleWords.join(",");
  useEffect(() => setMyTaps((prev) => (Object.keys(prev).length ? {} : prev)), [surpriseBoard]);
  const taps = useMemo(() => {
    if (!giftTaps) return myTaps;
    const all = { ...giftTaps };
    for (const [k, n] of Object.entries(myTaps)) all[k] = Math.max(all[k] ?? 0, n);
    return all;
  }, [giftTaps, myTaps]);
  // Rooms with Regalo inesperado: some of the letters LEXIO and the time give
  // come wrapped too. (Without the card, no presents at all: nobody knew where
  // they came from; asked for by the user)
  const hasPresents = babelFx.surpriseEveryMs > 0;
  const received = useMemo(() => {
    const all = [...lexioHints, ...idleHints];
    return sharedGifts && hasPresents
      ? splitWrapped(all, (key) => hintLayers(key, groupPlayers), taps)
      : { open: all, wrapped: [] };
  }, [lexioHints, idleHints, sharedGifts, hasPresents, groupPlayers, taps]);
  const babelHints = useMemo(
    () => [...cardHints, ...firstLookHints, ...received.open],
    [cardHints, firstLookHints, received.open],
  );
  // (everything on the board, wrapped or not: no other hint lands there)
  const babelShown = useMemo(
    () => [...babelGift, ...babelHints, ...received.wrapped, ...(sharedGifts ? roomGifts : [])],
    [babelGift, babelHints, received.wrapped, sharedGifts, roomGifts],
  );
  // Regalo inesperado: every so often a wrapped letter lands on a missing
  // word (not one in the fog); a tap opens it (then it is one more hint).
  // Some come wrapped twice or three times: two or three taps; on a
  // computer, Space opens the oldest. More often on bigger boards. In a
  // room the host draws them for everyone
  const surpriseHints = useIdleHints({
    enabled: isBabel && hasPresents && !(sharedGifts && isPlayer),
    over: doneAt !== null || percentage === 0 || !!babel.ending,
    possibleWords,
    correctWords,
    secretLetters: arcadeSecretLetters,
    blockedWords: babelFoggedWords,
    everyMs: surpriseEveryMs(babelFx.surpriseEveryMs, possibleWords.length),
    maxHints: Infinity,
    steady: true,
    random: true,
    alsoShown: babelShown,
  });
  const lastSurprise = surpriseHints[surpriseHints.length - 1];
  useEffect(() => {
    if (!sharedGifts || isPlayer || !lastSurprise) return;
    const st = useBabelStore.getState();
    st.patch({ gifts: uniqueHints([...(st.gifts ?? []), lastSurprise]) });
  }, [sharedGifts, isPlayer, lastSurprise]);
  const surprise = useMemo(() => {
    const own = splitWrapped(
      sharedGifts ? roomGifts : surpriseHints,
      (key) => giftLayers(key, sharedGifts ? groupPlayers : 1),
      taps,
    );
    return { opened: own.open, wrapped: [...received.wrapped, ...own.wrapped] };
  }, [sharedGifts, roomGifts, surpriseHints, groupPlayers, taps, received.wrapped]);
  // The first presents of a room say what they are (device)
  const anyShared = sharedGifts && surprise.wrapped.length > 0;
  useEffect(() => {
    if (!anyShared) return;
    try {
      const seen = Number(localStorage.getItem(GIFTS_SEEN_KEY) ?? 0);
      if (seen >= GIFTS_EXPLAINED) return;
      localStorage.setItem(GIFTS_SEEN_KEY, String(seen + 1));
    } catch {
      /* no storage: explain every time */
    }
    showToast(i18n.t("babel.giftsIntro"), "info", 4000);
  }, [anyShared, i18n]);
  const tapsRef = useRef(taps);
  tapsRef.current = taps;
  const unwrap = useCallback(
    (word: string, index: number) => {
      const key = giftKey({ word, index });
      const n = (tapsRef.current[key] ?? 0) + 1;
      setMyTaps((prev) => ({ ...prev, [key]: Math.max(n, (prev[key] ?? 0) + 1) }));
      if (sharedGifts) sendBabelAction({ type: "unwrap", word, index });
    },
    [sharedGifts],
  );
  // (a computer: Space, never part of a word, opens the oldest one a
  // layer; the hand stays on the keyboard)
  const oldestWrapped = surprise.wrapped[0];
  useEffect(() => {
    if (!oldestWrapped) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("[role=dialog]") || el?.tagName === "BUTTON") return;
      e.preventDefault();
      unwrap(oldestWrapped.word, oldestWrapped.index);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [oldestWrapped, unwrap]);
  const babelView = useMemo(
    () => ({
      ...babel,
      hints: babelHints,
      wrapped: surprise.wrapped,
      openedGifts: surprise.opened,
      onUnwrap: unwrap,
    }),
    [babel, babelHints, surprise.wrapped, surprise.opened, unwrap],
  );
  const arcadeRound = useArcadeRound({
    enabled: isArcade && !isPlayer,
    players: groupPlayers,
    correctWords,
    possibleWords,
    xLetter,
    goalReached: hasReachedGoal,
    startedAt,
    over: doneAt !== null || percentage === 0,
    wordPoints,
    effects: arcadeFx,
    secretLetters: arcadeSecretLetters,
    alsoShown: giftLetters,
    goldenWords,
    onGoldHints: setArcadeGoldHints,
    // The perfect prize of the level before: word starts (by this board)
    perfectStarts: arcadePerfectNext ? perfectHintsFor(possibleWords.length) : 0,
    lifeline: isArcade && lifelineDue(timeLeft, hasReachedGoal),
  });
  // Rooms, host: the bar goes to the phones
  const isRoomArcadeHost = isArcade && isMulti && role === "host";
  useEffect(() => {
    if (!isRoomArcadeHost || !rtRound?.id) return;
    useArcadeStore.setState({
      live: {
        round_id: rtRound.id,
        fill: arcadeRound.fill,
        combo: arcadeRound.combo,
        mode: arcadeRound.mode,
        superFill: arcadeRound.superFill,
        hints: arcadeRound.hints,
        lexioWords: arcadeRound.lexioWords,
        lexioTiers: arcadeRound.lexioTiers,
        goldHints: arcadeRound.goldHints,
        lifeline: arcadeRound.lifeline,
        clockFx: arcadeRound.clockFx,
        bonus: arcadeRoundBonus,
      },
    });
  }, [
    isRoomArcadeHost,
    rtRound?.id,
    arcadeRound.fill,
    arcadeRound.combo,
    arcadeRound.mode,
    arcadeRound.superFill,
    arcadeRound.hints,
    arcadeRound.lexioWords,
    arcadeRound.lexioTiers,
    arcadeRound.goldHints,
    arcadeRound.lifeline,
    arcadeRound.clockFx,
    arcadeRoundBonus,
  ]);
  // …and a phone's word that isn't on the board takes the seconds (CRISTAL)
  const wrongWordRef = useRef(arcadeRound.wrongWord);
  wrongWordRef.current = arcadeRound.wrongWord;
  useEffect(() => {
    if (!isRoomArcadeHost) return;
    setArcadeActionHandler((_from, action) => {
      if (action.type === "wrong") wrongWordRef.current();
    });
    return () => setArcadeActionHandler(null);
  }, [isRoomArcadeHost]);
  // BABEL: LEXIO's bar and steps, from the run (every screen of a room)
  const babelGoalReached = isBabel && babel.goalReached;
  const babelLexioRound = useMemo<ArcadeRoundState | null>(() => {
    if (!isBabel || !babelLexio) return null;
    const now = Date.now();
    const mode =
      babelLexio.mode && babelLexio.mode.until > now
        ? {
            ...babelLexio.mode,
            multiplier: babelLexioMultiplier(
              babelLexio.mode.tier ?? 1,
              babelGoalReached,
              babelFx.lexioMultBonus,
            ),
          }
        : null;
    return {
      fill: babelLexio.fill,
      combo:
        babelLexio.lastWordAt !== null && now - babelLexio.lastWordAt <= babelLexio.comboMs
          ? babelLexio.combo
          : 0,
      mode,
      superFill: mode ? babelLexio.superFill : 0,
      hints: babelHints,
      lexioWords: babelLexio.words,
      lexioTiers: babelLexio.tiers,
      lexioExtra: 0,
      goldExtra: 0,
      goldHints: babelGoldHints ?? NO_HINTS,
      lifeline: !!babelLifeline?.length,
      clockFx: null,
      wrongWord: () => {},
    };
    // (timeLeft: the combo and the step end as the clock ticks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBabel, babelLexio, babelGoalReached, babelFx.lexioMultBonus, babelHints, babelGoldHints, babelLifeline, timeLeft]);
  // What the screen shows: phones, the host's bar
  const shownArcadeRound = useMemo<ArcadeRoundState>(
    () =>
      babelLexioRound
        ? babelLexioRound
        : !isPlayer
        ? arcadeRound
        : {
            fill: arcadeLive?.fill ?? 0,
            combo: arcadeLive?.combo ?? 0,
            mode: arcadeLive?.mode && arcadeLive.mode.until > Date.now() ? arcadeLive.mode : null,
            superFill: arcadeLive?.superFill ?? 0,
            hints: arcadeLive?.hints ?? [],
            lexioWords: arcadeLive?.lexioWords ?? {},
            lexioTiers: arcadeLive?.lexioTiers ?? {},
            lexioExtra: 0,
            goldExtra: 0,
            goldHints: arcadeLive?.goldHints ?? NO_HINTS,
            lifeline: arcadeLive?.lifeline,
            clockFx: arcadeLive?.clockFx ?? null,
            wrongWord: () => sendArcadeAction({ type: "wrong" }),
          },
    [isPlayer, arcadeRound, arcadeLive, babelLexioRound],
  );
  const viewArcadeRound = isArcade || babelLexioRound ? shownArcadeRound : undefined;
  // The gift letter (every mode) on the host's own board (the one that
  // scores: the host's screen, or its phone when it plays too), with the
  // mode's hints. Room phones work out their own from the board they get
  const hostHints = useGiftHints(
    shuffledWordObject,
    words,
    // (the daily's gift letters come with its board, like its other hints)
    isDaily ? daily.hints : (viewArcadeRound?.hints ?? (isBabel ? babelHints : undefined)),
    gameMechanics.hidden,
    isDaily ? 0 : giftShare,
  );
  hintedWordsRef.current = isBabel ? hostHints.map((h) => h.word) : [];
  hintViewRef.current = isBabel
    ? {
        shown: surprise.wrapped.length ? [...hostHints, ...surprise.wrapped] : hostHints,
        secretLetters: arcadeSecretLetters,
        blockedWords: babelFoggedWords,
        listHidden: !!babel.hideWordLengths,
      }
    : { shown: [], secretLetters: "" };
  // A step of MODO LEXIO starts: while its sign crosses the screen this device's
  // clock stops (rooms: every phone its own, when it sees it), then goes on
  // from there (coming down a step there is no sign)
  const lexioSince = shownArcadeRound.mode?.since;
  const lastLexioSince = useRef(lexioSince);
  const lastLexioTier = useRef(0);
  const clockEndRef = useRef(0);
  clockEndRef.current = startedAt + durationMs;
  useEffect(() => {
    if (lexioSince === lastLexioSince.current) return;
    lastLexioSince.current = lexioSince;
    const tier = shownArcadeRound.mode?.tier ?? 0;
    const down = tier < lastLexioTier.current;
    lastLexioTier.current = tier;
    if (!isArcade || lexioSince === undefined || down || doneAt !== null) return;
    const signMs = lexioSignMs(!!shownArcadeRound.mode?.sign);
    const now = Date.now();
    const leftMs = Math.max(0, clockEndRef.current - now);
    if (leftMs <= 0) return;
    useArcadeStore.setState({ lexioPause: { until: now + signMs, leftMs } });
    setLexioShiftMs((ms) => ms + signMs);
    const id = setTimeout(() => useArcadeStore.setState({ lexioPause: null }), signMs);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lexioSince]);
  useEffect(() => () => useArcadeStore.setState({ lexioPause: null }), []);
  // MODO LEXIO: the music gets stronger while it lasts (SÚPER LEXIO, more;
  // it comes in with its stinger)
  const lexioTierNow = shownArcadeRound.mode?.tier ?? (shownArcadeRound.mode ? 1 : 0);
  const lexioLevel = Math.min(2, lexioTierNow);
  const lexioSigned = !!shownArcadeRound.mode?.sign;
  useEffect(() => {
    setMusicBoost(lexioLevel as 0 | 1 | 2);
  }, [lexioLevel]);
  // (the stinger with the big sign: the level's first SÚPER LEXIO, HIPER LEXIO)
  useEffect(() => {
    if (lexioSigned && lexioSince !== undefined) sfx("superLexio");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lexioSince]);
  useEffect(() => () => setMusicBoost(false), []);
  const arcadeExtraRef = useRef(0);
  arcadeExtraRef.current = arcadeRound.lexioExtra;
  const arcadeGoldRef = useRef(0);
  arcadeGoldRef.current = arcadeRound.goldExtra;
  const arcadeScoresRef = useRef<WordScores>({});
  arcadeScoresRef.current = useMemo(
    () =>
      isArcade
        ? arcadeWordScores(correctWords, wordPoints, arcadeRound.lexioWords, goldenWords, {
            letters: letterPoints,
            tiers: arcadeRound.lexioTiers,
            // (every board has an X tile: it only doubles with FICHA DE ORO)
            tile: arcadeFx.xDouble ? xLetter : null,
            goldHints: arcadeRound.goldHints,
          })
        : {},
    [isArcade, correctWords, wordPoints, letterPoints, arcadeRound.lexioWords, arcadeRound.lexioTiers, arcadeRound.goldHints, goldenWords, xLetter, arcadeFx.xDouble],
  );
  const arcadeWrongWord = arcadeRound.wrongWord;

  // (RELOJ VORAZ: one of the board's longest words found)
  const arcadeLongestFound = useMemo(() => {
    const longest = Math.max(0, ...possibleWords.map((w) => w.length));
    return correctWords.some((w) => w.length >= longest);
  }, [possibleWords, correctWords]);

  const [hasPlayedGoalSound, setHasPlayedGoalSound] = useState(false);
  const [hasPlayedRevealSound, setHasPlayedRevealSound] = useState(false);
  const hasCalledEndOfLevelRef = useRef(false);
  const isEndingLevelRef = useRef<boolean>(false);
  const wordsRef = useRef(words);


  useEffect(() => {
    wordsRef.current = words;
    // (the round in play goes to the history if the page closes)
    noteLiveWords(words);
  }, [words]);

  // History (solo): the round's clock and challenges, to time each word
  // found; when the letters show, the hints, MODO LEXIO and the points
  const roundTags = useMemo(() => {
    const tags: string[] = Object.entries(gameMechanics)
      .filter(([, on]) => on)
      .map(([key]) => key);
    if (isArcade) {
      tags.push(...arcadeEra.rules.good.map((id) => `+${id}`), ...arcadeEra.rules.bad.map((id) => `-${id}`));
    }
    if (isBabel) {
      const st = useBabelStore.getState();
      if (st.bonusFloor) tags.push("bonus");
      else if (st.floor >= BOSS_FLOOR && st.bossId) tags.push(`boss:${st.bossId}`);
      else if (st.elite) tags.push("elite");
    }
    return tags.join(",");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameMechanics, isArcade, isBabel, arcadeEra.rules, randomWord]);
  useEffect(() => {
    if (mode !== "game") return;
    noteRoundClock(mountedAt, randomWord, startedAt, durationMs, roundTags ? roundTags.split(",") : []);
  }, [mode, mountedAt, randomWord, startedAt, durationMs, roundTags]);
  const lettersShowing = percentage > 0 && percentage <= showLettersPercentage;
  useEffect(() => {
    if (mode === "game" && lettersShowing && doneAt === null) noteReveal();
  }, [mode, lettersShowing, doneAt]);
  useEffect(() => {
    if (mode === "game") noteHints(hostHints);
  }, [mode, hostHints]);
  const babelFloorLexio = useBabelStore((st) => (isBabel ? st.floorLexio : 0));
  const lexioOn = isArcade || !!babelLexioRound;
  useEffect(() => {
    if (mode !== "game" || !lexioOn) return;
    noteLexio({
      mode: shownArcadeRound.mode,
      fill: shownArcadeRound.fill,
      tiers: shownArcadeRound.lexioTiers,
      extra: isBabel ? babelFloorLexio : arcadeRound.lexioExtra,
      gold: isBabel ? 0 : arcadeRound.goldExtra,
    });
  }, [
    mode,
    lexioOn,
    isBabel,
    shownArcadeRound.mode,
    shownArcadeRound.fill,
    shownArcadeRound.lexioTiers,
    babelFloorLexio,
    arcadeRound.lexioExtra,
    arcadeRound.goldExtra,
  ]);
  useEffect(() => {
    if (mode === "game") noteRoundPoints(shownPoints);
  }, [mode, shownPoints]);
  const babelScores = useBabelStore((st) => (isBabel ? st.wordScores : null));
  useEffect(() => {
    if (mode !== "game") return;
    noteWordScores(
      isArcade
        ? arcadeScoresRef.current
        : (babelScores ?? Object.fromEntries(correctWords.map((w) => [w, { p: wordPoints(w) }]))),
    );
  }, [mode, isArcade, babelScores, correctWords, wordPoints, arcadeRound.lexioWords]);

  // Resetear la bandera al entrar en modo game (nueva ronda)
  useEffect(() => {
    if (mode === "game") {
      isEndingLevelRef.current = false;
      hasCalledEndOfLevelRef.current = false;
    }
  }, [mode]);

  const hitAudioRef = useRef<HTMLAudioElement | null>(null);
  const goalAudioRef = useRef<HTMLAudioElement | null>(null);
  const revealAudioRef = useRef<HTMLAudioElement | null>(null);
  const endAudioRef = useRef<HTMLAudioElement | null>(null);

  const updateLastLevelWordsAndPoints = useCallback(() => {
    setTotalPoints((prev) => prev + currentPoints);
    setLastLevelWords(words);
  }, [currentPoints, setTotalPoints, setLastLevelWords, words]);

  const updateHighscoreDB = useCallback(
    async (finalPoints: number) => {
      try {
        const createdAt = new Date().toISOString();
        const language = playLanguage;
        const { error } = await insertScoreWithNextId(
          soloPlayName(),
          finalPoints,
          level,
          gameDifficulty,
          language,
          createdAt,
          numberOfRounds,
          numberOfPerfectRounds,
        );
        if (error) throw error;
      } catch (error) {
        console.error("Error inserting highscore:", error);
      }
    },
    [
      playerName,
      level,
      gameDifficulty,
      playLanguage,
      numberOfRounds,
      numberOfPerfectRounds,
    ],
  );

  const hasCompletedLevel = useCallback(async () => {
    // En multijugador el host comprueba con las palabras del servidor
    if (players === "multi" && role === "host") {
      await roomRealtime.resync();
      const serverCorrect = selectCurrentRoundWords(
        useRoomRealtimeStore.getState(),
      ).map((w) => w.word);
      const merged = Array.from(new Set([...serverCorrect, ...correctWords]));
      const serverStats = gameEngine.getCurrentLevelStats(
        possibleWords,
        merged,
        objectivePct,
        [
          { words: goldenWords, extra: goldenPrize },
          { words: arcadeGoldWords, extra: goldHintPrize },
        ],
      );
      return serverStats.hasReachedGoal || serverStats.isPerfect;
    }

    return hasReachedGoal || levelStats.isPerfect;
  }, [
    hasReachedGoal,
    levelStats.isPerfect,
    players,
    role,
    gameEngine,
    possibleWords,
    correctWords,
    objectivePct,
    goldenWords,
    arcadeGoldWords,
    goldenPrize,
    goldHintPrize,
  ]);

  const advanceToNextLevel = useCallback(
    (levelsAdded: number) => {
      setLevelsToAdvance(levelsAdded);
      setLevel((prev: number) => prev + levelsAdded);
      setLastRoundPoints(currentPoints);
      updateLastLevelWordsAndPoints();
      setMode("lobby");
      setPreviousRoundsWords((prevWords) => [...prevWords, randomWord]);
    },
    [
      setLevelsToAdvance,
      setLevel,
      setLastRoundPoints,
      currentPoints,
      updateLastLevelWordsAndPoints,
      setMode,
      randomWord,
      setPreviousRoundsWords,
    ],
  );

  // Daily challenge: seconds until the last word found (it breaks the
  // ranking's ties), and the game as it goes, kept on the device: left
  // halfway it counts as it was (modes/daily/live)
  const dailySecondsRef = useRef(0);
  const dailyFoundRef = useRef(0);
  if (isDaily && correctWords.length > dailyFoundRef.current) {
    dailyFoundRef.current = correctWords.length;
    dailySecondsRef.current = Math.min(
      gameTime,
      Math.max(0, Math.ceil((Date.now() - startedAt) / 1000)),
    );
  }
  const dailyScore = useCallback(
    (score: number, perfect: boolean) => ({
      name: soloPlayName(),
      score,
      challenge_number: currentChallengeNumber!,
      time_elapsed: dailySecondsRef.current,
      language: playLanguage,
      perfects: perfect ? 1 : 0,
      board: true as const,
      created_at: new Date().toISOString(),
    }),
    [currentChallengeNumber, playLanguage],
  );
  useEffect(() => {
    if (!isDaily || mode !== "game" || hasCalledEndOfLevelRef.current) return;
    noteLiveDaily(dailyScore(currentPoints, false), startedAt + durationMs);
  }, [isDaily, mode, dailyScore, currentPoints, startedAt, durationMs]);

  const endGameAndSaveScore = useCallback(
    (finalPoints: number) => {
      updateLastLevelWordsAndPoints();
      if (players === "single") {
        if (gameMode.ranking === "daily") {
          useGameStore.setState({ dailySeconds: dailySecondsRef.current, dailySaved: null });
          clearLiveDaily();
          // (what it answers, the end screen shows: the place, or practice)
          saveDailyChallengeScore(dailyScore(finalPoints, allWordsFound))
            .then(({ data, error }) => {
              if (error) throw error;
              useGameStore.getState().setDailySaved(data);
            })
            .catch((error) => {
              console.error("Error saving daily challenge score:", error);
            });
        } else if (gameMode.ranking === "rooms") {
          updateHighscoreDB(finalPoints);
        } else if (gameMode.id === "arcade") {
          saveArcadeScore(finalPoints);
        }
      }
      // Arcade: the run's points, not the letters' (the daily: with the
      // whole board's prize)
      if (gameMode.id === "arcade" || isDaily) setTotalPoints(finalPoints);
      setMode("lost");
      setPreviousRoundsWords([]);
    },
    [
      updateLastLevelWordsAndPoints,
      updateHighscoreDB,
      setMode,
      players,
      gameMode,
      playerName,
      currentChallengeNumber,
      playLanguage,
      isDaily,
      allWordsFound,
      dailyScore,
      setPreviousRoundsWords,
      setTotalPoints,
    ],
  );

  // "Rendirse" (exit modal): the game ends now, saved as it is
  const surrenderRequest = useGameStore((s) => s.surrenderRequest);
  const lastSurrenderRef = useRef(surrenderRequest);
  useEffect(() => {
    if (surrenderRequest === lastSurrenderRef.current) return;
    lastSurrenderRef.current = surrenderRequest;
    if (players !== "single" || isEndingLevelRef.current) return;
    isEndingLevelRef.current = true;
    hasCalledEndOfLevelRef.current = true;
    stopSound(endAudioRef.current);
    if (isBabel) {
      finishRun(false);
      return;
    }
    // Arcade: the round being played gives nothing
    endGameAndSaveScore(
      isArcade ? useArcadeStore.getState().run.score : totalPoints + currentPoints,
    );
  }, [
    surrenderRequest,
    players,
    isBabel,
    gameMode,
    timeLeft,
    endGameAndSaveScore,
    totalPoints,
    currentPoints,
    isArcade,
  ]);

  // Arcade: seconds left when the player ended the round (TERMINAR)
  const finishLeftMsRef = useRef<number | null>(null);

  /** Arcade: settles the round (points, lives, era) and goes on */
  const endArcadeRound = useCallback(async () => {
    const passed = await hasCompletedLevel();
    const leftMs = finishLeftMsRef.current ?? timeLeft;
    const outcome = useArcadeStore.getState().settle({
      level,
      letterPoints: currentPoints,
      lexioExtra: arcadeExtraRef.current,
      goldExtra: arcadeGoldRef.current,
      goldenExtra: goldenExtra,
      mechanics: activeMechanics(gameMechanics).length,
      secondsLeft: Math.floor(leftMs / 1000),
      completionPct: levelStats.completionPercentage,
      passed,
      isPerfect: levelStats.isPerfect,
      gameTime: useGameStore.getState().gameTime,
      goalPoints: levelStats.goalPoints,
      wordsFound: correctWords.length,
      effects: arcadeFx,
      roundTime: baseDuration,
      longestFound: arcadeLongestFound,
      wordScores: arcadeScoresRef.current,
    });
    const { run } = useArcadeStore.getState();
    // Rooms: the host moves everyone on (its run is the group's)
    const roomHost = players === "multi" && role === "host" && roomCode;
    if (outcome.gameOver) {
      endGameAndSaveScore(run.score);
      if (roomHost) {
        const rt = useRoomRealtimeStore.getState();
        const playing = rt.players.filter((p) => p.role === "player" || hostPlays);
        await setRoomPlayerCount(roomCode, playing.length);
        saveArcadeScore(run.score, {
          name: rt.room?.name || playerName,
          code: roomCode,
          players: playing.map((p) => p.name),
        });
        const { error } = await withRetry(() => finishRoundToLost(roomCode));
        if (error) showToast(i18n.t("room.errors.notifyEnd"), "error");
      }
      return;
    }
    // A life spent: the same level again (new board)
    advanceToNextLevel(outcome.repeat ? 0 : 1);
    useGameStore.setState({
      totalPoints: run.score,
      lastRoundPoints: outcome.gained,
    });
    if (roomHost) {
      const { error } = await withRetry(() => finishRoundToLobby(roomCode));
      if (error) showToast(i18n.t("room.errors.notifyRound"), "error");
    }
  }, [
    i18n,
    players,
    role,
    roomCode,
    hostPlays,
    playerName,
    hasCompletedLevel,
    timeLeft,
    level,
    currentPoints,
    gameMechanics,
    levelStats.completionPercentage,
    levelStats.isPerfect,
    levelStats.goalPoints,
    correctWords.length,
    arcadeFx,
    baseDuration,
    goldenExtra,
    arcadeLongestFound,
    endGameAndSaveScore,
    advanceToNextLevel,
  ]);

  const handleEndOfLevel = useCallback(async () => {
    if (isEndingLevelRef.current) return;
    isEndingLevelRef.current = true;

    const finalPoints = totalPoints + currentPoints;

    if (isArcade) {
      await endArcadeRound();
      return;
    }

    if (gameMode.singleRound) {
      endGameAndSaveScore(finalPoints + (allWordsFound ? dailyPerfectBonus(currentPoints) : 0));
      return;
    }

    if (await hasCompletedLevel()) {
      const levelsAdded = gameMode.levelsToAdvance(
        levelStats.completionPercentage,
      );

      advanceToNextLevel(levelsAdded);

      if (players === "multi" && role === "host" && roomCode) {
        const { error } = await withRetry(() => finishRoundToLobby(roomCode));
        if (error) {
          showToast(i18n.t("room.errors.notifyRound"), "error");
        }
      }
    } else {
      endGameAndSaveScore(finalPoints);
      if (players === "multi" && role === "host" && roomCode) {
        // How many played (the ranking shows it): before the game is "lost"
        await setRoomPlayerCount(
          roomCode,
          useRoomRealtimeStore
            .getState()
            .players.filter((p) => p.role === "player" || hostPlays).length,
        );
        const { error } = await withRetry(() =>
          finishRoundToLost(
            roomCode,
            level,
            finalPoints,
            numberOfRounds,
            numberOfPerfectRounds,
          ),
        );
        if (error) {
          showToast(i18n.t("room.errors.notifyEnd"), "error");
        }
      }
    }
  }, [
    totalPoints,
    currentPoints,
    allWordsFound,
    hostPlays,
    hasCompletedLevel,
    levelStats.completionPercentage,
    level,
    advanceToNextLevel,
    endGameAndSaveScore,
    players,
    role,
    roomCode,
    gameMode,
    numberOfRounds,
    numberOfPerfectRounds,
    isArcade,
    endArcadeRound,
    i18n,
  ]);
  const endOfLevelRef = useRef(handleEndOfLevel);
  endOfLevelRef.current = handleEndOfLevel;

  // Arcade: with the goal reached the player may end the round (TERMINAR,
  // or Enter on the empty field; twice, like BABEL's climb)
  // (rooms: the host, and whoever has the crown: the host's ends it)
  // Not once the level ends by itself (every word found: its fanfare; the
  // time up: "¡se acabó!")
  const levelEnding =
    percentage === 0 ||
    endSign !== null ||
    (levelPoints > 0 && correctWords.length === possibleWords.length);
  const leadFinish = useLeaderPress("finish");
  const canFinish =
    isArcade && (players === "single" || role === "host" || leadFinish.leads) && hasReachedGoal && !levelEnding;
  const finishRound = useCallback(() => {
    if (hasCalledEndOfLevelRef.current) return;
    hasCalledEndOfLevelRef.current = true;
    // (the last seconds' countdown, if it had started, stops with the level)
    stopSound(endAudioRef.current);
    const now = Date.now();
    finishLeftMsRef.current = Math.max(0, startedAt + durationMs - now);
    setDoneAt(now);
    // ¡NIVEL SUPERADO! crosses the screen (clock stopped), then the lobby
    setEndSign("done");
    setTimeout(() => endOfLevelRef.current(), LAST_WORD_MS);
  }, [startedAt, durationMs]);
  useLeaderStep("finish", canFinish ? finishRound : null);
  useEffect(() => {
    if (isArcade) resetClimbConfirm();
  }, [isArcade]);

  // INFINITO arcade: lives and the era on the HUD
  const arcadeRun = useArcadeStore((s) => s.run);
  const arcadeHud = useMemo(
    () =>
      isArcade
        ? {
            lives: arcadeRun.lives,
            era: eraOf(playLevel),
            levelInEra: levelInEra(playLevel),
            rules: arcadeEra.rules,
          }
        : undefined,
    [isArcade, arcadeRun.lives, playLevel, arcadeEra.rules],
  );

  // RELÁMPAGO: strikes the word list three times before the letters show
  const lightningLetter = useMemo(
    () => shuffledWordObject.find((l) => l.isLightning)?.letter ?? null,
    [shuffledWordObject],
  );
  const lightningPhase = useLightning(
    !!gameMechanics.lightning &&
      !!lightningLetter &&
      doneAt === null &&
      percentage > showLettersPercentage &&
      percentage > 0,
    startedAt,
    durationMs * (1 - showLettersPercentage / 100),
    babelStrikes,
  );
  // BABEL, Tormenta mejorada: each strike gives seconds (the host's screen)
  const stormSeconds = isBabel && !isPlayer ? babelStormSeconds : 0;
  const lastStrikeRef = useRef<string>("none");
  useEffect(() => {
    const before = lastStrikeRef.current;
    lastStrikeRef.current = lightningPhase;
    if (!stormSeconds || lightningPhase !== "warn" || before === "warn") return;
    addBabelSeconds(stormSeconds, { storm: stormSeconds });
    pushFx([{ kind: "seconds", amount: stormSeconds, card: "storm" }]);
  }, [lightningPhase, stormSeconds]);
  const lightning = useMemo(
    () =>
      gameMechanics.lightning && lightningLetter
        ? { phase: lightningPhase, letter: lightningLetter }
        : undefined,
    [gameMechanics.lightning, lightningLetter, lightningPhase],
  );
  const arcadeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !inputWord.trim()) {
        if (canFinish) tryClimb(finishRound);
        return;
      }
      // CRISTAL: a word that isn't on the board takes seconds
      if (e.key === "Enter" && !possibleWords.includes(inputWord.trim())) arcadeWrongWord();
      handleKeyDown(e);
    },
    [canFinish, finishRound, handleKeyDown, inputWord, possibleWords, arcadeWrongWord],
  );
  const modeKeyDown = isBabel
    ? babel.handleKeyDown
    : endSign
      ? null // (finished: nothing more counts)
      : isArcade
        ? arcadeKeyDown
        : handleKeyDown;
  // Every word sent goes to the history first (found, repeated or wrong)
  const recordedKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!modeKeyDown) return;
      if (e.key === "Enter" && doneAt === null) noteAttempt(inputWord);
      modeKeyDown(e);
    },
    [modeKeyDown, inputWord, doneAt],
  );

  useEffect(() => {
    if (!hitAudioRef.current) {
      hitAudioRef.current = new Audio(hitSound);
    }
    [hitSound, goalSound, revealSound, endSound].forEach(preloadSound);
    preloadSfx("tickSoft", "wrong", "repeat", "sign");
    if (!goalAudioRef.current) {
      goalAudioRef.current = new Audio(goalSound);
    }
    if (!revealAudioRef.current) {
      revealAudioRef.current = new Audio(revealSound);
    }
    if (!endAudioRef.current) {
      endAudioRef.current = new Audio(endSound);
    }

    return () => {
      if (goalAudioRef.current) {
        goalAudioRef.current.pause();
        goalAudioRef.current.currentTime = 0;
      }
      if (revealAudioRef.current) {
        revealAudioRef.current.pause();
        revealAudioRef.current.currentTime = 0;
      }
      stopSound(endAudioRef.current);
    };
  }, []);

  useEffect(() => {
    if (hitAudioRef.current) {
      hitAudioRef.current.volume = effectiveVolume;
    }
    if (goalAudioRef.current) {
      goalAudioRef.current.volume = effectiveVolume;
    }
    if (revealAudioRef.current) {
      revealAudioRef.current.volume = effectiveVolume;
    }
    if (endAudioRef.current) {
      endAudioRef.current.volume = effectiveVolume;
    }
  }, [effectiveVolume]);

  // From 10 s to 4 s: a soft tick each second that grows and rises a little;
  // at 3 s the usual end sound takes over. One per second (not one long
  // file), so it keeps in step when the clock stops or gains seconds
  const lastTickRef = useRef<number | null>(null);
  useEffect(() => {
    if (players === "multi" && role !== "host") return;
    if (percentage === 0 || hasCalledEndOfLevelRef.current) return;
    const second = Math.ceil(timeLeft / 1000);
    if (second > 10 || second < 4) {
      if (second > 10) lastTickRef.current = null;
      return;
    }
    if (lastTickRef.current === second) return;
    lastTickRef.current = second;
    const step = 10 - second; // 0 at 10 s … 6 at 4 s
    sfx("tickSoft", { volume: 0.3 + step * 0.1, rate: 0.85 + step * 0.035 });
  }, [timeLeft, percentage, players, role]);

  // The last 3 s: end.mp3's final hit (3 s into the file) lands on 0. It
  // follows the clock instead of playing on its own: seconds taken (BABEL's
  // Cristal, Prisa, Ladrón…) move it forward, seconds given back above 3 s
  // stop it until the clock gets there again, a frozen or paused clock stops
  // it, and it stops when the level ends before 0 (climbed, every word).
  // Where it should be is measured on each render (whole seconds and every
  // change of the clock), and it only jumps when it is 0,3 s out of step
  const endPlayRef = useRef<{ startedAt: number; offset: number } | null>(null);
  const clockGoing = !clockFrozen && !lexioPaused && doneAt === null;
  useEffect(() => {
    if (players === "multi" && role !== "host") return;
    const audio = endAudioRef.current;
    const stop = () => {
      if (!endPlayRef.current) return;
      endPlayRef.current = null;
      stopSound(audio);
    };
    // Time up: the hit and its tail play out
    if (percentage === 0) return;
    const stoppedEarly = !clockGoing || hasCalledEndOfLevelRef.current || (isBabel && !!babel.ending);
    if (stoppedEarly || timeLeft > END_SOUND_MS) {
      stop();
      return;
    }
    const want = (END_SOUND_MS - timeLeft) / 1000;
    const now = Date.now();
    const play = endPlayRef.current;
    const at = play ? play.offset + (now - play.startedAt) / 1000 : null;
    if (at !== null && Math.abs(at - want) < END_SOUND_DRIFT_S) return;
    if (play) stopSound(audio);
    endPlayRef.current = { startedAt: now, offset: want };
    playSoundFrom(audio, want);
  }, [timeLeft, percentage, clockGoing, players, role, isBabel, babel.ending]);

  // Palabras acertadas de la ronda (vienen del servidor vía roomRealtime)
  const roundCorrectWords = useRoomRealtimeStore(selectCurrentRoundWords);
  useEffect(() => {
    if (players !== "multi") return;
    const guessed = new Set(
      wordsRef.current.filter((w) => w.guessed).map((w) => w.word),
    );
    for (const cw of roundCorrectWords) {
      if (!guessed.has(cw.word)) markWordGuessed(cw.word, cw.player_name);
    }
    // markWordGuessed cambia en cada render; solo nos interesan palabras nuevas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundCorrectWords, players]);

  // Gestión principal de fin de nivel y sonidos
  useEffect(() => {
    // Solo para singleplayer o host: detectar fin de nivel
    // (BABEL ends its floors itself, see useBabelFloor)
    const shouldHandleEndOfLevel =
      !isBabel &&
      (players === "single" || (players === "multi" && role === "host"));

    if (shouldHandleEndOfLevel) {
      const timeEnded = percentage === 0;
      const allWordsGuessed =
        levelPoints > 0 && correctWords.length === possibleWords.length;

      if ((timeEnded || allWordsGuessed) && !hasCalledEndOfLevelRef.current) {
        hasCalledEndOfLevelRef.current = true;
        if (!timeEnded) stopSound(endAudioRef.current);

        // The whole board: the fanfare now, with the last word (not when the
        // lobby opens); it covers the goal's sound too
        if (allWordsGuessed && !timeEnded) {
          playPerfect();
          setHasPlayedGoalSound(true);
        }

        // Time's up (even with the goal): its sign; short of the goal (the
        // daily challenge has none), failed
        const sign = timeEnded ? (gameMode.singleRound || hasReachedGoal ? "time" : failSignRef.current()) : null;
        if (sign) setEndSign(sign);

        // Every word found: the last one's animation first (clock
        // stopped). Time's up: "¡se acabó!" for a moment (¡VIDA EXTRA!,
        // longer)
        setTimeout(
          () => endOfLevelRef.current(),
          allWordsGuessed && !timeEnded ? LAST_WORD_MS : sign === "life" ? LIFE_END_MS : TIME_UP_MS,
        );
      }
    }

    // Sonidos (solo para singleplayer y host)
    if (players === "single" || (players === "multi" && role === "host")) {
      if (
        levelPoints > 0 &&
        correctWordsPoints() >= goalPoints &&
        !hasPlayedGoalSound
      ) {
        // BABEL's boss beaten has its own sound (useBabelFloor)
        const bossFloor = isBabel && useBabelStore.getState().floor >= BOSS_FLOOR;
        if (goalAudioRef.current && !bossFloor) {
          goalAudioRef.current.currentTime = 0;
          playSound(goalAudioRef.current);
        }
        setHasPlayedGoalSound(true);
      }

      const anyMechanicsActive = Object.values(gameMechanics).some(
        (value) => value,
      );
      if (
        anyMechanicsActive &&
        percentage <= showLettersPercentage &&
        !hasPlayedRevealSound
      ) {
        if (revealAudioRef.current) {
          revealAudioRef.current.currentTime = 0;
          playSound(revealAudioRef.current);
        }
        setHasPlayedRevealSound(true);
      }

    }
  }, [
    percentage,
    levelPoints,
    correctWordsPoints,
    goalPoints,
    hasPlayedGoalSound,
    hasPlayedRevealSound,
    showLettersPercentage,
    timeLeft,
    correctWords.length,
    possibleWords.length,
    gameMechanics,
    handleEndOfLevel,
    players,
    role,
    gameMode.singleRound,
    isBabel,
    hasReachedGoal,
  ]);

  useEffect(() => {
    if (!isPlayer || isBabel || percentage !== 0 || phoneEndSign !== null) return;
    setPhoneEndSign(gameMode.singleRound || hasReachedGoal ? "time" : failSignRef.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayer, percentage]);

  // The round's ending sign: every word found, or BABEL's / this screen's
  // (rooms, the phones: the time up from their own clock)
  const shownEndSign: EndSign | "perfect" | null =
    allWordsFound && doneAt !== null ? "perfect" : isBabel ? babel.ending : (endSign ?? phoneEndSign);
  const failedText = t(isBabel ? "game.failedFloorSmall" : "game.failedSmall");
  return (
    <>
      {/* BABEL: what the cards give flies to the purse, clock, score */}
      {isBabel && <BabelFxLayer />}
      {/* A golden word found: ¡PISTAS DORADAS! with its sound */}
      {/* Every word found: ¡NIVEL PERFECTO! (BABEL: ¡PISO PERFECTO!)
          crosses the screen, then the round ends (LAST_WORD_MS) */}
      {shownEndSign && (
        <ScreenSign
          key={shownEndSign}
          tone={shownEndSign}
          text={t(
            shownEndSign === "perfect"
              ? isBabel
                ? "game.perfectFloorSign"
                : "game.perfectSign"
              : shownEndSign === "done"
                ? isBabel
                  ? babel.isBoss
                    ? "game.conquerSign"
                    : "game.climbFloorSign"
                  : "game.doneSign"
                : shownEndSign === "time"
                  ? "game.timeUpSign"
                  : shownEndSign === "life"
                    ? "game.lifeSign"
                    : shownEndSign === "over"
                      ? "game.gameOverSign"
                      : isBabel
                        ? "game.loseFloorSign"
                        : "game.loseSign",
          )}
          small={shownEndSign === "life" || shownEndSign === "over" ? failedText : undefined}
        />
      )}
      {/* BABEL: the boss's new phase (the clock stops meanwhile) */}
      {/* BABEL, Prórroga: the clock reached 0 short of the goal, and it
          gave its seconds (the clock waits for the sign) */}
      {isBabel && babel.calmSign && !shownEndSign && (
        <ScreenSign
          key={babel.calmSign.id}
          tone="done"
          text={t("game.calmSign")}
          small={`+${babel.calmSign.seconds} ${t("common.seconds")}`}
          sound={false}
        />
      )}
      {isBabel && babel.bossSign && (
        <ScreenSign key={babel.bossSign.id} tone="boss" text={t("game.bossPhaseSign", { n: babel.bossSign.phase })} />
      )}
      {(players === "multi" && role === "player") || hostPlays ? (
        // Players, and the host when it plays too (no main screen): it
        // sees its own letters (it doesn't receive its own broadcast)
        <PlayerGameView
          clockStopped={doneAt !== null}
          localBoard={hostPlays ? board : undefined}
          hints={hostPlays ? hostHints : undefined}
          inputWord={inputWord}
          handleChange={handleChange}
          clearInput={clearInput}
          possibleWords={possibleWords}
          words={words}
          playerId={playerId}
          roomCode={roomCode}
          markWordGuessed={markWordGuessed}
          percentage={percentage}
          timeLeft={timeLeft}
          startedAt={startedAt}
          durationMs={durationMs}
          correctWordsPoints={correctWordsPoints}
          goalPoints={goalPoints}
          babel={isBabel ? babelView : undefined}
          onFinish={
            canFinish && (hostPlays || leadFinish.leads)
              ? () => tryClimb(leadFinish.leads ? leadFinish.press : finishRound)
              : undefined
          }
          arcade={arcadeHud}
          arcadeRound={viewArcadeRound}
        />
      ) : (
        <HostGameView
          clockStopped={doneAt !== null}
          words={words}
          correctWordsPoints={correctWordsPoints}
          goalPoints={goalPoints}
          level={level}
          gameDifficulty={gameDifficulty}
          gameMechanics={gameMechanics}
          shuffledWordObject={shuffledWordObject}
          hints={hostHints}
          percentage={percentage}
          // The whole board found: every challenge shows what it was hiding
          // (hidden letter, dark tiles, the list's covered words…)
          showLettersPercentage={
            levelPoints > 0 && correctWords.length === possibleWords.length ? 101 : showLettersPercentage
          }
          timeLeft={timeLeft}
          startedAt={startedAt}
          durationMs={durationMs}
          playerName={playerName}
          players={players as "single" | "multi"}
          inputWord={inputWord}
          handleChange={handleChange}
handleKeyDown={recordedKeyDown}
          possibleWords={possibleWords}
          correctWords={correctWords}
          volume={volume}
          babel={isBabel ? babelView : undefined}
          wordPoints={wordPoints}
          onFinish={canFinish ? () => tryClimb(finishRound) : undefined}
          lightning={lightning}
          arcade={arcadeHud}
          arcadeRound={viewArcadeRound}
        />
      )}
    </>
  );
}
