/**
 * Player and clan stats (migrations 20261207120000_player_stats and
 * 20261211120000_stats_by_mode): worked out on the server from the saved
 * games. null: no account / not a member, or the server doesn't have them.
 */
import { supabase } from "../lib/supabase";

export type StatsMode = "infinite" | "babel" | "daily";

export interface ModeStats {
  /** Best place in that mode's all-time ranking (and which difficulty) */
  rank: number | null;
  difficulty?: string | null;
  /** Infinite: highest level; BABEL: highest floor (10 = conquered) */
  level?: number | null;
}

export interface Stats {
  games: number;
  /** Days with some game */
  days: number;
  modes: Partial<Record<StatsMode, ModeStats | null>>;
}

/** The server before stats_by_mode: the same, from its old keys */
interface OldStats {
  games: number;
  best_rank: { rank: number; mode: string; difficulty: string } | null;
  best_level: number | null;
  best_floor: number | null;
}

function normalize(data: unknown): Stats | null {
  if (!data) return null;
  const s = data as Partial<Stats> & OldStats;
  if (s.modes) return { games: s.games, days: s.days ?? 0, modes: s.modes };
  const modes: Stats["modes"] = {};
  if (s.best_level != null) modes.infinite = { rank: null, level: s.best_level };
  if (s.best_floor != null) modes.babel = { rank: null, level: s.best_floor };
  const br = s.best_rank;
  if (br && (br.mode === "infinite" || br.mode === "babel" || br.mode === "daily"))
    modes[br.mode] = { ...modes[br.mode], rank: br.rank, difficulty: br.difficulty };
  return { games: s.games, days: 0, modes };
}

export async function getMyStats(): Promise<Stats | null> {
  const { data, error } = await supabase.rpc("get_my_stats");
  if (error) return null;
  return normalize(data);
}

export async function getClanStats(clanId: string): Promise<Stats | null> {
  const { data, error } = await supabase.rpc("get_clan_stats", { p_clan: clanId });
  if (error) return null;
  return normalize(data);
}
