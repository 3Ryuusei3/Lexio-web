/**
 * Game history (migration 20270101120000_game_history): every game is kept in
 * `games`, compact (the words of each round in one list). Solo games are sent
 * by the app (history/recorder.ts); room games are archived by the server.
 * Without the migration (PGRST202) everything here is off and quiet.
 */
import { LOCAL_APP } from "../utils/localApp";
import { supabase } from "../lib/supabase";
import { getDeviceId } from "../utils/deviceId";
import { isInstalledPwa } from "../utils/pwa";
import { isMobileLayout } from "../hooks/useMobileLayout";

/** One round as kept: board word, words found, words to find. Since
 *  word-timing (solo), `f` goes in the order the words were found and the
 *  rest says how the round went */
export interface HistoryRound {
  w: string;
  f: string[];
  n?: number;
  /** ms from the clock's start to each word of `f` (null: not typed, e.g.
   *  given by a card) */
  t?: (number | null)[];
  /** Words typed that aren't on the board (distinct, in order, at most 30) */
  x?: string[];
  /** SPRINT: words the level asked for (it ends there: `n` is the whole
   *  board) */
  g?: number;
  /** Words typed again after being found */
  r?: number;
  /** ms from the clock's start to the round's end (real time: pauses too) */
  e?: number;
  /** The round's length in ms (with the seconds won or lost in it) */
  d?: number;
  /** The round's points, as the screen showed them */
  p?: number;
  /** What each word of `f` gave, everything in (cards, LEXIO, prizes; BABEL:
   *  before the floor's multiplier). Since December 2026 */
  q?: number[];
  /** The golden words found */
  y?: string[];
  /** ms with the page hidden during the round (its times include them) */
  o?: number;
  /** Challenges in play: board mechanics (dark, fake, hidden…), INFINITO's
   *  era rules (+for / -against), BABEL's boss:<id> / elite / bonus */
  m?: string[];
  /** ms to when the board's letters showed */
  v?: number;
  /** Words with a letter showing: [ms since it showed, most letters seen] */
  h?: Record<string, [number, number]>;
  /** MODO LEXIO: s = each step [start ms, end ms, step 1–3], fill = the
   *  bar at the end (0–1), w = words found in it (their step), pts = what
   *  it added, gold = of it, FICHA DE ORO's */
  l?: {
    s: [number, number, number][];
    fill: number;
    w?: Record<string, number>;
    pts?: number;
    gold?: number;
  };
}

export interface GameTotals {
  score: number;
  level: number;
  rounds: number;
  perfects: number;
  durationMs?: number;
  won?: boolean;
}

let missing = false;
export const historyAvailable = () => !missing;

const isMissing = (error: { code?: string } | null) => {
  if (error?.code === "PGRST202") missing = true;
  return missing;
};

/** Where it's played: mobile / desktop, -pwa when installed */
export const platform = () => {
  if (typeof window === "undefined") return null;
  const kind = isMobileLayout() ? "mobile" : "desktop";
  return isInstalledPwa() ? `${kind}-pwa` : kind;
};

export async function startGameRow(args: {
  mode: string;
  difficulty: string;
  language: string;
  name: string;
  challengeNumber?: number | null;
  /** When it started (ms): an offline game sent later keeps its date */
  startedAt?: number;
  rounds: HistoryRound[];
  totals: GameTotals;
}): Promise<number | null> {
  if (missing || LOCAL_APP) return null;
  const { data, error } = await supabase.rpc("start_game", {
    p_mode: args.mode,
    p_difficulty: args.difficulty,
    p_language: args.language,
    p_name: args.name,
    p_device_id: getDeviceId(),
    p_challenge_number: args.challengeNumber ?? null,
    p_rounds: args.rounds.length ? args.rounds : null,
    p_score: args.totals.score,
    p_level: args.totals.level,
    p_round_count: args.totals.rounds,
    p_perfects: args.totals.perfects,
    p_build: typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : null,
    p_platform: platform(),
    p_started_at: args.startedAt ? new Date(args.startedAt).toISOString() : null,
    p_duration_ms: args.totals.durationMs ?? null,
  });
  if (error) {
    if (!isMissing(error)) throw new Error(error.message);
    return null;
  }
  return typeof data === "number" ? data : Number(data) || null;
}

export type GameEnd = "finished" | "abandoned";

const updateArgs = (
  id: number,
  rounds: HistoryRound[],
  current: HistoryRound | null,
  totals: GameTotals | null,
  state?: GameEnd,
) => ({
  p_id: id,
  p_device_id: getDeviceId(),
  p_rounds: rounds.length ? rounds : null,
  p_current: current,
  p_score: totals?.score ?? null,
  p_level: totals?.level ?? null,
  p_round_count: totals?.rounds ?? null,
  p_perfects: totals?.perfects ?? null,
  p_duration_ms: totals?.durationMs ?? null,
  p_won: totals?.won ?? null,
  p_state: state ?? null,
});

/** How the game went besides its rounds (games.data.info, migration
 *  20270109120000_game_info): page hidden, screens between rounds, where
 *  it was left, BABEL's run */
export interface GameInfo {
  hiddenMs?: number;
  /** Each screen between rounds: [visits, ms] */
  screens?: Record<string, [number, number]>;
  exit?: {
    /** The screen it was left on (the store's mode, or "saved") */
    screen: string;
    level: number;
    /** BABEL: its phase */
    phase?: string;
    /** Left during a round: how long into it, and the round as it was */
    roundMs?: number;
    round?: HistoryRound;
    /** The page was hidden or closed there, and nothing came after */
    away?: boolean;
  };
  babel?: Record<string, unknown>;
}

/** Without the info variant (PGRST202): the old call, the info is lost */
let noInfo = false;

export async function updateGameRow(
  id: number,
  rounds: HistoryRound[],
  current: HistoryRound | null,
  totals: GameTotals | null,
  state?: GameEnd,
  info?: GameInfo | null,
): Promise<void> {
  if (missing) return;
  if (info && !noInfo) {
    const { error } = await supabase.rpc("update_game", { ...updateArgs(id, rounds, current, totals, state), p_info: info });
    if (!error) return;
    if (error.code !== "PGRST202") throw new Error(error.message);
    noInfo = true;
  }
  const { error } = await supabase.rpc("update_game", updateArgs(id, rounds, current, totals, state));
  if (error && !isMissing(error)) throw new Error(error.message);
}

/** The page is closing: the same call, sent so the browser finishes it
 *  after the page is gone (keepalive) */
let accessToken: string | null = null;
supabase.auth.onAuthStateChange((_event, session) => {
  accessToken = session?.access_token ?? null;
});

export function updateGameRowOnExit(
  id: number,
  rounds: HistoryRound[],
  current: HistoryRound | null,
  totals: GameTotals | null,
  info?: GameInfo | null,
) {
  if (missing) return;
  const args = updateArgs(id, rounds, current, totals);
  const whole = JSON.stringify(info && !noInfo ? { ...args, p_info: info } : args);
  // (what a closing page can send has a limit, 64 KB: the round goes first)
  const body = whole.length > 60_000 ? JSON.stringify(args) : whole;
  const url = import.meta.env.VITE_SUPABASE_URL as string;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  try {
    void fetch(`${url}/rest/v1/rpc/update_game`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${accessToken ?? key}`,
      },
      body,
    }).catch(() => undefined);
  } catch {
    /* (nothing to do: the page is going) */
  }
}

// ── Autosave (saved_games) ───────────────────────────────────────────────

/** Writes the run's saved game (over its own, never over another run's) */
export async function autosaveGameRow(mode: string, data: object, runId: string): Promise<boolean> {
  if (missing) return false;
  const { data: ok, error } = await supabase.rpc("autosave_game", {
    p_mode: mode,
    p_data: data,
    p_run: runId,
    p_device_id: getDeviceId(),
  });
  if (error) {
    if (!isMissing(error)) throw new Error(error.message);
    return false;
  }
  return ok === true;
}

export async function dropSavedGameRow(mode: string, runId: string): Promise<void> {
  if (missing) return;
  const { error } = await supabase.rpc("drop_saved_game", {
    p_mode: mode,
    p_run: runId,
    p_device_id: getDeviceId(),
  });
  if (error && !isMissing(error)) throw new Error(error.message);
}

// ── FIESTA ───────────────────────────────────────────────────────────────

const withApp = (data: object) => ({
  ...data,
  build: typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : null,
  platform: platform(),
});

export async function saveFiestaResult(
  code: string,
  scores: { id: number; score: number }[],
  data: object,
): Promise<void> {
  if (missing) return;
  const { error } = await supabase.rpc("save_fiesta_result", {
    p_code: code,
    p_scores: scores,
    p_data: withApp(data),
  });
  if (error && !isMissing(error)) throw new Error(error.message);
}

/** The party so far (the server uses it if the podium never gets there) */
export async function saveFiestaProgress(
  code: string,
  scores: { id: number; score: number }[],
  data: object,
): Promise<void> {
  // (without its migration: nothing to do, the podium is saved all the same)
  await supabase.rpc("save_fiesta_progress", { p_code: code, p_scores: scores, p_data: withApp(data) });
}

/** What was put in in one of its games, once it's over (table fiesta_games,
 *  for the admin page). Without its migration, nothing */
let noFiestaGames = false;
export async function saveFiestaGame(code: string, n: number, game: string, detail: object): Promise<void> {
  if (noFiestaGames) return;
  const { error } = await supabase.rpc("save_fiesta_game", { p_code: code, p_n: n, p_game: game, p_data: detail });
  if (error?.code === "PGRST202") noFiestaGames = true;
}

/** The party ended without keeping it: what it had sent goes, so that closing
 *  the room doesn't put it in the history (migration fiesta_discard) */
export async function discardFiesta(code: string): Promise<void> {
  const { error } = await supabase.rpc("discard_fiesta", { p_code: code });
  if (error && error.code !== "PGRST202") throw new Error(error.message);
}

/** SPRINT in a room, its end: VERSUS's podium, or what each one gave in
 *  COOPERATIVO (whose score is already saved, see modes/sprint) */
export async function saveSprintResult(
  code: string,
  kind: "coop" | "versus",
  scores: { id: number; score: number; level?: number }[],
  /** The levels played, by player id (the server puts their seats) */
  rounds: object[],
  durationMs: number,
): Promise<void> {
  if (missing) return;
  const { error } = await supabase.rpc("save_sprint_result", {
    p_code: code,
    p_kind: kind,
    p_scores: scores,
    p_rounds: rounds,
    p_duration_ms: Math.round(durationMs),
  });
  if (error && error.code !== "PGRST202") throw new Error(error.message);
}

// ── Reading (accounts) ──────────────────────────────────────────────────

export interface HistoryGame {
  id: number;
  mode: string;
  difficulty?: string;
  language: string;
  state: "playing" | "finished" | "abandoned";
  players: number;
  name?: string;
  room?: string;
  score: number;
  level: number;
  rounds: number;
  perfects: number;
  won: boolean;
  duration_ms?: number;
  challenge?: number;
  started_at: string;
  clan_id?: string;
  /** Room games: the player's own points and place */
  my_score?: number;
  my_place?: number;
  /** A small look at the game, for the list (migration history_preview) */
  preview?: HistoryPreview;
}

export interface HistoryPreview {
  /** The daily challenge's word */
  word?: string;
  /** Rooms: the first three */
  podium?: { n?: string; s: number; me?: boolean }[];
  /** Solo: words found / to find, all rounds */
  found?: number;
  total?: number;
}

export interface HistoryRoomRound {
  w: string;
  t?: number;
  /** Each seat's words */
  p?: Record<string, string[]>;
  /** …when (ms), and (SPRINT) the ones they tried that weren't there */
  ts?: Record<string, number[]>;
  x?: Record<string, string[]>;
  /** ms it lasted */
  e?: number;
  /** SPRINT: words on the board, words asked for */
  n?: number;
  g?: number;
  /** SPRINT, COOPERATIVO: the group's points */
  s?: number;
  /** SPRINT, VERSUS: each seat's time and points (only who got there) */
  es?: Record<string, number>;
  ps?: Record<string, number>;
}

export interface HistorySeat {
  seat: number;
  name?: string;
  score: number;
  place?: number;
  host?: boolean;
  me?: boolean;
}

export interface HistoryGameDetail extends HistoryGame {
  data?: {
    rounds?: (HistoryRound | HistoryRoomRound)[];
    current?: HistoryRound;
    fiesta?: Record<string, unknown>;
  };
  details?: Record<string, unknown>;
  seats?: HistorySeat[];
  /** The daily challenge's word */
  word?: string;
}

/** The languages the account has played in; none when it can't be told (no
 *  network, or a database without the function: migration history_languages) */
export async function getMyLanguages(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_my_languages");
  return error || !Array.isArray(data) ? [] : (data as string[]);
}

let previewMissing = false;

export async function getMyGames(opts: {
  mode?: string | null;
  before?: string | null;
  limit?: number;
}): Promise<HistoryGame[] | null> {
  if (missing) return null;
  const args = {
    p_mode: opts.mode ?? null,
    p_before: opts.before ?? null,
    p_limit: opts.limit ?? 30,
  };
  // With previews; without that migration, the plain list
  let { data, error } = previewMissing
    ? { data: null, error: { code: "PGRST202", message: "" } }
    : await supabase.rpc("get_my_games", { ...args, p_preview: true });
  if (error?.code === "PGRST202") {
    previewMissing = true;
    ({ data, error } = await supabase.rpc("get_my_games", args));
  }
  if (error) {
    if (isMissing(error)) return null;
    throw new Error(error.message);
  }
  return (data ?? []) as HistoryGame[];
}

export async function getMyGame(id: number): Promise<HistoryGameDetail | null> {
  if (missing) return null;
  const { data, error } = await supabase.rpc("get_my_game", { p_id: id });
  if (error) {
    if (isMissing(error)) return null;
    throw new Error(error.message);
  }
  return (data ?? null) as HistoryGameDetail | null;
}
