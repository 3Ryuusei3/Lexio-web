/**
 * The player's own place in a ranking when it's not among its ten: their best
 * game (the menus) or the one just played (the end screens).
 * Needs the 20270115120000_own_rank migration; without it (or with no
 * connection) it's simply not known and nothing is shown.
 */
import { supabase } from "../lib/supabase";
import { getDeviceId } from "../utils/deviceId";
import { getThisWeekDateRange } from "../utils";
import { lastScoreAddedAt } from "../realtime/scoresRealtime";
import type { GameModeId } from "../modes/types";

export interface OwnRank {
  place: number;
  name: string;
  score: number;
  level: number;
  user_id?: string | null;
  clan_id?: string | null;
  players?: string | null;
}

interface OwnRankQuery {
  mode: GameModeId;
  difficulty: string;
  language: string;
  name: string;
  /** This week's ranking only */
  weekly: boolean;
  /** Account or guest: an answer is only good for who asked */
  who: string;
  /** The game just played, instead of the best one */
  game?: { score: number; level: number };
}

const FRESH_MS = 2 * 60_000;
const known = new Map<string, { at: number; value: OwnRank | null }>();
/** The database doesn't have the function yet: not asked again */
let missing = false;

/** undefined: not known (no function, no connection); null: no game there */
export async function fetchOwnRank(q: OwnRankQuery): Promise<OwnRank | null | undefined> {
  if (missing || !q.name) return undefined;
  const key = JSON.stringify(q);
  const hit = known.get(key);
  if (hit && !q.game && hit.at > lastScoreAddedAt() && Date.now() - hit.at < FRESH_MS) {
    return hit.value;
  }
  const at = Date.now();
  const week = q.weekly ? getThisWeekDateRange() : null;
  const { data, error } = await supabase.rpc("get_own_rank", {
    p_mode: q.mode,
    p_difficulty: q.difficulty,
    p_language: q.language,
    p_name: q.name,
    p_device_id: getDeviceId(),
    p_from: week?.start ?? null,
    p_to: week?.end ?? null,
    p_score: q.game?.score ?? null,
    p_level: q.game?.level ?? null,
  });
  if (error) {
    if (error.code === "PGRST202") missing = true;
    return undefined;
  }
  const value = (data as OwnRank | null) ?? null;
  known.set(key, { at, value });
  return value;
}
