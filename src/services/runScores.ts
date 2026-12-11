import { notifyOwnScore } from "../realtime/scoresRealtime";
/**
 * Scores of the run modes (BABEL, RELÁMPAGO…), kept in their own table
 * `run_scores` so the infinite rankings (table `rooms`) never mix them in.
 * Needs the 20261130120000_game_modes migration.
 */
import { supabase } from "../lib/supabase";
import { getDeviceId } from "../utils/deviceId";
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
  /** Set when the game belongs to an account */
  user_id?: string | null;
  /** Group game of a clan */
  clan_id?: string | null;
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
  const base = {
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
  };
  const res = await supabase.rpc("insert_run_score", {
    ...base,
    p_device_id: getDeviceId(),
  });
  // Database without the accounts migration yet
  const done = res.error?.code === "PGRST202" ? await supabase.rpc("insert_run_score", base) : res;
  if (!done.error)
    notifyOwnScore({ mode: s.mode, difficulty: s.difficulty, language: s.language, challenge_number: null });
  return done;
}

/** Top of a mode: by floor reached, then points (arcade: by points). With
 *  from/to, that week. */
export async function getRunTopScores(
  mode: GameModeId,
  difficulty: string,
  language: string,
  from?: string,
  to?: string,
  limit = 10,
) {
  // INFINITO arcade ranks by points (its levels are close to everyone's)
  const rpc = mode === "arcade" ? "get_run_top_scores_by_score" : "get_run_top_scores";
  const { data, error } = await supabase.rpc(rpc, {
    p_mode: mode,
    p_difficulty: difficulty,
    p_language: language,
    p_from: from ?? null,
    p_to: to ?? null,
    p_limit: limit,
  });
  return { data: (data ?? []) as RunScoreRow[], error };
}
