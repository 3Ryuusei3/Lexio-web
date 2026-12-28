import { create } from "zustand";

import type { Lane, SprintBoard } from "../modes/sprint/engine";
import type { LevelLog } from "../modes/sprint/history";

/** How a room plays it */
export type SprintRoomKind = "coop" | "versus";
export type SprintKind = "solo" | SprintRoomKind;

export interface SprintPlayer {
  id: number;
  name: string;
  userId?: string | null;
}

/** VERSUS: how a player is doing (each device tells the host its own) */
export interface Standing {
  id: number;
  score: number;
  level: number;
  words: number;
  over: boolean;
}

export interface SprintRunState {
  kind: SprintKind;
  /** ready: its boards are being picked; playing; done: the end screen */
  status: "idle" | "playing" | "done";
  /** This game (a phone knows by it whether it has already started it) */
  runId: string;
  /** The levels' boards, in order (VERSUS: the same for everyone) */
  boards: SprintBoard[];
  players: SprintPlayer[];
  /** Mine; COOPERATIVO: the room's */
  lane: Lane | null;
  standings: Record<number, Standing>;
  /** The best game before this one: alone, theirs (known as it ends);
   *  COOPERATIVO, the group's (from the ranking, as it's prepared) */
  bestBefore: SprintBest | null;
}

export const INITIAL_SPRINT: SprintRunState = {
  kind: "solo",
  status: "idle",
  runId: "",
  boards: [],
  players: [],
  lane: null,
  standings: {},
  bestBefore: null,
};

/** Also this game's, but not sent with it while it's played */
export interface SprintKept {
  /** When it started here (local ms) */
  startedAt: number;
  /** The levels played, for the end screen and the rooms' history, by
   *  player (alone and COOPERATIVO: all under 0) */
  logs: Record<number, LevelLog[]>;
}

interface SprintStore extends SprintRunState, SprintKept {
  /** When each board got here (local ms) */
  readyAt: number[];
  /** Rooms: how the next one is played, remembered on this device */
  roomKind: SprintRoomKind;
  setRoomKind: (kind: SprintRoomKind) => void;
  patch: (p: Partial<SprintRunState & SprintKept>) => void;
  reset: () => void;
}

const KIND_KEY = "lexio-sprint-room";
const savedKind = (): SprintRoomKind => {
  try {
    return localStorage.getItem(KIND_KEY) === "coop" ? "coop" : "versus";
  } catch {
    return "versus";
  }
};

const useSprintStore = create<SprintStore>((set) => ({
  ...INITIAL_SPRINT,
  startedAt: 0,
  logs: {},
  readyAt: [],
  roomKind: savedKind(),
  setRoomKind: (roomKind) => {
    set({ roomKind });
    try {
      localStorage.setItem(KIND_KEY, roomKind);
    } catch {
      /* private mode */
    }
  },
  patch: (p) =>
    set((s) => ({
      ...p,
      ...(p.boards
        ? { readyAt: p.boards.map((b, i) => (s.boards[i]?.word === b.word ? s.readyAt[i] : undefined) ?? Date.now()) }
        : {}),
    })),
  reset: () => set({ ...INITIAL_SPRINT, startedAt: 0, logs: {}, readyAt: [] }),
}));

// ── The player's own record (by language and difficulty) ──
// Kept on this device; their games on the others come from the ranking as a
// game starts (controller, learnRecord)
export interface SprintBest {
  score: number;
  level: number;
}
const BEST_KEY = "lexio-sprint-best";
type Bests = Record<string, SprintBest>;

function readBests(): Bests {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Bests) : {};
  } catch {
    return {};
  }
}

export const sprintBest = (language: string, difficulty: string): SprintBest | null =>
  readBests()[`${language}-${difficulty}`] ?? null;

/** Keeps it if it's the best one; says which it was before */
export function noteSprintScore(language: string, difficulty: string, got: SprintBest): SprintBest | null {
  const bests = readBests();
  const key = `${language}-${difficulty}`;
  const before = bests[key] ?? null;
  if (got.score > (before?.score ?? 0)) {
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify({ ...bests, [key]: got }));
    } catch {
      /* storage full or blocked */
    }
  }
  return before;
}

/** A new record: only over one that is known (a first game isn't one, nor
 *  one that can't be compared) */
export const isSprintRecord = (score: number, before: SprintBest | null) => !!before && score > before.score;

export default useSprintStore;
