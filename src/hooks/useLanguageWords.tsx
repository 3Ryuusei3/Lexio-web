import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { loadWordList, useWordLists, type WordListKey } from "../data/wordLists";
import Difficulty from "../types/Difficulty";

type WordsDifficulty = "easy" | "medium" | "hard";

const isWordsDifficulty = (value: unknown): value is WordsDifficulty =>
  value === "easy" || value === "medium" || value === "hard";

/** Same array while a list is loading (effects that depend on it stay put) */
const NONE: string[] = [];

const keyFor = (language: string, difficulty: WordsDifficulty): WordListKey =>
  language === "en" ? "en" : `es-${difficulty}`;

/**
 * The dictionary for this difficulty and language (and the Estándar one,
 * the most common words). Loaded on demand (see data/wordLists): empty
 * until it arrives, then the component updates.
 */
const useLanguageWords = (difficulty: Difficulty) => {
  const { i18n } = useTranslation();
  // Unknown values (old saved state, a room or daily challenge with another
  // name) fall back to medium instead of crashing the whole page
  const effective: WordsDifficulty = isWordsDifficulty(difficulty) ? difficulty : "medium";
  const key = keyFor(i18n.language, effective);
  const easyKey = keyFor(i18n.language, "easy");
  const words = useWordLists((s) => s.lists[key]);
  const easyWords = useWordLists((s) => s.lists[easyKey]);

  useEffect(() => {
    void loadWordList(key).catch(() => {});
    void loadWordList(easyKey).catch(() => {});
  }, [key, easyKey]);

  return {
    words: words ?? NONE,
    // Estándar list (most common words): the first levels lean on it
    easyWords: easyWords ?? NONE,
    language: i18n.language,
  };
};

export default useLanguageWords;
