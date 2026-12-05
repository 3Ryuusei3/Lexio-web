/**
 * FIESTA in a room, mounted once (GamePage): keeps the shared party in sync
 * (./room) and, on the host, starts it when the room's game begins and adds
 * whoever joins later.
 */
import { useEffect, useMemo } from "react";

import useGameStore from "../../store/useGameStore";
import useFiestaStore from "../../store/useFiestaStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { restoreHostParty, startHostSync, startPlayerSync } from "./room";
import { resetFiesta, resumeFiesta, startFiesta, syncPlayers } from "./controller";
import type { FiestaPlayer } from "./types";
import useFiestaSounds from "./useFiestaSounds";

export const useIsFiestaRoom = () =>
  useGameStore((s) => s.players === "multi" && s.gameMode === "fiesta" && !!s.roomCode);

export default function useFiestaRoom() {
  const isFiesta = useIsFiestaRoom();
  const role = useGameStore((s) => s.role);
  const roomCode = useGameStore((s) => s.roomCode);
  const playerId = useGameStore((s) => s.playerId);
  const screen = useGameStore((s) => s.mode);
  const active = isFiesta && !!playerId;
  const isHost = active && role === "host";
  useFiestaSounds();

  // The party goes from the host to everyone
  useEffect(() => {
    if (!active) return;
    if (role !== "host") return startPlayerSync();
    // A reload keeps the host's party (same tab) and it goes on
    restoreHostParty(roomCode);
    void resumeFiesta();
    return startHostSync(roomCode);
  }, [active, role, roomCode]);

  // A new room (or leaving it): a fresh party
  useEffect(() => {
    if (!isFiesta) return;
    return () => resetFiesta();
  }, [isFiesta, roomCode]);

  // Players of the room (the host is the main screen: it doesn't play)
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const players = useMemo<FiestaPlayer[]>(
    () => rtPlayers.filter((p) => p.role === "player").map((p) => ({ id: p.id, name: p.name, userId: p.user_id ?? null })),
    [rtPlayers],
  );

  // Host: the room's game began (after the countdown) → the party starts
  const phase = useFiestaStore((s) => s.phase);
  useEffect(() => {
    if (!isHost || screen !== "game" || phase !== "idle") return;
    void startFiesta(players);
  }, [isHost, screen, phase, players]);

  // Host: late joiners play from the next answer on
  useEffect(() => {
    if (isHost) syncPlayers(players);
  }, [isHost, players]);
}
