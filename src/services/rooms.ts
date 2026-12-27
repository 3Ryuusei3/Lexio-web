import { supabase } from "../lib/supabase";
import { markScoreSaved } from "../realtime/scoresRealtime";
import { PostgrestError } from "@supabase/supabase-js";
import { getDeviceId } from "../utils/deviceId";
import { LOCAL_APP, notSentHere } from "../utils/localApp";
import { isNetworkError } from "../utils/online";
import { queuePendingScore, type RoomsScoreArgs } from "./pendingScores";

interface ScoreRecord {
  id: number;
  /** Room code: identifies a multiplayer game in the rankings */
  code?: string;
  name: string;
  score: number;
  level: number;
  difficulty: string;
  language: string;
  created_at: string;
  updated_at?: string;
  rounds?: number;
  perfects?: number;
  /** "multi": group game (room) */
  players?: string | null;
  /** How many played a group game (20261203120000_player_count) */
  player_count?: number | null;
  /** Account that played it (solo games: the ✓ in the rankings) */
  user_id?: string | null;
  /** Clan of a group game (20261202120000_clans) */
  clan_id?: string | null;
}

type DbResponse<T> = {
  data: T | null;
  error: PostgrestError | null;
};

// Only what the rankings show (smaller, faster answers than "*")
const BASE_COLUMNS =
  "id, code, name, score, level, difficulty, language, created_at, rounds, perfects, players";
// Newest first; each step back drops what a database without that
// migration doesn't have (accounts: user_id, player_count)
const RANKING_COLUMN_SETS = [
  `${BASE_COLUMNS}, user_id, player_count, clan_id`,
  `${BASE_COLUMNS}, user_id, player_count`,
  `${BASE_COLUMNS}, user_id`,
  BASE_COLUMNS,
];

/** Undefined column: database without the player_count migration yet */
const missingColumn = (error: PostgrestError | null) => error?.code === "42703";

async function withColumnFallback<T>(
  query: (columns: string) => PromiseLike<DbResponse<T>>,
): Promise<DbResponse<T>> {
  let res: DbResponse<T> = { data: null, error: null };
  for (const columns of RANKING_COLUMN_SETS) {
    res = await query(columns);
    if (!missingColumn(res.error)) return res;
  }
  return res;
}

// Get all-time top scores for a specific difficulty and language
export async function getAllTimeTopScores(
  difficulty: string,
  language: string,
  limit = 10,
): Promise<DbResponse<ScoreRecord[]>> {
  const query = (columns: string) =>
    supabase
      .from("rooms")
      .select(columns)
      .eq("difficulty", difficulty)
      .eq("language", language)
      .eq("state", "lost")
      .neq("difficulty", "daily")
      // Only the classic game (BABEL rooms have their own ranking)
      .eq("game_mode", "infinite")
      .not("level", "is", null)
      .not("score", "is", null)
      .order("level", { ascending: false })
      .order("score", { ascending: true })
      .order("rounds", { ascending: true })
      .order("perfects", { ascending: false })
      .limit(limit)
      .returns<ScoreRecord[]>();
  return withColumnFallback(query);
}

interface RoomRankRow {
  name: string;
  score: number;
  level: number;
  rounds: number | null;
  player_count?: number | null;
  clan_id?: string | null;
}

export interface RoomRank {
  /** 1-based position in the all-time ranking of its difficulty */
  rank: number;
  name: string;
  score: number;
  level: number;
  /** How many played (null: not saved) */
  players: number | null;
  /** Clan room */
  clanId?: string | null;
}

/**
 * Position of one finished game (room) in the all-time ranking, with the same
 * order as getAllTimeTopScores: level desc, then score asc, then rounds asc.
 * null while the room has no final score yet.
 */
export async function getRoomRank(
  code: string,
  difficulty: string,
  language: string,
): Promise<DbResponse<RoomRank>> {
  const roomQuery = (columns: string) =>
    supabase
      .from("rooms")
      .select(columns)
      .eq("code", code)
      .eq("state", "lost")
      .not("level", "is", null)
      .not("score", "is", null)
      .returns<RoomRankRow>()
      .maybeSingle();
  let { data: room, error } = await roomQuery(
    "name, score, level, rounds, player_count, clan_id",
  );
  if (missingColumn(error)) ({ data: room, error } = await roomQuery("name, score, level, rounds"));
  if (error || !room) return { data: null, error };

  const { level, score } = room as { level: number; score: number };
  const rounds = (room as { rounds: number | null }).rounds ?? 0;
  const { count, error: countError } = await supabase
    .from("rooms")
    .select("id", { count: "exact", head: true })
    .eq("difficulty", difficulty)
    .eq("language", language)
    .eq("state", "lost")
    .eq("game_mode", "infinite")
    .not("level", "is", null)
    .not("score", "is", null)
    .or(
      `level.gt.${level},` +
        `and(level.eq.${level},score.lt.${score}),` +
        `and(level.eq.${level},score.eq.${score},rounds.lt.${rounds})`,
    );
  if (countError) return { data: null, error: countError };

  return {
    data: {
      rank: (count ?? 0) + 1,
      name: (room as { name: string }).name,
      score,
      level,
      players: (room as { player_count?: number | null }).player_count ?? null,
      clanId: (room as { clan_id?: string | null }).clan_id ?? null,
    },
    error: null,
  };
}

// Get weekly top scores for a specific difficulty and language
export async function getWeeklyTopScores(
  difficulty: string,
  language: string,
  startDate: string,
  endDate: string,
  limit = 10,
): Promise<DbResponse<ScoreRecord[]>> {
  const query = (columns: string) =>
    supabase
      .from("rooms")
      .select(columns)
      .eq("difficulty", difficulty)
      .eq("language", language)
      .eq("state", "lost")
      .neq("difficulty", "daily")
      // Only the classic game (BABEL rooms have their own ranking)
      .eq("game_mode", "infinite")
      .gte("created_at", startDate)
      .lte("created_at", endDate)
      .not("level", "is", null)
      .not("score", "is", null)
      .order("level", { ascending: false })
      .order("score", { ascending: true })
      .order("rounds", { ascending: true })
      .order("perfects", { ascending: false })
      .limit(limit)
      .returns<ScoreRecord[]>();
  return withColumnFallback(query);
}

// Insert a new score
export async function insertScore(
  name: string,
  score: number,
  level: number,
  difficulty: string,
  language: string,
  createdAt: string,
  rounds?: number,
  perfects?: number,
): Promise<DbResponse<ScoreRecord[]>> {
  try {
    return await supabase
      .from("rooms")
      .insert([
        {
          name,
          score,
          level,
          difficulty,
          language,
          created_at: createdAt,
          ...(rounds !== undefined && { rounds }),
          ...(perfects !== undefined && { perfects }),
        },
      ])
      .select();
  } catch (error) {
    console.error("Error in insertScore:", error);
    return { data: null, error: error as PostgrestError };
  }
}

/** Sends a CLÁSICO score (also the queued ones, see scoreUpload.ts) */
export async function sendScoreWithNextId(
  a: RoomsScoreArgs,
): Promise<DbResponse<ScoreRecord[]>> {
  if (LOCAL_APP) return notSentHere("infinite");
  try {
    const base = {
      p_name: a.name,
      p_score: a.score,
      p_level: a.level,
      p_difficulty: a.difficulty,
      p_language: a.language,
      p_created_at: a.createdAt,
      p_rounds: a.rounds,
      p_perfects: a.perfects,
    };
    // With the device id (guest games join the account created here later)
    const res = await supabase.rpc("insert_score_with_next_id", {
      ...base,
      p_device_id: getDeviceId(),
    });
    // Database without the accounts migration yet
    const done =
      res.error?.code === "PGRST202"
        ? await supabase.rpc("insert_score_with_next_id", base)
        : res;
    if (!done.error) markScoreSaved();
    return done;
  } catch (error) {
    return { data: null, error: error as PostgrestError };
  }
}

// Function to insert a score with the next sequential ID. With no
// connection it's kept on the device and sent later (pendingScores.ts).
export async function insertScoreWithNextId(
  name: string,
  score: number,
  level: number,
  difficulty: string,
  language: string,
  createdAt: string,
  rounds: number,
  perfects: number,
): Promise<DbResponse<ScoreRecord[]>> {
  const args = { name, score, level, difficulty, language, createdAt, rounds, perfects };
  const done = await sendScoreWithNextId(args);
  if (isNetworkError(done.error)) {
    queuePendingScore({ kind: "rooms", args });
    return { data: null, error: null };
  }
  if (done.error) console.error("Error in insertScoreWithNextId:", done.error);
  return done;
}
