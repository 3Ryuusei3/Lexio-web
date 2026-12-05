/**
 * The word list's columns: always 3 (phone and desktop), filled top to
 * bottom (column-major), shortest words first. BABEL's elites use them
 * (fog and thief by columns).
 */
export const WORDLIST_COLUMNS = 3;

/** The column (0, 1, 2) of the word at `index` in a list of `total` */
export const wordColumn = (index: number, total: number, columns = WORDLIST_COLUMNS) =>
  index < 0 ? -1 : Math.floor(index / Math.max(1, Math.ceil(total / columns)));
