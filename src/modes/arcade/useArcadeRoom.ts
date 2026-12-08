/**
 * INFINITO arcade in a room, mounted once (GamePage): keeps the shared run
 * in sync (see ./room).
 */
import { useEffect } from "react";

import useGameStore from "../../store/useGameStore";
import { restoreHostRun, startHostSync, startPlayerSync } from "./room";

export default function useArcadeRoom() {
  const players = useGameStore((s) => s.players);
  const gameMode = useGameStore((s) => s.gameMode);
  const role = useGameStore((s) => s.role);
  const roomCode = useGameStore((s) => s.roomCode);
  const playerId = useGameStore((s) => s.playerId);
  const active = players === "multi" && gameMode === "arcade" && !!roomCode && !!playerId;

  useEffect(() => {
    if (!active) return;
    if (role !== "host") return startPlayerSync();
    // A reload keeps the host's run (same tab)
    restoreHostRun(roomCode);
    return startHostSync(roomCode);
  }, [active, role, roomCode]);
}
