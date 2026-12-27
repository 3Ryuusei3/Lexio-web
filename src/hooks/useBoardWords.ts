/**
 * Every word a board had, from the dictionary of its difficulty (loaded on
 * demand), with the ones found that the dictionary no longer has. Null while
 * it loads. The history's window and the admin's page of a game.
 */
import { useEffect, useMemo, useState } from "react";

import { loadWordList, type WordListKey } from "../data/wordLists";
import { computePossibleWords } from "./useRoomSync";

export default function useBoardWords({
  word,
  difficulty,
  language,
  found,
  known,
}: {
  word: string;
  difficulty?: string;
  language: string;
  found: string[];
  /** The board's words, when they're known already: nothing to load */
  known?: string[];
}): string[] | null {
  const [loaded, setLoaded] = useState<string[] | null>(null);
  const isKnown = !!known;
  useEffect(() => {
    if (isKnown) return;
    let alive = true;
    const d = ["kids", "easy", "medium", "hard"].includes(difficulty ?? "") ? difficulty : "medium";
    const key = `${language === "en" ? "en" : "es"}-${d}` as WordListKey;
    loadWordList(key)
      .then((list) => alive && setLoaded(computePossibleWords(word, list)))
      .catch(() => alive && setLoaded([]));
    return () => {
      alive = false;
    };
  }, [word, difficulty, language, isKnown]);

  const all = known ?? loaded;
  return useMemo(
    () =>
      all &&
      [...new Set([...all, ...found.map((w) => w.toLowerCase())])].sort(
        (a, b) => a.length - b.length || a.localeCompare(b),
      ),
    [all, found],
  );
}
