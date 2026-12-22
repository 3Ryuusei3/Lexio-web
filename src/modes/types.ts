/**
 * A game mode is the set of rules of a game: time, goal, challenges, how
 * boards are built, what happens after each round and where its scores go.
 * The screens read the rules from the active mode instead of constants.
 */
import Difficulty from "../types/Difficulty";
import Mechanics from "../types/Mechanics";
import type { BabelEffects } from "./babel/cards";

export type GameModeId =
  | "infinite"
  | "arcade"
  | "daily"
  | "babel"
  | "relampago"
  | "fiesta"
  | "sprint";

export type MechanicKey = keyof Mechanics;

/** Which board words (and words to find) a level allows */
export interface BoardSpec {
  /** Length of the board word and of the words to find */
  wordLength: [number, number];
  /** How many words to find a good board has */
  wordCount: [number, number];
  /** The board word must hold one of these combos / letters (upper case) */
  letterRule: { combos?: string[]; anyOf?: string[] } | null;
  /** Tried first; relaxed when no board fits */
  strict: {
    minLen?: number;
    maxLen?: number;
    maxRare?: number;
    /** The board word itself from the Estándar list */
    baseMustBeEasy?: boolean;
    /** At least `min` of the board word's letters are these (lower case,
     *  repeats count): an easy board, full of A, S, E (BABEL, floor 2) */
    easyLetters?: { letters: string; min: number };
  };
  /** Share of the words to find from the Estándar list (null: any) */
  minEasyShare: number | null;
  /** The board word has this letter (lower case) twice or more, when one
   *  fits (BABEL, Forjador de palabras) */
  repeatLetter?: string;
  /** This board word, as it is (BABEL, Cartógrafo) */
  forcedWord?: string;
}

export interface LevelConfig {
  /** % of the level points needed to pass */
  objectivePct: number;
  /** % of time left when the challenge letters show as they are */
  showLettersPct: number;
  /** Chance (0–100) of each challenge in this level (missing: never) */
  mechanicChances: Partial<Record<MechanicKey, number>>;
  board: BoardSpec;
  shuffleIntervalMs: number;
}

export interface LevelContext {
  language: string;
  difficulty: Difficulty;
  /** BABEL: the cards' effects */
  effects?: BabelEffects;
}

export interface RoundTimeInput {
  levelsToAdvance: number;
  isPerfect: boolean;
  gameTime: number;
}

/** Rule changes from cards, pacts, bosses… (filled in by BABEL) */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Modifier {}

export interface GameModeDefinition {
  id: GameModeId;
  difficulties: Difficulty[];
  multiplayer: boolean;
  startTime: number;
  levelConfig(level: number, ctx: LevelContext): LevelConfig;
  /** Levels to go up after a passed round (0: not passed) */
  levelsToAdvance(completionPct: number): number;
  /** Seconds added (+) or taken (−) for the next round; absent: the time
   *  is not touched and perfect rounds aren't counted */
  secondsAfterRound?(input: RoundTimeInput, rand?: number): number;
  /** Challenges are drawn by level (the daily challenge brings its own) */
  generatesMechanics: boolean;
  /** Draws the level's challenges itself (exact counts) instead of using
   *  the chances; gets the previous level's */
  drawMechanics?(level: number, previous: Mechanics, rand?: () => number): Mechanics;
  /** The game is one round only */
  singleRound: boolean;
  /** A round ends as soon as the goal is reached */
  endsOnGoal: boolean;
  /** Where its scores are saved and read */
  ranking: "rooms" | "daily" | "run_scores";
  modifiers?: Modifier[];
}
