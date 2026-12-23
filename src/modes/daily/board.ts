/**
 * The daily challenge's board. Everything that used to be drawn on each
 * device is part of it (which tile is hidden, stuck, dark…, the fake
 * letter, the order of the tiles after every shuffle, the golden word, the
 * gift letters and the hints), so everyone plays exactly the same one. It
 * is made once by scripts/generate-daily-boards.ts and kept whole in the
 * database (daily_boards): a new version of the app or of the dictionaries
 * doesn't change a board already made.
 */
import { byBoardSize } from "../../utils/boardSize";
import { giftHints, type GiftHint } from "../../utils/giftHints";
import { canFormWord, countLetters } from "../../utils/pickBoard";
import type ShuffledWordObjectType from "../../types/ShuffledWordObject";
import type Mechanics from "../../types/Mechanics";
import { SHUFFLE_INTERVAL } from "../../constant";
import { goldenWordsOf } from "../golden";
import { PERFECT_SHARE } from "../arcade/scoring";
import { BOARD_WORDS } from "../infinite";
import type { MechanicKey } from "../types";

export type DailyDifficulty = "easy" | "medium" | "hard";

/** A letter of a word to find: [its place in `words`, the letter's] */
export type HintCell = [number, number];

/** Tiles are named by their place in `word`; the fake one comes after them
 *  (`word.length`): 9 letters and the fake one, always one digit */
export interface DailyBoard {
  word: string;
  /** The words to find, shortest first */
  words: string[];
  golden: string;
  mechanics: MechanicKey[];
  /** The tile each challenge marks */
  hidden?: number;
  still?: number;
  lightning?: number;
  /** The fake letter */
  fake?: string;
  /** The tiles' order, one string of tile names per shuffle */
  turns: string[];
  /** The dark tile in each of them (one digit per shuffle) */
  dark?: string;
  /** Letters already in place when the round starts */
  gift: HintCell[];
  /** Letters that come with time, in this order (the ones of words already
   *  found are skipped) */
  hints: HintCell[];
}

/** The board's tiles move this often, by the round's clock */
export const DAILY_SHUFFLE_MS = SHUFFLE_INTERVAL;
/** A new hint letter at 15 s and every 10 s after that: by the clock, not
 *  by how the player is doing, so it's the same help for everyone */
export const DAILY_FIRST_HINT_MS = 15_000;
export const DAILY_HINT_EVERY_MS = 10_000;

/** Seconds of the round: 60 with the smallest board, 90 with the biggest,
 *  in steps of 5 */
export const dailySeconds = (words: number) => Math.round(byBoardSize(60, 90, words) / 5) * 5;

/** Every word found: this on top of the letters' points */
export const dailyPerfectBonus = (letterPoints: number) => Math.round(letterPoints * PERFECT_SHARE);

export const turnsFor = (seconds: number) => Math.ceil((seconds * 1000) / DAILY_SHUFFLE_MS);
/** Which shuffle it is `ms` into the round */
export const turnAt = (board: Pick<DailyBoard, "turns">, ms: number) =>
  Math.min(board.turns.length - 1, Math.max(0, Math.floor(ms / DAILY_SHUFFLE_MS)));
/** How many hints have come `ms` into the round */
export const hintsDue = (ms: number) =>
  ms < DAILY_FIRST_HINT_MS ? 0 : 1 + Math.floor((ms - DAILY_FIRST_HINT_MS) / DAILY_HINT_EVERY_MS);

export const dailyMechanics = (board: Pick<DailyBoard, "mechanics">): Mechanics => {
  const on = (key: MechanicKey) => board.mechanics.includes(key);
  return {
    dark: on("dark"),
    fake: on("fake"),
    hidden: on("hidden"),
    first: on("first"),
    still: on("still"),
    mirrored: on("mirrored"),
    lightning: on("lightning"),
  };
};

/** The tiles in their `turn`-th order, as the game draws them */
export function dailyTiles(board: DailyBoard, turn: number): ShuffledWordObjectType[] {
  const at = Math.min(board.turns.length - 1, Math.max(0, turn));
  const dark = board.dark === undefined ? -1 : Number(board.dark[at]);
  return [...(board.turns[at] ?? "")].map((name) => {
    const tile = Number(name);
    const isFake = tile === board.word.length;
    return {
      letter: isFake ? (board.fake ?? "") : board.word[tile],
      isFake,
      isHidden: tile === board.hidden,
      isDark: tile === dark,
      isCommon: false,
      isStill: tile === board.still,
      isMirrored: board.mechanics.includes("mirrored"),
      isLightning: tile === board.lightning,
    };
  });
}

export const hintOf = (board: DailyBoard, [w, index]: HintCell): GiftHint => ({
  word: board.words[w],
  index,
});

/** The next hint that comes with time: the first of the board's list whose
 *  word is still to find and whose letter isn't on view */
export function nextDailyHint(
  board: DailyBoard,
  found: readonly string[],
  shown: readonly GiftHint[],
): GiftHint | null {
  for (const cell of board.hints) {
    const hint = hintOf(board, cell);
    if (found.includes(hint.word)) continue;
    if (shown.some((h) => h.word === hint.word && h.index === hint.index)) continue;
    return hint;
  }
  return null;
}

/** What the server sends is used as it is: is it a board? */
export function isDailyBoard(b: unknown): b is DailyBoard {
  const x = b as DailyBoard | null;
  return (
    !!x &&
    typeof x.word === "string" &&
    Array.isArray(x.words) &&
    x.words.length > 0 &&
    Array.isArray(x.turns) &&
    x.turns.length > 0 &&
    Array.isArray(x.mechanics) &&
    Array.isArray(x.gift) &&
    Array.isArray(x.hints)
  );
}

// ── Making one ────────────────────────────────────────────────

const shuffled = <T>(list: readonly T[], rand: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const oneOf = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)];

const DAILY_MECHANICS: MechanicKey[] = ["still", "dark", "fake", "hidden", "first", "mirrored", "lightning"];

/** ESTÁNDAR brings one challenge, DIFÍCIL one or two, EXPERTO two */
export function drawDailyMechanics(difficulty: DailyDifficulty, rand: () => number): MechanicKey[] {
  const n = difficulty === "easy" ? 1 : difficulty === "hard" ? 2 : rand() < 0.5 ? 1 : 2;
  return shuffled(DAILY_MECHANICS, rand).slice(0, n);
}

/** Each dictionary's letter counts and its words as a set, worked out once
 *  (hundreds of boards are tried over the same lists) */
const indexes = new WeakMap<readonly string[], { counts: Record<string, number>[]; set: Set<string> }>();
function indexOf(dictionary: readonly string[]) {
  let index = indexes.get(dictionary);
  if (!index) {
    index = { counts: dictionary.map(countLetters), set: new Set(dictionary) };
    indexes.set(dictionary, index);
  }
  return index;
}

/** The words of `dictionary` that `word`'s letters make, shortest first */
export function wordsFrom(word: string, dictionary: readonly string[]): string[] {
  const letters = countLetters(word);
  const { counts } = indexOf(dictionary);
  return dictionary
    .filter((w, i) => w.length >= 4 && w.length <= word.length && canFormWord(counts[i], letters))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
}

interface MakeBoardInput {
  word: string;
  /** Its words to find (see wordsFrom) */
  words: string[];
  mechanics: MechanicKey[];
  /** The alphabet, and its letters too odd to pass as one of the board's */
  letters: string;
  rareLetters: readonly string[];
  rand: () => number;
}

export function makeDailyBoard({
  word,
  words,
  mechanics,
  letters,
  rareLetters,
  rand,
}: MakeBoardInput): DailyBoard {
  const has = (key: MechanicKey) => mechanics.includes(key);
  const places = [...word].map((_, i) => i);
  // Each challenge marks its own tile
  const free = shuffled(places, rand);
  const hidden = has("hidden") ? free.pop() : undefined;
  const still = has("still") ? free.pop() : undefined;
  const lightning = has("lightning") ? free.pop() : undefined;
  // (a letter the board doesn't have: repeated, nobody could tell)
  const fake = has("fake")
    ? oneOf([...letters].filter((l) => !word.includes(l) && !rareLetters.includes(l)), rand)
    : undefined;

  const names = fake === undefined ? places : [...places, word.length];
  const moving = names.filter((n) => n !== still);
  const stillAt = Math.floor(rand() * names.length);
  // (the dark one moves with each shuffle, never over another marked tile)
  const darkable = names.filter((n) => n !== still && n !== hidden && n !== lightning);

  const spells = (order: number[]) => order.map((n) => word[n] ?? fake).join("");
  const turns: string[] = [];
  let dark = "";
  const count = turnsFor(dailySeconds(words.length));
  while (turns.length < count) {
    const order = shuffled(moving, rand);
    if (still !== undefined) order.splice(stillAt, 0, still);
    const turn = order.join("");
    // (never the word itself, nor the order it already had)
    if (spells(order).includes(word) || turn === turns[turns.length - 1]) continue;
    turns.push(turn);
    if (has("dark")) {
      const options = darkable.filter((n) => String(n) !== dark[dark.length - 1]);
      dark += oneOf(options, rand);
    }
  }

  const board: DailyBoard = {
    word,
    words,
    golden: goldenWordsOf(words)[0],
    mechanics,
    ...(hidden === undefined ? {} : { hidden }),
    ...(still === undefined ? {} : { still }),
    ...(lightning === undefined ? {} : { lightning }),
    ...(fake === undefined ? {} : { fake }),
    turns,
    ...(has("dark") ? { dark } : {}),
    gift: [],
    hints: [],
  };
  board.gift = giftHints(dailyTiles(board, 0), words).map((h) => [words.indexOf(h.word), h.index]);

  // The hints with time: a letter of every word, words without a gift
  // letter first, then a second one. Never the hidden letter
  const secret = hidden === undefined ? "" : word[hidden];
  const given = new Set(board.gift.map(([w]) => w));
  const cells = new Map<number, number[]>(
    words.map((w, i) => [
      i,
      shuffled([...w].map((_, k) => k), rand).filter(
        (k) => w[k] !== secret && !board.gift.some(([gw, gk]) => gw === i && gk === k),
      ),
    ]),
  );
  const order = shuffled(words.map((_, i) => i), rand);
  const firstRound = [...order.filter((i) => !given.has(i)), ...order.filter((i) => given.has(i))];
  for (const round of [firstRound, order])
    for (const i of round) {
      const cell = cells.get(i)?.pop();
      if (cell !== undefined) board.hints.push([i, cell]);
    }
  return board;
}

/** The base word's length by difficulty */
const BASE_LENGTH: Record<DailyDifficulty, [number, number]> = {
  easy: [6, 8],
  medium: [6, 9],
  hard: [6, 9],
};
/** DIFÍCIL and EXPERTO: at least this many words that the difficulty below
 *  doesn't have (if not, it would be the same board with another name) */
const HARDER_WORDS = 3;
/** At most this share of a board's words seen in the boards before it */
const MAX_SEEN_SHARE = 0.35;

interface PickWordInput {
  difficulty: DailyDifficulty;
  lists: Record<DailyDifficulty, readonly string[]>;
  /** The best-known words (FÁCIL's list): the day's word is one of them */
  known: readonly string[];
  rareLetters: readonly string[];
  /** Board words already used, and the words of the last boards */
  used: ReadonlySet<string>;
  seen: ReadonlySet<string>;
  rand: () => number;
}

/** A word of the day and its words to find. The word itself is always one
 *  people know, also in EXPERTO: the hard ones are among those to find */
export function pickDailyWord({
  difficulty,
  lists,
  known,
  rareLetters,
  used,
  seen,
  rand,
}: PickWordInput): { word: string; words: string[] } {
  const below = difficulty === "hard" ? lists.medium : difficulty === "medium" ? lists.easy : null;
  const belowSet = below ? indexOf(below).set : null;
  const dictionary = lists[difficulty];
  const inDictionary = indexOf(dictionary).set;
  const [min, max] = BASE_LENGTH[difficulty];
  const bases = known.filter(
    (w) =>
      w.length >= min &&
      w.length <= max &&
      !used.has(w) &&
      inDictionary.has(w) &&
      [...w].filter((l) => rareLetters.includes(l)).length <= 1,
  );
  for (let i = 0; i < 2000; i++) {
    const word = oneOf(bases, rand);
    const words = wordsFrom(word, dictionary);
    if (words.length < BOARD_WORDS.MIN || words.length > BOARD_WORDS.MAX) continue;
    if (belowSet && words.filter((w) => !belowSet.has(w)).length < HARDER_WORDS) continue;
    if (words.filter((w) => seen.has(w)).length / words.length > MAX_SEEN_SHARE) continue;
    return { word, words };
  }
  throw new Error(`No board for ${difficulty}`);
}
