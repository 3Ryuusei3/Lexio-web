import { useState } from "react";

import useGameStore from "../store/useGameStore";
import i18n from "i18next";

import {
  joinRoomAsPlayer,
  PLAYER_GONE,
  rejoinRoom,
  UPDATE_REQUIRED,
} from "../services/multiplayer";
import { isRoomInAnotherTab } from "../realtime/roomTabs";
import { leavePreviousRooms } from "../store/useRejoinStore";
import { playerNameKey } from "../utils";
import { isNetworkError } from "../utils/online";
import {
  forgetLeftRoom,
  lastLeftRoom,
  loadRoomSession,
  saveRoomSession,
  unmarkRoomLeft,
} from "../realtime/roomSession";

/** What the player reads when a room can't be joined (never the server's own
 *  words, they come in English) */
function joinErrorKey(error: { message?: string } | null | undefined): string {
  const msg = error?.message ?? "";
  if (msg.includes(UPDATE_REQUIRED)) return "room.updateRequired";
  if (msg.includes("name_taken")) return "auth.status.taken";
  if (msg.includes("name_reserved")) return "auth.status.reserved";
  if (msg.includes("Room not found")) return "room.errors.notFound";
  if (msg.includes("Room not joinable")) return "room.errors.closed";
  if (isNetworkError(error)) return "savedGame.error";
  return "room.errors.join";
}

/**
 * Join a room as a player (shared by the room screen and the start screen).
 * On success the player identity is stored (role, ids, session) so the room
 * screen / realtime sync pick it up.
 */
export default function useJoinRoom() {
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  /** back: from the home's "VOLVER", whatever the name it had there */
  const join = async (code: string, name: string, back = false): Promise<boolean> => {
    setJoinError(null);
    setJoining(true);
    try {
      // It was in this room before (it left, the app closed): the same
      // player again, with its points. If the room no longer has it, a new one
      const before = loadRoomSession(code) ?? lastLeftRoom(code);
      const same =
        before &&
        before.role !== "host" &&
        (back ||
          (playerNameKey(before.name) === playerNameKey(name) &&
            // (another tab is that player now)
            !(await isRoomInAnotherTab(code))));
      let { data, error } = same
        ? await rejoinRoom(code, before.playerId)
        : { data: null, error: null };
      const returned = !!data;
      if (!data && (!error || error.message.includes(PLAYER_GONE) || error.code === "PGRST202"))
        ({ data, error } = await joinRoomAsPlayer(code, name));
      if (error || !data) {
        setJoinError(i18n.t(joinErrorKey(error)));
        return false;
      }
      await leavePreviousRooms(code);
      const s = useGameStore.getState();
      // (its name there: its words are marked by it)
      if (returned) s.setPlayerName(data.player.name);
      s.setRoomCode(code);
      s.setRole("player");
      s.setRoomId(data.room.id);
      s.setPlayerId(data.player.id);
      s.setPlayers("multi");
      saveRoomSession({
        code,
        roomId: data.room.id,
        playerId: data.player.id,
        name: data.player.name,
        role: "player",
        // The room is in the middle of a round: wait for it to end (FIESTA
        // and SPRINT take players in the middle of it: no waiting)
        // (back to it: straight in, like after a reload)
        lateJoin:
          !returned &&
          data.room.game_mode !== "fiesta" &&
          data.room.game_mode !== "sprint" &&
          (data.room.state === "loading" || data.room.state === "game"),
      });
      unmarkRoomLeft(code);
      forgetLeftRoom();
      // The difficulty and the room state arrive with the snapshot
      return true;
    } catch (e) {
      setJoinError(i18n.t(joinErrorKey(e as Error)));
      return false;
    } finally {
      setJoining(false);
    }
  };

  return { join, joining, joinError, setJoinError };
}
