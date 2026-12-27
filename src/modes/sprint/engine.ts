/**
 * SPRINT: 2 min 30 s on one clock, level after level. Each level asks for a
 * few words (any of its board's); found, the next one comes by itself after
 * a short breather with the clock stopped. Pure rules: who runs them and
 * where they're shown is in ./controller and ./room.
 *
 * A "lane" is one run through the levels: alone, one; COOPERATIVO, one
 * shared by the room; VERSUS, one per player over the same boards.
 */
import { boardPointsOf } from "../golden";
import { pickHint } from "../arcade/lexio";
import { giftCount, giftHints, seeded, type GiftHint } from "../../utils/giftHints";
import { ROUND_INTRO_MS } from "../../constant";
import type { BoardSpec } from "../types";

/** The whole game's clock: the same for everyone, nothing adds to it */
export const SPRINT_MS = 150_000;
/** Between two levels: the clock stopped, the letters not shown yet. Always
 *  the same, whatever the device takes to load */
export const BREATHER_MS = 4500;
/** Then the letters drop in, the clock still stopped (as in every mode): a
 *  level's `since` is when its clock starts, words count from before */
export const INTRO_MS = ROUND_INTRO_MS;
/** This long without a word: one more hint letter (sooner on the first
 *  levels, see hintFactor) */
export const IDLE_HINT_MS = 6000;
/** Four times the usual hints on the first level, then a little fewer on
 *  each until level 9: from there on, always twice as many */
const HINT_FACTOR = [4, 3.75, 3.5, 3.25, 3, 2.75, 2.5, 2.25, 2];
export const hintFactor = (level: number) =>
  HINT_FACTOR[Math.min(Math.max(level, 1), HINT_FACTOR.length) - 1];
/** (2.5 times as often at most: the rest are on the board from the start) */
export const idleHintMs = (level: number) => Math.round(IDLE_HINT_MS / Math.min(2.5, hintFactor(level)));

/** Words a level asks for, alone (from level 8, always 8) */
const NEEDED = [5, 5, 5, 6, 6, 7, 7, 8];
/** COOPERATIVO: one more word per extra player, up to this many */
const MAX_EXTRA = 4;
export const wordsNeeded = (level: number, players = 1) =>
  NEEDED[Math.min(Math.max(level, 1), NEEDED.length) - 1] + Math.min(Math.max(players - 1, 0), MAX_EXTRA);

/** Every board has a golden letter: the words with it are worth this many
 *  times their letters (the longer, the more) */
export const GOLDEN_TIMES = 2;
/** …and is in about this share of the board's words */
const GOLDEN_SHARE = 0.4;
const GOLDEN_RANGE: [number, number] = [0.25, 0.5];

/** What passing a level gives, more the higher it is. Little on purpose:
 *  one more level is usually ahead, but whoever picks better words (long,
 *  with the golden letter) can be ahead with one less */
const LEVEL_POINTS = 5;
export const levelBonus = (level: number) => LEVEL_POINTS * level;
/** …and for being quick: points for each second under this time a word */
const SPEED_MS_A_WORD = 4000;
const SPEED_POINTS = 2;
export const speedBonus = (words: number, ms: number) =>
  Math.round(Math.max(0, (words * SPEED_MS_A_WORD - ms) / 1000) * SPEED_POINTS);

/** Boards big enough for what they ask: 12 words to find 5, 20 to find 8 */
export const boardWords = (needed: number): [number, number] => {
  const min = Math.min(20, Math.max(12, Math.round(needed * 2.6 - 1)));
  return [min, Math.min(24, min + 4)];
};

export const sprintBoardSpec = (level: number, players = 1): BoardSpec => ({
  wordLength: [4, 9],
  wordCount: boardWords(wordsNeeded(level, players)),
  letterRule: null,
  strict:
    level <= 3
      ? { minLen: 5, maxLen: 7, maxRare: 0, baseMustBeEasy: true }
      : level <= 7
        ? { maxLen: 8, maxRare: 1 }
        : {},
  minEasyShare: level <= 3 ? 0.6 : null,
});

export interface SprintBoard {
  /** The board word (its letters) and the words to find, shortest first */
  word: string;
  words: string[];
}

export interface FoundWord {
  word: string;
  /** Its points, the golden letter's included */
  points: number;
  /** ms into the level's clock */
  at: number;
  /** COOPERATIVO: the room player's id */
  by?: number;
}

export interface LevelResult {
  level: number;
  words: number;
  /** The letters of the words that count (countingWords) */
  points: number;
  /** …and what the golden letter added (not in games of older apps) */
  golden?: number;
  /** What passing it added… */
  bonus: number;
  /** …and doing it quickly (not in games of older apps) */
  speed?: number;
}

export interface Lane {
  level: number;
  phase: "play" | "breather" | "over";
  /** When this phase began (local ms); playing, when its clock starts (a
   *  moment later: the letters drop in first) */
  since: number;
  /** Clock left when this phase began */
  leftMs: number;
  found: FoundWord[];
  /** Hint letters given on this level (not the gift ones) */
  hints: GiftHint[];
  /** The last word or hint (local ms) */
  lastAt: number;
  /** Points of the levels passed */
  banked: number;
  /** Every word's points, by player, also of those that don't count for the
   *  group (COOPERATIVO; bonuses aren't anyone's) */
  byPlayer: Record<number, number>;
  results: LevelResult[];
  /** Words found in the whole game */
  words: number;
}

export interface LaneCtx {
  board: SprintBoard | undefined;
  /** Since when the next level's board is ready (local ms; undefined: still
   *  being picked, the breather waits for it) */
  nextReadyAt: number | undefined;
  /** Points of each letter (the language played) */
  letterPoints: Record<string, number>;
  /** Players sharing the lane */
  players: number;
}

/** `since`: when its clock starts */
export const newLane = (since: number): Lane => ({
  level: 1,
  phase: "play",
  since,
  leftMs: SPRINT_MS,
  found: [],
  hints: [],
  lastAt: since,
  banked: 0,
  byPlayer: {},
  results: [],
  words: 0,
});

/** How long the level's clock has been running */
const clockMs = (lane: Lane, now: number) => Math.max(0, now - lane.since);
/** Clock left right now (stopped in the breather and while the letters drop) */
export const timeLeft = (lane: Lane, now: number) =>
  lane.phase === "play" ? Math.max(0, lane.leftMs - clockMs(lane, now)) : lane.leftMs;

const sum = (found: readonly Pick<FoundWord, "points">[]) => found.reduce((n, f) => n + f.points, 0);
/** The words that give points on a level: the best ones, as many as one
 *  player alone is asked for (on equal points, the first found). A group
 *  finds more to pass, but they are all in the same ranking; alone and in
 *  VERSUS, always all of them. In the order they were found */
export function countingWords<T extends Pick<FoundWord, "points">>(found: readonly T[], level: number): T[] {
  const max = wordsNeeded(level);
  if (found.length <= max) return [...found];
  const best = new Set([...found].sort((a, b) => b.points - a.points).slice(0, max));
  return found.filter((f) => best.has(f));
}
/** The points as they are now: levels passed and this one's words (in the
 *  breather and at the end they are already banked) */
export const laneScore = (lane: Lane) =>
  lane.banked + (lane.phase === "play" ? sum(countingWords(lane.found, lane.level)) : 0);

/** Never more than the board has */
export const neededOn = (lane: Lane, ctx: LaneCtx) =>
  Math.min(wordsNeeded(lane.level, ctx.players), ctx.board?.words.length ?? Infinity);

/**
 * The board's golden letter: in enough words to be worth looking for, not in
 * most of them; on a single tile when it can be. The same on every device
 * (drawn with a seed of the board).
 */
export function goldenLetterOf(board: SprintBoard): string {
  const letters = [...new Set(board.word)].sort();
  const rand = seeded(`golden-letter:${board.word}`);
  const [low, high] = GOLDEN_RANGE;
  const options = letters.map((letter) => {
    const share = board.words.filter((w) => w.includes(letter)).length / Math.max(1, board.words.length);
    return {
      letter,
      off: share >= low && share <= high ? 0 : share > 0 ? Math.abs(share - GOLDEN_SHARE) : 1,
      tiles: [...board.word].filter((l) => l === letter).length,
      r: rand(),
    };
  });
  options.sort((a, b) => a.off - b.off || a.tiles - b.tiles || a.r - b.r);
  return options[0]?.letter ?? "";
}

/** How many of these words have the board's golden letter, and what they
 *  gave for it (on top of their letters) */
export const goldenIn = (found: readonly Pick<FoundWord, "word" | "points">[], board: SprintBoard) => {
  const letter = goldenLetterOf(board);
  const golden = letter ? found.filter((f) => f.word.includes(letter)) : [];
  return {
    count: golden.length,
    points: golden.reduce((n, f) => n + f.points - f.points / GOLDEN_TIMES, 0),
  };
};

/** Its letters' points, double with the golden letter */
export function wordPoints(word: string, board: SprintBoard, letterPoints: Record<string, number>) {
  const points = boardPointsOf([word], letterPoints);
  const letter = goldenLetterOf(board);
  return letter && word.includes(letter) ? points * GOLDEN_TIMES : points;
}

/** All a level passed gave */
export const resultTotal = (r: LevelResult) =>
  r.points + (r.golden ?? 0) + r.bonus + (r.speed ?? 0);

/** The letters every board starts with: the gift ones, as in every mode,
 *  and on the first levels more: once every word has one, a second one
 *  (never more: there has to be something left to find) */
export function giftOf(board: SprintBoard, level: number): GiftHint[] {
  const count = Math.round(giftCount(board.words.length) * hintFactor(level));
  const gifts = giftHints(
    [...board.word].map((letter) => ({ letter, isHidden: false, isDark: false, isFake: false })),
    board.words,
    count,
  );
  const rand = seeded(`gift:${board.word}`);
  while (gifts.length < Math.min(count, board.words.length * 2)) {
    // (the words with fewer letters shown first)
    const more = pickHint(board.words, gifts, rand);
    if (!more) break;
    gifts.push(more);
  }
  return gifts;
}

/** The lane with one more letter of a missing word on its board */
function withHint(lane: Lane, board: SprintBoard): Lane {
  const missing = board.words.filter((w) => !lane.found.some((f) => f.word === w));
  const hint = pickHint(
    missing,
    [...giftOf(board, lane.level), ...lane.hints],
    // (the same letter for everyone who gets here with the same hints)
    seeded(`idle:${board.word}:${lane.hints.length}`),
  );
  return hint ? { ...lane, hints: [...lane.hints, hint] } : lane;
}

export type SubmitResult = "ok" | "repeated" | "wrong" | "closed";

/** A word written. It gives a new hint letter, unless it passes the level:
 *  that banks its points and stops the clock */
export function submitWord(
  lane: Lane,
  ctx: LaneCtx,
  raw: string,
  now: number,
  by?: number,
): { lane: Lane; result: SubmitResult } {
  const word = raw.trim().toLowerCase();
  const { board } = ctx;
  if (lane.phase !== "play" || !board || timeLeft(lane, now) <= 0) return { lane, result: "closed" };
  if (!board.words.includes(word)) return { lane, result: "wrong" };
  if (lane.found.some((f) => f.word === word)) return { lane, result: "repeated" };

  const points = wordPoints(word, board, ctx.letterPoints);
  const found = [...lane.found, { word, points, at: clockMs(lane, now), ...(by === undefined ? {} : { by }) }];
  const next: Lane = {
    ...lane,
    found,
    words: lane.words + 1,
    lastAt: now,
    byPlayer: by === undefined ? lane.byPlayer : { ...lane.byPlayer, [by]: (lane.byPlayer[by] ?? 0) + points },
  };

  if (found.length >= neededOn(lane, ctx)) {
    const counting = countingWords(found, lane.level);
    const golden = goldenIn(counting, board).points;
    const result: LevelResult = {
      level: lane.level,
      words: found.length,
      points: sum(counting) - golden,
      golden,
      bonus: levelBonus(lane.level),
      // (by what one player is asked for: a group finds more words, but its
      // clock is the same and it's in the same ranking)
      speed: speedBonus(wordsNeeded(lane.level), clockMs(lane, now)),
    };
    return {
      result: "ok",
      lane: {
        ...next,
        phase: "breather",
        since: now,
        leftMs: timeLeft(lane, now),
        banked: lane.banked + resultTotal(result),
        results: [...lane.results, result],
      },
    };
  }

  return { lane: withHint(next, board), result: "ok" };
}

/**
 * Time goes by: the breather ends (its clock, once the letters have dropped
 * in), a hint falls, the clock runs out. Called
 * late (a phone in the background) it catches up as if it had been on time.
 * The same lane when nothing changes.
 */
export function tickLane(lane: Lane, ctx: LaneCtx, now: number): Lane {
  if (lane.phase === "over") return lane;
  if (lane.phase === "breather") {
    if (ctx.nextReadyAt === undefined) return lane;
    const startsAt = Math.max(lane.since + BREATHER_MS, ctx.nextReadyAt);
    if (now < startsAt) return lane;
    const since = startsAt + INTRO_MS;
    return {
      ...lane,
      level: lane.level + 1,
      phase: "play",
      since,
      lastAt: since,
      found: [],
      hints: [],
    };
  }
  if (timeLeft(lane, now) <= 0) return endLane(lane, now);
  if (ctx.board && now - lane.lastAt >= idleHintMs(lane.level)) {
    return { ...withHint(lane, ctx.board), lastAt: now };
  }
  return lane;
}

/** The end (the clock, or giving up): the unfinished board's words count,
 *  without bonus */
export const endLane = (lane: Lane, now: number): Lane =>
  lane.phase === "over"
    ? lane
    : { ...lane, phase: "over", since: now, leftMs: timeLeft(lane, now), banked: laneScore(lane) };
