import type ShuffledWordObjectType from "../types/ShuffledWordObject";

/** How many of each letter can be typed; null: anything (the screen doesn't
 *  tell which letters there are) */
export type LetterCounts = Record<string, number> | null;

/** The board challenges that change how letters look */
export interface LetterMechanics {
  fake?: boolean;
  hidden?: boolean;
  dark?: boolean;
  still?: boolean;
  mirrored?: boolean;
}

/** BABEL effects on the tiles (the boss's blackout, Ladrón, tangled look) */
export interface TileEffects {
  darkTiles?: boolean;
  stolenTiles?: boolean;
  tangled?: boolean;
}

/**
 * What the keyboard lets through: never more than the screen shows. Before
 * the challenges show (`percentage` above `showLettersPercentage`) a board
 * with a hidden, dark, fake, mirrored or still letter lets everything
 * through: switching keys off would give away which letter is the hidden
 * one or the fake one. Once they show, only the real letters, as many
 * times as the board has them. Without challenges, the board's letters
 * from the start.
 */
export function allowedLetters(
  tiles: ShuffledWordObjectType[],
  mechanics: LetterMechanics,
  percentage: number,
  showLettersPercentage: number,
  effects: TileEffects = {},
): LetterCounts {
  if (tiles.length === 0) return null;
  if (effects.darkTiles || effects.stolenTiles || effects.tangled) return null;
  const revealed = percentage <= showLettersPercentage;
  if (!revealed) {
    const secret = tiles.some(
      (t) =>
        (t.isHidden && mechanics.hidden) ||
        (t.isDark && mechanics.dark) ||
        (t.isFake && mechanics.fake) ||
        (t.isMirrored && mechanics.mirrored) ||
        (t.isStill && mechanics.still),
    );
    if (secret) return null;
  }
  const counts: Record<string, number> = {};
  for (const t of tiles) {
    // (revealed, the fake letter is shown as fake: not one to type)
    if (t.isFake && revealed) continue;
    const ch = t.letter.toLowerCase();
    counts[ch] = (counts[ch] ?? 0) + 1;
  }
  return counts;
}

/** This letter is on the board (as many times as it is typed: keys don't
 *  switch off as their letters get used, it puzzled players) */
export const isBoardLetter = (ch: string, counts: LetterCounts) => !counts || (counts[ch] ?? 0) > 0;

/**
 * A change in the word field, from any keyboard: taken or refused.
 * Deleting is always taken; adding, only letters on the board (letters
 * typed before the challenges showed stay even if they aren't).
 */
export function acceptTyping(prev: string, next: string, counts: LetterCounts): boolean {
  if (!counts || next.length <= prev.length) return true;
  const added = next.startsWith(prev) ? next.slice(prev.length) : next;
  return [...added].every((ch) => isBoardLetter(ch, counts));
}

/** The keyboard's rows by play language (no Ñ in English) */
export function keyboardRows(language: string): string[][] {
  const row2 = language === "en" ? "asdfghjkl" : "asdfghjklñ";
  return [[..."qwertyuiop"], [...row2], [..."zxcvbnm"]];
}
