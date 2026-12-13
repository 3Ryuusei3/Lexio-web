import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { getPlayLanguage } from "../i18n/playLanguage";

export type DbResponse<T> = {
  data: T | null;
  error: PostgrestError | null;
};

/**
 * One row of `requests`. In English it says so (`language`, migration
 * 20261222120000_english); a database without that column yet (PGRST204)
 * gets the row without it. Spanish rows are sent exactly as before.
 */
async function insertRequest(row: Record<string, unknown>) {
  if (getPlayLanguage() === "en") {
    const res = await supabase
      .from("requests")
      .insert([{ ...row, language: "en" }]);
    if (res.error?.code !== "PGRST204") return res;
  }
  return supabase.from("requests").insert([row]);
}

interface WordRequestParams {
  word: string;
  difficulty: string;
  originalWord: string;
  action: "add" | "remove";
  roomName?: string;
}

export async function submitWordRequest(
  params: WordRequestParams,
): Promise<DbResponse<null>> {
  const { data, error } = await insertRequest({
    word: params.word,
    difficulty: params.difficulty,
    original_word: params.originalWord,
    action: params.action,
    state: "to_do",
    room_name: params.roomName || null,
  });

  return { data, error };
}

interface FeedbackParams {
  message: string;
  difficulty?: string;
  roomName?: string;
}

/**
 * General platform feedback (ideas, bugs…). Same `requests` table with
 * type = 'feedback' and the text in `message` (see migration
 * 20261124120000_requests_feedback.sql, which must be applied first).
 */
export async function submitFeedback(
  params: FeedbackParams,
): Promise<DbResponse<null>> {
  const { data, error } = await insertRequest({
    type: "feedback",
    message: params.message,
    difficulty: params.difficulty || null,
    state: "to_do",
    room_name: params.roomName || null,
  });

  return { data, error };
}
