/**
 * SPRINT, mounted once (GamePage): starts the game when its screen comes,
 * and in a room keeps it in sync (./room).
 */
import { useEffect, useMemo, useRef } from "react";

import useGameStore from "../../store/useGameStore";
import useSprintStore, { type SprintPlayer } from "../../store/useSprintStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import {
  admitLate,
  giveUpSprint,
  joinVersus,
  prepareSprint,
  resetSprint,
  resumeHostGame,
  startSprint,
  takeRoomLane,
  tickPhone,
} from "./controller";
import { startHostSync, startPlayerSync } from "./room";

/** SPRINT's own screens are up (the game, its end) */
export const useIsSprint = () => useGameStore((s) => s.gameMode === "sprint");

/** Who plays in this room: everyone, but a host with the main screen */
export function useSprintPlayers(): SprintPlayer[] {
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const hostPlays = useGameStore((s) => s.hostPlays);
  return useMemo(
    () =>
      rtPlayers
        .filter((p) => p.role === "player" || hostPlays)
        .map((p) => ({ id: p.id, name: p.name, userId: p.user_id ?? null })),
    [rtPlayers, hostPlays],
  );
}

export default function useSprint() {
  const isSprint = useIsSprint();
  const screen = useGameStore((s) => s.mode);
  const players = useGameStore((s) => s.players);
  const role = useGameStore((s) => s.role);
  const roomCode = useGameStore((s) => s.roomCode);
  const playerId = useGameStore((s) => s.playerId);
  const inRoom = isSprint && players === "multi" && !!roomCode && !!playerId;
  const isHost = inRoom && role === "host";

  const status = useSprintStore((s) => s.status);
  const kind = useSprintStore((s) => s.kind);
  const hasBoard = useSprintStore((s) => s.boards.length > 0);
  const plays = useSprintStore((s) => s.players.some((p) => p.id === playerId));
  const hasLane = useSprintStore((s) => !!s.lane);
  const roomKind = useSprintStore((s) => s.roomKind);
  const roomPlayers = useSprintPlayers();
  const roomState = useRoomRealtimeStore((s) => s.room?.state);

  // The room's game goes from the host to everyone
  useEffect(() => {
    if (!inRoom) return;
    if (!isHost) return startPlayerSync(roomCode, { take: takeRoomLane, tick: tickPhone });
    resumeHostGame(roomCode);
    return startHostSync(roomCode);
  }, [inRoom, isHost, roomCode]);

  // Leaving it (the mode, the room): nothing left running
  useEffect(() => {
    if (!isSprint) return;
    return () => resetSprint();
  }, [isSprint, roomCode]);

  // Back home: a game left halfway stops there, unsaved
  useEffect(() => {
    if (isSprint && screen === "start") resetSprint();
  }, [isSprint, screen]);

  // Host, waiting room: the boards are picked meanwhile (COOPERATIVO's
  // depend on how many play)
  const size = roomKind === "coop" ? roomPlayers.length : 0;
  useEffect(() => {
    if (isHost && roomState === "room" && screen === "room") void prepareSprint(roomKind, roomPlayers);
    // (the list as it is when the game starts, see GameRoom)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, roomState, screen, roomKind, size, roomCode]);

  // The countdown is over: go
  useEffect(() => {
    if (!isSprint || screen !== "game") return;
    if (players === "single" || isHost) {
      if (status !== "idle" || !hasBoard) return;
      // (who is in the room now: somebody may have come in or left since
      // its boards were picked)
      if (isHost) useSprintStore.getState().patch({ players: roomPlayers });
      startSprint();
    } else if (kind === "versus" && status === "playing" && !hasLane && hasBoard) joinVersus(roomCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSprint, screen, players, isHost, status, hasBoard, kind, hasLane, plays, roomCode]);

  // Host: whoever comes in with the game on
  useEffect(() => {
    if (isHost && status === "playing") admitLate(roomPlayers);
  }, [isHost, status, roomPlayers]);

  // RENDIRSE (the exit window)
  const surrender = useGameStore((s) => s.surrenderRequest);
  const seen = useRef(surrender);
  useEffect(() => {
    if (surrender === seen.current) return;
    seen.current = surrender;
    if (isSprint) giveUpSprint();
  }, [surrender, isSprint]);
}
