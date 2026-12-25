import { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { SUPPORTED_MODES } from "../modes";
import type { GameModeId } from "../modes/types";
import type { RoomSession } from "../realtime/roomSession";
import { getDeviceId } from "../utils/deviceId";

export type DbResponse<T> = {
  data: T | null;
  error: PostgrestError | null;
};

export interface RoomRow {
  id: number;
  code: string;
  state: string; // 'preparation' | 'playing' | 'lobby' | 'finished'
  players: string; // 'single' | 'multi'
  current_word?: string | null;
  new_room_code?: string | null;
  /** infinite / babel / fiesta… (missing before the game_modes migration) */
  game_mode?: string | null;
}

export interface RoomPlayerRow {
  id: number;
  room_id: number;
  name: string;
  score: number;
  last_round_score?: number | null;
  role: "host" | "player";
}

/**
 * Creates the room and its host player. `roomName` (group name, rooms without
 * a main screen) is what the global ranking shows; empty -> the host's name.
 */
export async function createRoomWithHost(
  code: string,
  hostName: string,
  difficulty: string,
  roomName?: string,
  gameMode: GameModeId = "infinite",
  language = "es",
): Promise<DbResponse<{ room: RoomRow; host: RoomPlayerRow }>> {
  const base = { p_code: code, p_host_name: hostName, p_difficulty: difficulty };
  // Rooms in English: the 6-argument variant (20261222120000_english).
  // Without it yet (PGRST202) they're created the usual way, as Spanish ones
  const english =
    language !== "es"
      ? await supabase.rpc("create_room_with_host", {
          ...base,
          p_room_name: roomName ?? "",
          p_game_mode: gameMode,
          p_language: language,
        })
      : null;
  // Other modes need the 20261130120000_game_modes migration (5 arguments);
  // infinite rooms are created exactly as before
  let { data, error } =
    english && english.error?.code !== "PGRST202"
      ? english
      : gameMode !== "infinite"
        ? await supabase.rpc("create_room_with_host", {
            ...base,
            p_room_name: roomName ?? "",
            p_game_mode: gameMode,
          })
        : roomName
          ? await supabase.rpc("create_room_with_host", {
              ...base,
              p_room_name: roomName,
            })
          : await supabase.rpc("create_room_with_host", base);

  // Database without the 20261125120000_room_group_name migration yet: the
  // 4-argument function doesn't exist -> create it the old way (host name)
  if (
    error &&
    roomName &&
    gameMode === "infinite" &&
    error.code === "PGRST202"
  ) {
    ({ data, error } = await supabase.rpc("create_room_with_host", base));
  }

  if (error) return { data: null, error };

  // Expected return: { room_id, code, state, players, host_player_id }
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    host_player_id: number;
  };

  return {
    data: {
      room: {
        id: payload.room_id,
        code: payload.code,
        state: payload.state,
        players: payload.players,
      },
      host: {
        id: payload.host_player_id,
        room_id: payload.room_id,
        name: hostName,
        score: 0,
        role: "host",
      },
    },
    error: null,
  };
}

/** The room is of a mode this version of the app can't play */
export const UPDATE_REQUIRED = "update_required";

export async function joinRoomAsPlayer(
  code: string,
  playerName: string,
): Promise<DbResponse<JoinedRoom>> {
  const base = { p_code: code, p_player_name: playerName };
  // Tells the server which modes this app knows (rooms of other modes answer
  // "update_required")
  // Also into a room already playing (late_join migration): the app waits
  // for the round in progress to end
  let { data, error } = await supabase.rpc("join_room_as_player", {
    ...base,
    p_supported_modes: SUPPORTED_MODES,
    p_late: true,
  });
  if (error && error.code === "PGRST202") {
    ({ data, error } = await supabase.rpc("join_room_as_player", {
      ...base,
      p_supported_modes: SUPPORTED_MODES,
    }));
  }

  // Database without the game_modes migration yet: join the old way
  if (error && error.code === "PGRST202") {
    ({ data, error } = await supabase.rpc("join_room_as_player", base));
  }

  return joined(data, error);
}

type JoinedRoom = { room: RoomRow; player: RoomPlayerRow };

function joined(data: unknown, error: PostgrestError | null): DbResponse<JoinedRoom> {
  if (error) return { data: null, error };

  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    player_id: number;
    player_name: string;
    game_mode?: string | null;
  };

  return {
    data: {
      room: {
        id: payload.room_id,
        code: payload.code,
        state: payload.state,
        players: payload.players,
        game_mode: payload.game_mode ?? null,
      },
      player: {
        id: payload.player_id,
        room_id: payload.room_id,
        name: payload.player_name,
        score: 0,
        role: "player",
      },
    },
    error: null,
  };
}

/** It isn't one of the room's players any more: join as a new one */
export const PLAYER_GONE = "player_gone";

/** Back to a room this player was in, with its points (needs the
 *  20270117120000_close_left_games migration) */
export async function rejoinRoom(code: string, playerId: number): Promise<DbResponse<JoinedRoom>> {
  const { data, error } = await supabase.rpc("rejoin_room", { p_code: code, p_player_id: playerId });
  return joined(data, error);
}

/** Can be joined, or gone back to */
export const isOpenRoomState = (state: string | null | undefined) =>
  state === "room" || state === "loading" || state === "game" || state === "lobby";

export interface RoomPeek {
  state: string;
  gameMode: string | null;
  players: { id: number; role: "host" | "player" }[];
}

/** How a room is, without going in. "gone": it doesn't exist; null: couldn't
 *  be asked (no network) */
export async function peekRoom(code: string): Promise<RoomPeek | "gone" | null> {
  const { data, error } = await supabase.rpc("get_room_snapshot", { p_code: code });
  if (error) return /room not found/i.test(error.message) ? "gone" : null;
  const s = data as {
    room?: { state: string; game_mode?: string | null };
    players?: RoomPeek["players"];
  } | null;
  if (!s?.room) return null;
  return { state: s.room.state, gameMode: s.room.game_mode ?? null, players: s.players ?? [] };
}

export async function getRoomPlayers(
  roomId: number,
): Promise<DbResponse<RoomPlayerRow[]>> {
  return await supabase
    .from("room_players")
    .select("*")
    .eq("room_id", roomId)
    .order("id", { ascending: true });
}

export async function startRoom(code: string): Promise<DbResponse<RoomRow>> {
  const { data, error } = await supabase.rpc("start_room", { p_code: code });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    current_word?: string | null;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
      current_word: payload.current_word,
    },
    error: null,
  };
}

export async function advanceRoomToGame(
  code: string,
): Promise<DbResponse<RoomRow>> {
  const { data, error } = await supabase.rpc("advance_room_to_game", {
    p_code: code,
  });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    current_word?: string | null;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
      current_word: payload.current_word,
    },
    error: null,
  };
}

export async function startRoomWithWord(
  code: string,
  currentWord: string,
): Promise<DbResponse<RoomRow>> {
  const { data, error } = await supabase.rpc("start_room_with_word", {
    p_code: code,
    p_current_word: currentWord,
  });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    current_word?: string | null;
    round_id?: number;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
      current_word: payload.current_word,
    },
    error: null,
  };
}

// Submit a word (auto validation server-side)
export async function submitWord(
  code: string,
  playerId: number,
  word: string,
  isValid: boolean,
): Promise<DbResponse<{ status: string }>> {
  const { data, error } = await supabase.rpc("submit_word", {
    p_code: code,
    p_player_id: playerId,
    p_word: word,
    p_is_valid: isValid,
  });
  if (error) return { data: null, error };
  return { data: data as { status: string }, error: null };
}

export async function finishRoundToLobby(
  code: string,
): Promise<DbResponse<RoomRow>> {
  const { data, error } = await supabase.rpc("finish_round_to_lobby", {
    p_code: code,
  });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
    },
    error: null,
  };
}

export async function finishRoundToLost(
  code: string,
  level?: number,
  score?: number,
  rounds?: number,
  perfects?: number,
): Promise<DbResponse<RoomRow>> {
  if (
    level !== undefined &&
    score !== undefined &&
    rounds !== undefined &&
    perfects !== undefined
  ) {
    const { data, error } = await supabase.rpc("finish_round_to_lost", {
      p_code: code,
      p_level: level,
      p_score: score,
      p_rounds: rounds,
      p_perfects: perfects,
    });
    if (error) return { data: null, error };
    const payload = data as {
      room_id: number;
      code: string;
      state: string;
      players: string;
    };
    return {
      data: {
        id: payload.room_id,
        code: payload.code,
        state: payload.state,
        players: payload.players,
      },
      error: null,
    };
  }

  // Otherwise use the original function (backward compatibility)
  const { data, error } = await supabase.rpc("finish_round_to_lost", {
    p_code: code,
  });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
    },
    error: null,
  };
}

export async function setNewRoomCode(
  oldCode: string,
  newCode: string,
): Promise<
  DbResponse<{ room_id: number; old_code: string; new_room_code: string }>
> {
  const { data, error } = await supabase.rpc("set_new_room_code", {
    p_old_code: oldCode,
    p_new_code: newCode,
  });
  if (error) return { data: null, error };
  return {
    data: data as { room_id: number; old_code: string; new_room_code: string },
    error: null,
  };
}

// Inicia una ronda guardando su duración en el servidor (reloj compartido).
// Sustituye a startRoomWithWord + seedRoundWords.
export async function startRound(
  code: string,
  currentWord: string,
  durationSeconds: number,
): Promise<DbResponse<RoomRow & { round_id?: number }>> {
  const { data, error } = await supabase.rpc("start_round", {
    p_code: code,
    p_current_word: currentWord,
    p_duration_seconds: Math.round(durationSeconds),
  });
  if (error) return { data: null, error };
  const payload = data as {
    room_id: number;
    code: string;
    state: string;
    players: string;
    current_word?: string | null;
    round_id?: number;
  };
  return {
    data: {
      id: payload.room_id,
      code: payload.code,
      state: payload.state,
      players: payload.players,
      current_word: payload.current_word,
      round_id: payload.round_id,
    },
    error: null,
  };
}

/**
 * Reintenta una RPC de transición de sala ante fallos de red.
 * No reintenta errores de lógica ("Room not in game"...): significan que la
 * transición ya se hizo o no procede.
 */
export async function withRetry<T>(
  fn: () => Promise<DbResponse<T>>,
  attempts = 4,
): Promise<DbResponse<T>> {
  let last: DbResponse<T> = { data: null, error: null };
  for (let i = 0; i < attempts; i++) {
    try {
      last = await fn();
    } catch (err) {
      last = { data: null, error: err as PostgrestError };
    }
    if (!last.error) return last;
    const msg = (last.error as { message?: string })?.message ?? "";
    if (/not in|not found|already|need at least|invalid/i.test(msg)) return last;
    await new Promise((r) => setTimeout(r, 400 * 2 ** i));
  }
  return last;
}

/**
 * Host, right before ending a group game: how many played (the rankings show
 * it). Without the 20261203120000_player_count migration it does nothing.
 */
export async function setRoomPlayerCount(code: string, count: number) {
  if (count < 1) return;
  const { error } = await supabase.rpc("set_room_player_count", {
    p_code: code,
    p_count: count,
  });
  if (error && error.code !== "PGRST202") {
    console.error("Error saving the room's player count:", error);
  }
}

/** A player leaves the room: removed from the players list for everyone */
export async function leaveRoom(
  code: string,
  playerId: number,
): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("leave_room", {
    p_code: code,
    p_player_id: playerId,
  });
  return { error: error ?? null };
}

/** A player leaves by itself: out of the list, but once the game has started
 *  the room remembers them (rejoinRoom) */
export async function stepOutRoom(code: string, playerId: number): Promise<void> {
  const { error } = await supabase.rpc("step_out_room", { p_code: code, p_player_id: playerId });
  if (error?.code === "PGRST202") await leaveRoom(code, playerId);
}

/** The host leaves: the room is over for everyone */
export async function closeRoom(code: string, hostId: number): Promise<void> {
  await supabase.rpc("close_room", { p_code: code, p_player_id: hostId });
}

/** The host is back: if the round's time ran out meanwhile, it starts over
 *  (same board, the words found kept). Nothing if it's still going */
export async function restartRound(code: string, hostId: number): Promise<void> {
  await supabase.rpc("restart_round", { p_code: code, p_player_id: hostId });
}

/** This device's solo games that nobody can go on with are over */
export async function closeLeftGames(): Promise<void> {
  await supabase.rpc("close_left_games", { p_device_id: getDeviceId() });
}

/** What a host's device knows of its room's game */
export interface HostRunData {
  session: Omit<RoomSession, "savedAt">;
  runs: Record<string, string>;
}

/** Account hosts: the server keeps it (null: still here, nothing new).
 *  false: it doesn't (guest, room over, no migration) */
export async function saveRoomRun(code: string, data: HostRunData | null): Promise<boolean> {
  const { data: ok, error } = await supabase.rpc("save_room_run", { p_code: code, p_data: data });
  // (no network: the next one)
  return error ? error.code !== "PGRST202" : ok === true;
}

export interface HostedRoom {
  room_id: number;
  code: string;
  state: string;
  game_mode: string | null;
  player_id: number;
  player_name: string;
  players: number;
  data: HostRunData;
}

/** The account's room left without closing it, from any device */
export async function getMyHostedRoom(): Promise<HostedRoom | null> {
  const { data, error } = await supabase.rpc("get_my_hosted_room");
  return error ? null : (data as HostedRoom | null);
}
