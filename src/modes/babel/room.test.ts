import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/multiplayer", () => ({
  finishRoundToLobby: vi.fn(async () => ({ data: {}, error: null })),
  finishRoundToLost: vi.fn(async () => ({ data: {}, error: null })),
  withRetry: (fn: () => unknown) => fn(),
}));
vi.mock("../../services/runScores", () => ({
  insertRunScore: vi.fn(async () => ({ error: null })),
}));
vi.mock("../../realtime/roomRealtime", async () => {
  const { create } = await import("zustand");
  return {
    roomRealtime: { resync: vi.fn(async () => true), sendEvent: vi.fn(), onEvent: vi.fn(() => () => {}) },
    useRoomRealtimeStore: create(() => ({
      players: [
        { id: 1, name: "HOST", role: "host" },
        { id: 2, name: "ANA", role: "player" },
        { id: 3, name: "LUIS", role: "player" },
      ],
      online: { "host:1": true, "player:2": true, "player:3": true },
      room: { name: "GRUPO" },
    })),
  };
});
vi.mock("i18next", () => ({ default: { language: "es" } }));

import useGameStore from "../../store/useGameStore";
import useBabelStore, { INITIAL_RUN } from "../../store/useBabelStore";
import {
  EVENT_COINS,
  chooseEvent,
  closeVote,
  completeFloor,
  continueAfterSummary,
  failFloor,
  retryFloor,
  roomVoters,
} from "./controller";
import { sendBabelAction } from "./room";

const outcome = { words: [], points: 50, timeLeft: 10, wordsFound: 5, wordsBeyondGoal: 1, perfect: false, errors: 0 };

describe("BABEL rooms", () => {
  beforeEach(() => {
    useGameStore.setState({
      players: "multi",
      role: "host",
      gameMode: "babel",
      roomCode: "ABC123",
      playerId: 1,
      hostPlays: false,
    });
    useBabelStore.setState({ ...INITIAL_RUN, multi: true, captainId: 2, floor: 3 });
  });

  it("the seconds left count in the run's points; a failed floor's don't", () => {
    completeFloor({ ...outcome, goal: 40 });
    const run = useBabelStore.getState();
    // 50 letters + 10 s × 2
    expect(run.totalPoints).toBe(70);
    expect(run.results[0].goal).toBe(40);
    useBabelStore.setState({ lives: 1 });
    failFloor({ ...outcome, points: 20 });
    expect(useBabelStore.getState().totalPoints).toBe(90);
  });

  it("a passed floor opens a 15 s vote for everyone", () => {
    completeFloor(outcome);
    const run = useBabelStore.getState();
    expect(run.phase).toBe("choice");
    expect(run.choice).toHaveLength(3);
    expect(run.voteEndsAt).toBeGreaterThan(Date.now() + 14000);
    expect(useGameStore.getState().mode).toBe("lobby");
  });

  it("most voted wins; a tie goes to the host's vote", () => {
    completeFloor(outcome);
    const [a, b] = useBabelStore.getState().choice!;
    useBabelStore.getState().patch({ votes: { "2": a, "3": b, "1": b } });
    closeVote();
    expect(useBabelStore.getState().picked).toBe(b);
    expect(useBabelStore.getState().phase).toBe("summary");
  });

  it("votes arrive as actions; only the captain uses the powers", () => {
    completeFloor(outcome);
    const [a] = useBabelStore.getState().choice!;
    sendBabelAction({ type: "vote", cardId: a });
    expect(useBabelStore.getState().votes["1"]).toBe(a);
    expect(roomVoters().map((p) => p.id)).toEqual([2, 3]);
  });
});

describe("BABEL alone: extra life and the event", () => {
  beforeEach(() => {
    useGameStore.setState({ players: "single", role: null, gameMode: "babel", playerId: null });
    useBabelStore.setState({ ...INITIAL_RUN, floor: 4, lives: 1, coins: 3 });
  });

  it("a failed floor with a life shows its screen, then the same floor", () => {
    failFloor(outcome);
    expect(useBabelStore.getState().phase).toBe("life");
    expect(useBabelStore.getState().lives).toBe(0);
    expect(useGameStore.getState().mode).toBe("life");
    retryFloor();
    expect(useBabelStore.getState().phase).toBe("floor");
    expect(useBabelStore.getState().floor).toBe(4);
    expect(useGameStore.getState().mode).toBe("loading");
  });

  it("after floor 6 comes the event; coins are added", () => {
    useBabelStore.setState({ phase: "summary", floor: 6 });
    continueAfterSummary();
    expect(useBabelStore.getState().phase).toBe("event");
    chooseEvent("coins");
    expect(useBabelStore.getState().coins).toBe(3 + EVENT_COINS);
    expect(useBabelStore.getState().floor).toBe(7);
  });

  it("the shop opens after floor 3", () => {
    useBabelStore.setState({ phase: "summary", floor: 3 });
    continueAfterSummary();
    expect(useBabelStore.getState().phase).toBe("shop");
  });
});
