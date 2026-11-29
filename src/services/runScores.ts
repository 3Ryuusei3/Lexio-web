/**
 * Scores of the run modes (BABEL, RELÁMPAGO…), kept in their own table
 * `run_scores` so the infinite rankings (table `rooms`) never mix them in.
 * Needs the 20261130120000_game_modes migration.
 */
import { supabase } from "../lib/supabase";
import type { GameModeId } from "../modes/types";

export interface RunScoreRow {
  id: number;
  mode: GameModeId;
  difficulty: string;
  language: string;
  name: string;
  score: number;
  /** Floor / round reached */
  level: number;
  won: boolean;
  duration_ms: number | null;
  details: Record<string, unknown> | null;
  players: "single" | "multi";
  created_at: string;
}

export interface NewRunScore {
  mode: GameModeId;
  difficulty: string;
  language: string;
  name: string;
  score: number;
  level: number;
  won: boolean;
  durationMs?: number;
  details?: Record<string, unknown>;
  players?: "single" | "multi";
}

export async function insertRunScore(s: NewRunScore) {
  return supabase.rpc("insert_run_score", {
    p_mode: s.mode,
    p_difficulty: s.difficulty,
    p_language: s.language,
    p_name: s.name,
    p_score: s.score,
    p_level: s.level,
    p_won: s.won,
    p_duration_ms: s.durationMs ?? null,
    p_details: s.details ?? null,
    p_players: s.players ?? "single",
  });
}

/** Top of a mode: by floor reached, then points. With from/to, that week. */
export async function getRunTopScores(
  mode: GameModeId,
  difficulty: string,
  language: string,
  from?: string,
  to?: string,
  limit = 10,
) {
  const { data, error } = await supabase.rpc("get_run_top_scores", {
    p_mode: mode,
    p_difficulty: difficulty,
    p_language: language,
    p_from: from ?? null,
    p_to: to ?? null,
    p_limit: limit,
  });
  return { data: (data ?? []) as RunScoreRow[], error };
}
