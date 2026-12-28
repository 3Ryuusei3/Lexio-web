import { notifyOwnScore } from "../realtime/scoresRealtime";
/**
 * Scores of the run modes (BABEL, RELÁMPAGO…), kept in their own table
 * `run_scores` so the infinite rankings (table `rooms`) never mix them in.
 * Needs the 20261130120000_game_modes migration.
 */
import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { isNetworkError } from "../utils/online";
import { queuePendingScore } from "./pendingScores";
import { getDeviceId } from "../utils/deviceId";
import { LOCAL_APP, notSentHere } from "../utils/localApp";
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

/** A group's best game by points (null: none, or not known). By its clan if
 *  it is one: a clan's name can change */
export async function fetchGroupBest(q: {
  mode: GameModeId;
  difficulty: string;
  language: string;
  name: string;
  clanId?: string;
}): Promise<{ score: number; level: number } | null> {
  try {
    const { data } = await supabase
      .from("run_scores")
      .select("score, level")
      .eq("mode", q.mode)
      .eq("difficulty", q.difficulty)
      .eq("language", q.language)
      .eq("players", "multi")
      .eq(q.clanId ? "clan_id" : "name", q.clanId ?? q.name)
      .order("score", { ascending: false })
      .limit(1);
    const best = data?.[0];
    return best ? { score: Number(best.score), level: Number(best.level) } : null;
  } catch {
    return null;
  }
}

/** Sends a run score (also the queued ones, see scoreUpload.ts) */
export async function sendRunScore(s: NewRunScore) {
  if (LOCAL_APP && s.players !== "multi") return notSentHere(s.mode);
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
  try {
    const res = await supabase.rpc("insert_run_score", {
      ...base,
      p_device_id: getDeviceId(),
    });
    // Database without the accounts migration yet
    const done = res.error?.code === "PGRST202" ? await supabase.rpc("insert_run_score", base) : res;
    if (!done.error)
      notifyOwnScore({ mode: s.mode, difficulty: s.difficulty, language: s.language, challenge_number: null });
    return done;
  } catch (error) {
    return { data: null, error: error as PostgrestError };
  }
}

/** Saves a run's score. With no connection it's kept on the device and
 *  sent later (pendingScores.ts); the time it was played goes in its
 *  details (the table's date is the one it arrives). */
export async function insertRunScore(s: NewRunScore) {
  const done = await sendRunScore(s);
  if (isNetworkError(done.error)) {
    const playedAt = new Date().toISOString();
    queuePendingScore({
      kind: "run",
      args: { ...s, details: { ...(s.details ?? {}), playedAt } } as unknown as Record<string, unknown>,
    });
    return { data: null, error: null };
  }
  return done;
}

/** Top of a mode: by floor reached, then points (arcade, sprint: by points). With
 *  from/to, that week. */
export async function getRunTopScores(
  mode: GameModeId,
  difficulty: string,
  language: string,
  from?: string,
  to?: string,
  limit = 10,
) {
  // INFINITO arcade and SPRINT rank by points
  const rpc = mode === "arcade" || mode === "sprint" ? "get_run_top_scores_by_score" : "get_run_top_scores";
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
