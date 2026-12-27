import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { isDailyBoard } from "../modes/daily/board";
import { notifyOwnScore } from "../realtime/scoresRealtime";
import { getDeviceId } from "../utils/deviceId";
import { LOCAL_APP, notSentHere } from "../utils/localApp";
import { isNetworkError } from "../utils/online";
import { queuePendingScore } from "./pendingScores";
import type {
  DailyChallenge,
  DailyChallengeRankingEntry,
  DailyResult,
  DailySaved,
} from "../types/DailyChallenge";

export const getDailyChallenge = async (
  language: string,
): Promise<{ data: DailyChallenge | null; error: PostgrestError | string | null }> => {
  const { data, error } = await supabase.rpc("get_daily_board", { p_language: language });
  if (error) return { data: null, error };
  if (!data || !isDailyBoard(data.board)) return { data: null, error: "No challenge found" };
  return { data: data as DailyChallenge, error: null };
};

export interface DailyScoreParams {
  name: string;
  score: number;
  challenge_number: number;
  time_elapsed: number;
  language: string;
  perfects: number;
  /** When it was played (a queued score keeps its own) */
  created_at?: string;
  /** Played on a board of daily_boards. Absent: queued by an older app, a
   *  game of the old challenge (it goes where those go) */
  board?: true;
}

/** Sends a daily challenge score (also the queued ones, see scoreUpload.ts) */
export const sendDailyChallengeScore = async (
  params: DailyScoreParams,
): Promise<{ data: DailySaved | null; error: PostgrestError | null }> => {
  if (LOCAL_APP) return notSentHere("daily");
  const args = {
    p_name: params.name,
    p_score: params.score,
    p_challenge_number: params.challenge_number,
    p_time_elapsed: params.time_elapsed,
    p_language: params.language,
    p_created_at: params.created_at ?? new Date().toISOString(),
    p_perfects: params.perfects,
    p_device_id: getDeviceId(),
  };
  try {
    const { data, error } = await supabase.rpc(
      params.board ? "insert_daily_board_score" : "insert_daily_challenge_score",
      args,
    );
    if (!error) {
      notifyOwnScore({
        difficulty: "daily",
        language: params.language,
        challenge_number: params.challenge_number,
      });
    }
    return { data: params.board && !error ? (data as DailySaved) : null, error };
  } catch (error) {
    return { data: null, error: error as PostgrestError };
  }
};

/** With no connection the score is kept on the device and sent later
 *  (pendingScores.ts) */
export const saveDailyChallengeScore = async (params: DailyScoreParams) => {
  const args: DailyScoreParams = {
    ...params,
    board: true,
    created_at: params.created_at ?? new Date().toISOString(),
  };
  const done = await sendDailyChallengeScore(args);
  if (isNetworkError(done.error)) {
    queuePendingScore({ kind: "daily", args: args as unknown as Record<string, unknown> });
    return { data: null, error: null };
  }
  return done;
};

export const getDailyChallengeRanking = async (
  challengeNumber: number,
  language: string,
): Promise<{ data: DailyChallengeRankingEntry[] | null; error: PostgrestError | null }> =>
  supabase.rpc("get_daily_board_ranking", {
    p_challenge_number: challengeNumber,
    p_language: language,
  });

/** The player's ranked game of a challenge (null: not played yet) */
export const getDailyResult = async (
  name: string,
  challengeNumber: number,
  language: string,
): Promise<DailyResult | null> => {
  const { data, error } = await supabase.rpc("get_daily_result", {
    p_name: name,
    p_challenge_number: challengeNumber,
    p_language: language,
    p_device_id: getDeviceId(),
  });
  return error ? null : (data as DailyResult | null);
};
