import type { DailyBoard } from "../modes/daily/board";
import type { DailySaved } from "../types/DailyChallenge";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import Mode from "../types/Mode";
import Role from "../types/Role";
import Word from "../types/Word";
import Mechanics from "../types/Mechanics";
import Difficulty from "../types/Difficulty";
import type { GameModeId } from "../modes/types";

import { START_TIME } from "../constant";
import { fromOldVolume, VOLUME_LOW } from "../constant/volume";
import { isMobileUserAgent } from "../utils/mobileUserAgent";

interface GameState {
  mode: Mode;
  setMode: (mode: Mode) => void;
  playerName: string;
  setPlayerName: (name: string) => void;
  playerId: number | null;
  setPlayerId: (id: number | null) => void;
  roundId: number | null;
  setRoundId: (id: number | null) => void;
  players: string;
  setPlayers: (players: string) => void;
  roomCode: string;
  setRoomCode: (code: string) => void;
  roomId: number | null;
  setRoomId: (id: number | null) => void;
  role: Role | null;
  setRole: (role: Role | null) => void;
  randomWord: string;
  setRandomWord: (word: string) => void;
  possibleWords: string[];
  setPossibleWords: (words: string[]) => void;
  gameTime: number;
  setGameTime: (time: number | ((prev: number) => number)) => void;
  lastRoundPoints: number;
  setLastRoundPoints: (points: number) => void;
  totalPoints: number;
  setTotalPoints: (points: number | ((prev: number) => number)) => void;
  level: number;
  setLevel: (level: number | ((prev: number) => number)) => void;
  levelsToAdvance: number;
  setLevelsToAdvance: (levels: number) => void;
  highestScore: { name: string; score: number };
  setHighestScore: (score: { name: string; score: number }) => void;
  hiddenLetterIndex: number;
  setHiddenLetterIndex: (letter: number) => void;
  lastLevelWords: Word[];
  setLastLevelWords: (words: Word[]) => void;
  gameMechanics: Mechanics;
  setGameMechanics: (difficulty: Mechanics) => void;
  gameDifficulty: Difficulty;
  setGameDifficulty: (difficulty: Difficulty) => void;
  /** Game mode (rules). gameDifficulty is always a real difficulty (for the
   *  daily challenge, the challenge's); "daily" as a difficulty only exists
   *  in the database (see modes/index dbDifficulty) */
  gameMode: GameModeId;
  setGameMode: (mode: GameModeId) => void;
  numberOfRounds: number;
  setNumberOfRounds: (rounds: number | ((prev: number) => number)) => void;
  numberOfPerfectRounds: number;
  setNumberOfPerfectRounds: (
    rounds: number | ((prev: number) => number),
  ) => void;
  previousRoundsWords: string[];
  setPreviousRoundsWords: (
    words: string[] | ((prev: string[]) => string[]),
  ) => void;
  volume: number;
  /** Player name modal (header user button / first visit); not persisted */
  nameModalOpen: boolean;
  /** "Leave / back home" confirmation (button or browser back); not persisted */
  exitConfirmOpen: boolean;
  setExitConfirmOpen: (open: boolean) => void;
  /** "Give up" while playing: bumped by the exit modal, GameScreen ends the
   *  game and saves the score as it is; not persisted */
  surrenderRequest: number;
  requestSurrender: () => void;
  setNameModalOpen: (open: boolean) => void;
  /** Which part of the access modal opens first (the home's welcome picks
   *  it); not persisted */
  accessView: "guest" | "create" | "signin";
  /** Home: "Mi usuario" shown (the header button or its tile); not
   *  persisted */
  userOpen: boolean;
  setUserOpen: (open: boolean) => void;
  openAccess: (view: "guest" | "create" | "signin") => void;
  /** Creating a room: the host also plays (no main/shared screen) */
  hostPlays: boolean;
  setHostPlays: (hostPlays: boolean) => void;
  /** Room without main screen: the group's name (global ranking), apart
   *  from the host's own player name. Remembered. */
  groupName: string;
  setGroupName: (name: string) => void;
  /** Account: solo games played as one of its clans (a group on one
   *  screen); "" = as the player. Remembered. */
  soloClan: string;
  setSoloClan: (name: string) => void;
  setVolume: (volume: number) => void;
  currentChallengeNumber: number | null;
  setCurrentChallengeNumber: (num: number | null) => void;
  /** Daily challenge being played: its board, and what saving its score
   *  answered (null: not yet, or no connection) */
  dailyBoard: DailyBoard | null;
  setDailyBoard: (board: DailyBoard | null) => void;
  dailySaved: DailySaved | null;
  setDailySaved: (saved: DailySaved | null) => void;
  /** Seconds until its last word found (the end screen) */
  dailySeconds: number;
}

const VALID_DIFFICULTIES: Difficulty[] = ["kids", "easy", "medium", "hard"];
// Modes that can be chosen and remembered (kept in step with src/modes)
const VALID_GAME_MODES: GameModeId[] = [
  "infinite",
  "arcade",
  "daily",
  "babel",
  "fiesta",
  "sprint",
];

const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      mode: "start",
      setMode: (mode) => set({ mode }),
      playerName: "",
      setPlayerName: (name) => set({ playerName: name }),
      playerId: null,
      setPlayerId: (id) => set({ playerId: id }),
      roundId: null,
      setRoundId: (id) => set({ roundId: id }),
      players: "single",
      setPlayers: (players) => set({ players }),
      roomCode: "",
      setRoomCode: (code) => set({ roomCode: code }),
      roomId: null,
      setRoomId: (id) => set({ roomId: id }),
      role: null,
      setRole: (role) => set({ role }),
      randomWord: "",
      setRandomWord: (word) => set({ randomWord: word }),
      possibleWords: [],
      setPossibleWords: (words) => set({ possibleWords: words }),
      gameTime: START_TIME,
      setGameTime: (time) =>
        set((state) => ({
          gameTime: typeof time === "function" ? time(state.gameTime) : time,
        })),
      lastRoundPoints: 0,
      setLastRoundPoints: (points) => set({ lastRoundPoints: points }),
      totalPoints: 0,
      setTotalPoints: (points) =>
        set((state) => ({
          totalPoints:
            typeof points === "function" ? points(state.totalPoints) : points,
        })),
      level: 1,
      setLevel: (level) =>
        set((state) => ({
          level: typeof level === "function" ? level(state.level) : level,
        })),
      levelsToAdvance: 0,
      setLevelsToAdvance: (levels) => set({ levelsToAdvance: levels }),
      highestScore: { name: "", score: 0 },
      setHighestScore: (score) => set({ highestScore: score }),
      hiddenLetterIndex: 0,
      setHiddenLetterIndex: (letter) => set({ hiddenLetterIndex: letter }),
      lastLevelWords: [],
      setLastLevelWords: (words) => set({ lastLevelWords: words }),
      gameMechanics: {
        dark: false,
        fake: false,
        hidden: false,
        first: false,
        still: false,
        mirrored: false,
      },
      setGameMechanics: (difficulty) => set({ gameMechanics: difficulty }),
      gameDifficulty: "medium",
      setGameDifficulty: (difficulty) => set({ gameDifficulty: difficulty }),
      gameMode: "infinite",
      setGameMode: (gameMode) => set({ gameMode }),
      numberOfRounds: 0,
      setNumberOfRounds: (rounds) =>
        set((state) => ({
          numberOfRounds:
            typeof rounds === "function"
              ? rounds(state.numberOfRounds)
              : rounds,
        })),
      numberOfPerfectRounds: 0,
      setNumberOfPerfectRounds: (rounds) =>
        set((state) => ({
          numberOfPerfectRounds:
            typeof rounds === "function"
              ? rounds(state.numberOfPerfectRounds)
              : rounds,
        })),
      // Phones start muted (sound is opt-in there); desktop on low
      volume: isMobileUserAgent() ? 0 : VOLUME_LOW,
      setVolume: (volume) => set({ volume }),
      exitConfirmOpen: false,
      setExitConfirmOpen: (exitConfirmOpen) => set({ exitConfirmOpen }),
      surrenderRequest: 0,
      requestSurrender: () =>
        set((state) => ({ surrenderRequest: state.surrenderRequest + 1 })),
      nameModalOpen: false,
      setNameModalOpen: (nameModalOpen) =>
        set(nameModalOpen ? { nameModalOpen } : { nameModalOpen, accessView: "guest" }),
      accessView: "guest",
      userOpen: false,
      setUserOpen: (userOpen) => set({ userOpen }),
      openAccess: (accessView) => set({ accessView, nameModalOpen: true }),
      hostPlays: false,
      setHostPlays: (hostPlays) => set({ hostPlays }),
      groupName: "",
      setGroupName: (groupName) => set({ groupName }),
      soloClan: "",
      setSoloClan: (soloClan) => set({ soloClan }),
      previousRoundsWords: [],
      setPreviousRoundsWords: (words) =>
        set((state) => ({
          previousRoundsWords:
            typeof words === "function"
              ? words(state.previousRoundsWords)
              : words,
        })),
      currentChallengeNumber: null,
      setCurrentChallengeNumber: (num) => set({ currentChallengeNumber: num }),
      dailyBoard: null,
      setDailyBoard: (board) => set({ dailyBoard: board }),
      dailySaved: null,
      setDailySaved: (saved) => set({ dailySaved: saved }),
      dailySeconds: 0,
    }),
    {
      name: "woses-game-storage",
      storage: createJSONStorage(() => localStorage),
      // v1: phones that already played get the sound off once (it used to
      // be on, with no way to turn it off on a phone)
      // v2: game modes (everyone who played before was in infinite)
      // v3: the daily challenge is a mode, not the difficulty "daily"
      // v4: desktop's low and high are much quieter (the same level is kept)
      version: 4,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<GameState>;
        if (version < 1 && isMobileUserAgent()) state.volume = 0;
        if (version < 2) state.gameMode = "infinite";
        if (version < 3 && (state.gameDifficulty as string) === "daily") {
          state.gameMode = "daily";
          state.gameDifficulty = "medium";
        }
        if (version < 4 && !isMobileUserAgent() && typeof state.volume === "number") {
          state.volume = fromOldVolume(state.volume);
        }
        return state as GameState;
      },
      // Saved state from older versions may hold a difficulty that no longer
      // exists: keep the default instead of breaking the game
      merge: (persisted, current) => {
        const state = { ...(persisted as Partial<GameState>) };
        if (!VALID_DIFFICULTIES.includes(state.gameDifficulty as Difficulty)) {
          delete state.gameDifficulty;
        }
        if (!VALID_GAME_MODES.includes(state.gameMode as GameModeId)) {
          delete state.gameMode;
        }
        return { ...current, ...state };
      },
      partialize: (state) => ({
        playerName: state.playerName,
        volume: state.volume,
        gameDifficulty: state.gameDifficulty,
        gameMode: state.gameMode,
        // Remembered choice; also survives a reload of the host mid-game
        hostPlays: state.hostPlays,
        groupName: state.groupName,
        soloClan: state.soloClan,
      }),
    },
  ),
);

export default useGameStore;
