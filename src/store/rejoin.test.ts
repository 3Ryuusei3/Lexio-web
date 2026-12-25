import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/multiplayer", () => ({
  isOpenRoomState: (s: string) => ["room", "loading", "game", "lobby"].includes(s),
  peekRoom: vi.fn(),
  closeRoom: vi.fn(async () => {}),
  stepOutRoom: vi.fn(async () => {}),
  closeLeftGames: vi.fn(async () => {}),
  getMyHostedRoom: vi.fn(async () => null),
}));
vi.mock("../realtime/roomTabs", () => ({ isRoomInAnotherTab: vi.fn(async () => false) }));

import * as api from "../services/multiplayer";
import { isRoomInAnotherTab } from "../realtime/roomTabs";
import { loadRun, putRuns, runsOfRoom, saveRun } from "../realtime/hostRun";
import { currentRoomSession, lastLeftRoom, saveRoomSession } from "../realtime/roomSession";
import useAuthStore from "./useAuthStore";
import useGameStore from "./useGameStore";
import useRejoinStore, { leavePreviousRooms } from "./useRejoinStore";

const peek = vi.mocked(api.peekRoom);
const session = (role: "host" | "player", code = "AAAAAA") =>
  saveRoomSession({ code, roomId: 1, playerId: 7, name: "ANA", role });
const open = (ids = [7]) => ({
  state: "lobby",
  gameMode: "babel",
  players: ids.map((id) => ({ id, role: "player" as const })),
});
const check = () => useRejoinStore.getState().check();
const now = () => useRejoinStore.getState();

describe("going back to a room", () => {
  beforeEach(() => {
    vi.stubGlobal("window", globalThis);
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(isRoomInAnotherTab).mockResolvedValue(false);
    vi.mocked(api.getMyHostedRoom).mockResolvedValue(null);
    useGameStore.setState({ mode: "start", playerId: 7 });
    useAuthStore.setState({ status: "guest" });
    useRejoinStore.setState({ room: null, asking: false });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("asks once; after no, it's only offered while it's open", async () => {
    session("player");
    peek.mockResolvedValue(open());
    await check();
    expect(now()).toMatchObject({ asking: true, room: { code: "AAAAAA", role: "player" } });
    now().decline();
    expect(api.stepOutRoom).toHaveBeenCalledWith("AAAAAA", 7);
    expect(currentRoomSession()).toBeNull();
    // (it's not in the list any more, and that's fine: it left)
    peek.mockResolvedValue(open([]));
    await check();
    expect(now()).toMatchObject({ asking: false, room: { code: "AAAAAA" } });
    peek.mockResolvedValue({ ...open(), state: "closed" });
    await check();
    expect(now().room).toBeNull();
    expect(lastLeftRoom()).toBeNull();
  });

  it("the host's no keeps its room, and it can be closed", async () => {
    session("host");
    peek.mockResolvedValue(open());
    await check();
    now().decline();
    await check();
    expect(now()).toMatchObject({ asking: false, room: { role: "host" } });
    expect(api.stepOutRoom).not.toHaveBeenCalled();
    await now().close();
    expect(api.closeRoom).toHaveBeenCalledWith("AAAAAA", 7);
    expect(currentRoomSession()).toBeNull();
  });

  it("not offered: taken out by the host, or open in another tab", async () => {
    session("player");
    peek.mockResolvedValue(open([8]));
    await check();
    expect(now().room).toBeNull();
    expect(currentRoomSession()).toBeNull();
    session("player");
    peek.mockResolvedValue(open());
    vi.mocked(isRoomInAnotherTab).mockResolvedValue(true);
    await check();
    expect(now().room).toBeNull();
    expect(currentRoomSession()).not.toBeNull();
  });

  it("no answer (no network): nothing is forgotten", async () => {
    session("player");
    peek.mockResolvedValue(null);
    await check();
    expect(currentRoomSession()).not.toBeNull();
  });

  it("an account's room left on another device is asked for", async () => {
    useAuthStore.setState({ status: "account" });
    vi.mocked(api.getMyHostedRoom).mockResolvedValue({
      room_id: 3, code: "BBBBBB", state: "lobby", game_mode: "arcade",
      player_id: 9, player_name: "ANA", players: 2,
      data: { session: { code: "BBBBBB", roomId: 3, playerId: 9, name: "ANA" }, runs: {} },
    });
    await check();
    expect(now()).toMatchObject({ asking: true, room: { code: "BBBBBB", role: "host", players: 2 } });
  });

  it("into another room: the one before is over", async () => {
    session("host");
    await leavePreviousRooms("AAAAAA");
    expect(api.closeRoom).not.toHaveBeenCalled();
    await leavePreviousRooms("CCCCCC");
    expect(api.closeRoom).toHaveBeenCalledWith("AAAAAA", 7);
    session("player");
    await leavePreviousRooms("CCCCCC");
    expect(api.stepOutRoom).toHaveBeenCalledWith("AAAAAA", 7);
  });

  it("the host's run survives closing the tab, only for that player", () => {
    saveRun("lexio-babel-run:AAAAAA", "{1}");
    sessionStorage.clear();
    expect(loadRun("lexio-babel-run:AAAAAA")).toBe("{1}");
    const runs = runsOfRoom("AAAAAA");
    expect(runs).toEqual({ "lexio-babel-run:AAAAAA": "{1}" });
    useGameStore.setState({ playerId: 8 });
    expect(loadRun("lexio-babel-run:AAAAAA")).toBeNull();
    localStorage.clear();
    putRuns("AAAAAA", 8, { ...runs, "other:BBBBBB": "x" });
    expect(loadRun("lexio-babel-run:AAAAAA")).toBe("{1}");
    expect(localStorage.length).toBe(1);
  });
});
