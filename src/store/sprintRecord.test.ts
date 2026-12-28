import { beforeEach, describe, expect, it } from "vitest";
import { isSprintRecord, noteSprintScore, sprintBest } from "./useSprintStore";

describe("SPRINT's record", () => {
  beforeEach(() => localStorage.clear());

  it("a first game, with nothing to compare with, isn't one", () => {
    expect(isSprintRecord(1124, noteSprintScore("es", "easy", { score: 1124, level: 11 }))).toBe(false);
  });
  it("counts the games on other devices, which come from the ranking", () => {
    noteSprintScore("es", "easy", { score: 1038, level: 10 });
    // (the ranking's, as the game starts)
    noteSprintScore("es", "easy", { score: 1388, level: 12 });
    expect(isSprintRecord(1124, noteSprintScore("es", "easy", { score: 1124, level: 11 }))).toBe(false);
    expect(sprintBest("es", "easy")).toEqual({ score: 1388, level: 12 });
    expect(isSprintRecord(1400, noteSprintScore("es", "easy", { score: 1400, level: 12 }))).toBe(true);
    // (the same points again are not a new one)
    expect(isSprintRecord(1400, noteSprintScore("es", "easy", { score: 1400, level: 12 }))).toBe(false);
  });
  it("each difficulty has its own", () => {
    noteSprintScore("es", "easy", { score: 900, level: 9 });
    expect(sprintBest("es", "hard")).toBeNull();
  });
});
