import { describe, expect, it } from "vitest";
import {
  BREATHER_MS,
  IDLE_HINT_MS,
  INTRO_MS,
  SPRINT_MS,
  boardWords,
  countingWords,
  endLane,
  giftOf,
  GOLDEN_TIMES,
  goldenIn,
  goldenLetterOf,
  idleHintMs,
  laneScore,
  levelBonus,
  newLane,
  speedBonus,
  submitWord,
  tickLane,
  timeLeft,
  wordsNeeded,
  type Lane,
  type LaneCtx,
  type SprintBoard,
} from "./engine";

const words = ["aaab", "aabb", "abbb", "bbba", "bbaa", "baaa", "aaaab", "aaabb", "aabbb", "abbbb", "babab", "ababa"];
const board: SprintBoard = { word: "aaabbb", words };
const ctx: LaneCtx = { board, nextReadyAt: 0, letterPoints: { a: 1, b: 3 }, players: 1 };
const plain = words;

const play = (lane: Lane, list: string[], at = 1000, c = ctx) =>
  list.reduce((l, w, i) => submitWord(l, c, w, at + i * 100).lane, lane);

describe("SPRINT levels", () => {
  it("asks for 5 words, then 6, 7 and 8 at most; more with more players", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 20].map((l) => wordsNeeded(l))).toEqual([5, 5, 5, 6, 6, 7, 7, 8, 8]);
    expect([1, 2, 3, 5, 12].map((p) => wordsNeeded(1, p))).toEqual([5, 6, 7, 9, 9]);
  });

  it("gives boards with room for what they ask", () => {
    for (let level = 1; level <= 12; level++)
      for (let players = 1; players <= 8; players++) {
        const need = wordsNeeded(level, players);
        const [min, max] = boardWords(need);
        expect(min).toBeGreaterThanOrEqual(need + 7);
        expect(max).toBeLessThanOrEqual(24);
        expect(min).toBeLessThan(max);
      }
    expect(boardWords(5)[0]).toBe(12);
    expect(boardWords(8)[0]).toBe(20);
  });
});

describe("SPRINT lane", () => {
  it("passes the level by itself at the fifth word, with its bonus and the clock stopped", () => {
    const four = play(newLane(0), plain.slice(0, 4));
    expect(four.phase).toBe("play");
    const pts = laneScore(four);
    const { lane } = submitWord(four, ctx, plain[4], 5000);
    expect(lane.phase).toBe("breather");
    const last = lane.found[4].points;
    const golden = goldenIn(lane.found, board).points;
    expect(lane.results).toEqual([
      // (20 s for five words: 15 to spare, at 2 points each)
      { level: 1, words: 5, points: pts + last - golden, golden, bonus: 5, speed: 30 },
    ]);
    expect(laneScore(lane)).toBe(pts + last + 5 + 30);
    expect(timeLeft(lane, 7000)).toBe(SPRINT_MS - 5000);
    // Nothing counts in the breather
    expect(submitWord(lane, ctx, plain[5], 5500).result).toBe("closed");
  });

  it("gives more the higher the level and the quicker, and nothing for being slow", () => {
    expect([1, 2, 10].map(levelBonus)).toEqual([5, 10, 50]);
    expect([5000, 12_500, 20_000, 60_000].map((ms) => speedBonus(5, ms))).toEqual([30, 15, 0, 0]);
  });

  it("starts the next level when the breather is over, not before", () => {
    const passed = play(newLane(0), plain.slice(0, 5));
    expect(tickLane(passed, ctx, passed.since + BREATHER_MS - 1)).toBe(passed);
    const next = tickLane(passed, ctx, passed.since + BREATHER_MS);
    expect(next).toMatchObject({ level: 2, phase: "play", found: [], hints: [] });
    expect(laneScore(next)).toBe(laneScore(passed));
    // (its board isn't ready: it waits, the clock stopped)
    expect(tickLane(passed, { ...ctx, nextReadyAt: undefined }, passed.since + 60_000)).toBe(passed);
    const late = tickLane(passed, { ...ctx, nextReadyAt: 60_000 }, 60_010);
    expect(timeLeft(late, 60_010 + INTRO_MS)).toBe(passed.leftMs - 10);
  });

  it("the clock waits for the letters to drop in, and a word written meanwhile counts", () => {
    const passed = play(newLane(0), plain.slice(0, 5));
    const at = passed.since + BREATHER_MS;
    const next = tickLane(passed, ctx, at);
    expect(next.since).toBe(at + INTRO_MS);
    expect([at, at + INTRO_MS, at + INTRO_MS + 1000].map((t) => timeLeft(next, t))).toEqual([
      passed.leftMs,
      passed.leftMs,
      passed.leftMs - 1000,
    ]);
    const { lane, result } = submitWord(next, ctx, plain[0], at + 500);
    expect(result).toBe("ok");
    expect(lane.found[0].at).toBe(0);
    expect(timeLeft(lane, at + 500)).toBe(passed.leftMs);
    // (nor does the wait for a hint)
    expect(tickLane(next, ctx, at + INTRO_MS + idleHintMs(2) - 1)).toBe(next);
  });

  it("catches up after a while in the background", () => {
    const passed = play(newLane(0), plain.slice(0, 5));
    const then = passed.since + BREATHER_MS + INTRO_MS + 20_000;
    expect(timeLeft(tickLane(passed, ctx, then), then)).toBe(passed.leftMs - 20_000);
    const gone = tickLane(passed, ctx, passed.since + SPRINT_MS * 3);
    expect(tickLane(gone, ctx, passed.since + SPRINT_MS * 3).phase).toBe("over");
  });

  it("says what's wrong with a word", () => {
    const lane = play(newLane(0), [plain[0]]);
    expect(submitWord(lane, ctx, plain[0], 2000).result).toBe("repeated");
    expect(submitWord(lane, ctx, "zzzz", 2000).result).toBe("wrong");
    expect(submitWord(lane, ctx, ` ${plain[1].toUpperCase()} `, 2000).result).toBe("ok");
    expect(submitWord(lane, ctx, plain[1], SPRINT_MS).result).toBe("closed");
  });

  it("doubles the words with the golden letter, and gives no seconds", () => {
    const real: SprintBoard = {
      word: "camino",
      words: ["mano", "cima", "mona", "mico", "manco", "camino", "amino", "moni", "nima", "omina"],
    };
    const points = Object.fromEntries([..."camino"].map((l) => [l, 1]));
    // (in 4 of its 10 words; the rest are in more than half)
    expect(goldenLetterOf(real)).toBe("c");
    expect(goldenLetterOf({ ...real, words: [...real.words].reverse() })).toBe("c");
    const c: LaneCtx = { ...ctx, board: real, letterPoints: points };
    const lane = play(newLane(0), ["mano", "mico", "camino"], 1000, c);
    expect(lane.found.map((f) => f.points)).toEqual([4, 4 * GOLDEN_TIMES, 6 * GOLDEN_TIMES]);
    expect(goldenIn(lane.found, real)).toEqual({ count: 2, points: 10 });
    expect(timeLeft(lane, 1000)).toBe(SPRINT_MS - 1000);
  });

  it("gives a new hint letter after a while without a word", () => {
    const lane = newLane(0);
    const wait = idleHintMs(1);
    expect(tickLane(lane, ctx, wait - 1)).toBe(lane);
    const helped = tickLane(lane, ctx, wait);
    expect(helped.hints).toHaveLength(1);
    const [h] = helped.hints;
    expect(giftOf(board, 1).some((g) => g.word === h.word && g.index === h.index)).toBe(false);
    // The same for everyone, and again only after another while
    expect(tickLane(newLane(0), ctx, wait).hints).toEqual(helped.hints);
    expect(tickLane(helped, ctx, wait + 100)).toBe(helped);
  });

  it("gives a new hint letter with each word, but not with the one that passes the level", () => {
    let lane = newLane(0);
    for (let i = 1; i <= 4; i++) {
      lane = submitWord(lane, ctx, plain[i - 1], i * 500).lane;
      expect(lane.hints).toHaveLength(i);
      // (of a word still missing, and a letter not shown yet)
      const h = lane.hints[i - 1];
      expect(plain.slice(0, i)).not.toContain(h.word);
      const before = [...giftOf(board, 1), ...lane.hints.slice(0, -1)];
      expect(before.some((g) => g.word === h.word && g.index === h.index)).toBe(false);
    }
    const four = lane.hints;
    expect(submitWord(lane, ctx, plain[0], 2100).lane.hints).toBe(four);
    expect(submitWord(lane, ctx, "zzzz", 2100).lane.hints).toBe(four);
    const passed = submitWord(lane, ctx, plain[4], 2500).lane;
    expect(passed.phase).toBe("breather");
    expect(passed.hints).toBe(four);
  });

  it("gives four times the hints on level 1 and fewer each level, never under twice", () => {
    const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 20];
    expect(levels.map(idleHintMs)).toEqual([2400, 2400, 2400, 2400, 2400, 2400, 2400, 2667, IDLE_HINT_MS / 2, IDLE_HINT_MS / 2]);
    // (12 words: 5 letters as in every mode; a second one on a word only
    // when they all have one)
    const gifts = levels.map((l) => giftOf(board, l));
    expect(gifts.map((g) => g.length)).toEqual([20, 19, 18, 16, 15, 14, 13, 11, 10, 10]);
    for (const g of gifts) {
      expect(new Set(g.map((x) => `${x.word}${x.index}`)).size).toBe(g.length);
      expect(new Set(g.map((x) => x.word)).size).toBe(Math.min(g.length, words.length));
    }
    expect(giftOf(board, 1)).toEqual(gifts[0]);
  });

  it("ends with the clock: the last board's words count without bonus", () => {
    const lane = play(newLane(0), plain.slice(0, 3));
    const pts = laneScore(lane);
    const over = tickLane(lane, ctx, SPRINT_MS);
    expect(over.phase).toBe("over");
    expect(laneScore(over)).toBe(pts);
    expect(timeLeft(over, SPRINT_MS)).toBe(0);
    // Given up in the breather: nothing counted twice
    const passed = play(newLane(0), plain.slice(0, 5));
    expect(laneScore(endLane(passed, 9000))).toBe(laneScore(passed));
  });

  it("COOPERATIVO: asks for more and keeps what each one gave", () => {
    const two = { ...ctx, players: 2 };
    let lane = newLane(0);
    plain.slice(0, 5).forEach((w, i) => (lane = submitWord(lane, two, w, 1000 + i, i % 2).lane));
    expect(lane.phase).toBe("play");
    lane = submitWord(lane, two, plain[5], 2000, 1).lane;
    expect(lane.phase).toBe("breather");
    // (every word is somebody's; the group gets its best five)
    const all = lane.found.map((f) => f.points);
    const total = all.reduce((a, b) => a + b, 0);
    expect(lane.byPlayer[0] + lane.byPlayer[1]).toBe(total);
    expect(lane.results[0].words).toBe(6);
    expect(lane.results[0].points + lane.results[0].golden!).toBe(total - Math.min(...all));
  });

  it("COOPERATIVO: only the best words count, as many as one alone is asked for", () => {
    const f = (word: string, points: number) => ({ word, points });
    const found = [f("a", 4), f("b", 9), f("c", 4), f("d", 6), f("e", 5), f("f", 7), f("g", 8)];
    // (level 1: 5; as they were found)
    expect(countingWords(found, 1).map((x) => x.word)).toEqual(["b", "d", "e", "f", "g"]);
    // (on equal points, the first one)
    expect(countingWords(found, 4).map((x) => x.word)).toEqual(["a", "b", "d", "e", "f", "g"]);
    expect(countingWords(found, 6)).toEqual(found);
  });

  it("COOPERATIVO: the score never goes down with a word more, nor when time runs out", () => {
    const three = { ...ctx, players: 3 };
    let lane = newLane(0);
    let before = 0;
    for (const [i, w] of plain.slice(0, 6).entries()) {
      lane = submitWord(lane, three, w, 1000 + i, i % 3).lane;
      expect(laneScore(lane)).toBeGreaterThanOrEqual(before);
      before = laneScore(lane);
    }
    expect(lane.phase).toBe("play");
    expect(before).toBe(countingWords(lane.found, 1).reduce((n, x) => n + x.points, 0));
    expect(before).toBeLessThan(lane.found.reduce((n, x) => n + x.points, 0));
    expect(laneScore(endLane(lane, 9000))).toBe(before);
  });
});
