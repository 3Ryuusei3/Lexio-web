/**
 * SPRINT: 2 min 30 s on one clock, level after level. Each level asks for a
 * few words (any of its board's); found, the next one comes by itself after
 * a short breather with the clock stopped. Pure rules: who runs them and
 * where they're shown is in ./controller and ./room.
 *
 * A "lane" is one run through the levels: alone, one; COOPERATIVO, one
 * shared by the room; VERSUS, one per player over the same boards.
 */
import { boardPointsOf, GOLD_HINTS, goldHintBonus, goldenBonus, goldenWordsOf, pickGoldHints } from "../golden";
import { pickHint, uniqueHints } from "../arcade/lexio";
import { giftHints, seeded, type GiftHint } from "../../utils/giftHints";
import type { BoardSpec } from "../types";

/** The whole game's clock: the same for everyone, nothing adds to it */
export const SPRINT_MS = 150_000;
/** Between two levels: the clock stopped, the letters not shown yet. Always
 *  the same, whatever the device takes to load */
export const BREATHER_MS = 3000;
/** This long without a word: one more hint letter */
export const IDLE_HINT_MS = 6000;

/** Words a level asks for, alone (from level 8, always 8) */
const NEEDED = [5, 5, 5, 6, 6, 7, 7, 8];
/** COOPERATIVO: one more word per extra player, up to this many */
const MAX_EXTRA = 4;
export const wordsNeeded = (level: number, players = 1) =>
  NEEDED[Math.min(Math.max(level, 1), NEEDED.length) - 1] + Math.min(Math.max(players - 1, 0), MAX_EXTRA);

/** Golden words on a level's board */
export const goldenCount = (level: number) => (level >= NEEDED.length ? 3 : 2);

/** What passing a level adds to its words' points (0.1 = +10 %) */
export const bonusRate = (level: number) => level / 10;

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
  /** Its points, golden prize included */
  points: number;
  /** ms into the level's clock */
  at: number;
  /** COOPERATIVO: the room player's id */
  by?: number;
}

export interface LevelResult {
  level: number;
  words: number;
  /** Its words' points */
  points: number;
  /** What passing it added */
  bonus: number;
}

export interface Lane {
  level: number;
  phase: "play" | "breather" | "over";
  /** When this phase began (local ms) */
  since: number;
  /** Clock left when this phase began */
  leftMs: number;
  found: FoundWord[];
  /** Hint letters given on this level (not the gift ones) */
  hints: GiftHint[];
  /** Of them, the golden words' */
  goldHints: GiftHint[];
  /** The last word or hint (local ms) */
  lastAt: number;
  /** Points of the levels passed */
  banked: number;
  /** Every word's points, by player (COOPERATIVO; bonuses aren't anyone's) */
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

export const newLane = (now: number): Lane => ({
  level: 1,
  phase: "play",
  since: now,
  leftMs: SPRINT_MS,
  found: [],
  hints: [],
  goldHints: [],
  lastAt: now,
  banked: 0,
  byPlayer: {},
  results: [],
  words: 0,
});

/** Clock left right now (stopped in the breather) */
export const timeLeft = (lane: Lane, now: number) =>
  lane.phase === "play" ? Math.max(0, lane.leftMs - (now - lane.since)) : lane.leftMs;

const sum = (found: readonly FoundWord[]) => found.reduce((n, f) => n + f.points, 0);
/** The points as they are now: levels passed and this one's words (in the
 *  breather and at the end they are already banked) */
export const laneScore = (lane: Lane) => lane.banked + (lane.phase === "play" ? sum(lane.found) : 0);

/** Never more than the board has */
export const neededOn = (lane: Lane, ctx: LaneCtx) =>
  Math.min(wordsNeeded(lane.level, ctx.players), ctx.board?.words.length ?? Infinity);

export const goldenOf = (board: SprintBoard, level: number) => goldenWordsOf(board.words, goldenCount(level), board.word);

/** The gift letters every board starts with, as in every mode */
export const giftOf = (board: SprintBoard): GiftHint[] =>
  giftHints(
    [...board.word].map((letter) => ({ letter, isHidden: false, isDark: false, isFake: false })),
    board.words,
  );

/** What finding this word gives, besides its letters: golden, or pointed at
 *  by a golden hint */
export function wordPrize(word: string, board: SprintBoard, lane: Lane, letterPoints: Record<string, number>): number {
  if (goldenOf(board, lane.level).includes(word)) return goldenBonus(boardPointsOf(board.words, letterPoints));
  if (lane.goldHints.some((h) => h.word === word)) return goldHintBonus(boardPointsOf(board.words, letterPoints));
  return 0;
}

export type SubmitResult = "ok" | "repeated" | "wrong" | "closed";

/** A word written. Passing the level banks its points and stops the clock */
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

  const golden = goldenOf(board, lane.level).includes(word);
  const points = boardPointsOf([word], ctx.letterPoints) + wordPrize(word, board, lane, ctx.letterPoints);
  const found = [...lane.found, { word, points, at: now - lane.since, ...(by === undefined ? {} : { by }) }];
  const next: Lane = {
    ...lane,
    found,
    words: lane.words + 1,
    lastAt: now,
    byPlayer: by === undefined ? lane.byPlayer : { ...lane.byPlayer, [by]: (lane.byPlayer[by] ?? 0) + points },
  };

  if (found.length >= neededOn(lane, ctx)) {
    const levelPoints = sum(found);
    const bonus = Math.round(levelPoints * bonusRate(lane.level));
    return {
      result: "ok",
      lane: {
        ...next,
        phase: "breather",
        since: now,
        leftMs: timeLeft(lane, now),
        banked: lane.banked + levelPoints + bonus,
        results: [...lane.results, { level: lane.level, words: found.length, points: levelPoints, bonus }],
      },
    };
  }

  if (golden) {
    const missing = board.words.filter((w) => !found.some((f) => f.word === w));
    const given = pickGoldHints(
      missing,
      [...giftOf(board), ...lane.hints],
      GOLD_HINTS,
      [...goldenOf(board, lane.level), ...lane.goldHints.map((h) => h.word)],
      undefined,
      seeded(`gold:${board.word}:${word}`),
    );
    next.goldHints = [...lane.goldHints, ...given];
    next.hints = uniqueHints([...lane.hints, ...given]);
  }
  return { lane: next, result: "ok" };
}

/**
 * Time goes by: the breather ends, a hint falls, the clock runs out. Called
 * late (a phone in the background) it catches up as if it had been on time.
 * The same lane when nothing changes.
 */
export function tickLane(lane: Lane, ctx: LaneCtx, now: number): Lane {
  if (lane.phase === "over") return lane;
  if (lane.phase === "breather") {
    if (ctx.nextReadyAt === undefined) return lane;
    const since = Math.max(lane.since + BREATHER_MS, ctx.nextReadyAt);
    if (now < since) return lane;
    return {
      ...lane,
      level: lane.level + 1,
      phase: "play",
      since,
      lastAt: since,
      found: [],
      hints: [],
      goldHints: [],
    };
  }
  if (timeLeft(lane, now) <= 0) return endLane(lane, now);
  if (ctx.board && now - lane.lastAt >= IDLE_HINT_MS) {
    const { board } = ctx;
    const missing = board.words.filter((w) => !lane.found.some((f) => f.word === w));
    const hint = pickHint(
      missing,
      [...giftOf(board), ...lane.hints],
      // (the same letter for everyone who gets here with the same hints)
      seeded(`idle:${board.word}:${lane.hints.length}`),
    );
    return { ...lane, lastAt: now, hints: hint ? [...lane.hints, hint] : lane.hints };
  }
  return lane;
}

/** The end (the clock, or giving up): the unfinished board's words count,
 *  without bonus */
export const endLane = (lane: Lane, now: number): Lane =>
  lane.phase === "over"
    ? lane
    : { ...lane, phase: "over", since: now, leftMs: timeLeft(lane, now), banked: laneScore(lane) };
