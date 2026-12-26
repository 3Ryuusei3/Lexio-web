/**
 * BABEL in a room, mounted once (GamePage): keeps the shared run in sync
 * (see ./room), and on the host closes the card votes and keeps a captain.
 */
import { useEffect } from "react";

import useGameStore from "../../store/useGameStore";
import useBabelStore from "../../store/useBabelStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { nextCaptain } from "./captain";
import { restoreHostRun, startHostSync, startPlayerSync } from "./room";

export default function useBabelRoom() {
  const players = useGameStore((s) => s.players);
  const gameMode = useGameStore((s) => s.gameMode);
  const role = useGameStore((s) => s.role);
  const roomCode = useGameStore((s) => s.roomCode);
  const playerId = useGameStore((s) => s.playerId);
  const active = players === "multi" && gameMode === "babel" && !!roomCode && !!playerId;
  const isHost = active && role === "host";

  // The run goes from the host to everyone
  useEffect(() => {
    if (!active) return;
    if (role !== "host") return startPlayerSync();
    // A reload keeps the host's run (same tab)
    restoreHostRun(roomCode);
    return startHostSync(roomCode);
  }, [active, role, roomCode]);

  // (The vote is closed by the captain or the host: once everyone voted, or
  // when its time is up; see BabelChoice)

  // Host: there is always a captain who is in the room (./captain)
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const online = useRoomRealtimeStore((s) => s.online);
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
  const hostPlays = useGameStore((s) => s.hostPlays);
  const captainId = useBabelStore((s) => s.captainId);
  const captainAway = useBabelStore((s) => s.captainAway);
  useEffect(() => {
    if (!isHost || !presenceReady || rtPlayers.length === 0) return;
    const eligible = rtPlayers.filter(
      (p) =>
        (p.role === "player" || (hostPlays && p.id === playerId)) &&
        (p.id === playerId || online[`${p.role}:${p.id}`]),
    );
    const next = nextCaptain(
      { captainId, captainAway },
      eligible.map((p) => p.id),
      hostPlays ? playerId : null,
    );
    if (next) useBabelStore.getState().patch(next);
  }, [isHost, presenceReady, rtPlayers, online, hostPlays, captainId, captainAway, playerId]);
}
