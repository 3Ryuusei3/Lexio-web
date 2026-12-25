import { useEffect } from "react";
import type { NavigateFunction } from "react-router-dom";

import useGameStore from "../store/useGameStore";
import { loadRoomSession, markRoomLeft, rememberLeftRoom } from "../realtime/roomSession";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { resetProgress } from "../hooks/useRoomSync";
import { closeRoom, isOpenRoomState, stepOutRoom } from "../services/multiplayer";
import { forgetRoom } from "../store/useRejoinStore";

/** Inside a room (joined as a player, or as its host) */
export function isInRoom(): boolean {
  const s = useGameStore.getState();
  return s.players === "multi" && !!s.role && !!s.roomId;
}

/** Screens up now on which leaving loses nothing (a solo mode's welcome,
 *  before its first level: nothing played yet) */
let freeExitScreens = 0;

/** While `on`, leaving this screen needs no confirmation */
export function useFreeExit(on: boolean) {
  useEffect(() => {
    if (!on) return;
    freeExitScreens++;
    return () => {
      freeExitScreens--;
    };
  }, [on]);
}

/** Leaving would lose something: a run in progress, or a room */
export function needsExitConfirm(): boolean {
  const s = useGameStore.getState();
  if (isInRoom()) return true;
  if (freeExitScreens > 0) return false;
  // Join form (not in the room yet) or a finished solo game
  return s.mode !== "room" && s.mode !== "lost";
}

/**
 * Back to the start screen. A player leaving a room disappears from everyone's
 * players list (the home offers going back while it's open); the host closes
 * it for everyone.
 */
export function leaveToHome(navigate: NavigateFunction) {
  const s = useGameStore.getState();
  s.setExitConfirmOpen(false);
  if (s.players === "multi" && s.roomCode) {
    if (isInRoom()) {
      const session = loadRoomSession(s.roomCode);
      const over = !isOpenRoomState(useRoomRealtimeStore.getState().room?.state ?? "room");
      // (forgotten here; the player's, remembered as a room it left)
      forgetRoom(s.roomCode);
      if (s.playerId && s.role === "host") {
        if (!over) void closeRoom(s.roomCode, s.playerId).catch(() => {});
      } else if (s.playerId) {
        void stepOutRoom(s.roomCode, s.playerId).catch(() => {});
        if (session && !over) rememberLeftRoom({ ...session, gameMode: s.gameMode });
      }
      // An old link to this room in the history must not reopen it
      markRoomLeft(s.roomCode);
    }
  }
  resetProgress();
  // Without a room useRoomSync leaves the realtime channel by itself
  s.setRole(null);
  s.setRoomCode("");
  s.setRoomId(null);
  s.setPlayerId(null);
  s.setPlayers("single");
  navigate("/", { replace: true });
  s.setMode("start");
}

/** "Back" (our button or the browser's): ask first when needed */
export function requestExit(navigate: NavigateFunction) {
  if (needsExitConfirm()) useGameStore.getState().setExitConfirmOpen(true);
  else leaveToHome(navigate);
}
