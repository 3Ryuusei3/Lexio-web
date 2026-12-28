/**
 * Solo games put aside to be played later: one per mode (CLÁSICO, INFINITO,
 * BABEL), each its own. Kept in the database (services/savedGames): an
 * account's can be picked up on any browser; a guest's only on its device
 * (they join the account when it signs in there).
 *
 * It can only be saved between rounds: CLÁSICO's and INFINITO's lobby, and
 * BABEL's antesala (the screen before the next floor), shop (also after
 * buying; not halfway through a pick) and event (its three rewards are kept). Never during a round, never in a
 * room. While a mode has one saved, no new game of that mode starts (its
 * menu shows it: go on, start again, give it up or drop it); the other
 * modes, the daily challenge and rooms are played as usual. Going on with
 * it takes it off (only one browser can): it is a game in progress again.
 */
import { create } from "zustand";
import type { NavigateFunction } from "react-router-dom";

import useGameStore from "../store/useGameStore";
import useArcadeStore from "../store/useArcadeStore";
import useBabelReview from "../store/useBabelReview";
import useBabelStore, { INITIAL_RUN, type BabelRunState } from "../store/useBabelStore";
import { newRun, type ArcadeRun, type RoundOutcome } from "../modes/arcade/run";
import { finishRun } from "../modes/babel/controller";
import { getPlayLanguage, setGameLanguage } from "../i18n/playLanguage";
import type { Language } from "../i18n/config";
import type { GameModeId } from "../modes/types";
import type Mode from "../types/Mode";
import type Difficulty from "../types/Difficulty";
import type Mechanics from "../types/Mechanics";
import type Word from "../types/Word";
import { leaveToHome } from "./leaveToHome";
import { getDeviceId } from "./deviceId";
import {
  SavedGamesMissing,
  listSavedGames,
  saveGameRow,
  takeSavedGameRow,
} from "../services/savedGames";
import { surrender } from "./surrender";
import { autosaveGameRow, historyAvailable } from "../services/gameHistory";
import {
  abandonSavedRun,
  currentRunId,
  detachGameRecorder,
  resumeGameRecorder,
  savedRunFields,
  setSnapshotSource,
} from "../history/recorder";
import { runEnded } from "../history/outbox";

export type PausableMode = Extract<GameModeId, "infinite" | "arcade" | "babel">;
export const PAUSABLE: PausableMode[] = ["infinite", "arcade", "babel"];
export const isPausableMode = (m: string): m is PausableMode =>
  PAUSABLE.includes(m as PausableMode);

const VERSION = 1;

const DIFFICULTIES: Difficulty[] = ["kids", "easy", "medium", "hard"];
/** BABEL's screens a game can be saved on (screen = the run's phase) */
type BabelScreen = "floor" | "choice" | "next" | "shop" | "event";
const BABEL_SCREENS: BabelScreen[] = ["floor", "choice", "next", "shop", "event"];
/** The run's phases each screen shows (the floor's: its points, then its
 *  summary; they only show what the run already has) */
const BABEL_PHASES: Record<BabelScreen, string[]> = {
  floor: ["score", "summary"],
  choice: ["choice"],
  next: ["next"],
  shop: ["shop"],
  event: ["event"],
};

export interface SavedGame {
  v: number;
  savedAt: number;
  gameMode: PausableMode;
  gameDifficulty: Difficulty;
  language: Language;
  /** The screen it goes back to */
  screen: Extract<Mode, "lobby" | "floor" | "choice" | "next" | "shop" | "event">;
  game: {
    level: number;
    totalPoints: number;
    gameTime: number;
    numberOfRounds: number;
    numberOfPerfectRounds: number;
    levelsToAdvance: number;
    lastRoundPoints: number;
    lastLevelWords: Word[];
    previousRoundsWords: string[];
    gameMechanics: Mechanics;
  };
  /** CLÁSICO / INFINITO lobby: the seconds the last round took away (the
   *  lobby already applied them; it only shows them again) */
  secondsRemoved: number;
  arcade?: {
    run: ArcadeRun;
    last: RoundOutcome | null;
    lastId: number;
    /** Time played before saving (the score's duration) */
    playedMs: number;
  };
  babel?: BabelRunState & { playedMs: number };
  /** The game's run (history/recorder): its autosave and its history row */
  runId?: string;
  history?: { gameId: number | null };
  /** Saved by itself between rounds (not GUARDAR Y SALIR), on this device */
  auto?: boolean;
  deviceId?: string;
}

/** An autosave of another device is a game still being played there (not
 *  one to go on with here) until it's been left this long */
const AUTOSAVE_IDLE_MS = 30 * 60 * 1000;

/** A saved game as read from the database, or null if it can't be played
 *  (another version, broken, a mode that no longer exists) */
export function parseSavedGame(data: unknown): SavedGame | null {
  if (!data || typeof data !== "object") return null;
  const s = data as Partial<SavedGame>;
  if (s.v !== VERSION || !s.game || typeof s.game.level !== "number") return null;
  if (!PAUSABLE.includes(s.gameMode as PausableMode)) return null;
  if (!DIFFICULTIES.includes(s.gameDifficulty as Difficulty)) return null;
  if (s.gameMode === "babel") {
    if (!s.babel || !BABEL_SCREENS.includes(s.screen as BabelScreen)) return null;
    if (!BABEL_PHASES[s.screen as BabelScreen].includes(s.babel.phase)) return null;
  } else if (s.screen !== "lobby") return null;
  if (s.gameMode === "arcade" && !s.arcade?.run) return null;
  return s as SavedGame;
}

// ── The saved games (the database's, as last read) ──────────────────────

type SavedGames = Partial<Record<PausableMode, SavedGame>>;

interface SavedGameState {
  saved: SavedGames;
  /** idle: not read yet · ready: read · off: the database doesn't have
   *  them (migration missing) · error: couldn't be read (try again later) */
  status: "idle" | "loading" | "ready" | "off" | "error";
}

const useSavedGameStore = create<SavedGameState>(() => ({ saved: {}, status: "idle" }));

/** The games put aside, newest first */
export const useSavedGames = (): SavedGame[] => {
  const saved = useSavedGameStore((s) => s.saved);
  return Object.values(saved).sort((a, b) => b.savedAt - a.savedAt);
};
/** A mode's game put aside (null: none) */
export const useSavedGame = (mode: PausableMode | null) =>
  useSavedGameStore((s) => (mode ? (s.saved[mode] ?? null) : null));
export const getSavedGame = (mode: string): SavedGame | null =>
  isPausableMode(mode) ? (useSavedGameStore.getState().saved[mode] ?? null) : null;

const setLocal = (mode: PausableMode, saved: SavedGame | null) => {
  const all = { ...useSavedGameStore.getState().saved };
  if (saved) all[mode] = saved;
  else delete all[mode];
  useSavedGameStore.setState({ saved: all });
};

let loading: Promise<void> | null = null;
/** Reads the player's saved games again (the home, a sign-in…) */
export function refreshSavedGames(): Promise<void> {
  if (loading) return loading;
  if (useSavedGameStore.getState().status === "idle")
    useSavedGameStore.setState({ status: "loading" });
  loading = listSavedGames()
    .then((rows) => {
      const saved: SavedGames = {};
      for (const row of rows) {
        const game = parseSavedGame(row.data);
        // (the autosave of the game being played here isn't one to go on with)
        if (game?.runId && game.runId === currentRunId()) continue;
        // (nor one that ended offline: its autosave goes when it's sent)
        if (game?.runId && runEnded(game.runId)) continue;
        // (nor one still being played on another device of the account)
        if (
          game?.auto &&
          game.deviceId &&
          game.deviceId !== getDeviceId() &&
          Date.now() - new Date(row.saved_at).getTime() < AUTOSAVE_IDLE_MS
        )
          continue;
        if (game && game.gameMode === row.mode && !saved[game.gameMode]) saved[game.gameMode] = game;
      }
      useSavedGameStore.setState({ saved, status: "ready" });
    })
    .catch((e) => {
      useSavedGameStore.setState({ status: e instanceof SavedGamesMissing ? "off" : "error" });
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** The saved games, read at least once (before a new game starts) */
export function ensureSavedGames(): Promise<void> {
  const { status } = useSavedGameStore.getState();
  return status === "ready" || status === "off" ? Promise.resolve() : refreshSavedGames();
}

/** Forgets what was read (another player signed in, tests) */
export const resetSavedGames = () => useSavedGameStore.setState({ saved: {}, status: "idle" });

// ── Saving ──────────────────────────────────────────────────────────────

/** The lobby that came back from a saved game: its round was already
 *  settled (seconds, rounds, challenges drawn), so it doesn't do it again.
 *  Until the screen changes. */
let resumedLobby: { secondsRemoved: number } | null = null;
export const getResumedLobby = () => resumedLobby;

/** Seconds the lobby on screen took away (saved with the game) */
let lobbySecondsRemoved = 0;
export const noteLobbySecondsRemoved = (n: number) => {
  lobbySecondsRemoved = n;
};

/** A solo game between rounds that can be put aside now (the database
 *  also refuses to write over another of its mode: e.g. one saved from
 *  another browser while this one was being played) */
export function canPauseGame(): boolean {
  const s = useGameStore.getState();
  if (s.players !== "single" || s.roomCode) return false;
  if (useSavedGameStore.getState().status === "off") return false;
  if (!isPausableMode(s.gameMode) || getSavedGame(s.gameMode)) return false;
  if (s.gameMode === "babel") {
    const run = useBabelStore.getState();
    if (run.multi || run.finished) return false;
    // The card (or relic) choice, before picking: the options drawn are
    // kept, so they come back the same
    // Just after a floor: its points and its summary (already counted)
    if (s.mode === "floor") return BABEL_PHASES.floor.includes(run.phase);
    if (s.mode === "choice") return run.phase === "choice" && !!run.choice?.length;
    if (s.mode === "next") return run.phase === "next";
    // The event (after floor 6): its three rewards drawn are kept; not
    // while the hammer's card is being picked
    // (nor in the middle of its game: before or after it)
    if (s.mode === "event")
      return (
        run.phase === "event" &&
        !!run.eventOptions?.length &&
        !run.pendingPick &&
        !["loading", "play"].includes(run.eventTrial?.state ?? "")
      );
    // The shop: not while a card is being picked (Herrero, Exorcista,
    // Trueque…) or the Sage's boss (as leaving the shop)
    return s.mode === "shop" && run.phase === "shop" && !run.pendingPick && !run.bossOptions;
  }
  return (s.gameMode === "infinite" || s.gameMode === "arcade") && s.mode === "lobby";
}

/** A solo game that could be saved, but not right now (in the middle of a
 *  level or floor, or of a pick): the exit window shows the option off */
export function canPauseLater(): boolean {
  const s = useGameStore.getState();
  if (s.players !== "single" || s.roomCode) return false;
  if (useSavedGameStore.getState().status === "off") return false;
  if (!isPausableMode(s.gameMode) || getSavedGame(s.gameMode)) return false;
  if (s.gameMode === "babel") {
    const run = useBabelStore.getState();
    if (run.multi || run.finished) return false;
  }
  return !canPauseGame();
}

/** The game as it is now (only between rounds: see canPauseGame) */
export function snapshotGame(now = Date.now()): SavedGame | null {
  if (!canPauseGame()) return null;
  const s = useGameStore.getState();
  const gameMode = s.gameMode as PausableMode;
  const saved: SavedGame = {
    v: VERSION,
    savedAt: now,
    gameMode,
    gameDifficulty: s.gameDifficulty,
    language: getPlayLanguage(),
    screen: gameMode === "babel" ? (s.mode as BabelScreen) : "lobby",
    game: {
      level: s.level,
      totalPoints: s.totalPoints,
      gameTime: s.gameTime,
      numberOfRounds: s.numberOfRounds,
      numberOfPerfectRounds: s.numberOfPerfectRounds,
      levelsToAdvance: s.levelsToAdvance,
      lastRoundPoints: s.lastRoundPoints,
      lastLevelWords: s.lastLevelWords,
      previousRoundsWords: s.previousRoundsWords,
      gameMechanics: s.gameMechanics,
    },
    secondsRemoved: gameMode === "babel" ? 0 : lobbySecondsRemoved,
  };
  if (gameMode === "arcade") {
    const a = useArcadeStore.getState();
    saved.arcade = { run: a.run, last: a.last, lastId: a.lastId, playedMs: now - a.startedAt };
  }
  if (gameMode === "babel") {
    const b = useBabelStore.getState();
    const run = Object.fromEntries(
      (Object.keys(INITIAL_RUN) as (keyof BabelRunState)[]).map((k) => [k, b[k]]),
    ) as unknown as BabelRunState;
    // (windows and flying things are of the moment: not kept)
    saved.babel = { ...run, fx: [], reveal: null, notice: null, playedMs: now - b.startedAt };
  }
  return saved;
}

export type PauseResult = "saved" | "taken" | "error";

/** «GUARDAR Y SALIR»: the game goes to the database, back to the home.
 *  "taken": that mode already had one saved (another browser) */
export async function pauseGame(navigate: NavigateFunction): Promise<PauseResult> {
  const snap = snapshotGame();
  if (!snap) return "error";
  const saved: SavedGame = { ...snap, ...savedRunFields(), auto: false };
  try {
    // Written over the game's own autosave (never over another game's);
    // without the history migration, as before
    let ok = false;
    if (saved.runId && historyAvailable()) ok = await autosaveGameRow(saved.gameMode, saved, saved.runId);
    if (!ok && !(saved.runId && historyAvailable())) ok = await saveGameRow(saved.gameMode, saved);
    if (!ok) {
      void refreshSavedGames();
      return "taken";
    }
  } catch (e) {
    if (e instanceof SavedGamesMissing) useSavedGameStore.setState({ status: "off" });
    return "error";
  }
  setLocal(saved.gameMode, saved);
  // (the game stays open in the history: it goes on from its saved game)
  detachGameRecorder();
  leaveToHome(navigate);
  return "saved";
}

// ── Going on with it ────────────────────────────────────────────────────

export type TakeResult = "ok" | "gone" | "error";

/** Takes a mode's saved game off the database (only one browser can) */
async function take(mode: PausableMode): Promise<{ result: TakeResult; saved?: SavedGame }> {
  try {
    const data = await takeSavedGameRow(mode);
    const saved = parseSavedGame(data);
    setLocal(mode, null);
    return saved && saved.gameMode === mode ? { result: "ok", saved } : { result: "gone" };
  } catch {
    return { result: "error" };
  }
}

/** Puts a saved game back in the stores and on its screen */
export function applySavedGame(saved: SavedGame) {
  const now = Date.now();
  const s = useGameStore.getState();
  const g = saved.game;

  // (the game's words language, for this game only, as picked in its menu)
  setGameLanguage(saved.language);
  s.setPlayers("single");
  s.setRole(null);
  s.setRoomCode("");
  s.setRoomId(null);
  s.setPlayerId(null);
  s.setGameMode(saved.gameMode);
  s.setGameDifficulty(saved.gameDifficulty);
  s.setLevel(g.level);
  s.setTotalPoints(g.totalPoints);
  s.setGameTime(g.gameTime);
  s.setNumberOfRounds(g.numberOfRounds);
  s.setNumberOfPerfectRounds(g.numberOfPerfectRounds);
  s.setLevelsToAdvance(g.levelsToAdvance);
  s.setLastRoundPoints(g.lastRoundPoints);
  s.setLastLevelWords(g.lastLevelWords);
  s.setPreviousRoundsWords(g.previousRoundsWords);
  s.setGameMechanics(g.gameMechanics);

  useArcadeStore.getState().reset();
  if (saved.arcade) {
    useArcadeStore.setState({
      run: { ...newRun(), ...saved.arcade.run },
      last: saved.arcade.last,
      lastId: saved.arcade.lastId,
      startedAt: now - saved.arcade.playedMs,
    });
  }
  if (saved.babel) {
    const { playedMs, ...run } = saved.babel;
    useBabelStore.getState().patch({ ...INITIAL_RUN, ...run, startedAt: now - playedMs });
    // (on the screen where the run is; the arrows go back to the ones passed)
    useBabelReview.getState().setView(null);
  }

  if (saved.screen === "lobby") {
    resumedLobby = { secondsRemoved: saved.secondsRemoved };
    lobbySecondsRemoved = saved.secondsRemoved;
    const unsubscribe = useGameStore.subscribe((st) => {
      if (st.mode === "lobby") return;
      resumedLobby = null;
      unsubscribe();
    });
  }
  resumeGameRecorder({
    gameMode: saved.gameMode,
    runId: saved.runId,
    history: saved.history,
    playedMs: saved.arcade?.playedMs ?? saved.babel?.playedMs,
  });
  s.setMode(saved.screen);
}

/** CONTINUAR: the saved game, where it was left; no longer saved (a game
 *  in progress again) */
export async function resumeSavedGame(mode: PausableMode): Promise<TakeResult> {
  const { result, saved } = await take(mode);
  if (saved) applySavedGame(saved);
  return result;
}

/** GUARDAR Y ABANDONAR: it ends as it was and goes to the ranking (the end
 *  screen shows it) */
export async function surrenderSavedGame(mode: PausableMode): Promise<TakeResult> {
  const { result, saved } = await take(mode);
  if (!saved) return result;
  applySavedGame(saved);
  if (saved.gameMode === "babel") finishRun(false);
  else surrender();
  return result;
}

/** ABANDONAR / EMPEZAR DE CERO: dropped, nothing goes to the ranking */
export async function discardSavedGame(mode: PausableMode): Promise<TakeResult> {
  const { result, saved } = await take(mode);
  if (saved) abandonSavedRun(saved);
  return result;
}

// The recorder autosaves the game between rounds with this snapshot
setSnapshotSource(() => snapshotGame());
