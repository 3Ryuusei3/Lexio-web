import { beforeEach, describe, expect, it } from "vitest";

import { readPendingScores, removePendingScore } from "../../services/pendingScores";
import { clearLiveDaily, hasLeftDaily, noteLiveDaily, settleLeftDaily } from "./live";

const args = (score: number) => ({
  name: "ANA", score, challenge_number: 328, time_elapsed: 12, language: "es", perfects: 0, board: true as const,
});
const KEY = "lexio-daily-live";
const queued = () => readPendingScores().map((s) => (s.args as { score: number }).score);

describe("a daily challenge left halfway", () => {
  beforeEach(() => {
    for (const s of readPendingScores()) removePendingScore(s.id);
    clearLiveDaily();
  });

  it("counts with what it had once its clock is over, only once", () => {
    // (the page closed: only what was kept on the device is left)
    localStorage.setItem(KEY, JSON.stringify({ args: args(40), endsAt: 1000 }));
    expect(settleLeftDaily(false, 2000)).toBe(false);
    expect(hasLeftDaily("ANA", 328, "es")).toBe(true);
    expect(hasLeftDaily("ANA", 328, "en") || hasLeftDaily("ANA", 329, "es") || hasLeftDaily("EVA", 328, "es")).toBe(false);
    expect(settleLeftDaily(false, 60_000)).toBe(true);
    expect(settleLeftDaily(false, 60_000)).toBe(false);
    expect(queued()).toEqual([40]);
  });

  it("counts at once when another game starts", () => {
    noteLiveDaily(args(10), Date.now() + 60_000);
    noteLiveDaily(args(25), Date.now() + 60_000);
    expect(settleLeftDaily(true)).toBe(true);
    expect(queued()).toEqual([25]);
  });

  it("not while this page plays it, nor once it ended", () => {
    noteLiveDaily(args(10), 0);
    expect(settleLeftDaily(false, 60_000)).toBe(false);
    clearLiveDaily();
    expect(settleLeftDaily(true)).toBe(false);
    localStorage.setItem(KEY, "not json");
    expect(settleLeftDaily(true)).toBe(false);
    expect(queued()).toEqual([]);
  });
});
