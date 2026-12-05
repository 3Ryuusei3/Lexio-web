/**
 * One BABEL floor while it is played: points with the cards, the goal (or
 * the boss's life), time won or lost by words, the boss's rules, and when
 * the floor ends. GameScreen uses it only in BABEL.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tryClimb } from "./climbConfirm";
import { useTranslation } from "react-i18next";

import { LAST_WORD_MS, TIME_UP_MS, getLanguageConstants } from "../../constant";
import useGameStore from "../../store/useGameStore";
import useBabelStore from "../../store/useBabelStore";
import Word from "../../types/Word";

import { BASE_EFFECTS, babelWordPoints, computeEffects } from "./cards";
import { BOSS_BY_ID, blackoutCount, bossPhase, eliteRules, type BossRules } from "./bosses";
import { BOSS_FLOOR, ELITE_GOAL, eliteTier, floorGoalCap } from "./floors";
import { wordColumn } from "../../utils/wordColumns";
import { playPerfect, preloadSfx, sfx } from "../../utils/sfx";
import {
  completeFloor,
  failFloor,
  FREEZE_SECONDS,
  pauseClock,
  pushFx,
  recoverStolenWord,
  EVENT_GOLDEN_COINS,
  EVENT_GOLDEN_POINTS,
  EVENT_GRACE_SHARE,
  setBabelFloorApi,
  setBabelWrongWordHandler,
  type FloorOutcome,
} from "./controller";
import { wordCoins, type FloorPointsFrom } from "./economy";
import type { OwnedCard } from "./cards";
import {
  drawSpecialTiles,
  tileRewards,
  tilesForFloor,
  TILE_X2_ID,
} from "./tiles";
import { showToast } from "../../atoms/Toast";

const STREAK_WORDS = 3;
const STREAK_WINDOW_MS = 10000;
/** Arranque: the first words of each floor */
const KICKOFF_WORDS = 3;
/** Remate: the last seconds */
const FINALE_MS = 15000;
/** Ladrón (boss and pact): no words taken with less time than this left */
const THIEF_QUIET_MS = 10000;
/** The special tiles are explained the first times they show (device) */
const TILES_SEEN_KEY = "lexio-babel-tiles-seen";
const TILES_EXPLAINED = 2;

interface Params {
  active: boolean;
  /** Only the host (or the solo player) ends floors and applies the rules;
   *  in a room the phones just show the same numbers */
  observer?: boolean;
  words: Word[];
  possibleWords: string[];
  /** Goal points from the floor's objective (boss: its life) */
  goalPoints: number;
  timeLeftMs: number;
  /** Round clock reached zero */
  timeUp: boolean;
  inputWord: string;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  clearInput: () => void;
}

/** Seconds won or lost during the floor (in the run: rooms share them) */
const addSeconds = (n: number) => {
  const run = useBabelStore.getState();
  run.patch({ floorBonus: run.floorBonus + n });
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
  /** Pista: how many first letters of the longest word show */
  hintLetters: number;
  blackout: boolean;
  /** A partial blackout (an elite's): the tiles that go dark (null: all) */
  blackoutTiles: number[] | null;
  hideWordLengths: boolean;
  /** An elite's fog: only the list's last N columns (0: none) */
  fogColumns: number;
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
  /** What the cards change on the board and the list, so it shows:
   *  Vocales de oro (golden vowels), Estático (every letter tangled),
   *  Lengua larga (short words don't score), Cortitas / Larguísimas */
  look: BabelLook;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /** End the run now (give up) */
  outcomeNow: () => FloorOutcome;
}

export default function useBabelFloor({
  active,
  observer = false,
  words,
  possibleWords,
  goalPoints,
  timeLeftMs,
  timeUp,
  inputWord,
  handleKeyDown,
  clearInput,
}: Params): BabelFloorState {
  const { i18n } = useTranslation();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const bossId = useBabelStore((s) => s.bossId);
  const specialTiles = useBabelStore((s) => s.specialTiles);
  const elite = useBabelStore((s) => s.elite);
  const freezes = useBabelStore((s) => s.freezes);
  const effects = useMemo(() => computeEffects(cards), [cards]);
  const isBoss = active && floor >= BOSS_FLOOR;
  const boss = isBoss && bossId ? BOSS_BY_ID[bossId] : null;

  const errors = useBabelStore((s) => s.floorErrors);
  const heal = useBabelStore((s) => s.bossHeal);
  const [blackout, setBlackout] = useState(false);
  const [blackoutTiles, setBlackoutTiles] = useState<number[] | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const recentRef = useRef<number[]>([]);
  const endedRef = useRef(false);
  /** Words found when the goal was first reached */
  const wordsAtGoalRef = useRef<number | null>(null);

  const found = words.filter((w) => w.guessed);
  // Combo / Remate: points the cards add as words come (in the run)
  const floorPoints = useBabelStore((s) => s.floorPoints);
  const points = useMemo(
    () =>
      floorPoints +
      found.reduce((s, w) => s + babelWordPoints(w.word, POINTS_PER_LETTER, effects), 0),
    [found, POINTS_PER_LETTER, effects, floorPoints],
  );
  // The goal grows with what the cards add to every word (Vocales de oro,
  // Cortitas…): half of it on a normal floor, all of it against the boss.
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
  // Elite floor: a part of the run's boss power (bosses.ELITE_RULES)
  const eliteBase =
    active && elite && !bonusFloor && !isBoss && bossId
      ? eliteRules(bossId, eliteTier(floor))
      : null;
  const baseGoal =
    isBoss || bonusFloor ? goalPoints : Math.min(goalPoints, floorGoalCap(floor, gameDifficulty));
  const scaledGoal = Math.ceil(
    baseGoal * scoringShare * (1 + (cardBoost - 1) * (isBoss ? 1 : 0.5)),
  );
  // Elite floor (crossroads): a higher goal (its Eco raises it with each
  // wrong or repeated word: `heal`, a part of a point at a time)
  const eliteGoal = scaledGoal * ELITE_GOAL;
  const goal = isBoss
    ? scaledGoal + heal
    : elite && !bonusFloor
      ? Math.ceil(eliteGoal + heal - 1e-9)
      : scaledGoal;
  const goalReached = active && goal > 0 && points >= goal;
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
      ),
    }),
    [words, points, timeLeftMs, found.length, allFound, errors, goal, cards, POINTS_PER_LETTER],
  );

  const end = useCallback(
    (passed: boolean) => {
      if (endedRef.current) return;
      endedRef.current = true;
      const outcome = outcomeNow();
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
  useEffect(() => {
    if (!active || observer || endedRef.current) return;
    // The boss too: beaten, you can keep writing until you finish it
    if (allFound) {
      if (!allFoundTimer.current) {
        // The whole floor: the fanfare now (the boss has its own sound)
        if (!isBoss) playPerfect();
        allFoundTimer.current = setTimeout(() => endRef.current(true), LAST_WORD_MS);
      }
    } else if (timeUp && !allFoundTimer.current) {
      // Time's up: "¡se acabó!" for a moment, then the floor ends.
      // Segundo aire (event): short of the goal but past 75 % of it, it
      // counts as passed (once)
      const run = useBabelStore.getState();
      const saved =
        !goalReached && !isBoss && run.grace > 0 && points >= goal * EVENT_GRACE_SHARE;
      if (saved) run.patch({ grace: run.grace - 1, notice: "eventGraceUsed" });
      const passed = goalReached || saved;
      allFoundTimer.current = setTimeout(() => endRef.current(passed), TIME_UP_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, observer, goalReached, allFound, timeUp, end]);
  useEffect(
    () => () => {
      if (allFoundTimer.current) clearTimeout(allFoundTimer.current);
    },
    [],
  );

  const climb = useCallback(() => {
    if (!observer && goalReached) {
      // (the boss beaten has its own sound)
      if (!isBoss) sfx("climb");
      end(true);
    }
  }, [observer, goalReached, end, isBoss]);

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
    if (active && !observer && isBoss && found.length > before && !goalReached) sfx("bossHit");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.length]);
  const phaseRef = useRef(phase);
  useEffect(() => {
    const before = phaseRef.current;
    phaseRef.current = phase;
    if (active && !observer && isBoss && phase > before && !goalReached) sfx("bossPhase");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (active && !observer && isBoss && goalReached) sfx("bossDown");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalReached]);

  // Boss: letters go dark every few seconds (an elite's: only some)
  const blackoutShare = rules?.blackoutShare ?? 1;
  useEffect(() => {
    if (!rules?.blackoutEveryMs || effects.noBlackout) return;
    const every = rules.blackoutEveryMs;
    const lasts = rules.blackoutForMs ?? 2000;
    let off: ReturnType<typeof setTimeout> | null = null;
    const id = setInterval(() => {
      if (blackoutShare < 1) {
        const n = useGameStore.getState().randomWord.length;
        const all = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
        setBlackoutTiles(all.slice(0, blackoutCount(n, blackoutShare)));
      } else {
        setBlackoutTiles(null);
      }
      setBlackout(true);
      off = setTimeout(() => setBlackout(false), lasts);
    }, every);
    return () => {
      clearInterval(id);
      if (off) clearTimeout(off);
      setBlackout(false);
    };
  }, [rules?.blackoutEveryMs, rules?.blackoutForMs, blackoutShare, effects.noBlackout]);

  // Boss thief: covers a found word again every few seconds
  const foundRef = useRef(found);
  foundRef.current = found;
  // (the Ladrón pact does the same on every floor, slower; an elite's
  // only takes words from the list's first columns)
  const thiefMs = rules?.thiefEveryMs ?? (active ? effects.thiefEveryMs : 0);
  const thiefColumnsRef = useRef(0);
  thiefColumnsRef.current = rules?.thiefEveryMs ? (rules.thiefColumns ?? 0) : 0;
  const listRef = useRef(words);
  listRef.current = words;
  // (nothing is taken in the last seconds: no time left to write it again)
  const thiefTimeRef = useRef(timeLeftMs);
  thiefTimeRef.current = timeLeftMs;
  // The covered words are in the run, so every screen of a room covers them
  // and anyone who writes one again gets it back
  useEffect(() => {
    if (!thiefMs || observer) return;
    const id = setInterval(() => {
      // (nothing is taken once every word is found: the floor is ending)
      if (foundRef.current.length === 0 || allFoundRef.current) return;
      if (thiefTimeRef.current < THIEF_QUIET_MS) return;
      const run = useBabelStore.getState();
      const all = listRef.current;
      const columns = thiefColumnsRef.current;
      const list = foundRef.current.filter(
        (w) =>
          !run.stolenWords.includes(w.word) &&
          (!columns ||
            wordColumn(
              all.findIndex((x) => x.word === w.word),
              all.length,
            ) < columns),
      );
      if (list.length === 0) return;
      const word = list[Math.floor(Math.random() * list.length)].word;
      run.patch({ stolenWords: [...run.stolenWords, word] });
    }, thiefMs);
    return () => clearInterval(id);
  }, [thiefMs, observer]);

  /**
   * Every word found (by anyone in a room; the host applies it): time from
   * the cards (Imán, Larguísimas, Racha, Arranque) and points (Combo,
   * Remate). Each word once per floor, even if the thief covers it again.
   */
  const seenWordsRef = useRef<Set<string>>(new Set());
  const comboRef = useRef(0);
  const timeLeftNowRef = useRef(timeLeftMs);
  timeLeftNowRef.current = timeLeftMs;
  useEffect(() => {
    if (!active) {
      seenWordsRef.current = new Set();
      comboRef.current = 0;
      recentRef.current = [];
      return;
    }
    if (observer) return;
    const run = useBabelStore.getState();
    // Bolsillo / Cosecha: the purse grows as words come (a coin flies from
    // the word that gave it)
    const live = wordCoins(
      found.length,
      found.filter((w) => w.word.length >= 6).length,
      effects,
    );
    if (live !== run.liveCoins) {
      if (live > run.liveCoins) {
        pushFx([{ kind: "coins", amount: live - run.liveCoins, word: found[found.length - 1]?.word }]);
      }
      run.patch({ liveCoins: live });
    }
    const fresh = found.filter((w) => !seenWordsRef.current.has(w.word));
    if (fresh.length === 0) return;
    let seconds = 0;
    let goldenCoins = 0;
    const extraBy: Record<string, number> = {};
    const fx: Parameters<typeof pushFx>[0] = [];
    const now = Date.now();
    for (const w of fresh) {
      const nth = seenWordsRef.current.size;
      seenWordsRef.current.add(w.word);
      // Seconds this word gives (Imán, Larguísimas, Arranque, Racha)
      let s = effects.secondsPerWord;
      if (w.word.length >= 7) s += effects.secondsLongWord;
      if (nth < KICKOFF_WORDS) s += effects.kickoffSeconds;
      if (effects.streakSeconds) {
        const recent = [...recentRef.current, now].filter((t) => now - t <= STREAK_WINDOW_MS);
        if (recent.length >= STREAK_WORDS) {
          s += effects.streakSeconds;
          recentRef.current = [];
        } else {
          recentRef.current = recent;
        }
      }
      // Special tiles: +2 s, a coin, its points again
      const tile = tileRewards(w.word, run.specialTiles);
      s += tile.seconds;
      if (tile.coins) {
        goldenCoins += tile.coins;
        fx.push({ kind: "coins", amount: tile.coins, word: w.word });
      }
      if (s) fx.push({ kind: "seconds", amount: s, word: w.word });
      seconds += s;
      // Points on top (Combo, Remate)
      let p = 0;
      if (effects.comboCap) {
        const combo = Math.min(comboRef.current, effects.comboCap);
        comboRef.current += 1;
        if (combo) extraBy.combo = (extraBy.combo ?? 0) + combo;
        p += combo;
      }
      // Palabra de oro (event): coins and points
      if (w.word === run.goldenWord) {
        extraBy.golden = (extraBy.golden ?? 0) + EVENT_GOLDEN_POINTS;
        p += EVENT_GOLDEN_POINTS;
        goldenCoins += EVENT_GOLDEN_COINS;
        fx.push({ kind: "coins", amount: EVENT_GOLDEN_COINS, word: w.word });
      }
      if (tile.double) {
        const twice = babelWordPoints(w.word, POINTS_PER_LETTER, effects);
        if (twice) extraBy[TILE_X2_ID] = (extraBy[TILE_X2_ID] ?? 0) + twice;
        p += twice;
      }
      if (effects.finale && timeLeftNowRef.current <= FINALE_MS) {
        const finale = babelWordPoints(w.word, POINTS_PER_LETTER, effects);
        if (finale) extraBy.finale = (extraBy.finale ?? 0) + finale;
        p += finale;
      }
      if (p) fx.push({ kind: "points", amount: p, word: w.word });
    }
    if (seconds) addSeconds(seconds);
    if (goldenCoins) {
      const r = useBabelStore.getState();
      r.patch({ coins: r.coins + goldenCoins });
    }
    const extra = Object.values(extraBy).reduce((a, b) => a + b, 0);
    if (extra) {
      const by = { ...run.floorPointsBy };
      for (const [id, n] of Object.entries(extraBy)) by[id] = (by[id] ?? 0) + n;
      useBabelStore.getState().patch({ floorPoints: run.floorPoints + extra, floorPointsBy: by });
    }
    pushFx(fx);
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
    comboRef.current = 0;
    const run = useBabelStore.getState();
    const healBy = echoHeal();
    run.patch({
      floorErrors: run.floorErrors + 1,
      ...(healBy ? { bossHeal: run.bossHeal + healBy } : {}),
    });
    if (effects.wrongWordPenalty) {
      addSeconds(-effects.wrongWordPenalty);
      pushFx([{ kind: "seconds", amount: -effects.wrongWordPenalty }]);
    }
  }, [echoHeal, effects.wrongWordPenalty]);

  const wrapKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "Enter") {
        handleKeyDown(e);
        return;
      }
      const word = inputWord.trim();
      // Empty Enter with the goal reached: climb (twice, like the button)
      if (!word) {
        if (goalReached) tryClimb(climb);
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
      goalReached,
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

  // Calma: the first seconds of each floor the clock doesn't run
  const calmDoneRef = useRef(false);
  useEffect(() => {
    if (!active || observer || calmDoneRef.current || timeLeftMs <= 0) return;
    calmDoneRef.current = true;
    if (effects.calmSeconds > 0) pauseClock(effects.calmSeconds, timeLeftMs);
  }, [active, observer, timeLeftMs, effects.calmSeconds]);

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

  return {
    isBoss,
    points,
    goal,
    goalReached,
    bossLifePct,
    bossPhase: phase,
    bossRules,
    eliteRules: eliteBase,
    rules,
    // The boss's whirl (an elite's), or the Remolino pact's
    shuffleMs: rules?.shuffleEveryMs ?? (effects.shuffleEveryMs || null),
    hideClock: effects.hideClock,
    hintLetters: effects.hint,
    blackout,
    blackoutTiles: blackout ? blackoutTiles : null,
    // The whole list (Silencio, the boss) or an elite's columns
    hideWordLengths: effects.hideWordLengths || (!!rules?.hideWordLengths && !rules.fogColumns),
    fogColumns:
      !effects.hideWordLengths && rules?.hideWordLengths && rules.fogColumns ? rules.fogColumns : 0,
    cooldownUntil,
    canClimb: goalReached,
    climb,
    freezes,
    freeze,
    magnifiers,
    reveal,
    revealedWords,
    hintWord,
    look: {
      goldVowels: effects.vowelMultiplier > 1,
      tangled: effects.noShuffle,
      minScoringLength: effects.minWordLength,
      bonusShort: effects.shortWordMultiplier > 1,
      bonusLong: effects.longWordMultiplier > 1,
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
): FloorPointsFrom => {
  const sum = (e: ReturnType<typeof computeEffects>) =>
    words.reduce((s, w) => s + babelWordPoints(w, pointsPerLetter, e), 0);
  const base = sum(BASE_EFFECTS);
  const byCard: Record<string, number> = {};
  let before = base;
  for (let i = 0; i < cards.length; i++) {
    const now = sum(computeEffects(cards.slice(0, i + 1)));
    if (now !== before) byCard[cards[i].id] = (byCard[cards[i].id] ?? 0) + now - before;
    before = now;
  }
  return { base, cards: byCard, extra: { ...extra } };
};
