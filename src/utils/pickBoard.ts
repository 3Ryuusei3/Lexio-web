import type { BoardSpec } from "../modes/types";

export const countLetters = (word: string) =>
  word.split("").reduce(
    (acc, letter) => {
      acc[letter] = (acc[letter] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

export const canFormWord = (
  wordCount: Record<string, number>,
  lettersCount: Record<string, number>,
) => {
  for (const letter in wordCount) {
    if (!lettersCount[letter] || lettersCount[letter] < wordCount[letter]) {
      return false;
    }
  }
  return true;
};

const hasLetterCombination = (word: string, combinations: string[]) =>
  combinations.some((combo) => word.includes(combo));

const hasAnyLetter = (word: string, letters: string[]) =>
  letters.some((letter) => word.includes(letter));

export interface PickBoardInput {
  /** The dictionary of the difficulty played */
  words: string[];
  /** The Estándar list (most common words) */
  easyWords: string[];
  board: BoardSpec;
  rareLetters: string[];
  /** Words of the previous rounds (not repeated while there are others) */
  previousRoundsWords?: string[];
  /** Words seen lately (this game, earlier games, other modes): boards with
   *  few of them come first */
  seenWords?: Set<string>;
  rand?: () => number;
}

/** A fresh board: at most this share of its words seen lately */
export const MAX_SEEN_SHARE = 0.35;

/** How much of a board was seen lately (its board word: all of it) */
export const seenShare = (base: string, list: string[], seen: Set<string> | undefined) =>
  !seen?.size ? 0 : seen.has(base) ? 1 : list.filter((w) => seen.has(w)).length / Math.max(1, list.length);

/**
 * A level's board, as its BoardSpec says: the board word and the words to
 * find (shortest first). Strictest rules first; when nothing fits they relax
 * step by step, so it never gets stuck. Pure: the game and the difficulty
 * simulation share it.
 */
export function pickBoard({
  words,
  easyWords,
  board,
  rareLetters,
  previousRoundsWords = [],
  seenWords,
  rand = Math.random,
}: PickBoardInput): { word: string; possibleWords: string[] } {
  const randomOf = (list: string[]) => list[Math.floor(rand() * list.length)];
  const [minLength, maxLength] = board.wordLength;
  const filteredWords = words.filter(
    (word) => word.length >= minLength && word.length <= maxLength,
  );
  const used = new Set(previousRoundsWords);
  const availableWords = filteredWords.filter((word) => !used.has(word.toLowerCase()));
  const wordsToUse = availableWords.length >= 5 ? availableWords : filteredWords;

  const easySet = new Set(easyWords);
  const rareCount = (w: string) => w.split("").filter((l) => rareLetters.includes(l)).length;

  // Board words allowed at this level (letters and length)
  const { letterRule, strict: strictRule } = board;
  const fitsLevel = (w: string, strict: boolean): boolean => {
    const upper = w.toUpperCase();
    if (letterRule?.combos && !hasLetterCombination(upper, letterRule.combos)) return false;
    if (letterRule?.anyOf && !hasAnyLetter(upper, letterRule.anyOf)) return false;
    if (!strict) return true;
    if (strictRule.minLen !== undefined && w.length < strictRule.minLen) return false;
    if (strictRule.maxLen !== undefined && w.length > strictRule.maxLen) return false;
    if (strictRule.maxRare !== undefined && rareCount(w) > strictRule.maxRare) return false;
    // The board word itself a common one too
    if (strictRule.baseMustBeEasy && !easySet.has(w)) return false;
    if (strictRule.easyLetters) {
      const { letters, min } = strictRule.easyLetters;
      let n = 0;
      for (const l of w) if (letters.includes(l)) n++;
      if (n < min) return false;
    }
    return true;
  };

  // Forjador: a letter twice or more (relaxed with the rest)
  const repeat = board.repeatLetter;
  const repeats = (w: string) => !repeat || (countLetters(w)[repeat] ?? 0) >= 2;

  // Letter counts worked out once (each attempt checks the whole list)
  const wordCounts = wordsToUse.map(countLetters);
  const possibleFor = (base: string) => {
    const count = countLetters(base);
    return wordsToUse.filter((w, i) => w.length <= base.length && canFormWord(wordCounts[i], count));
  };
  // Words to find within the range; maybe most of them common ones
  const [minCount, maxCount] = board.wordCount;
  const minEasyShare = board.minEasyShare;
  const isGoodBoard = (list: string[], checkEasy: boolean) => {
    if (list.length < minCount || list.length > maxCount) return false;
    if (!checkEasy || minEasyShare === null) return true;
    const easyShare = list.filter((w) => easySet.has(w)).length / list.length;
    return easyShare >= minEasyShare;
  };

  // (fresh: boards whose words were mostly not seen lately; if none comes
  // up, the least seen of those that did)
  const pick = (candidates: string[], checkEasy: boolean, attempts: number, fresh = false) => {
    if (fresh && (!seenWords || seenWords.size === 0)) return null;
    let least: { base: string; list: string[] } | null = null;
    let leastSeen = Infinity;
    for (let i = 0; i < attempts && candidates.length > 0; i++) {
      const base = randomOf(candidates);
      if (fresh && seenWords!.has(base)) continue;
      const list = possibleFor(base);
      if (!isGoodBoard(list, checkEasy)) continue;
      const seen = fresh ? seenShare(base, list, seenWords) : 0;
      if (seen <= MAX_SEEN_SHARE) return { base, list };
      if (seen < leastSeen) {
        leastSeen = seen;
        least = { base, list };
      }
    }
    return least;
  };

  // Cartógrafo: the board chosen in the antesala
  if (board.forcedWord) {
    const forced = board.forcedWord;
    const list = possibleFor(forced);
    list.sort((a, b) => a.length - b.length || a.localeCompare(b));
    return { word: forced, possibleWords: list };
  }
  const strict = wordsToUse.filter((w) => fitsLevel(w, true));
  const loose = wordsToUse.filter((w) => fitsLevel(w, false));
  const checksEasy = minEasyShare !== null;
  const forged = repeat ? strict.filter(repeats) : [];
  const forgedLoose = repeat ? loose.filter(repeats) : [];
  const chosen =
    (forged.length ? pick(forged, false, 120, true) : null) ??
    (forged.length ? pick(forged, false, 120) : null) ??
    pick(strict, checksEasy, 160, true) ??
    (forgedLoose.length ? pick(forgedLoose, false, 100) : null) ??
    pick(strict, checksEasy, 120) ??
    (checksEasy ? pick(strict, false, 60) : null) ??
    pick(loose.length ? loose : wordsToUse, false, 100);

  const word = chosen ? chosen.base : randomOf(strict.length ? strict : wordsToUse);
  const possibleWords = chosen ? chosen.list : possibleFor(word);
  possibleWords.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return { word, possibleWords };
}
