/**
 * FIESTA's board games (a word list like a LEXIO round): the same help as
 * the other modes but more of it (HELP: letters from the start, one after a
 * while without a word and one more every few words found; MEMORIZA, only
 * these, its letters are to be remembered). The host's engine
 * gives them (in `play.hints`), so the TV and every phone show the same.
 * Drawn with a seed of the board, not the party's dice: the trial party's
 * boards stay the same whatever the timing.
 */
import { giftCount, giftHints, seeded } from "../../utils/giftHints";
import { AUTO_HINT_MS, WORDS_PER_HINT, pickHint, uniqueHints, type Hint } from "../arcade/lexio";
import type { FiestaGameId } from "./types";

/** The games with a board to fill */
export const BOARD_HINT_GAMES: ReadonlySet<FiestaGameId> = new Set<FiestaGameId>([
  "bailan",
  "patata",
  "compartir",
  "memoriza",
  "enOrden",
]);

/** Games whose letters only come as words are found (no gift letter,
 *  none by time): MEMORIZA, the board itself is what is remembered */
const ONLY_BY_WORDS: ReadonlySet<FiestaGameId> = new Set<FiestaGameId>(["memoriza"]);

/** This long without a word on the board: a letter (no cap: FIESTA is for
 *  fun, a board nobody can move on isn't) */
export const FIESTA_IDLE_HINT_MS = AUTO_HINT_MS;

interface Help {
  /** Times the other modes' gift letters (never over one a word) */
  gift: number;
  /** Words this long start with their first letter too */
  firstFrom?: number;
  /** Without a word this long, a letter */
  idleMs: number;
  /** A letter every this many words found */
  perWords: number;
}
/** What each game gives (December 2026, they were too hard). PATATA most:
 *  only one person plays at a time and the clock runs out for all */
export const HELP: Partial<Record<FiestaGameId, Help>> = {
  patata: { gift: Infinity, firstFrom: 6, idleMs: 6000, perWords: 2 },
  compartir: { gift: 2, idleMs: 10000, perWords: 2 },
  enOrden: { gift: 2, idleMs: 10000, perWords: 2 },
  memoriza: { gift: 0, idleMs: Infinity, perWords: 2 },
};

export interface BoardHints {
  /** The letters on view: the gift's and the ones given since */
  shown: Hint[];
  /** Letters given for words found (one every `perWords`) */
  byWords: number;
  /** Words on the board when last looked, and since when (ms in the
   *  round) the board has been still */
  seen: number;
  quietFrom: number;
  /** Only for words found (no letter by time) */
  byWordsOnly?: boolean;
  /** Without a word this long, a letter (none: FIESTA_IDLE_HINT_MS) */
  idleMs?: number;
  /** A letter every this many words found (none: WORDS_PER_HINT) */
  perWords?: number;
}

interface BoardRound {
  letters: string[];
  board: string[];
}

const isBoardRound = (round: unknown): round is BoardRound =>
  !!round &&
  Array.isArray((round as BoardRound).letters) &&
  Array.isArray((round as BoardRound).board);

/** The words found on the board (a record word → who, or a list) */
export function boardFound(x: unknown): string[] {
  const words = (x as { words?: unknown } | undefined)?.words;
  if (Array.isArray(words)) return words as string[];
  if (words && typeof words === "object") return Object.keys(words);
  return [];
}

/** The whole board found */
export function boardComplete(round: unknown, x: unknown): boolean {
  if (!isBoardRound(round) || !round.board.length) return false;
  const found = new Set(boardFound(x));
  return round.board.every((w) => found.has(w));
}

/** As the round starts: the gift letter (null: not a board game) */
export function startHints(game: FiestaGameId, round: unknown): BoardHints | null {
  if (!BOARD_HINT_GAMES.has(game) || !isBoardRound(round) || round.board.length === 0) return null;
  const tiles = round.letters.map((letter) => ({
    letter,
    isHidden: false,
    isDark: false,
    isFake: false,
    isLightning: false,
  }));
  const help = HELP[game];
  const base = { byWords: 0, seen: 0, quietFrom: 0, ...(help ? { perWords: help.perWords } : {}) };
  if (ONLY_BY_WORDS.has(game)) return { shown: [], ...base, byWordsOnly: true };
  if (!help) return { shown: giftHints(tiles, round.board), ...base };
  const count = Math.min(round.board.length, giftCount(round.board.length) * help.gift);
  const firsts = round.board.filter((w) => w.length >= (help.firstFrom ?? Infinity)).map((word) => ({ word, index: 0 }));
  return { shown: uniqueHints([...giftHints(tiles, round.board, count), ...firsts]), ...base, idleMs: help.idleMs };
}

/**
 * The hints as the round goes (`ms` into it, the words found so far): one
 * every few words, one after a while without a word (each game's: HELP). Never on a letter already on view. Null: nothing changed
 */
export function stepHints(round: unknown, hints: BoardHints, found: string[], ms: number): BoardHints | null {
  if (!isBoardRound(round)) return null;
  let next = hints;
  if (found.length !== next.seen) next = { ...next, seen: found.length, quietFrom: ms };
  const missing = round.board.filter((w) => !found.includes(w));
  const key = [...round.board].sort().join(",");
  const add = () => {
    const h = pickHint(missing, next.shown, seeded(`${key}#${next.shown.length}`));
    if (h) next = { ...next, shown: [...next.shown, h] };
  };
  const earned = Math.floor(found.length / (next.perWords ?? WORDS_PER_HINT));
  while (next.byWords < earned) {
    next = { ...next, byWords: next.byWords + 1 };
    add();
  }
  if (!next.byWordsOnly && missing.length > 0 && ms - next.quietFrom >= (next.idleMs ?? FIESTA_IDLE_HINT_MS)) {
    next = { ...next, quietFrom: ms };
    add();
  }
  return next === hints ? null : next;
}
