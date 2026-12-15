import { useEffect, useMemo, useRef, useState } from "react";

import { pickHint, type Hint } from "../modes/arcade/lexio";
import { seeded } from "../utils/giftHints";

/** BABEL: this long without a word, a letter of a missing word shows */
export const IDLE_HINT_MS = 15000;
export const IDLE_MAX_HINTS = 3;

interface Input {
  enabled: boolean;
  /** The round is over (no more hints) */
  over: boolean;
  possibleWords: string[];
  correctWords: string[];
  /** Letters no hint may show: the hidden tile's and the fake one's */
  secretLetters?: string;
  /** Words that can't be seen now (an elite's fog on their column): no
   *  hint on them; when none is left to pick, the hint waits */
  blockedWords?: string[];
  /** Brújula: sooner (ms without a word) and more of them a floor */
  everyMs?: number;
  maxHints?: number;
}

/**
 * A hint letter after a while without a word (BABEL's floors; INFINITO has
 * its own, tuned by the era's rules: useArcadeRound). The letter is drawn
 * from the board's words and how many hints came before, so every screen
 * of a room shows the same one.
 */
export default function useIdleHints({
  enabled,
  over,
  possibleWords,
  correctWords,
  secretLetters = "",
  blockedWords,
  everyMs = IDLE_HINT_MS,
  maxHints = IDLE_MAX_HINTS,
}: Input): Hint[] {
  const [hints, setHints] = useState<Hint[]>([]);
  const hintsRef = useRef(hints);
  hintsRef.current = hints;
  const lastActivity = useRef(Date.now());
  const boardKey = useMemo(() => [...possibleWords].sort().join(","), [possibleWords]);
  // A new board: from zero
  useEffect(() => {
    setHints([]);
    lastActivity.current = Date.now();
  }, [boardKey]);
  useEffect(() => {
    lastActivity.current = Date.now();
  }, [correctWords.length]);
  const live = useRef({ possibleWords, correctWords, secretLetters, blockedWords });
  live.current = { possibleWords, correctWords, secretLetters, blockedWords };
  const count = hints.length;
  useEffect(() => {
    if (!enabled || over || !boardKey || count >= maxHints) return;
    const id = setInterval(() => {
      if (Date.now() - lastActivity.current < everyMs) return;
      const now = live.current;
      const missing = now.possibleWords
        .filter((w) => !now.correctWords.includes(w) && !now.blockedWords?.includes(w))
        .sort();
      const h = pickHint(
        missing,
        hintsRef.current,
        seeded(`${boardKey}#${hintsRef.current.length}`),
        new Set(now.secretLetters.toLowerCase()),
      );
      // (nothing to show yet: it comes as soon as a word can take it)
      if (!h) return;
      lastActivity.current = Date.now();
      setHints((prev) => [...prev, h]);
    }, 500);
    return () => clearInterval(id);
  }, [enabled, over, boardKey, count, everyMs, maxHints]);
  return hints;
}
