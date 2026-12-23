import type { DailyBoard, DailyDifficulty } from "../modes/daily/board";

/** Today's challenge (RPC get_daily_board), one per language */
export interface DailyChallenge {
  challenge_number: number;
  language: string;
  difficulty: DailyDifficulty;
  time_seconds: number;
  /** The whole board: the same for everyone (modes/daily/board) */
  board: DailyBoard;
}

/** The player's game that counts for the ranking */
export interface DailyResult {
  score: number;
  place: number;
  players: number;
}

/** What saving a game answers: only a player's first one gets a place */
export interface DailySaved {
  first: boolean;
  place: number | null;
  players: number;
}

export interface DailyChallengeRankingEntry {
  name: string;
  score: number;
  /** Seconds until the last word found (it breaks the ties) */
  time_elapsed: number;
  created_at: string;
  /** Played with an account (check mark) */
  user_id?: string | null;
  /** Played as a clan (one screen): its emblem */
  clan_id?: string | null;
  clan?: { emblem: string; color: string; ink?: string };
}

export default DailyChallenge;
