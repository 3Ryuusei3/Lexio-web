import { useEffect } from "react";

import { runsOfRoom } from "../realtime/hostRun";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { loadRoomSession } from "../realtime/roomSession";
import { isOpenRoomState, saveRoomRun, type HostRunData } from "../services/multiplayer";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";

const SAVE_MS = 30_000;
/** Nothing new: it still says the room is being played (the server offers it
 *  to the account's other devices after 150 s without a word) */
const ALIVE_MS = 60_000;

/**
 * Host with an account: what only its device knows of the game (the run, the
 * party, its level) also on the server, so it can go on from another browser
 * (useRejoinStore). When the room changes screen and every 30 s if it changed.
 */
export default function useHostRunBackup() {
  const account = useAuthStore((s) => s.status === "account");
  const isHost = useGameStore((s) => s.players === "multi" && s.role === "host");
  const code = useGameStore((s) => s.roomCode);
  const state = useRoomRealtimeStore((s) => (s.room?.code === code ? s.room.state : null));
  const active = account && isHost && !!code && state !== "room" && isOpenRoomState(state);

  useEffect(() => {
    if (!active) return;
    let sent = "";
    let sentAt = 0;
    let stopped = false;
    const save = async () => {
      const session = loadRoomSession(code);
      if (stopped || !session) return;
      const { savedAt: _savedAt, ...rest } = session;
      void _savedAt;
      const data: HostRunData = { session: rest, runs: runsOfRoom(code) };
      const key = JSON.stringify(data);
      const changed = key !== sent;
      if (!changed && Date.now() - sentAt < ALIVE_MS) return;
      sentAt = Date.now();
      try {
        if (await saveRoomRun(code, changed ? data : null)) sent = key;
        else stopped = true;
      } catch {
        /* no network: the next one */
      }
    };
    // (the run's own save comes a moment after the change of screen)
    const first = setTimeout(() => void save(), 1500);
    const interval = setInterval(() => void save(), SAVE_MS);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [active, code, state]);
}
