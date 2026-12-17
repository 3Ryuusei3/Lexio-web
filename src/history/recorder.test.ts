import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/gameHistory", () => ({
  startGameRow: vi.fn(async () => 42),
  updateGameRow: vi.fn(async () => undefined),
  updateGameRowOnExit: vi.fn(),
  autosaveGameRow: vi.fn(async () => true),
  dropSavedGameRow: vi.fn(async () => undefined),
}));

import useGameStore from "../store/useGameStore";
import * as history from "../services/gameHistory";
import {
  _resetRecorder,
  currentRunId,
  detachGameRecorder,
  installGameRecorder,
  noteAttempt,
  noteLiveWords,
  noteRoundClock,
  resumeGameRecorder,
  savedRunFields,
  setSnapshotSource,
} from "./recorder";
import { _resetOutbox, flushHistoryOutbox, outboxRun, runEnded } from "./outbox";

const set = (patch: Partial<ReturnType<typeof useGameStore.getState>>) => useGameStore.setState(patch);
const words = [
  { word: "esos", guessed: true },
  { word: "seso", guessed: false },
];

describe("game recorder", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    _resetRecorder();
    _resetOutbox();
    installGameRecorder();
    setSnapshotSource(() => ({ v: 1 }));
    set({
      mode: "start",
      players: "single",
      roomCode: "",
      gameMode: "infinite",
      gameDifficulty: "medium",
      lastLevelWords: [],
      randomWord: "efusivos",
      totalPoints: 0,
      level: 1,
      numberOfRounds: 0,
      numberOfPerfectRounds: 0,
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts, records each round's words and finishes", async () => {
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    expect(history.startGameRow).toHaveBeenCalledTimes(1);
    expect(currentRunId()).toBeTruthy();

    set({ mode: "game" });
    set({ lastLevelWords: words, totalPoints: 12, numberOfRounds: 1 });
    set({ mode: "lobby" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).toHaveBeenCalledWith(
      42,
      [{ w: "efusivos", f: ["esos"], n: 2 }],
      null,
      expect.objectContaining({ score: 12, rounds: 1 }),
      undefined,
    );
    // Between rounds it's autosaved, with its run
    expect(history.autosaveGameRow).toHaveBeenCalledWith(
      "infinite",
      expect.objectContaining({ v: 1, history: { gameId: 42 } }),
      expect.any(String),
    );

    set({ mode: "game" });
    set({ mode: "lost" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).toHaveBeenLastCalledWith(42, [], null, expect.anything(), "finished");
    expect(history.dropSavedGameRow).toHaveBeenCalledTimes(1);
    expect(currentRunId()).toBeNull();
  });

  it("keeps the order words were found in, their times, misses and repeats", async () => {
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    set({ mode: "game" });
    const start = Date.now();
    noteRoundClock("efusivos", start, 60_000);
    const board = [
      { word: "esos", guessed: false },
      { word: "seso", guessed: false },
      { word: "vies", guessed: false },
    ];
    noteLiveWords(board);
    vi.advanceTimersByTime(2_000);
    noteAttempt("seso");
    noteLiveWords([board[0], { ...board[1], guessed: true }, board[2]]);
    vi.advanceTimersByTime(1_500);
    noteAttempt("  SESO ");
    noteAttempt("fuse");
    noteAttempt("fuse");
    noteAttempt("esos");
    // (seconds won: the round is longer)
    noteRoundClock("efusivos", start + 5_000, 65_000);
    vi.advanceTimersByTime(500);
    set({
      lastLevelWords: [
        { word: "esos", guessed: true },
        { word: "seso", guessed: true },
        { word: "vies", guessed: true }, // (not typed: given)
      ],
    });
    set({ mode: "lobby" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).toHaveBeenCalledWith(
      42,
      [{ w: "efusivos", f: ["seso", "esos", "vies"], n: 3, t: [2_000, 3_500, null], x: ["fuse"], r: 1, e: 4_000, d: 65_000 }],
      null,
      expect.anything(),
      undefined,
    );
  });

  it("back to the home in the middle: abandoned", async () => {
    set({ mode: "loading" });
    set({ mode: "game" });
    set({ mode: "start" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).toHaveBeenLastCalledWith(42, [], null, expect.anything(), "abandoned");
  });

  it("GUARDAR Y SALIR leaves the game open, and it goes on with the same row", async () => {
    set({ mode: "loading" });
    set({ mode: "lobby" });
    await vi.runAllTimersAsync();
    const fields = savedRunFields();
    expect(fields.history?.gameId).toBe(42);
    detachGameRecorder();
    set({ mode: "start" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).not.toHaveBeenCalledWith(42, [], null, expect.anything(), "abandoned");

    resumeGameRecorder({ gameMode: "infinite", ...fields });
    expect(currentRunId()).toBe(fields.runId);
    set({ mode: "lobby" });
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    expect(history.startGameRow).toHaveBeenCalledTimes(1);
  });

  it("rooms aren't recorded (the server archives them)", async () => {
    set({ players: "multi", roomCode: "ABC123" });
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    expect(history.startGameRow).not.toHaveBeenCalled();
  });

  it("a whole game offline: kept on the device, sent later, its autosave dropped", async () => {
    const offline = new Error("TypeError: Failed to fetch");
    vi.mocked(history.startGameRow).mockRejectedValue(offline);
    set({ mode: "loading" });
    set({ mode: "game" });
    set({ lastLevelWords: words, totalPoints: 7, numberOfRounds: 1 });
    set({ mode: "lobby" });
    set({ mode: "game" });
    set({ mode: "lost" });
    await vi.runAllTimersAsync();
    // Nothing got there: the game waits, ended, with its round
    const [kept] = JSON.parse(localStorage.getItem("lexio-history-outbox") ?? "[]");
    expect(kept.end).toBe("finished");
    expect(kept.dropSave).toBe(true);
    expect(kept.pending).toEqual([{ w: "efusivos", f: ["esos"], n: 2 }]);
    expect(runEnded(kept.runId)).toBe(true);

    // The network comes back
    vi.mocked(history.startGameRow).mockReset().mockResolvedValue(77);
    await flushHistoryOutbox();
    expect(history.startGameRow).toHaveBeenCalledWith(
      expect.objectContaining({ rounds: [{ w: "efusivos", f: ["esos"], n: 2 }], startedAt: kept.startedAt }),
    );
    expect(history.updateGameRow).toHaveBeenLastCalledWith(77, [], null, expect.anything(), "finished");
    expect(history.dropSavedGameRow).toHaveBeenCalledWith("infinite", kept.runId);
    expect(outboxRun(kept.runId)).toBeNull();
  });

  it("offline: the rounds wait for the next call", async () => {
    vi.mocked(history.startGameRow).mockRejectedValueOnce(new Error("Failed to fetch"));
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    set({ mode: "game" });
    set({ lastLevelWords: words });
    set({ mode: "lobby" });
    await vi.runAllTimersAsync();
    expect(history.startGameRow).toHaveBeenLastCalledWith(
      expect.objectContaining({ rounds: [{ w: "efusivos", f: ["esos"], n: 2 }] }),
    );
  });
});
