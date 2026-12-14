/**
 * Solo games put aside (utils/savedGame), kept in the database: an
 * account's on any browser, a guest's on its device. Needs the
 * 20261231120000_saved_games migration; without it (PGRST202) the feature
 * is off (`missing`).
 */
import { supabase } from "../lib/supabase";
import { getDeviceId } from "../utils/deviceId";

export interface SavedGameRow {
  mode: string;
  data: unknown;
  saved_at: string;
}

/** The functions aren't in the database (migration not applied yet) */
export class SavedGamesMissing extends Error {}

const check = (error: { code?: string; message: string } | null) => {
  if (!error) return;
  if (error.code === "PGRST202") throw new SavedGamesMissing(error.message);
  throw new Error(error.message);
};

/** The player's saved games (signed in: this device's guest ones join the
 *  account) */
export async function listSavedGames(): Promise<SavedGameRow[]> {
  const { data, error } = await supabase.rpc("list_saved_games", {
    p_device_id: getDeviceId(),
  });
  check(error);
  return (data ?? []) as SavedGameRow[];
}

/** Saves a game; false if that mode already has one (never written over) */
export async function saveGameRow(mode: string, data: object): Promise<boolean> {
  const res = await supabase.rpc("save_game", {
    p_mode: mode,
    p_data: data,
    p_device_id: getDeviceId(),
  });
  check(res.error);
  return res.data === true;
}

/** Takes a mode's saved game off and returns it (null: no longer there,
 *  e.g. taken in another browser) */
export async function takeSavedGameRow(mode: string): Promise<unknown | null> {
  const res = await supabase.rpc("take_saved_game", {
    p_mode: mode,
    p_device_id: getDeviceId(),
  });
  check(res.error);
  return res.data ?? null;
}
