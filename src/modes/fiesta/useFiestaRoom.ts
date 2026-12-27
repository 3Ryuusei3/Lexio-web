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
// The party's engine and games load only in a FIESTA room (not with the app).
// Every call goes through this one import, so they keep their order.
const controller = () => import("./controller");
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
  // Without a main screen the host is one more player
  const hostPlays = useGameStore((s) => s.hostPlays) && isHost;
  useFiestaSounds();

  // The party goes from the host to everyone
  useEffect(() => {
    if (!active) return;
    if (role !== "host") return startPlayerSync();
    // A reload keeps the host's party (same tab) and it goes on (after a
    // reset queued by the effect below, when the room changed)
    let stop: (() => void) | undefined;
    let cancelled = false;
    void controller().then((c) => {
      if (cancelled) return;
      restoreHostParty(roomCode);
      void c.resumeFiesta();
      stop = startHostSync(roomCode);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [active, role, roomCode]);

  // A new room (or leaving it): a fresh party
  useEffect(() => {
    if (!isFiesta) return;
    return () => void controller().then((c) => c.resetFiesta());
  }, [isFiesta, roomCode]);

  // Players of the room (a main screen doesn't play)
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const players = useMemo<FiestaPlayer[]>(
    () => rtPlayers.filter((p) => p.role === "player" || hostPlays).map((p) => ({ id: p.id, name: p.name, userId: p.user_id ?? null })),
    [rtPlayers, hostPlays],
  );

  // Host: the room's game began (after the countdown) → the party starts
  const phase = useFiestaStore((s) => s.phase);
  useEffect(() => {
    if (!isHost || screen !== "game" || phase !== "idle") return;
    void controller().then((c) => c.startFiesta(players, hostPlays));
  }, [isHost, screen, phase, players, hostPlays]);

  // Host: late joiners play from the next answer on
  useEffect(() => {
    if (isHost) void controller().then((c) => c.syncPlayers(players));
  }, [isHost, players]);

  // Host: whoever the party went on without plays again once connected
  const benched = useFiestaStore((s) => s.bench?.length > 0);
  const online = useRoomRealtimeStore((s) => s.online);
  useEffect(() => {
    if (!isHost || !benched) return;
    const ids = rtPlayers.filter((p) => online[`${p.role}:${p.id}`]).map((p) => p.id);
    if (ids.length) void controller().then((c) => c.syncOnline(ids));
  }, [isHost, benched, online, rtPlayers]);
}
