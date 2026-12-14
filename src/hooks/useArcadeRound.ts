import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  emptyLexio,
  lexioFill,
  lexioMode,
  lexioOnWord,
  lexioSuper,
  superFill,
  pickHint,
  pickWordStarts,
  LEXIO_WORD_MS,
  SUPER_WORD_MS,
  LEXIO_BANNER_MS,
  type Hint,
  type LexioState,
  type LexioTuning,
} from "../modes/arcade/lexio";
import { LONG_WORD_LEN, type EraEffects } from "../modes/arcade/eraRules";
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
  /** What those multipliers added to the letters' points */
  lexioExtra: number;
  /** Of it: what FICHA DE ORO added (the rest is MODO LEXIO's) */
  goldExtra: number;
  /** The last seconds the round won or lost (LARGUITAS, CRISTAL): a key
   *  for its animation */
  clockFx: { id: number; seconds: number } | null;
  /** A word that isn't on the board (CRISTAL takes seconds) */
  wrongWord: () => void;
}

export interface LexioRun {
  multiplier: number;
  until: number;
  super?: boolean;
  /** When it started (or started again): its sign then, not with each
   *  word's extra second */
  since?: number;
  /** Words that kept it going (each one's "+1 S") */
  ext?: number;
}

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
}

/**
 * INFINITO arcade, one round: the LEXIO bar (combos and the X tile charge
 * it; full, MODO LEXIO multiplies the points and shows letters), and a
 * hint letter after 15 s without a word (3 at most); filled again during
 * MODO LEXIO, SÚPER LEXIO (stronger, 3 more starts). The era's rules tune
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
  effects,
  players = 1,
}: Input): ArcadeRoundState {
  const tuning = useMemo<LexioTuning>(
    () => ({
      comboWindowMs: effects.comboWindowMs,
      barFactor: effects.barFactor,
      maxFills: effects.maxFills,
    }),
    [effects.comboWindowMs, effects.barFactor, effects.maxFills],
  );
  const [lexio, setLexio] = useState<LexioState>(emptyLexio);
  const [mode, setMode] = useState<LexioRun | null>(null);
  // From the start: CATALEJO's letters, PISTAS RÁPIDAS's two
  const [hints, setHints] = useState<Hint[]>(() => openingHints(effects, possibleWords));
  const [autoHints, setAutoHints] = useState(0);
  const [lexioWords, setLexioWords] = useState<Record<string, number>>({});
  const seen = useRef(0);
  const lastActivity = useRef(startedAt);
  const lexioRef = useRef(lexio);
  lexioRef.current = lexio;
  const hintsRef = useRef(hints);
  hintsRef.current = hints;
  const missing = useMemo(
    () => possibleWords.filter((w) => !correctWords.includes(w)),
    [possibleWords, correctWords],
  );
  const missingRef = useRef(missing);
  missingRef.current = missing;
  // The board can arrive after the first render: they wait for it
  useEffect(() => {
    if (!enabled || hintsRef.current.length > 0) return;
    const opening = openingHints(effects, possibleWords);
    if (opening.length > 0) setHints(opening);
    // (only once the board is there)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, possibleWords]);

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
    const fresh = correctWords.slice(seen.current);
    seen.current = correctWords.length;
    if (fresh.length === 0) return;
    const now = Date.now();
    lastActivity.current = now;
    let state = lexioRef.current;
    let started: { multiplier: number; until: number; starts: number; super?: boolean } | null = null;
    let multiplier = mode && now < lexioRef.current.activeUntil ? mode.multiplier : 0;
    const inMode: Record<string, number> = {};
    // LARGUITAS: long words give seconds
    const longOnes = fresh.filter((w) => w.length >= LONG_WORD_LEN).length;
    if (effects.longWordSeconds > 0 && longOnes > 0) addSeconds(longOnes * effects.longWordSeconds);
    // SÚPER LEXIO on: every word found gives a hint (a letter of a missing word)
    let superWords = 0;
    let extended = false;
    for (const w of fresh) {
      if (now < state.activeUntil && multiplier) inMode[w] = multiplier;
      if (now < state.activeUntil && state.superOn) superWords++;
      // A word in MODO LEXIO / SÚPER LEXIO: its clock lasts a little longer
      if (now < state.activeUntil) {
        state = { ...state, activeUntil: state.activeUntil + (state.superOn ? SUPER_WORD_MS : LEXIO_WORD_MS) };
        extended = true;
      }
      const { state: next, filled, superFilled } = lexioOnWord(state, {
        at: now,
        length: w.length,
        usesX: !!xLetter && w.includes(xLetter),
        boardWords: possibleWords.length,
        players,
      }, tuning);
      state = next;
      if (filled || superFilled) {
        // SÚPER LEXIO: stronger, the clock again from the start, 3 starts
        const m = superFilled
          ? lexioSuper(goalReached, effects.lexioMsFactor)
          : lexioMode(goalReached, effects.lexioMsFactor);
        state = { ...state, activeUntil: now + m.ms };
        started = { multiplier: m.multiplier, until: now + m.ms, starts: m.starts, super: !!superFilled };
        multiplier = m.multiplier;
      }
    }
    setLexio(state);
    if (Object.keys(inMode).length) setLexioWords((prev) => ({ ...prev, ...inMode }));
    if (!started && extended) {
      const until = state.activeUntil;
      setMode((prev) => (prev ? { ...prev, until, ext: (prev.ext ?? 0) + 1 } : prev));
    }
    if (started) {
      const s = started as { multiplier: number; until: number; starts: number; super?: boolean };
      // SÚPER LEXIO: its sign crosses the screen with the round's clock
      // stopped (each device stops its own, see GameScreen) and its own
      // clock too. MODO LEXIO only shows its ribbon: nothing stops
      setMode({
        multiplier: s.multiplier,
        until: s.until + (s.super ? LEXIO_BANNER_MS : 0),
        super: s.super,
        since: now,
      });
      // MODO LEXIO shows how two missing words start (SÚPER, three more)
      // (added to what is there now: a hint given in the same moment, or
      // any before, is never dropped)
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      setHints((prev) => [...prev, ...pickWordStarts(pool, prev, s.starts)]);
    }
    if (superWords > 0) {
      const pool = missingRef.current.filter((w) => !fresh.includes(w));
      setHints((prev) => {
        const out = [...prev];
        for (let i = 0; i < superWords; i++) {
          const h = pickHint(pool, out);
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

  // MODO LEXIO ends
  useEffect(() => {
    if (!mode) return;
    const id = setTimeout(() => setMode(null), Math.max(0, mode.until - Date.now()));
    return () => clearTimeout(id);
  }, [mode]);

  // 15 s without a word: a hint letter (3 at most in the round; the era's
  // rules change both)
  useEffect(() => {
    if (!enabled || over || autoHints >= effects.maxAutoHints) return;
    const id = setInterval(() => {
      const since = Date.now() - Math.max(lastActivity.current, startedAt);
      if (since < effects.autoHintMs) return;
      const h = pickHint(missingRef.current, hintsRef.current);
      lastActivity.current = Date.now();
      if (!h) return;
      setHints((prev) => [...prev, h]);
      setAutoHints((n) => n + 1);
    }, 500);
    return () => clearInterval(id);
  }, [enabled, over, autoHints, startedAt, effects.maxAutoHints, effects.autoHintMs]);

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
    mode,
    superFill: mode ? superFill(lexio, possibleWords.length, players, tuning) : 0,
    hints,
    lexioWords: multipliers,
    lexioExtra,
    goldExtra,
    clockFx,
    wrongWord,
  };
}

/** The hint letters a level starts with: CATALEJO's (the first and last
 *  letters of one of the longest words) and PISTAS RÁPIDAS's (startHints,
 *  spread over the words) */
function openingHints(effects: EraEffects, words: string[]): Hint[] {
  if (words.length === 0) return [];
  let shown: Hint[] = [];
  if (effects.spyglass) {
    const longest = Math.max(...words.map((w) => w.length));
    const word = [...words].filter((w) => w.length === longest).sort()[0];
    shown = [
      { word, index: 0 },
      { word, index: word.length - 1 },
    ];
  }
  for (let i = 0; i < effects.startHints; i++) {
    const h = pickHint(words, shown);
    if (h) shown = [...shown, h];
  }
  return shown;
}
