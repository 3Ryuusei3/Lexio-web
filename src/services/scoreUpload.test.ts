import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: string[] = [];
let result: { error: unknown } = { error: null };
vi.mock("./rooms", () => ({
  sendScoreWithNextId: vi.fn(async (a: { name: string }) => (sent.push(`rooms:${a.name}`), result)),
}));
vi.mock("./runScores", () => ({
  sendRunScore: vi.fn(async (a: { name: string }) => (sent.push(`run:${a.name}`), result)),
}));
vi.mock("./dailyChallenge", () => ({
  sendDailyChallengeScore: vi.fn(async (a: { name: string }) => (sent.push(`daily:${a.name}`), result)),
}));

import { queuePendingScore, readPendingScores, removePendingScore } from "./pendingScores";
import { flushPendingScores } from "./scoreUpload";
import { isNetworkError } from "../utils/online";

const rooms = (name: string) => ({
  kind: "rooms" as const,
  args: { name, score: 10, level: 2, difficulty: "easy", language: "es", createdAt: "2026-12-14T10:00:00Z", rounds: 2, perfects: 0 },
});

describe("scores of games played offline", () => {
  beforeEach(() => {
    for (const s of readPendingScores()) removePendingScore(s.id);
    sent.length = 0;
    result = { error: null };
  });

  it("tells a network failure from the server saying no", () => {
    expect(isNetworkError({ message: "TypeError: Failed to fetch", code: "" })).toBe(true);
    expect(isNetworkError({ message: "TypeError: Load failed" })).toBe(true);
    expect(isNetworkError({ message: "duplicate key", code: "23505" })).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });

  it("sends them in order and empties the queue", async () => {
    queuePendingScore(rooms("ANA"));
    queuePendingScore({ kind: "run", args: { name: "LUIS" } });
    queuePendingScore({ kind: "daily", args: { name: "EVA" } });
    await flushPendingScores();
    expect(sent).toEqual(["rooms:ANA", "run:LUIS", "daily:EVA"]);
    expect(readPendingScores()).toHaveLength(0);
    expect(localStorage.getItem("woses-pending-scores")).toBeNull();
  });

  it("keeps them while the server can't be reached", async () => {
    queuePendingScore(rooms("ANA"));
    queuePendingScore(rooms("LUIS"));
    result = { error: { message: "TypeError: Failed to fetch", code: "" } };
    await flushPendingScores();
    expect(sent).toEqual(["rooms:ANA"]);
    expect(readPendingScores()).toHaveLength(2);
  });

  it("drops one the server refuses (it would be refused forever)", async () => {
    queuePendingScore(rooms("ANA"));
    result = { error: { message: "bad", code: "P0001" } };
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await flushPendingScores();
    err.mockRestore();
    expect(readPendingScores()).toHaveLength(0);
  });
});
