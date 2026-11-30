/**
 * BABEL in a room, mounted once (GamePage): keeps the shared run in sync
 * (see ./room), and on the host closes the card votes and keeps a captain.
 */
import { useEffect } from "react";

import useGameStore from "../../store/useGameStore";
import useBabelStore from "../../store/useBabelStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { restoreHostRun, startHostSync, startPlayerSync } from "./room";
import { closeVote, roomVoters } from "./controller";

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

  // Host: the vote ends when time is up or everyone has voted
  const phase = useBabelStore((s) => s.phase);
  useEffect(() => {
    if (!isHost || phase !== "choice") return;
    const id = setInterval(() => {
      const run = useBabelStore.getState();
      if (run.phase !== "choice") return;
      const voters = roomVoters();
      const allVoted =
        voters.length > 0 && voters.every((p) => run.votes[String(p.id)]);
      if (allVoted || Date.now() >= run.voteEndsAt) closeVote();
    }, 400);
    return () => clearInterval(id);
  }, [isHost, phase]);

  // Host: there is always a captain who is in the room (the one picked, or
  // the next one if they leave: the host when it plays, else a player)
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const online = useRoomRealtimeStore((s) => s.online);
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
  const hostPlays = useGameStore((s) => s.hostPlays);
  const captainId = useBabelStore((s) => s.captainId);
  useEffect(() => {
    if (!isHost || !presenceReady || rtPlayers.length === 0) return;
    const eligible = rtPlayers.filter(
      (p) =>
        (p.role === "player" || (hostPlays && p.id === playerId)) &&
        (p.id === playerId || online[`${p.role}:${p.id}`]),
    );
    if (eligible.some((p) => p.id === captainId)) return;
    const next =
      (hostPlays && eligible.find((p) => p.id === playerId)) || eligible[0];
    if (next && next.id !== captainId) {
      useBabelStore.getState().patch({ captainId: next.id });
    }
  }, [isHost, presenceReady, rtPlayers, online, hostPlays, captainId, playerId]);
}
