/**
 * The room this player can go back to, for the home: it was in it when the
 * app closed (asked in a window, once), it left or said no (only offered), or
 * it's the account's own room, left on another device.
 */
import { create } from "zustand";

import {
  currentRoomSession,
  clearRoomSession,
  forgetLeftRoom,
  lastLeftRoom,
  rememberLeftRoom,
  saveRoomSession,
  unmarkRoomLeft,
  type RoomSession,
} from "../realtime/roomSession";
import { dropRuns, putRuns } from "../realtime/hostRun";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { isRoomInAnotherTab } from "../realtime/roomTabs";
import {
  closeLeftGames,
  closeRoom,
  getMyHostedRoom,
  isOpenRoomState,
  peekRoom,
  restartRound,
  stepOutRoom,
  type HostedRoom,
} from "../services/multiplayer";
import { isOnline } from "../utils/online";
import useAuthStore from "./useAuthStore";
import useGameStore from "./useGameStore";

export interface OpenRoom {
  code: string;
  role: "host" | "player";
  playerId: number;
  /** infinite / babel… (null: not known) */
  mode: string | null;
  /** How many play (the host apart) */
  players: number;
  /** From the account, not from this browser */
  hosted?: HostedRoom;
}

interface RejoinState {
  room: OpenRoom | null;
  /** The window asking whether to go on is up */
  asking: boolean;
  check: () => Promise<void>;
  /** The window again (from the offered row) */
  ask: () => void;
  /** "AHORA NO": it's still offered while the room is open */
  decline: () => void;
  /** Host: the room is over for everyone */
  close: () => Promise<void>;
}

/** The host's "AHORA NO" (a player's leaves the room, so it isn't asked) */
const DECLINED_KEY = "lexio-rejoin-declined";
const declined = () => {
  try {
    return localStorage.getItem(DECLINED_KEY);
  } catch {
    return null;
  }
};
const setDeclined = (code: string) => {
  try {
    localStorage.setItem(DECLINED_KEY, code);
  } catch {
    /* it will be asked again */
  }
};

/** The room is over, or not this player's any more */
export function forgetRoom(code: string) {
  clearRoomSession(code);
  forgetLeftRoom(code);
  dropRuns(code);
}

const isAccount = () => useAuthStore.getState().status === "account";

/** This browser's room, if it's still open and nobody is in it here */
async function ownRoom(session: RoomSession, left: boolean): Promise<OpenRoom | null | "unknown"> {
  if (!left && (await isRoomInAnotherTab(session.code))) return null;
  const peek = await peekRoom(session.code);
  if (peek === null) return "unknown";
  const role = session.role ?? "player";
  if (
    peek === "gone" ||
    !isOpenRoomState(peek.state) ||
    // (taken out by the host while away)
    (!left && !peek.players.some((p) => p.id === session.playerId))
  ) {
    forgetRoom(session.code);
    return null;
  }
  return {
    code: session.code,
    role,
    playerId: session.playerId,
    mode: peek.gameMode ?? session.gameMode ?? null,
    players: peek.players.filter((p) => p.role === "player").length,
  };
}

let checking = false;

const useRejoinStore = create<RejoinState>()((set, get) => ({
  room: null,
  asking: false,

  check: async () => {
    if (checking || !isOnline() || useGameStore.getState().mode !== "start") return;
    checking = true;
    try {
      const session = currentRoomSession();
      let found = session ? await ownRoom(session, false) : null;
      const inIt = !!found;
      if (!found) {
        const left = lastLeftRoom();
        if (left) found = await ownRoom(left, true);
      }
      if (!found && isAccount()) {
        const hosted = await getMyHostedRoom();
        if (hosted && !(await isRoomInAnotherTab(hosted.code)))
          found = {
            code: hosted.code,
            role: "host",
            playerId: hosted.player_id,
            mode: hosted.game_mode,
            players: hosted.players,
            hosted,
          };
      }
      // (couldn't be asked: as it was)
      if (found === "unknown" || useGameStore.getState().mode !== "start") return;
      const ask = !!found && (inIt || !!found.hosted) && declined() !== found.code;
      set({ room: found, asking: ask });
    } finally {
      checking = false;
    }
  },

  ask: () => set({ asking: true }),

  decline: () => {
    const { room } = get();
    set({ asking: false });
    if (!room) return;
    if (room.role === "host") {
      setDeclined(room.code);
      return;
    }
    // A player: out of the room (nobody waits for it), but it can come back
    const session = currentRoomSession();
    if (session?.code !== room.code) return;
    clearRoomSession(room.code);
    rememberLeftRoom(session);
    void stepOutRoom(room.code, room.playerId).catch(() => {});
  },

  close: async () => {
    const { room } = get();
    set({ room: null, asking: false });
    if (!room) return;
    forgetRoom(room.code);
    await closeRoom(room.code, room.playerId).catch(() => {});
  },
}));

/** Rounds of these run on the server's clock (FIESTA and SPRINT have theirs) */
const ROUND_MODES = ["infinite", "arcade", "babel"];

/** The host goes on with its room: the page starts again on it, as after a
 *  reload (nothing of whatever was played since is left in memory). A round
 *  whose time ran out while it was away starts over, with the same board:
 *  if not, going on would be losing. false: the room couldn't be reached */
export async function resumeAsHost(room: OpenRoom): Promise<boolean> {
  const peek = await peekRoom(room.code);
  if (!peek || peek === "gone" || !isOpenRoomState(peek.state)) {
    void useRejoinStore.getState().check();
    return false;
  }
  if (ROUND_MODES.includes(peek.gameMode ?? "infinite")) await restartRound(room.code, room.playerId);
  if (room.hosted) {
    const { data, room_id, player_name } = room.hosted;
    saveRoomSession({
      ...data.session,
      code: room.code,
      roomId: room_id,
      playerId: room.playerId,
      name: player_name,
      role: "host",
    });
    putRuns(room.code, room.playerId, data.runs ?? {});
  }
  unmarkRoomLeft(room.code);
  window.location.assign(`/game?id=${room.code}`);
  return true;
}

/**
 * Into another room (made or joined): the one before is over for this player,
 * and so are its solo games halfway. Called before the new room is remembered.
 */
export async function leavePreviousRooms(newCode: string) {
  void closeLeftGames().catch(() => {});
  const before = currentRoomSession();
  const { room } = useRejoinStore.getState();
  useRejoinStore.setState({ room: null, asking: false });
  if (room?.hosted && room.code !== newCode)
    void closeRoom(room.code, room.playerId).catch(() => {});
  if (!before || before.code === newCode) return;
  // (its game had ended: nothing to leave, e.g. into the host's next room)
  const last = useRoomRealtimeStore.getState().room;
  if (last?.code === before.code && !isOpenRoomState(last.state)) {
    forgetRoom(before.code);
    return;
  }
  // (another tab may be in it: it stays)
  if (await isRoomInAnotherTab(before.code)) return;
  if (before.role === "host") void closeRoom(before.code, before.playerId).catch(() => {});
  else void stepOutRoom(before.code, before.playerId).catch(() => {});
  forgetRoom(before.code);
}

export default useRejoinStore;
