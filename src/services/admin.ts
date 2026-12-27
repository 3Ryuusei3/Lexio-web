/**
 * The admin panel ("MI USUARIO" › ADMIN, migration 20270103120000_admin).
 * Only accounts in `user_roles` as admin: every RPC checks it on the server
 * (`forbidden` otherwise); the app only uses is_admin() to show the tab.
 */
import { create } from "zustand";

import { supabase } from "../lib/supabase";
import type { HistoryGame, HistoryGameDetail } from "./gameHistory";
import type { PlayedBoard } from "../domain/wordStats";
import type { InsightRow } from "../domain/roundInsights";
import type { BabelRunRow } from "../domain/babelInsights";
import type { GameInfoRow } from "../domain/exitInsights";
import type { FiestaPartyRow } from "../domain/fiestaInsights";
import type { FiestaGameRow } from "../domain/fiestaRounds";
import type { GameDetail as FiestaGameDetail } from "../modes/fiesta/detail";
import type { RoomRows } from "../domain/roomsInsights";
import type { VisitRow } from "../domain/visitStats";

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ── Whether the account is an admin (cached per account on the device, so
//    the tab is there at once; the server decides anyway) ─────────────────
const CACHE_KEY = "lexio-admin";

const cached = (userId: string | null) => {
  try {
    return !!userId && localStorage.getItem(CACHE_KEY) === userId;
  } catch {
    return false;
  }
};

export const useAdminStore = create<{ userId: string | null; isAdmin: boolean }>()(() => ({
  userId: null,
  isAdmin: false,
}));

/** Asks the server (on each account change); false without the migration */
export async function refreshAdmin(userId: string | null) {
  useAdminStore.setState({ userId, isAdmin: cached(userId) });
  if (!userId) return;
  const { data, error } = await supabase.rpc("is_admin");
  if (useAdminStore.getState().userId !== userId) return;
  // (offline: keep what was cached)
  if (error && error.code !== "PGRST202") return;
  const isAdmin = !error && data === true;
  useAdminStore.setState({ isAdmin });
  try {
    if (isAdmin) localStorage.setItem(CACHE_KEY, userId);
    else if (localStorage.getItem(CACHE_KEY) === userId) localStorage.removeItem(CACHE_KEY);
  } catch {
    // private mode: no cache
  }
}

// ── Summary ─────────────────────────────────────────────────────────────
export interface DailyRow {
  day: string;
  mode: string;
  difficulty: string;
  language: string;
  players: string;
  started: number;
  finished: number;
  abandoned: number;
  abandoned_rounds: number;
  rounds: number;
  duration_ms: number;
  accounts: number;
  devices: number;
  new_accounts: number;
}

export interface AdminSummary {
  from: string;
  days: DailyRow[];
  totals: {
    accounts: number;
    games: number;
    devices: number;
    playing: number;
    requests: number;
    feedback: number;
    db_bytes: number;
  };
}

export const getAdminSummary = (days: number) => call<AdminSummary>("admin_summary", { p_days: days });

export interface BreakdownRow {
  dim: "platform" | "build" | "hour" | "weekday" | "language" | "kind" | "combo";
  k: string;
  games: number;
  people: number;
  finished: number;
}

export interface AdminBreakdown {
  days: number;
  games: number;
  people: number;
  rows: BreakdownRow[];
  returning: { k: string; people: number; games: number }[];
  cohorts: { week: string; accounts: number; played: number; back: number }[];
}

export const getAdminBreakdown = (days: number) => call<AdminBreakdown>("admin_breakdown", { p_days: days });

// ── Players ─────────────────────────────────────────────────────────────
export interface AdminAccount {
  id: string;
  name: string;
  created_at: string;
  icon?: string;
  icon_color?: string;
  icon_ink?: string;
  admin?: boolean;
  games: number;
  last?: string;
}

export interface AdminGuest {
  device: string;
  name: string;
  games: number;
  last: string;
}

export const getAdminPlayers = (query: string) =>
  call<{ accounts: AdminAccount[]; guests: AdminGuest[] }>("admin_players", {
    p_query: query || null,
    p_limit: 50,
  });

export interface AdminModeStats {
  mode: string;
  games: number;
  finished: number;
  best: number;
  duration_ms: number;
  last: string;
}

export interface AdminPlayer {
  id?: string;
  device?: string;
  name: string;
  names?: string[];
  created_at?: string;
  first?: string;
  name_changed_at?: string;
  icon?: string;
  icon_color?: string;
  icon_ink?: string;
  language?: string;
  word_language?: string;
  admin?: boolean;
  last_sign_in?: string;
  providers?: string[];
  clans?: string[];
  devices?: number;
  platforms?: string[];
  modes: AdminModeStats[];
}

export type PlayerRef = { user: string } | { device: string };

export const getAdminPlayer = (ref: PlayerRef) =>
  call<AdminPlayer | null>("admin_player", {
    p_user: "user" in ref ? ref.user : null,
    p_device: "device" in ref ? ref.device : null,
  });

// ── Games ───────────────────────────────────────────────────────────────
export interface AdminGame extends HistoryGame {
  user_id?: string;
  device_id?: string;
  platform?: string;
  removed?: boolean;
  /** The last time it was played (a saved game goes on for days) */
  played_at?: string;
  /** Rounds finished on each day after the first */
  days?: Record<string, number>;
  /** In play, with a saved game to go on with */
  saved?: boolean;
}

export interface AdminGameDetail extends HistoryGameDetail {
  user_id?: string;
  device_id?: string;
  build?: string;
  platform?: string;
  updated_at?: string;
  source?: string;
  removable?: boolean;
  seats?: (NonNullable<HistoryGameDetail["seats"]>[number] & { user_id?: string })[];
  data?: HistoryGameDetail["data"] & { days?: Record<string, number>; removed?: { at: string; score: number; level: number } };
}

/** The games behind a number (see admin_games in the migration
 *  20270118120000_fiesta_data_admin_filters) */
export interface GamesFilter {
  state?: string;
  difficulty?: string;
  language?: string;
  players?: string;
  /** How many played */
  seats?: string;
  who?: string;
  platform?: string;
  build?: string;
  level?: string;
  /** The last ones by the calendar / to this very hour */
  days?: string;
  last?: string;
  day?: string;
  hour?: string;
  weekday?: string;
  name?: string;
  /** What games.data contains */
  has?: Record<string, unknown>;
}

export async function getAdminGames(opts: {
  ref?: PlayerRef | null;
  mode?: string | null;
  filter?: GamesFilter;
  /** Older than this one, going by the last time played */
  before?: AdminGame | null;
  limit?: number;
}): Promise<AdminGame[]> {
  const args = {
    p_user: opts.ref && "user" in opts.ref ? opts.ref.user : null,
    p_device: opts.ref && "device" in opts.ref ? opts.ref.device : null,
    p_mode: opts.mode ?? null,
    p_before: opts.before ? (opts.before.played_at ?? opts.before.started_at) : null,
    p_limit: opts.limit ?? 30,
  };
  // (by the last time played: a saved game that goes on a few rounds a day
  // is dated days ago)
  return call<AdminGame[]>("admin_games", { ...args, p_filter: { ...opts.filter, sort: "played" } });
}

export const getAdminGame = (id: number) => call<AdminGameDetail | null>("admin_game", { p_id: id });

// ── Words ───────────────────────────────────────────────────────────────
export type RequestState = "to_do" | "done" | "ignore";

export interface AdminRequest {
  id: number;
  type: "word" | "feedback";
  word?: string;
  original_word: string;
  difficulty: string;
  action?: "add" | "remove";
  state: RequestState;
  message?: string;
  room_name?: string;
  language: string;
  created_at: string;
}

export const getAdminRequests = (type: "word" | "feedback", state: RequestState | null) =>
  call<AdminRequest[]>("admin_requests", { p_type: type, p_state: state, p_before: null, p_limit: 200 });

export const setAdminRequests = (ids: number[], state: RequestState) =>
  call<number>("admin_set_requests", { p_ids: ids, p_state: state });

export const getWordBoards = (language: string, days: number) =>
  call<PlayedBoard[]>("admin_word_boards", { p_language: language, p_days: days });

/** RONDAS: the solo rounds that keep how they went, newest first */
export const getRoundInsights = (language: string, days: number, limit = 5000) =>
  call<InsightRow[]>("admin_round_insights", { p_language: language, p_days: days, p_limit: limit });

/** BABEL runs and how solo games went (admin_game_info) */
export const getGameInfo = (language: string, days: number, limit = 3000) =>
  call<{ babel: BabelRunRow[]; games: GameInfoRow[] }>("admin_game_info", { p_language: language, p_days: days, p_limit: limit });

/** FIESTA's parties, newest first */
export const getFiestaParties = (language: string | null, days: number) =>
  call<FiestaPartyRow[]>("admin_fiesta", { p_language: language, p_days: days });

/** What was put in in FIESTA's games, newest first */
export const getFiestaRounds = (language: string | null, days: number) =>
  call<FiestaGameRow[]>("admin_fiesta_rounds", { p_language: language, p_days: days });
/** …and in one party's (by its game's id) */
export const getFiestaParty = (id: number) => call<{ n: number; g: string; data: FiestaGameDetail }[]>("admin_fiesta_party", { p_game: id });

/** The rooms played and the ones that never started */
export const getAdminRooms = (language: string | null, days: number) =>
  call<RoomRows>("admin_rooms", { p_language: language, p_days: days });

/** Devices that open the game and play, as anonymous daily totals */
export const getAdminVisits = (days: number) => call<VisitRow[]>("admin_visits", { p_days: days });

// ── Actions ─────────────────────────────────────────────────────────────
export const setAdminRole = (userId: string, admin: boolean) =>
  call<boolean>("admin_set_role", { p_user: userId, p_admin: admin });

export const renameUser = (userId: string, name: string) =>
  call<string>("admin_rename_user", { p_user: userId, p_name: name });

export const removeScore = (gameId: number) => call<boolean>("admin_remove_score", { p_game: gameId });

export interface AdminAction {
  at: string;
  admin?: string;
  action: string;
  target?: string;
  details?: Record<string, unknown>;
}

export const getAdminActions = () => call<AdminAction[]>("admin_actions", { p_limit: 50 });
