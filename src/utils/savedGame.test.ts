import { beforeEach, describe, expect, it, vi } from "vitest";

// The database, in memory: one per mode, never written over, taken once
const db = vi.hoisted(() => ({ rows: new Map<string, unknown>(), fail: false }));
vi.mock("../services/savedGames", () => ({
  SavedGamesMissing: class extends Error {},
  listSavedGames: async () =>
    [...db.rows].map(([mode, data]) => ({ mode, data, saved_at: "" })),
  saveGameRow: async (mode: string, data: object) => {
    if (db.fail) throw new Error("offline");
    if (db.rows.has(mode)) return false;
    db.rows.set(mode, JSON.parse(JSON.stringify(data)));
    return true;
  },
  takeSavedGameRow: async (mode: string) => {
    const data = db.rows.get(mode) ?? null;
    db.rows.delete(mode);
    return data;
  },
}));

// The history's autosave: over the same run's saved game, never another's
vi.mock("../services/gameHistory", () => ({
  historyAvailable: () => true,
  autosaveGameRow: async (mode: string, data: object, runId: string) => {
    if (db.fail) throw new Error("offline");
    const old = db.rows.get(mode) as { runId?: string } | undefined;
    if (old && old.runId !== runId) return false;
    db.rows.set(mode, JSON.parse(JSON.stringify(data)));
    return true;
  },
  dropSavedGameRow: async () => undefined,
  updateGameRow: async () => undefined,
  updateGameRowOnExit: () => undefined,
  startGameRow: async () => null,
}));

// (no page here: going to an address does nothing)
vi.mock("./navigation", () => ({ navigate: () => undefined }));

import useGameStore from "../store/useGameStore";
import useArcadeStore from "../store/useArcadeStore";
import useBabelStore from "../store/useBabelStore";
import {
  PAUSABLE,
  canPauseGame,
  canPauseLater,
  discardSavedGame,
  getResumedLobby,
  getSavedGame,
  noteLobbySecondsRemoved,
  parseSavedGame,
  pauseGame,
  refreshSavedGames,
  resetSavedGames,
  resumeSavedGame,
  snapshotGame,
} from "./savedGame";

const soloGame = (
  gameMode: "infinite" | "arcade" | "babel",
  mode: "lobby" | "floor" | "choice" | "next" | "shop" | "event" | "game",
) => {
  useGameStore.setState({
    players: "single",
    roomCode: "",
    role: null,
    gameMode,
    gameDifficulty: "hard",
    mode,
    level: 7,
    totalPoints: 1234,
    gameTime: 81,
    numberOfRounds: 5,
    numberOfPerfectRounds: 1,
    previousRoundsWords: ["platano", "ventana"],
  });
};

describe("saved games", () => {
  beforeEach(() => {
    db.rows.clear();
    db.fail = false;
    resetSavedGames();
    useArcadeStore.getState().reset();
    useBabelStore.getState().reset();
  });

  it("are only saved between rounds of a solo game", () => {
    soloGame("infinite", "game");
    expect(canPauseGame()).toBe(false);
    soloGame("infinite", "lobby");
    expect(canPauseGame()).toBe(true);
    useGameStore.setState({ players: "multi", roomCode: "ABCD" });
    expect(canPauseGame()).toBe(false);
    soloGame("babel", "lobby");
    expect(canPauseGame()).toBe(false);
    soloGame("babel", "next");
    useBabelStore.getState().patch({ phase: "next" });
    expect(canPauseGame()).toBe(true);
    // BABEL's shop, also after buying; not halfway through a pick
    useGameStore.setState({ mode: "shop" });
    useBabelStore.getState().patch({ phase: "shop", pendingPick: "blacksmith" });
    expect(canPauseGame()).toBe(false);
    useBabelStore.getState().patch({ pendingPick: null });
    expect(canPauseGame()).toBe(true);
    expect(snapshotGame()?.screen).toBe("shop");
  });

  it("mid-level it can't be saved yet (the option shows, off)", async () => {
    soloGame("arcade", "game");
    expect(canPauseGame()).toBe(false);
    expect(canPauseLater()).toBe(true);
    soloGame("arcade", "lobby");
    expect(canPauseLater()).toBe(false);
    // Rooms never; nor with a game of the mode already saved
    soloGame("arcade", "game");
    useGameStore.setState({ players: "multi", roomCode: "ABCD" });
    expect(canPauseLater()).toBe(false);
    soloGame("infinite", "lobby");
    await pauseGame();
    soloGame("infinite", "game");
    expect(canPauseLater()).toBe(false);
  });

  it("brings an INFINITO game back as it was (another browser too)", async () => {
    soloGame("arcade", "lobby");
    noteLobbySecondsRemoved(2);
    useArcadeStore.setState({
      run: { ...useArcadeStore.getState().run, score: 1234, perfectNext: true, ruleSeed: 42 },
      lastId: 6,
      startedAt: Date.now() - 60_000,
    });
    expect(await pauseGame()).toBe("saved");
    expect(useGameStore.getState().mode).toBe("start");

    // Another browser: nothing in memory, read from the database
    resetSavedGames();
    useGameStore.setState({ level: 1, totalPoints: 0, gameMode: "babel", players: "multi" });
    useArcadeStore.getState().reset();
    await refreshSavedGames();
    expect(getSavedGame("arcade")?.game.level).toBe(7);

    expect(await resumeSavedGame("arcade")).toBe("ok");
    const a = useArcadeStore.getState();
    expect(a.run.score).toBe(1234);
    expect(a.run.perfectNext).toBe(true);
    expect(a.run.ruleSeed).toBe(42);
    expect(a.lastId).toBe(6);
    // (the time away doesn't count in the game's duration)
    expect(Date.now() - a.startedAt).toBeLessThan(65_000);
    const s = useGameStore.getState();
    expect(s.mode).toBe("lobby");
    expect(s.gameMode).toBe("arcade");
    expect(s.players).toBe("single");
    expect(s.level).toBe(7);
    expect(s.totalPoints).toBe(1234);
    expect(getSavedGame("arcade")).toBeNull();
    expect(db.rows.has("arcade")).toBe(false);
  });

  it("only one browser can go on with it", async () => {
    soloGame("infinite", "lobby");
    await pauseGame();
    expect(await resumeSavedGame("infinite")).toBe("ok");
    // The other browser still showed it
    soloGame("infinite", "lobby");
    await pauseGame();
    db.rows.delete("infinite");
    expect(await resumeSavedGame("infinite")).toBe("gone");
    expect(getSavedGame("infinite")).toBeNull();
  });

  it("a BABEL game resumes on its screen", async () => {
    soloGame("babel", "next");
    useBabelStore.getState().patch({ phase: "next", floor: 4, coins: 9, totalPoints: 300, startedAt: Date.now() - 1000 });
    expect(await pauseGame()).toBe("saved");
    useBabelStore.getState().reset();
    expect(await resumeSavedGame("babel")).toBe("ok");
    const s = useGameStore.getState();
    expect(s.mode).toBe("next");
    expect(s.previousRoundsWords).toEqual(["platano", "ventana"]);
    const b = useBabelStore.getState();
    expect(b.floor).toBe(4);
    expect(b.coins).toBe(9);
    expect(b.phase).toBe("next");
  });

  it("goes back to BABEL's shop as it was left", async () => {
    soloGame("babel", "shop");
    const shop = [{ key: "freeze", item: "freeze", price: 6 }];
    useBabelStore.getState().patch({ phase: "shop", floor: 3, coins: 4, shop: shop as never, rerolls: 1 });
    expect(await pauseGame()).toBe("saved");
    useBabelStore.getState().reset();
    expect(await resumeSavedGame("babel")).toBe("ok");
    expect(useGameStore.getState().mode).toBe("shop");
    const b = useBabelStore.getState();
    expect(b.phase).toBe("shop");
    expect(b.coins).toBe(4);
    expect(b.rerolls).toBe(1);
    expect(b.shop).toEqual(shop);
  });

  it("BABEL's card choice is kept, with the same options", async () => {
    soloGame("babel", "choice");
    useBabelStore.getState().patch({ phase: "choice", choice: [] });
    expect(canPauseGame()).toBe(false);
    const choice = ["focus", "greed", "calm"];
    useBabelStore.getState().patch({ choice: choice as never, floor: 2, coins: 5 });
    expect(canPauseGame()).toBe(true);
    expect(await pauseGame()).toBe("saved");
    useBabelStore.getState().reset();
    expect(await resumeSavedGame("babel")).toBe("ok");
    expect(useGameStore.getState().mode).toBe("choice");
    const b = useBabelStore.getState();
    expect(b.phase).toBe("choice");
    expect(b.choice).toEqual(choice);
    expect(b.floor).toBe(2);
  });

  it("BABEL's event is kept, with the same rewards (not mid-hammer)", async () => {
    soloGame("babel", "event");
    const options = ["bonusFloor", "alchemy", "devil"];
    useBabelStore.getState().patch({ phase: "event", eventOptions: options as never, pendingPick: "upgrade" });
    expect(canPauseGame()).toBe(false);
    useBabelStore.getState().patch({ pendingPick: null, floor: 6, coins: 9 });
    expect(canPauseGame()).toBe(true);
    expect(await pauseGame()).toBe("saved");
    useBabelStore.getState().reset();
    expect(await resumeSavedGame("babel")).toBe("ok");
    expect(useGameStore.getState().mode).toBe("event");
    const b = useBabelStore.getState();
    expect(b.phase).toBe("event");
    expect(b.eventOptions).toEqual(options);
    expect(b.coins).toBe(9);
  });

  it("BABEL saves right after a floor, before the card (its points, its summary)", async () => {
    for (const phase of ["score", "summary"] as const) {
      db.rows.clear();
      soloGame("babel", "floor");
      useBabelStore.getState().patch({ phase, floor: 3, coins: 7, results: [{} as never] });
      expect(canPauseGame()).toBe(true);
      expect(await pauseGame()).toBe("saved");
      useBabelStore.getState().reset();
      expect(await resumeSavedGame("babel")).toBe("ok");
      expect(useGameStore.getState().mode).toBe("floor");
      expect(useBabelStore.getState().phase).toBe(phase);
      expect(useBabelStore.getState().coins).toBe(7);
    }
    // (not while the floor is being played)
    soloGame("babel", "floor");
    useBabelStore.getState().patch({ phase: "floor" });
    expect(canPauseGame()).toBe(false);
  });

  it("BABEL can be given up between floors (to its ranking)", async () => {
    const { canSurrender } = await import("./surrender");
    for (const mode of ["choice", "next", "shop"] as const) {
      soloGame("babel", mode);
      useBabelStore.getState().patch({ phase: mode, finished: false });
      expect(canSurrender()).toBe(true);
    }
    useBabelStore.getState().patch({ finished: true });
    expect(canSurrender()).toBe(false);
  });

  it("a CLÁSICO lobby comes back without settling its round again", async () => {
    soloGame("infinite", "lobby");
    noteLobbySecondsRemoved(3);
    await pauseGame();
    await resumeSavedGame("infinite");
    expect(useGameStore.getState().mode).toBe("lobby");
    expect(getResumedLobby()).toEqual({ secondsRemoved: 3 });
    expect(useGameStore.getState().numberOfRounds).toBe(5);
    expect(useGameStore.getState().gameTime).toBe(81);
    // Leaving the lobby forgets it
    useGameStore.getState().setMode("loading");
    expect(getResumedLobby()).toBeNull();
  });

  it("keeps one game per mode, each on its own", async () => {
    soloGame("infinite", "lobby");
    expect(await pauseGame()).toBe("saved");
    soloGame("arcade", "lobby");
    expect(await pauseGame()).toBe("saved");
    soloGame("babel", "next");
    useBabelStore.getState().patch({ phase: "next", floor: 2 });
    expect(await pauseGame()).toBe("saved");
    expect(PAUSABLE.map((m) => getSavedGame(m)?.gameMode)).toEqual(["infinite", "arcade", "babel"]);
    // Not a mode that can be saved
    expect(getSavedGame("daily")).toBeNull();
    // Dropping one leaves the others saved
    expect(await discardSavedGame("arcade")).toBe("ok");
    expect(getSavedGame("arcade")).toBeNull();
    expect(getSavedGame("infinite")).not.toBeNull();
    expect(getSavedGame("babel")).not.toBeNull();
  });

  it("never saves over another game of its mode (another browser)", async () => {
    soloGame("babel", "next");
    useBabelStore.getState().patch({ phase: "next", floor: 2 });
    // Meanwhile, another browser saved a BABEL game
    db.rows.set("babel", { v: 1, gameMode: "babel", game: { level: 1 }, babel: { floor: 8 } });
    expect(await pauseGame()).toBe("taken");
    expect((db.rows.get("babel") as { babel: { floor: number } }).babel.floor).toBe(8);
    // Still playing it here
    expect(useGameStore.getState().mode).toBe("next");
  });

  it("stays in the game when it can't be saved", async () => {
    soloGame("infinite", "lobby");
    db.fail = true;
    expect(await pauseGame()).toBe("error");
    expect(useGameStore.getState().mode).toBe("lobby");
    expect(getSavedGame("infinite")).toBeNull();
  });

  it("refuses what can't be played", () => {
    expect(parseSavedGame(null)).toBeNull();
    expect(parseSavedGame({ v: 99 })).toBeNull();
    const ok = { v: 1, gameMode: "infinite", gameDifficulty: "hard", screen: "lobby", game: { level: 3 } };
    expect(parseSavedGame(ok)).not.toBeNull();
    expect(parseSavedGame({ ...ok, gameMode: "fiesta" })).toBeNull();
    expect(parseSavedGame({ ...ok, gameMode: "arcade" })).toBeNull();
    expect(parseSavedGame({ ...ok, screen: "game" })).toBeNull();
  });
});
