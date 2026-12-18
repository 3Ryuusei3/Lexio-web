/**
 * Golden words (December 2026), the same in INFINITO and BABEL: every board
 * has one (more with INFINITO's PALABRAS DORADAS or BABEL's DIANA). Found,
 * a golden word counts ×3: its points and towards the goal (INFINITO: in
 * the LEXIO bar too), and it gives seconds (BABEL: and coins).
 */
import { seeded } from "../utils/giftHints";

/** Its points (and INFINITO's bar charge) count this many times */
export const GOLDEN_FACTOR = 3;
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
