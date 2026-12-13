import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { markScoreSaved } from "../realtime/scoresRealtime";
import { getDeviceId } from "../utils/deviceId";
import {
  DailyChallenge,
  DailyChallengeRankingEntry,
} from "../types/DailyChallenge";

export const getDailyChallenge = async (): Promise<{
  data: DailyChallenge | null;
  error: PostgrestError | string | null;
}> => {
  const { data, error } = await supabase.rpc("get_daily_challenge");

  if (error) return { data: null, error };
  if (!data || data.length === 0)
    return { data: null, error: "No challenge found" };

  return { data: data[0], error: null };
};

export const saveDailyChallengeScore = async (params: {
  name: string;
  score: number;
  challenge_number: number;
  time_elapsed: number;
  language: string;
  perfects: number;
}) => {
  const base = {
    p_name: params.name,
    p_score: params.score,
    p_challenge_number: params.challenge_number,
    p_time_elapsed: params.time_elapsed,
    p_language: params.language,
    p_created_at: new Date().toISOString(),
    p_perfects: params.perfects,
  };
  let { data, error } = await supabase.rpc("insert_daily_challenge_score", {
    ...base,
    p_device_id: getDeviceId(),
  });
  // Database without the accounts migration yet
  if (error?.code === "PGRST202") {
    ({ data, error } = await supabase.rpc("insert_daily_challenge_score", base));
  }
  markScoreSaved();

  return { data, error };
};

export const getDailyChallengeRanking = async (
  challengeNumber: number
): Promise<{ data: DailyChallengeRankingEntry[] | null; error: PostgrestError | null }> => {
  const args = { p_challenge_number: challengeNumber };
  // v2 also returns user_id (the check mark); older database: the old one
  let { data, error } = await supabase.rpc(
    "get_daily_challenge_ranking_v2",
    args,
  );
  if (error?.code === "PGRST202") {
    ({ data, error } = await supabase.rpc("get_daily_challenge_ranking", args));
  }

  return { data, error };
};

export const checkIfAlreadyPlayed = async (
  playerName: string,
  challengeNumber: number
): Promise<boolean> => {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("rooms")
    .select("id")
    .eq("name", playerName)
    .eq("difficulty", "daily")
    .eq("challenge_number", challengeNumber)
    .gte("created_at", `${today}T00:00:00`)
    .lte("created_at", `${today}T23:59:59`)
    .limit(1);

  return !error && data && data.length > 0;
};
