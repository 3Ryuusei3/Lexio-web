import { create } from "zustand";

import type { PlayState } from "../modes/fiesta/games";
import { GAME_INFO } from "../modes/fiesta/catalog";
import { FIESTA_CHOOSES, FIESTA_COUNTS, MIN_CUSTOM_GAMES } from "../modes/fiesta/types";
import type {
  FiestaChoose,
  FiestaCount,
  FiestaGameId,
  FiestaList,
  FiestaMod,
  FiestaPhase,
  FiestaReaction,
  FiestaPlayer,
  FiestaTeam,
  GameResult,
  PlayedGame,
} from "../modes/fiesta/types";
import type { FiestaTrack } from "../modes/fiesta/record";

/** The game being played, as it goes (becomes a history entry) */
export interface FiestaTally {
  roundsOk: number;
  points: Record<number, number>;
  hits: Record<number, number>;
  misses: Record<number, number>;
  /** Quickest right answer of each one */
  fastMs: Record<number, number>;
  /** Everyone's base and speed points added up (the group's breakdown) */
  base: number;
  speed: number;
}

export interface FiestaStats {
  right: number;
  answered: number;
  /** Fastest right answer (ms) */
  fastMs: number | null;
  /** Most right answers in a row */
  bestStreak?: number;
  /** Longest right word they wrote */
  longest?: string | null;
}

export interface FiestaRoulette {
  options: FiestaGameId[];
  pick: FiestaGameId;
  /** Who stops it (null: it stops by itself) */
  picker: number | null;
  stopped: boolean;
  /** Remontada: the picker, last in points, picks one of these two games */
  choices?: FiestaGameId[];
  /** By hand: no reel, a grid with every game; `choices` are the ones that
   *  can be picked, `stopped` says one is marked (another can still be,
   *  until the party goes on) */
  hand?: boolean;
}

/**
 * A FIESTA party. Only lives in memory. The host's store is the real one;
 * it is sent to everyone (see modes/fiesta/room) and the phones keep a copy.
 */
export interface FiestaRunState {
  phase: FiestaPhase;
  list: FiestaList;
  /** custom list: the games the host picked (at least MIN_CUSTOM_GAMES) */
  picked: FiestaGameId[];
  /** How each game is chosen */
  choose: FiestaChoose;
  /** Games in the party, as picked (ALL_GAMES: the whole list; how many
   *  there are is the plan's length) */
  count: FiestaCount;
  /** Most players the party takes (later ones only watch) */
  maxPlayers: number;
  plan: FiestaGameId[];
  /** Game of the plan being played */
  index: number;
  game: FiestaGameId | null;
  team: FiestaTeam;
  speed: number;
  /** The game's round (each game's own shape, see modes/fiesta/games) */
  round: unknown;
  roundNo: number;
  rounds: number;
  play: PlayState;
  result: GameResult | null;
  /** Who plays (the host is the main screen) */
  players: FiestaPlayer[];
  /** Lost the connection and the party goes on without them: nobody waits for
   *  them, their points stay, and they play again when they're back */
  bench: FiestaPlayer[];
  /** Everyone who has played, in the order they came (each one's colour) */
  seats: number[];
  /** Ended from the options before its last game: kept in the history or not */
  ended: "saved" | "unsaved" | null;
  scores: Record<number, number>;
  /** Games already explained */
  seen: FiestaGameId[];
  /** Games turned down from their rules (they don't come out again) */
  skipped: FiestaGameId[];
  /** Explanation: players that pressed «¡ENTENDIDO!» */
  ready: number[];
  roulette: FiestaRoulette | null;
  /** The player with the remote (the first one in): moves the party on from
   *  their phone, so the main screen needs no keyboard or mouse */
  captain: number | null;
  /** Chosen in the room (by the main screen) before the party: who gets the
   *  remote at the start (null, or gone: the first one in) */
  captainPick: number | null;
  /** Without a main screen: the host plays too, on its phone */
  phones: boolean;
  /** The next command says «¡MÁS RÁPIDO!» */
  faster: boolean;
  stats: Record<number, FiestaStats>;
  gamesPlayed: number;
  /** Right answers in a row, per player (the streak multiplier) */
  streaks: Record<number, number>;
  /** Games played, for the summary at the end */
  history: PlayedGame[];
  /** The main screen: how long each game takes (modes/fiesta/record) */
  track: FiestaTrack | null;
  tally: FiestaTally;
  /** This game's twist (see FiestaMod), if it got one */
  mod: FiestaMod | null;
  /** Last reactions sent from the phones (the TV floats the new ones) */
  reactions: FiestaReaction[];
  /** When each player last reacted (a little wait between two) */
  reactAt: Record<number, number>;
  /** Waiting for the main screen's «continue» (no clock) */
  hold: boolean;
  /** A trial party: always the same few games and boards, to learn */
  trial: boolean;
  /** A practice round is on (from the rules, scores nothing; then back to
   *  the rules) */
  practice: boolean;
  /** When the current phase ends (local clock) */
  deadline: number;
  /** How long the current phase lasts (bars and countdowns) */
  phaseMs: number;
}

export const INITIAL_FIESTA: FiestaRunState = {
  phase: "idle",
  list: "mezcla",
  picked: [],
  choose: "reel",
  count: 10,
  maxPlayers: 8,
  plan: [],
  index: 0,
  game: null,
  team: "todos",
  speed: 1,
  round: null,
  roundNo: 0,
  rounds: 1,
  play: { answers: {} },
  result: null,
  players: [],
  bench: [],
  seats: [],
  ended: null,
  scores: {},
  seen: [],
  skipped: [],
  ready: [],
  roulette: null,
  captain: null,
  captainPick: null,
  phones: false,
  faster: false,
  stats: {},
  gamesPlayed: 0,
  streaks: {},
  history: [],
  track: null,
  tally: { roundsOk: 0, points: {}, hits: {}, misses: {}, fastMs: {}, base: 0, speed: 0 },
  mod: null,
  reactions: [],
  reactAt: {},
  hold: false,
  trial: false,
  practice: false,
  deadline: 0,
  phaseMs: 0,
};

interface FiestaStore extends FiestaRunState {
  patch: (p: Partial<FiestaRunState>) => void;
  /** Back to the start, keeping the options picked in the room */
  reset: () => void;
}

/** The options picked on the mode screen, remembered on this device */
const OPTIONS_KEY = "lexio-fiesta-options";

export const FIESTA_MAX_PLAYERS = [4, 6, 8, 12];

type FiestaOptions = Pick<FiestaRunState, "list" | "picked" | "choose" | "count" | "maxPlayers">;

function savedOptions(): FiestaOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? "{}") as Partial<FiestaRunState>;
    const picked = Array.isArray(raw.picked) ? raw.picked.filter((id) => id in GAME_INFO && !GAME_INFO[id].retired) : [];
    const list =
      raw.list === "juntos" || raw.list === "todos" || raw.list === "mezcla" ? raw.list
      : raw.list === "custom" && picked.length >= MIN_CUSTOM_GAMES ? "custom"
      : INITIAL_FIESTA.list;
    const count = FIESTA_COUNTS.includes(raw.count as FiestaCount) ? (raw.count as FiestaCount) : INITIAL_FIESTA.count;
    const choose = FIESTA_CHOOSES.includes(raw.choose as FiestaChoose) ? (raw.choose as FiestaChoose) : INITIAL_FIESTA.choose;
    const maxPlayers = FIESTA_MAX_PLAYERS.includes(raw.maxPlayers as number) ? (raw.maxPlayers as number) : INITIAL_FIESTA.maxPlayers;
    return { list, picked, choose, count, maxPlayers };
  } catch {
    return { list: INITIAL_FIESTA.list, picked: [], choose: INITIAL_FIESTA.choose, count: INITIAL_FIESTA.count, maxPlayers: INITIAL_FIESTA.maxPlayers };
  }
}

interface FiestaStoreWithOptions extends FiestaStore {
  /** Mode screen / room settings: which games and how many */
  setOptions: (p: Partial<FiestaOptions>) => void;
}

const useFiestaStore = create<FiestaStoreWithOptions>((set, get) => ({
  ...INITIAL_FIESTA,
  ...savedOptions(),
  patch: (p) => set(p),
  reset: () =>
    set((s) => ({ ...INITIAL_FIESTA, list: s.list, picked: s.picked, choose: s.choose, count: s.count, maxPlayers: s.maxPlayers, captainPick: s.captainPick })),
  setOptions: (p) => {
    set(p);
    try {
      const { list, picked, choose, count, maxPlayers } = get();
      localStorage.setItem(OPTIONS_KEY, JSON.stringify({ list, picked, choose, count, maxPlayers }));
    } catch {
      /* private mode */
    }
  },
}));

export default useFiestaStore;
