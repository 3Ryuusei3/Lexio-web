import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  emptyLexio,
  lexioFill,
  lexioOnWord,
  lexioSettle,
  lexioTier,
  arcadeTierStarts,
  superFill,
  allowedHints,
  pickFirstLetters,
  pickHint,
  pickStartHint,
  pickWordStarts,
  uniqueHints,
  LEXIO_BANNER_MS,
  TIER_HYPER,
  TIER_SUPER,
  type Hint,
  type LexioState,
  type LexioTuning,
} from "../modes/arcade/lexio";
import { groupEffects, type EraEffects } from "../modes/arcade/eraRules";
import { hintShare, shareOf, shareStep } from "../modes/groupGoal";
import { lifelineSound, lifelineWords, pickLifeline } from "../modes/lifeline";
import { GOLDEN_FACTOR, GOLDEN_SECONDS, GOLD_HINTS, goldHintWords, pickGoldHints } from "../modes/golden";
import useArcadeStore from "../store/useArcadeStore";

export interface ArcadeRoundState {
  /** 0–1: how full the LEXIO bar is */
  fill: number;
  /** Words in a row (less than 5 s apart; 0 once the 5 s pass) */
  combo: number;
  /** MODO LEXIO running: its multiplier and when it ends (super: SÚPER
   *  LEXIO, its bar filled again during it) */
  mode: LexioRun | null;
  /** 0–1, during MODO LEXIO: how near SÚPER LEXIO is */
  superFill: number;
  /** Letters shown in the word list (auto hints and MODO LEXIO's) */
  hints: Hint[];
  /** Words worth more, with their multiplier (MODO LEXIO, FICHA DE ORO) */
  lexioWords: Record<string, number>;
  /** The ladder's step each of those words was found in (none: only
   *  FICHA DE ORO): its look in the list, whatever FICHA DE ORO multiplies */
  lexioTiers: Record<string, number>;
  /** What those multipliers added to the letters' points */
  lexioExtra: number;
  /** Golden hints: the letters the golden words found gave (also in
   *  `hints`); their words count ×2 */
  goldHints: Hint[];
  /** Of it: what FICHA DE ORO added (the rest is MODO LEXIO's) */
  goldExtra: number;
  /** The last seconds the round won or lost (LARGUITAS, CRISTAL): a key
   *  for its animation */
  clockFx: { id: number; seconds: number } | null;
  /** SALVAVIDAS given this level (modes/lifeline): its sign on the clock */
  lifeline?: boolean;
  /** A word that isn't on the board (CRISTAL takes seconds) */
  wrongWord: () => void;
}

export interface LexioRun {
  multiplier: number;
  until: number;
  super?: boolean;
  /** The ladder's step: 1 MODO LEXIO, 2 SÚPER LEXIO, 3 HIPER LEXIO */
  tier?: number;
  /** When it started (or started again, or came down a step): its ribbon
   *  then, not with each word's extra second */
  since?: number;
  /** It comes in with the big sign (the clocks stop meanwhile) */
  sign?: boolean;
  /** Words that kept it going (each one's "+1 S") */
  ext?: number;
}

const NO_GOLDEN: readonly string[] = [];

interface Input {
  enabled: boolean;
  /** Found words, in the order they came */
  correctWords: string[];
  possibleWords: string[];
  /** The X tile's letter (its words charge the bar) */
  xLetter: string | null;
  goalReached: boolean;
  /** The round's clock started at (ms) */
  startedAt: number;
  /** The round is over (no more hints) */
  over: boolean;
  wordPoints: (word: string) => number;
  /** What the era's rules change (hints, combo, bar, X tile, seconds) */
  effects: EraEffects;
  /** Rooms: how many play (the room charges one bigger bar) */
  players?: number;
  /** HIPER LEXIO hasn't come in this game yet (once a game) */
  hyperAvailable?: boolean;
  /** Letters no hint may show: the hidden tile's and the fake one's */
  secretLetters?: string;
  /** Letters other sources already show (the gift letter): no hint lands
   *  on them */
  alsoShown?: Hint[];
  /** The perfect prize: how many missing words show how they start as
   *  the level begins */
  perfectStarts?: number;
  /** The golden words: they charge the bar GOLDEN_FACTOR times and give
   *  GOLDEN_SECONDS each */
  goldenWords?: readonly string[];
  /** Golden hints given (the screen marks their words ×2 before this hook
   *  runs again) */
  onGoldHints?: (hints: Hint[]) => void;
  /** Few seconds left and the goal not reached (modes/lifeline) */
  lifeline?: boolean;
}

/**
 * INFINITO arcade, one round: the LEXIO bar (combos and the X tile charge
 * it; full, MODO LEXIO multiplies the points and shows letters), and a
 * hint letter after a while without a word; filled again during MODO
 * LEXIO, SÚPER LEXIO (stronger, 3 more starts), and again HIPER LEXIO
 * (once a game). A step that runs out goes one down, and out of the
 * ladder the bar charges again (see modes/arcade/lexio). The era's rules tune
 * all of it, and some win or lose seconds (useArcadeStore.roundBonus).
 */
export default function useArcadeRound({
  enabled,
  correctWords,
  possibleWords,
  xLetter,
  goalReached,
  startedAt,
  over,
  wordPoints,
  effects: eraEffects,
  players = 1,
  hyperAvailable = true,
  secretLetters = "",
  alsoShown,
  perfectStarts: perfectAll = 0,
  goldenWords = NO_GOLDEN,
  onGoldHints,
  lifeline = false,
}: Input): ArcadeRoundState {
  // (many heads: fewer letters for free, modes/groupGoal)
  const share = hintShare(players);
  const effects = useMemo(() => groupEffects(eraEffects, players), [eraEffects, players]);
  const perfectStarts = shareOf(perfectAll, share);
  const alsoShownRef = useRef<Hint[]>(alsoShown ?? []);
  alsoShownRef.current = alsoShown ?? [];
  /** What the list shows already: this hook's letters and the others' */
  const visible = (mine: Hint[]) =>
    alsoShownRef.current.length ? [...alsoShownRef.current, ...mine] : mine;
  const tuning = useMemo<LexioTuning>(
    () => ({
      comboWindowMs: effects.comboWindowMs,
      barFactor: effects.barFactor,
      refillFactor: effects.refillFactor,
      msFactor: effects.lexioMsFactor,
    }),
    [effects.comboWindowMs, effects.barFactor, effects.refillFactor, effects.lexioMsFactor],
  );
  const [lexio, setLexio] = useState<LexioState>(emptyLexio);
  const [mode, setMode] = useState<LexioRun | null>(null);
  // From the start: CATALEJO's letters, PISTAS RÁPIDAS's two
  const [hints, setHints] = useState<Hint[]>(() =>
    openingHints(effects, possibleWords, new Set(secretLetters.toLowerCase()), alsoShown, perfectStarts),
  );
  const [autoHints, setAutoHints] = useState(0);
  const [goldHints, setGoldHints] = useState<Hint[]>([]);
  const goldHintsRef = useRef(goldHints);
  goldHintsRef.current = goldHints;
  const onGoldHintsRef = useRef(onGoldHints);
  onGoldHintsRef.current = onGoldHints;
  const [lexioWords, setLexioWords] = useState<Record<string, number>>({});
  const [lexioTiers, setLexioTiers] = useState<Record<string, number>>({});
  // (the words already counted: the list comes in the board's order, not
  // in the order they were found)
  const seen = useRef<Set<string>>(new Set());
  // The level's first SÚPER LEXIO already showed its big sign
  const superSigned = useRef(false);
  // Words found out of MODO LEXIO (every WORDS_PER_HINT, a hint letter)
  const plainWords = useRef(0);
  // …and in SÚPER / HIPER LEXIO (each one a letter; a group, its share)
  const superWordsBefore = useRef(0);
  const lastActivity = useRef(startedAt);
  const lexioRef = useRef(lexio);
  lexioRef.current = lexio;
  const hintsRef = useRef(hints);
  hintsRef.current = hints;
  const missing = useMemo(
    () => possibleWords.filter((w) => !correctWords.includes(w)),
    [possibleWords, correctWords],
  );
  const banned = useMemo(() => new Set(secretLetters.toLowerCase()), [secretLetters]);
  const bannedRef = useRef(banned);
  bannedRef.current = banned;
  const missingRef = useRef(missing);
  missingRef.current = missing;
  // The board can arrive after the first render: they wait for it
  useEffect(() => {
    if (!enabled || hintsRef.current.length > 0) return;
    const opening = openingHints(effects, possibleWords, bannedRef.current, alsoShownRef.current, perfectStarts);
    if (opening.length > 0) setHints(opening);
    // (only once the board is there)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, possibleWords]);
  // The tiles can arrive after the words: a hint already given on the
  // hidden or the fake letter goes, and another one comes in its place
  useEffect(() => {
    if (!enabled || banned.size === 0) return;
    setHints((prev) => {
      let kept = allowedHints(prev, banned);
      if (kept.length === prev.length) return prev;
      for (let i = kept.length; i < prev.length; i++) {
        const h = pickHint(missingRef.current, visible(kept), Math.random, banned);
        if (h) kept = [...kept, h];
      }
      return kept;
    });
  }, [enabled, banned]);

  // Seconds won or lost in the round: the clock (store) and its animation
  const [clockFx, setClockFx] = useState<{ id: number; seconds: number } | null>(null);
  const addSeconds = useCallback((seconds: number) => {
    if (seconds === 0) return;
    useArcadeStore.getState().addRoundSeconds(seconds);
    setClockFx((prev) => ({ id: (prev?.id ?? 0) + 1, seconds }));
  }, []);
  const overRef = useRef(over);
  overRef.current = over;
  const wrongWord = useCallback(() => {
    if (!enabled || overRef.current || effects.wrongWordSeconds <= 0) return;
    addSeconds(-effects.wrongWordSeconds);
  }, [enabled, effects.wrongWordSeconds, addSeconds]);

  const goalRef = useRef(goalReached);
  goalRef.current = goalReached;
  const maxTier = hyperAvailable ? TIER_HYPER : TIER_SUPER;
  /** What the screen shows of a step (its multiplier: the goal as it is now) */
  const runOf = (state: LexioState, since: number, sign: boolean): LexioRun => ({
    multiplier: lexioTier(state.tier, goalRef.current).multiplier,
    until: state.activeUntil,
    tier: state.tier,
    // (HIPER LEXIO looks like SÚPER LEXIO, with its own texts)
    super: state.tier >= TIER_SUPER,
    since,
    sign,
  });

  // Each word found: the bar, and the ladder's points
  useEffect(() => {
    if (!enabled) return;
    const fresh = correctWords.filter((w) => !seen.current.has(w));
    for (const w of fresh) seen.current.add(w);
    if (fresh.length === 0) return;
    const now = Date.now();
    lastActivity.current = now;
    let state = lexioSettle(lexioRef.current, now, tuning);
    let started: { tier: number; sign: boolean } | null = null;
    const inMode: Record<string, number> = {};
    const inTier: Record<string, number> = {};
    // Golden words give seconds
    const golden = fresh.filter((w) => goldenWords.includes(w)).length;
    if (golden > 0) addSeconds(golden * GOLDEN_SECONDS);
    // …and golden hints: GOLD_HINTS missing words show how they start, and
    // count ×2 (never a golden word, nor one with a golden hint already)
    if (golden > 0) {
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      const given = pickGoldHints(
        pool,
        visible(hintsRef.current),
        shareOf(golden * GOLD_HINTS, share),
        [...goldenWords, ...goldHintWords(goldHintsRef.current)],
        bannedRef.current,
      );
      if (given.length > 0) {
        const all = [...goldHintsRef.current, ...given];
        goldHintsRef.current = all;
        setGoldHints(all);
        setHints((prev) => [...prev, ...given]);
        onGoldHintsRef.current?.(all);
      }
    }
    // SÚPER / HIPER LEXIO on: every word found gives a hint (a letter of a
    // missing word)
    let superWords = 0;
    let plainHints = 0;
    let extended = false;
    for (const w of fresh) {
      // (out of the ladder: every few words, a hint letter)
      if (state.tier === 0 && effects.wordsPerHint > 0) {
        plainWords.current++;
        plainHints += shareStep(plainWords.current - 1, 1, 1 / effects.wordsPerHint);
      }
      // (the word that climbs a step counts with the step it was found in)
      if (state.tier > 0) {
        inMode[w] = lexioTier(state.tier, goalReached).multiplier;
        inTier[w] = state.tier;
        extended = true;
      }
      if (state.tier >= TIER_SUPER) superWords++;
      const { state: next, filled, tierUp } = lexioOnWord(state, {
        at: now,
        // (golden words charge GOLDEN_FACTOR times)
        length: goldenWords.includes(w) ? w.length * GOLDEN_FACTOR : w.length,
        usesX: !!xLetter && w.includes(xLetter),
        boardWords: possibleWords.length,
        players,
        maxTier,
      }, tuning);
      state = next;
      if (filled || tierUp) {
        // The big sign (the clocks stop while it crosses): the level's
        // first SÚPER LEXIO and HIPER LEXIO; climbing again, only the ribbon
        const sign = tierUp === TIER_HYPER || (tierUp === TIER_SUPER && !superSigned.current);
        if (tierUp === TIER_SUPER) superSigned.current = true;
        if (sign) state = { ...state, activeUntil: state.activeUntil + LEXIO_BANNER_MS };
        started = { tier: state.tier, sign };
      }
    }
    setLexio(state);
    if (Object.keys(inMode).length) {
      setLexioWords((prev) => ({ ...prev, ...inMode }));
      setLexioTiers((prev) => ({ ...prev, ...inTier }));
    }
    if (!started && extended) {
      const until = state.activeUntil;
      setMode((prev) => (prev ? { ...prev, until, ext: (prev.ext ?? 0) + 1 } : prev));
    }
    if (started) {
      const s = started as { tier: number; sign: boolean };
      setMode(runOf(state, now, s.sign));
      // MODO LEXIO shows how 3 to 7 missing words start (SÚPER, two more;
      // HIPER, the first letter of every missing word)
      // (added to what is there now: a hint given in the same moment, or
      // any before, is never dropped)
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      const all = arcadeTierStarts(s.tier, possibleWords.length);
      const starts = Number.isFinite(all) ? shareOf(all, share) : all;
      setHints((prev) => [
        ...prev,
        ...(Number.isFinite(starts)
          ? allowedHints(pickWordStarts(pool, visible(prev), starts), bannedRef.current)
          : pickFirstLetters(pool, visible(prev), bannedRef.current)),
      ]);
    }
    // (SÚPER / HIPER LEXIO's letters, and the ones for words found out of
    // the ladder)
    const superHints = shareStep(superWordsBefore.current, superWords, share);
    superWordsBefore.current += superWords;
    if (superHints + plainHints > 0) {
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      setHints((prev) => {
        const out = [...prev];
        for (let i = 0; i < superHints + plainHints; i++) {
          const h = pickHint(pool, visible(out), Math.random, bannedRef.current);
          if (h) out.push(h);
        }
        return out;
      });
    }
    // (the words list is all that matters here)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correctWords, enabled]);

  // The combo shows while the next word can still keep it going
  const [, setTick] = useState(0);
  useEffect(() => {
    if (lexio.lastWordAt === null) return;
    const left = lexio.lastWordAt + effects.comboWindowMs - Date.now();
    if (left <= 0) return;
    const id = setTimeout(() => setTick((n) => n + 1), left + 20);
    return () => clearTimeout(id);
  }, [lexio.lastWordAt, effects.comboWindowMs]);
  const comboLive =
    lexio.lastWordAt !== null && Date.now() - lexio.lastWordAt <= effects.comboWindowMs
      ? lexio.combo
      : 0;

  // A step's clock runs out: one step down with a few seconds to climb
  // again (its ribbon shoots in), MODO LEXIO out
  useEffect(() => {
    if (!mode) return;
    const id = setTimeout(() => {
      const now = Date.now();
      const state = lexioSettle(lexioRef.current, now, tuning);
      if (state === lexioRef.current) return;
      setLexio(state);
      setMode(state.tier > 0 ? runOf(state, now, false) : null);
    }, Math.max(0, mode.until - Date.now()) + 5);
    return () => clearTimeout(id);
  }, [mode, tuning]);
  // The goal reached while a step runs: its multiplier goes up
  const shownMode = useMemo(
    () => (mode ? { ...mode, multiplier: lexioTier(mode.tier ?? 1, goalReached).multiplier } : null),
    [mode, goalReached],
  );

  // A while without a word: a hint letter (a few at most in the round; the era's
  // rules change both)
  useEffect(() => {
    if (!enabled || over || autoHints >= effects.maxAutoHints) return;
    const id = setInterval(() => {
      const since = Date.now() - Math.max(lastActivity.current, startedAt);
      if (since < effects.autoHintMs) return;
      // (from era 5, how a word starts)
      const pick = effects.startHintsOnly ? pickStartHint : pickHint;
      const h = pick(missingRef.current, visible(hintsRef.current), Math.random, bannedRef.current);
      lastActivity.current = Date.now();
      if (!h) return;
      setHints((prev) => [...prev, h]);
      setAutoHints((n) => n + 1);
    }, 500);
    return () => clearInterval(id);
  }, [enabled, over, autoHints, startedAt, effects.maxAutoHints, effects.autoHintMs, effects.startHintsOnly]);

  // SALVAVIDAS: the last seconds without the goal, some words started
  // (once a level)
  const lifelineTried = useRef(false);
  const [lifelineGiven, setLifelineGiven] = useState(false);
  useEffect(() => {
    if (!enabled || over || !lifeline || lifelineTried.current || missingRef.current.length === 0) return;
    lifelineTried.current = true;
    const n = shareOf(lifelineWords(possibleWords.length), share);
    const given = pickLifeline(missingRef.current, visible(hintsRef.current), n, bannedRef.current);
    if (!given.length) return;
    setHints((prev) => uniqueHints([...prev, ...given]));
    setLifelineGiven(true);
    lifelineSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, over, lifeline]);

  // Every word worth more: MODO LEXIO's ×2 / ×3, and FICHA DE ORO's ×2 on
  // the words with the X tile (both: they multiply)
  const multipliers = useMemo(() => {
    if (!effects.xDouble || !xLetter) return lexioWords;
    const out: Record<string, number> = { ...lexioWords };
    for (const w of correctWords) if (w.includes(xLetter)) out[w] = (out[w] ?? 1) * 2;
    return out;
  }, [lexioWords, effects.xDouble, xLetter, correctWords]);

  const lexioExtra = useMemo(
    () =>
      Object.entries(multipliers).reduce(
        (sum, [w, m]) => sum + Math.round(wordPoints(w) * (m - 1)),
        0,
      ),
    [multipliers, wordPoints],
  );
  // FICHA DE ORO's part: everything over what MODO LEXIO alone gave
  const goldExtra = useMemo(() => {
    if (!effects.xDouble || !xLetter) return 0;
    const lexioOnly = Object.entries(lexioWords).reduce(
      (sum, [w, m]) => sum + Math.round(wordPoints(w) * (m - 1)),
      0,
    );
    return Math.max(0, lexioExtra - lexioOnly);
  }, [effects.xDouble, xLetter, lexioWords, lexioExtra, wordPoints]);

  return {
    fill: lexioFill(lexio, possibleWords.length, players, tuning),
    combo: comboLive,
    mode: shownMode,
    superFill: mode ? superFill(lexio, possibleWords.length, players, tuning, maxTier) : 0,
    hints,
    lexioWords: multipliers,
    lexioTiers,
    lexioExtra,
    goldExtra,
    goldHints,
    clockFx,
    lifeline: lifelineGiven,
    wrongWord,
  };
}

/** The hint letters a level starts with: CATALEJO's (the first and last
 *  letters of one of the longest words), PISTAS RÁPIDAS's (startHints,
 *  spread over the words) and the perfect prize's word starts */
function openingHints(
  effects: EraEffects,
  words: string[],
  banned?: ReadonlySet<string>,
  alsoShown: Hint[] = [],
  starts = 0,
): Hint[] {
  if (words.length === 0) return [];
  let shown: Hint[] = [];
  if (effects.spyglass) {
    const longest = Math.max(...words.map((w) => w.length));
    const word = [...words].filter((w) => w.length === longest).sort()[0];
    shown = allowedHints(
      [
        { word, index: 0 },
        { word, index: word.length - 1 },
      ],
      banned,
    );
  }
  for (let i = 0; i < effects.startHints; i++) {
    const h = pickHint(words, [...alsoShown, ...shown], Math.random, banned);
    if (h) shown = [...shown, h];
  }
  for (let i = 0; i < starts; i++) {
    const h = pickStartHint(words, [...alsoShown, ...shown], Math.random, banned);
    if (h) shown = [...shown, h];
  }
  // (CATALEJO's letters may be gift ones too: once each)
  return uniqueHints(shown.filter((h) => !alsoShown.some((o) => o.word === h.word && o.index === h.index)));
}
