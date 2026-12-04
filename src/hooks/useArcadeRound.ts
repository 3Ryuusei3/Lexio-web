import { useEffect, useMemo, useRef, useState } from "react";

import {
  AUTO_HINT_MS,
  COMBO_WINDOW_MS,
  MAX_AUTO_HINTS,
  emptyLexio,
  lexioFill,
  lexioMode,
  lexioOnWord,
  pickHint,
  type Hint,
  type LexioState,
} from "../modes/arcade/lexio";

export interface ArcadeRoundState {
  /** 0–1: how full the LEXIO bar is */
  fill: number;
  /** Words in a row (less than 5 s apart; 0 once the 5 s pass) */
  combo: number;
  /** MODO LEXIO running: its multiplier and when it ends */
  mode: { multiplier: number; until: number } | null;
  /** Letters shown in the word list (auto hints and MODO LEXIO's) */
  hints: Hint[];
  /** Words found during MODO LEXIO, with their multiplier */
  lexioWords: Record<string, number>;
  /** What MODO LEXIO added to the letters' points */
  lexioExtra: number;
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
}

/**
 * INFINITO arcade, one round: the LEXIO bar (combos and the X tile charge
 * it; full, MODO LEXIO multiplies the points and shows letters), and a
 * hint letter after 15 s without a word (3 at most).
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
}: Input): ArcadeRoundState {
  const [lexio, setLexio] = useState<LexioState>(emptyLexio);
  const [mode, setMode] = useState<{ multiplier: number; until: number } | null>(null);
  const [hints, setHints] = useState<Hint[]>([]);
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

  // Each word found: the bar, and MODO LEXIO's points
  useEffect(() => {
    if (!enabled) return;
    const fresh = correctWords.slice(seen.current);
    seen.current = correctWords.length;
    if (fresh.length === 0) return;
    const now = Date.now();
    lastActivity.current = now;
    let state = lexioRef.current;
    let started: { multiplier: number; until: number; hints: number } | null = null;
    const inMode: Record<string, number> = {};
    for (const w of fresh) {
      if (now < state.activeUntil && mode) inMode[w] = mode.multiplier;
      const { state: next, filled } = lexioOnWord(state, {
        at: now,
        length: w.length,
        usesX: !!xLetter && w.includes(xLetter),
        boardWords: possibleWords.length,
      });
      state = next;
      if (filled) {
        const m = lexioMode(goalReached);
        state = { ...state, activeUntil: now + m.ms };
        started = { multiplier: m.multiplier, until: now + m.ms, hints: m.hints };
      }
    }
    setLexio(state);
    if (Object.keys(inMode).length) setLexioWords((prev) => ({ ...prev, ...inMode }));
    if (started) {
      const s = started as { multiplier: number; until: number; hints: number };
      setMode({ multiplier: s.multiplier, until: s.until });
      // MODO LEXIO shows letters of missing words
      let shown = hintsRef.current;
      for (let i = 0; i < s.hints; i++) {
        const h = pickHint(
          missingRef.current.filter((w) => !fresh.includes(w)),
          shown,
        );
        if (h) shown = [...shown, h];
      }
      setHints(shown);
    }
    // (the words list is all that matters here)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correctWords, enabled]);

  // The combo shows while the next word can still keep it going
  const [, setTick] = useState(0);
  useEffect(() => {
    if (lexio.lastWordAt === null) return;
    const left = lexio.lastWordAt + COMBO_WINDOW_MS - Date.now();
    if (left <= 0) return;
    const id = setTimeout(() => setTick((n) => n + 1), left + 20);
    return () => clearTimeout(id);
  }, [lexio.lastWordAt]);
  const comboLive =
    lexio.lastWordAt !== null && Date.now() - lexio.lastWordAt <= COMBO_WINDOW_MS ? lexio.combo : 0;

  // MODO LEXIO ends
  useEffect(() => {
    if (!mode) return;
    const id = setTimeout(() => setMode(null), Math.max(0, mode.until - Date.now()));
    return () => clearTimeout(id);
  }, [mode]);

  // 15 s without a word: a hint letter (3 at most in the round)
  useEffect(() => {
    if (!enabled || over || autoHints >= MAX_AUTO_HINTS) return;
    const id = setInterval(() => {
      const since = Date.now() - Math.max(lastActivity.current, startedAt);
      if (since < AUTO_HINT_MS) return;
      const h = pickHint(missingRef.current, hintsRef.current);
      lastActivity.current = Date.now();
      if (!h) return;
      setHints((prev) => [...prev, h]);
      setAutoHints((n) => n + 1);
    }, 500);
    return () => clearInterval(id);
  }, [enabled, over, autoHints, startedAt]);

  const lexioExtra = useMemo(
    () =>
      Object.entries(lexioWords).reduce(
        (sum, [w, m]) => sum + Math.round(wordPoints(w) * (m - 1)),
        0,
      ),
    [lexioWords, wordPoints],
  );

  return {
    fill: lexioFill(lexio, possibleWords.length),
    combo: comboLive,
    mode,
    hints,
    lexioWords,
    lexioExtra,
  };
}
