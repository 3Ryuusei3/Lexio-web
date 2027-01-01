import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  boardCharge,
  emptyLexio,
  lexioFill,
  lexioMark,
  lexioMarks,
  lexioMultiplier,
  lexioOnWord,
  lexioSignMs,
  quickFill,
  lexioStarts,
  wordCharge,
  allowedHints,
  pickHint,
  pickStartHint,
  pickWordStarts,
  uniqueHints,
  LEXIO_KEEPS_MS,
  LEXIO_STEPS,
  TIER_SUPER,
  type Hint,
  type LexioState,
  type LexioTuning,
} from "../modes/arcade/lexio";
import { groupEffects, type EraEffects } from "../modes/arcade/eraRules";
import { hintShare, shareOf, shareStep } from "../modes/groupGoal";
import { lifelineSound, lifelineWords, pickLifeline } from "../modes/lifeline";
import { GOLDEN_SECONDS, GOLD_HINTS, goldHintWords, pickGoldHints } from "../modes/golden";
import useArcadeStore from "../store/useArcadeStore";

export interface ArcadeRoundState {
  /** 0–1: how full the LEXIO bar is (it never goes down) */
  fill: number;
  /** 0–1: where on it MODO LEXIO is (SÚPER LEXIO: its end) */
  mark: number;
  /** What each of the two multiplies by */
  steps: readonly [number, number];
  /** MODO LEXIO (super: SÚPER LEXIO), until the level ends */
  mode: LexioRun | null;
  /** Letters shown in the word list (auto hints and MODO LEXIO's) */
  hints: Hint[];
  /** Words worth more, with their multiplier (MODO LEXIO, FICHA DE ORO) */
  lexioWords: Record<string, number>;
  /** Whether each was found in MODO LEXIO (1) or in SÚPER LEXIO (2; none: only
   *  FICHA DE ORO): its look in the list, whatever FICHA DE ORO multiplies */
  lexioTiers: Record<string, number>;
  /** What those multipliers added to the letters' points */
  lexioExtra: number;
  /** Golden hints: the letters the golden words found gave (also in
   *  `hints`); their words count ×2 */
  goldHints: Hint[];
  /** Of it: what FICHA DE ORO added (the rest is MODO LEXIO's) */
  goldExtra: number;
  /** COMBO: how long it lasts, and whether it still counts in SÚPER LEXIO
   *  (BABEL's cards; none: INFINITO's) */
  combo?: { ms: number; keeps: boolean };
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
  /** (far away, LEXIO_KEEPS_MS: it lasts until the level ends) */
  until: number;
  super?: boolean;
  /** 1 MODO LEXIO, 2 SÚPER LEXIO (3, HIPER LEXIO, only from hosts on an app
   *  from before December 2026) */
  tier?: number;
  /** When it came in: its sign and the clocks that stop meanwhile */
  since?: number;
  /** It comes in with the big sign */
  sign?: boolean;
}

const NO_GOLDEN: readonly string[] = [];

interface Input {
  enabled: boolean;
  /** Found words, in the order they came */
  correctWords: string[];
  possibleWords: string[];
  /** The X tile's letter (its words fill the bar twice) */
  xLetter: string | null;
  /** The round's clock started at (ms) */
  startedAt: number;
  /** The round is over (no more hints) */
  over: boolean;
  wordPoints: (word: string) => number;
  /** Rooms: who found a word (each one's quick words are their own) */
  finderOf?: (word: string) => string | undefined;
  /** What the era's rules change (hints, bar, X tile, seconds) */
  effects: EraEffects;
  /** Rooms: how many play (they fill one bar, that asks for more) */
  players?: number;
  /** Letters no hint may show: the hidden tile's and the fake one's */
  secretLetters?: string;
  /** Letters other sources already show (the gift letter): no hint lands
   *  on them */
  alsoShown?: Hint[];
  /** The perfect prize: how many missing words show how they start as
   *  the level begins */
  perfectStarts?: number;
  /** The golden words: they fill the bar twice and give
   *  GOLDEN_SECONDS each */
  goldenWords?: readonly string[];
  /** Golden hints given (the screen marks their words ×2 before this hook
   *  runs again) */
  onGoldHints?: (hints: Hint[]) => void;
  /** Few seconds left and the goal not reached (modes/lifeline) */
  lifeline?: boolean;
}

/**
 * INFINITO arcade, one round: the LEXIO bar (every word fills it with its
 * letters; at its marks, MODO LEXIO and SÚPER LEXIO multiply the points until
 * the level ends and every word gives a hint, see modes/arcade/lexio), and a
 * hint letter after a while without a word. The era's rules tune all of it,
 * and some win or lose seconds (useArcadeStore.roundBonus).
 */
export default function useArcadeRound({
  enabled,
  correctWords,
  possibleWords,
  xLetter,
  startedAt,
  over,
  wordPoints,
  finderOf,
  effects: eraEffects,
  players = 1,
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
      barFactor: effects.barFactor,
      longFill: effects.longFill,
      shortFill: effects.shortFill,
      start: effects.barStart,
    }),
    [effects.barFactor, effects.longFill, effects.shortFill, effects.barStart],
  );
  /** The words that fill the bar twice: golden, or with the X tile */
  const special = (w: string) => goldenWords.includes(w) || (!!xLetter && w.includes(xLetter));
  const marks = useMemo(
    () => lexioMarks(boardCharge(possibleWords, special), players, tuning),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [possibleWords, goldenWords, xLetter, players, tuning],
  );
  // (null: no word yet, so the bar as the level starts)
  const [bar, setLexio] = useState<LexioState | null>(null);
  const lexio = bar ?? emptyLexio(marks, tuning);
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
  // When each player found their last word (a quick one fills the bar more)
  const lastBy = useRef(new Map<string, number>());
  // Words found out of MODO LEXIO (every WORDS_PER_HINT, a hint letter)
  const plainWords = useRef(0);
  // …and the letters due for those found in it (a group gets its share)
  const modeHintsBefore = useRef(0);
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

  // Each word found: the bar, and MODO LEXIO's points
  useEffect(() => {
    if (!enabled) return;
    const fresh = correctWords.filter((w) => !seen.current.has(w));
    for (const w of fresh) seen.current.add(w);
    if (fresh.length === 0) return;
    const now = Date.now();
    lastActivity.current = now;
    let state = lexioRef.current;
    let started = 0;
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
    // MODO LEXIO on: every word found gives a hint (a letter of a missing
    // word)
    let modeWords = 0;
    let plainHints = 0;
    // (words that come together, as after a reload, aren't quick by each other)
    const before = new Map(lastBy.current);
    for (const w of fresh) {
      // (before it: every few words, a hint letter)
      if (state.tier === 0 && effects.wordsPerHint > 0) {
        plainWords.current++;
        plainHints += shareStep(plainWords.current - 1, 1, 1 / effects.wordsPerHint);
      }
      // (the word that reaches a mark counts as it was found: before it)
      if (state.tier > 0) {
        inMode[w] = lexioMultiplier(state.tier);
        inTier[w] = state.tier;
        modeWords++;
      }
      const by = finderOf?.(w) ?? "";
      lastBy.current.set(by, now);
      const gain = wordCharge(w.length, special(w), tuning) * quickFill(before.get(by), now);
      const r = lexioOnWord(state, gain, marks);
      state = r.state;
      if (r.tierUp) started = r.tierUp;
    }
    setLexio(state);
    if (Object.keys(inMode).length) {
      setLexioWords((prev) => ({ ...prev, ...inMode }));
      setLexioTiers((prev) => ({ ...prev, ...inTier }));
    }
    if (started) {
      // (the sign stops the clock: a combo's time too)
      lastBy.current.forEach((at, by) => lastBy.current.set(by, at + lexioSignMs(started >= TIER_SUPER)));
      // (its sign: SÚPER LEXIO, the big one; the clocks stop with either)
      setMode({
        multiplier: lexioMultiplier(started),
        until: now + LEXIO_KEEPS_MS,
        tier: started,
        super: started >= TIER_SUPER,
        since: now,
        sign: started >= TIER_SUPER,
      });
      // SÚPER LEXIO shows how some missing words start (added to what is
      // there now: a hint given in the same moment is never dropped)
      const starts = shareOf(lexioStarts(started), share);
      if (starts > 0) {
        const pool = missingRef.current.filter((w) => !fresh.includes(w));
        setHints((prev) => [
          ...prev,
          ...allowedHints(pickWordStarts(pool, visible(prev), starts), bannedRef.current),
        ]);
      }
    }
    // (MODO LEXIO's letters, and the ones for words found before it)
    const due = modeWords * effects.modeHints;
    const modeLetters = shareStep(modeHintsBefore.current, due, share);
    modeHintsBefore.current += due;
    if (modeLetters + plainHints > 0) {
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      setHints((prev) => {
        const out = [...prev];
        for (let i = 0; i < modeLetters + plainHints; i++) {
          const h = pickHint(pool, visible(out), Math.random, bannedRef.current);
          if (h) out.push(h);
        }
        return out;
      });
    }
    // (the words list is all that matters here)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correctWords, enabled]);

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
    fill: possibleWords.length ? lexioFill(lexio, marks) : 0,
    mark: lexioMark(marks),
    steps: LEXIO_STEPS,
    mode,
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
