import useGameStore from "../store/useGameStore";
import useBabelStore from "../store/useBabelStore";
import useFiestaStore from "../store/useFiestaStore";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { passLeader } from "../realtime/roomLeader";
import { sendBabelAction } from "../modes/babel/room";
import { fiestaCaptain, passFiestaCaptain } from "../modes/fiesta/room";

/** BABEL's captain or FIESTA's host with the remote (undefined: the other
 *  modes, that only have the room's leader) */
export function useModeCaptain(): number | null | undefined {
  const mode = useGameStore((s) => s.gameMode);
  const babelCaptain = useBabelStore((s) => s.captainId);
  const players = useRoomRealtimeStore((s) => s.players);
  const fiestaHost = useFiestaStore((s) => fiestaCaptain(s, players));
  return mode === "babel" ? babelCaptain : mode === "fiesta" ? fiestaHost : undefined;
}

/**
 * Who has the room's crown (BABEL's captain, FIESTA's host with the remote,
 * and in the other modes whoever leads: realtime/roomLeader) and how to
 * change it, in the waiting room and once the game is on: the room's main
 * device can, and so can whoever has it now, from their phone. `mode` is null
 * out of a room, or while the host (an older app) doesn't say who leads.
 */
export default function useRoomCaptain() {
  const gameMode = useGameStore((s) => (s.players === "multi" ? s.gameMode : null));
  const isHost = useGameStore((s) => s.role === "host");
  const myId = useGameStore((s) => s.playerId);
  const leaderId = useRoomRealtimeStore((s) => s.leaderId);
  const own = useModeCaptain();
  const captainId = own === undefined ? leaderId : own;
  const mode = own === undefined && leaderId === null ? null : gameMode;
  const change = (id: number) => {
    if (id === captainId) return;
    if (mode === "babel") sendBabelAction({ type: "captain", id });
    else if (mode === "fiesta") passFiestaCaptain(id);
    else passLeader(id);
  };
  return {
    mode,
    captainId,
    canChange: mode !== null && (isHost || (captainId !== null && captainId === myId)),
    change,
  };
}
