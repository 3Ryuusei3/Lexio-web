/**
 * Golden words (December 2026), the same in INFINITO and BABEL: every board
 * has one (more with INFINITO's PALABRAS DORADAS or BABEL's DIANA). Found,
 * a golden word gives a prize on top of its points, a share of what the
 * whole board is worth (so its letters don't matter: an Ñ made a ×3 too
 * much), for the points and the goal; seconds (BABEL: and coins), and
 * golden hints (INFINITO: it fills the LEXIO bar twice too, SPECIAL_FILL).
 */
import { seeded } from "../utils/giftHints";

/** A golden word's prize: a base and a share of the board's points (the
 *  base so small boards get something worth it too) */
export const GOLDEN_BASE = 3;
export const GOLDEN_SHARE = 0.08;
/** A golden hint's word's prize: the same, smaller */
export const GOLD_HINT_BASE = 1;
export const GOLD_HINT_SHARE = 0.035;

/** What a board is worth: its words' letters (no card nor multiplier) */
export const boardPointsOf = (words: readonly string[], points: Record<string, number>) =>
  words.reduce((sum, w) => sum + [...w].reduce((n, l) => n + (points[l] ?? 0), 0), 0);
/** The prizes of a board worth `boardPoints`: a golden word's and a golden
 *  hint's word's */
export const goldenBonus = (boardPoints: number) => GOLDEN_BASE + Math.round(boardPoints * GOLDEN_SHARE);
export const goldHintBonus = (boardPoints: number) =>
  GOLD_HINT_BASE + Math.round(boardPoints * GOLD_HINT_SHARE);
/** Seconds a golden word gives on the level's clock (BABEL's DIANA: more) */
export const GOLDEN_SECONDS = 2;
/** BABEL: coins a golden word gives (DIANA: more) */
export const GOLDEN_COINS = 1;
/** Golden words have at least this many letters (a 4-letter one is too
 *  easy a ×3) */
export const GOLDEN_MIN_LEN = 5;

/**
 * A board's `n` golden words: not the longest (CATALEJO, the threshold and
 * Cazador already point at them) nor too short when it can be, never every
 * word. Drawn with a seed of the board (and `salt`), so every screen that
 * draws them gets the same.
 */
export function goldenWordsOf(words: readonly string[], n = 1, salt = ""): string[] {
  if (words.length === 0 || n <= 0) return [];
  const sorted = [...new Set(words)].sort();
  const count = Math.min(n, Math.max(1, sorted.length - 1));
  const longest = Math.max(...sorted.map((w) => w.length));
  const rand = seeded(`golden:${salt}:${sorted.join(",")}`);
  const shuffle = (xs: string[]) =>
    xs
      .map((w) => ({ w, k: rand() }))
      .sort((a, b) => a.k - b.k)
      .map(({ w }) => w);
  // Best first: 5+ letters below the longest, then shorter ones, then the
  // longest
  const best = sorted.filter((w) => w.length >= GOLDEN_MIN_LEN && w.length < longest);
  const shorter = sorted.filter((w) => w.length < GOLDEN_MIN_LEN && w.length < longest);
  const longOnes = sorted.filter((w) => w.length === longest);
  return [...shuffle(best), ...shuffle(shorter), ...shuffle(longOnes)].slice(0, count);
}

/** Golden hints (December 2026): a golden word found gives this many, each
 *  on another missing word (BABEL with DIANA, whose golden words are 3 or
 *  5: one each); found, those words give goldHintBonus */
export const GOLD_HINTS = 2;
export const GOLD_HINTS_DIANA = 1;

interface HintAt {
  word: string;
  index: number;
}

/**
 * Golden hints: `n` missing words (never a golden one, nor one that has a
 * golden hint already) show how they start: their first letter, or the
 * next one not on view. Mid-sized words first (5+ letters, not the
 * longest: one letter is enough to get them),
 * then shorter, the longest last; then those with fewer letters on view;
 * at random among equals. No `banned` letter (the hidden
 * tile's, the fake one's).
 */
export function pickGoldHints(
  missing: readonly string[],
  shown: readonly HintAt[],
  n: number,
  exclude: readonly string[] = [],
  banned?: ReadonlySet<string>,
  rand: () => number = Math.random,
): HintAt[] {
  const shownIn = (w: string) => shown.filter((h) => h.word === w).length;
  const longest = Math.max(0, ...missing.map((w) => w.length));
  const size = (w: string) =>
    w.length >= GOLDEN_MIN_LEN && w.length < longest ? 0 : w.length < longest ? 1 : 2;
  const options = missing
    // (nor one with a single letter left: a hint never finishes a word)
    .filter((w) => !exclude.includes(w) && shownIn(w) < w.length - 1)
    .flatMap((word) => {
      for (let index = 0; index < word.length; index++) {
        if (shown.some((h) => h.word === word && h.index === index)) continue;
        if (banned?.has(word[index].toLowerCase())) continue;
        return [{ word, index, seen: shownIn(word), size: size(word), r: rand() }];
      }
      return [];
    })
    .sort((a, b) => a.size - b.size || a.seen - b.seen || a.r - b.r);
  return options.slice(0, Math.max(0, n)).map(({ word, index }) => ({ word, index }));
}

/** The words a list of golden hints points at */
export const goldHintWords = (hints: readonly HintAt[]): string[] => [...new Set(hints.map((h) => h.word))];
