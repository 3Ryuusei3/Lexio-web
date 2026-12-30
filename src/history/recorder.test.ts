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
  _pageHides,
  _setHidden,
  currentRunId,
  detachGameRecorder,
  installGameRecorder,
  noteAttempt,
  noteHints,
  noteLexio,
  noteLiveWords,
  noteReveal,
  noteRoundClock,
  noteRoundPoints,
  noteWordScores,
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
    expect(history.updateGameRow).toHaveBeenLastCalledWith(42, [], null, expect.anything(), "finished", expect.objectContaining({ exit: expect.objectContaining({ screen: "game" }) }));
    expect(history.dropSavedGameRow).toHaveBeenCalledTimes(1);
    expect(currentRunId()).toBeNull();
  });

  it("keeps the order words were found in, their times, misses and repeats", async () => {
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    set({ mode: "game" });
    const start = Date.now();
    noteRoundClock(1, "efusivos", start, 60_000, ["dark", "+longCombo"]);
    const board = [
      { word: "esos", guessed: false },
      { word: "seso", guessed: false },
      { word: "vies", guessed: false },
    ];
    noteLiveWords(board);
    noteHints([{ word: "vies" }]);
    noteLexio({ mode: null, fill: 0.2, tiers: {}, extra: 0, gold: 0 });
    vi.advanceTimersByTime(1_000);
    noteHints([{ word: "vies" }, { word: "vies" }, { word: "esos" }]);
    noteLexio({ mode: { since: start + 1_000, until: start + 9_000, tier: 1 }, fill: 0, tiers: {}, extra: 0, gold: 0 });
    vi.advanceTimersByTime(1_000);
    noteAttempt("seso");
    noteLiveWords([board[0], { ...board[1], guessed: true }, board[2]]);
    vi.advanceTimersByTime(1_500);
    noteAttempt("  SESO ");
    noteAttempt("fuse");
    noteAttempt("fuse");
    noteAttempt("esos");
    // (seconds won: the round is longer)
    noteRoundClock(1, "efusivos", start + 5_000, 65_000, ["dark", "boss:x"]);
    noteLexio({
      mode: { since: start + 1_000, until: start + 10_000, tier: 1 },
      fill: 0.5,
      tiers: { seso: 1, fuse: 1 },
      extra: 7.4,
      gold: 0,
    });
    noteReveal();
    noteRoundPoints(31);
    noteWordScores({ esos: { p: 4 }, seso: { p: 22, g: true }, vies: { p: 5 } });
    vi.advanceTimersByTime(500);
    noteReveal();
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
      [
        {
          w: "efusivos",
          f: ["seso", "esos", "vies"],
          n: 3,
          t: [2_000, 3_500, null],
          x: ["fuse"],
          r: 1,
          e: 4_000,
          d: 65_000,
          p: 31,
          q: [22, 4, 5],
          y: ["seso"],
          m: ["dark", "+longCombo", "boss:x"],
          v: 3_500,
          h: { vies: [0, 2], esos: [1_000, 1] },
          l: { s: [[1_000, 10_000, 1]], fill: 0.5, w: { seso: 1 }, pts: 7 },
        },
      ],
      null,
      expect.anything(),
      undefined,
      undefined,
    );
  });

  it("a round's screen updating after it ended doesn't open it again", async () => {
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    set({ mode: "game" });
    noteRoundClock(1, "efusivos", Date.now(), 60_000);
    noteLiveWords(words);
    set({ lastLevelWords: words });
    noteRoundClock(1, "efusivos", Date.now(), 61_000);
    noteAttempt("seso");
    // (the same board on a new screen: a new log)
    noteRoundClock(2, "efusivos", Date.now(), 60_000);
    noteLiveWords([{ word: "esos", guessed: true }, { word: "seso", guessed: false }]);
    noteAttempt("seso");
    set({ lastLevelWords: [{ word: "esos", guessed: true }, { word: "seso", guessed: true }] });
    set({ mode: "lobby" });
    await vi.runAllTimersAsync();
    const sent = vi.mocked(history.updateGameRow).mock.calls.flatMap((c) => c[1]);
    // (the first round: nothing typed in time; the second: seso, then esos untimed)
    expect(sent.map((r) => [r.f, r.t])).toEqual([
      [["esos"], [null]],
      [["seso", "esos"], [0, null]],
    ]);
  });

  it("how the game went: hidden page, screens between rounds, where it was left", async () => {
    set({ mode: "loading" });
    await vi.runAllTimersAsync();
    set({ mode: "game" });
    const start = Date.now();
    noteRoundClock(1, "efusivos", start, 60_000);
    noteLiveWords(words);
    vi.advanceTimersByTime(1_000);
    _setHidden(true);
    vi.advanceTimersByTime(4_000);
    _setHidden(false);
    set({ lastLevelWords: words });
    set({ mode: "lobby" });
    vi.advanceTimersByTime(3_000);
    set({ mode: "game", randomWord: "fusiones" });
    noteRoundClock(2, "fusiones", Date.now(), 60_000);
    noteLiveWords(words);
    vi.advanceTimersByTime(2_000);
    set({ mode: "start" });
    await vi.runAllTimersAsync();
    const calls = vi.mocked(history.updateGameRow).mock.calls;
    expect(calls.flatMap((c) => c[1]).find((r) => r.w === "efusivos")?.o).toBe(4_000);
    const info = calls[calls.length - 1][5]!;
    expect(info.hiddenMs).toBe(4_000);
    expect(info.screens).toEqual({ loading: [1, 0], lobby: [1, 3_000] });
    expect(info.exit).toMatchObject({ screen: "game", level: 1, roundMs: 2_000 });
    expect(info.exit?.round?.w).toBe("fusiones");
  });

  it("the page closes: the round in play goes with where it was left, and playing on isn't affected", async () => {
    const onExit = vi.mocked(history.updateGameRowOnExit);
    set({ mode: "game" });
    await vi.runAllTimersAsync();
    noteLiveWords(words as never);
    noteRoundClock("1", "efusivos", Date.now(), 60_000);
    vi.setSystemTime(Date.now() + 5000);
    _pageHides();
    expect(onExit.mock.calls[0][2]).toMatchObject({ w: "efusivos", f: ["esos"] });
    expect(onExit.mock.calls[0][4]?.exit).toMatchObject({ screen: "game", level: 1, away: true, roundMs: 5000 });

    // Between rounds there's no round, but it's known where it was
    set({ lastLevelWords: words as never });
    set({ mode: "lobby" });
    vi.setSystemTime(Date.now() + 4000);
    _pageHides();
    expect(onExit.mock.calls[1][2]).toBeNull();
    expect(onExit.mock.calls[1][4]).toMatchObject({ screens: { lobby: [1, 4000] }, exit: { screen: "lobby", away: true } });

    // It was opened again and finished: its end says so, each visit once
    vi.setSystemTime(Date.now() + 1000);
    set({ mode: "game" });
    set({ mode: "lost" });
    await vi.runAllTimersAsync();
    const info = vi.mocked(history.updateGameRow).mock.calls.map((c) => c[5]).find(Boolean);
    expect(info?.exit?.away).toBeUndefined();
    expect(info?.screens?.lobby).toEqual([1, 5000]);
  });

  it("back to the home in the middle: abandoned", async () => {
    set({ mode: "loading" });
    set({ mode: "game" });
    set({ mode: "start" });
    await vi.runAllTimersAsync();
    expect(history.updateGameRow).toHaveBeenLastCalledWith(42, [], null, expect.anything(), "abandoned", expect.anything());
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
    expect(history.updateGameRow).not.toHaveBeenCalledWith(42, [], null, expect.anything(), "abandoned", expect.anything());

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
    expect(history.updateGameRow).toHaveBeenLastCalledWith(77, [], null, expect.anything(), "finished", expect.anything());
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
