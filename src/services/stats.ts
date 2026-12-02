/**
 * Player and clan stats (migration 20261207120000_player_stats): worked out
 * on the server from the saved games. null: no account / not a member, or
 * the server doesn't have them yet.
 */
import { supabase } from "../lib/supabase";

export interface Stats {
  games: number;
  wins: number;
  /** Best place in an all-time ranking (and which one) */
  best_rank: { rank: number; mode: string; difficulty: string } | null;
  /** Infinite: highest level */
  best_level: number | null;
  /** BABEL: highest floor (10 = conquered) */
  best_floor: number | null;
}

export async function getMyStats(): Promise<Stats | null> {
  const { data, error } = await supabase.rpc("get_my_stats");
  if (error) return null;
  return (data as Stats | null) ?? null;
}

export async function getClanStats(clanId: string): Promise<Stats | null> {
  const { data, error } = await supabase.rpc("get_clan_stats", { p_clan: clanId });
  if (error) return null;
  return (data as Stats | null) ?? null;
}
