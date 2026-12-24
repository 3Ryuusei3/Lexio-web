import { describe, expect, it } from "vitest";
import { BREATHER_MS, newLane, submitWord, type Lane, type LaneCtx, type SprintBoard } from "./engine";
import { PENDING_MS, phoneTick, settle, type PendingWord } from "./phone";
import { hostClock } from "../../realtime/hostClock";

const words = ["aaab", "aabb", "abbb", "bbba", "bbaa", "baaa", "aaaab", "aaabb", "aabbb", "abbbb", "babab", "ababa"];
const board: SprintBoard = { word: "aaabbb", words };
const ctxOf = (): LaneCtx => ({ board, nextReadyAt: 0, letterPoints: { a: 1, b: 3 }, players: 1 });
const add = (lane: Lane, list: string[], at: number, by = 1) =>
  list.reduce((l, w) => submitWord(l, ctxOf(), w, at, by).lane, lane);
const mine = (word: string, at: number, level = 1): PendingWord => ({ level, word, at, sentAt: at });

describe("SPRINT, a phone in COOPERATIVO", () => {
  it("keeps its word on screen until the host has it", () => {
    const host = add(newLane(0), words.slice(0, 1), 500);
    const a = settle(host, [mine(words[1], 1000)], ctxOf, 2, 1200);
    expect(a.lane.found.map((f) => [f.word, f.by])).toEqual([[words[0], 1], [words[1], 2]]);
    expect(a.pending).toHaveLength(1);
    // (the letter it gives, only once the host says which)
    expect(a.lane.hints).toEqual(host.hints);
    const b = settle(add(host, [words[1]], 1100, 2), a.pending, ctxOf, 2, 1300);
    expect(b.lane.found).toHaveLength(2);
    expect(b.lane.hints).toHaveLength(2);
    expect(b.pending).toHaveLength(0);
  });

  it("doesn't go back to a level it has already left, and starts the next on time", () => {
    const host = add(newLane(0), words.slice(0, 5), 1000);
    expect(host.phase).toBe("breather");
    expect(phoneTick(host, ctxOf, 1000 + BREATHER_MS - 1)).toBe(host);
    expect(phoneTick(host, ctxOf, 1000 + BREATHER_MS)).toMatchObject({ level: 2, phase: "play" });
    // An old message, with a word of the new level already written
    const now = 1000 + BREATHER_MS + 400;
    const late = settle(host, [mine(words[0], now - 100, 2)], ctxOf, 2, now);
    expect(late.lane).toMatchObject({ level: 2, phase: "play" });
    expect(late.lane.found).toHaveLength(1);
    expect(late.pending).toHaveLength(1);
  });

  it("passes the level with its own last word, before the host says so", () => {
    const host = add(newLane(0), words.slice(0, 4), 1000);
    const { lane } = settle(host, [mine(words[5], 2000)], ctxOf, 2, 2100);
    expect(lane).toMatchObject({ level: 1, phase: "breather", since: 2000 });
  });

  it("drops what came too late: the level passed without it, or nobody counted it", () => {
    const passed = add(newLane(0), words.slice(0, 5), 1000);
    expect(settle(passed, [mine(words[6], 990)], ctxOf, 2, 1100)).toMatchObject({ pending: [], lane: { words: 5 } });
    const host = add(newLane(0), words.slice(0, 1), 500);
    expect(settle(host, [mine(words[1], 1000)], ctxOf, 2, 1001 + PENDING_MS).pending).toHaveLength(0);
  });

  it("the host's clock doesn't jump with each message's delay", () => {
    const at = hostClock();
    // (this device's clock is 5 s ahead; delays of 60, 300, 90 and 500 ms)
    const got = [60, 300, 90, 500].map((delay, i) => at(i * 1000, i * 1000 + 5000 + delay));
    expect(got).toEqual([5060, 6060, 7060, 8060]);
    expect(at(undefined, 123)).toBe(123);
  });
});
