import useGameStore from "../store/useGameStore";
import useBabelStore from "../store/useBabelStore";
import useFiestaStore from "../store/useFiestaStore";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { sendBabelAction } from "../modes/babel/room";
import { fiestaCaptain, passFiestaCaptain } from "../modes/fiesta/room";

/**
 * Who leads the room (BABEL's captain, FIESTA's host with the remote) and
 * how to change it, in the waiting room and once the game is on: the room's
 * main device can, and so can whoever has it now, from their phone.
 * The other modes have nobody: `mode` is null.
 */
export default function useRoomCaptain() {
  const mode = useGameStore((s) =>
    s.players === "multi" && (s.gameMode === "babel" || s.gameMode === "fiesta") ? s.gameMode : null,
  );
  const isHost = useGameStore((s) => s.role === "host");
  const myId = useGameStore((s) => s.playerId);
  const babelCaptain = useBabelStore((s) => s.captainId);
  const players = useRoomRealtimeStore((s) => s.players);
  const fiestaHost = useFiestaStore((s) => fiestaCaptain(s, players));
  const captainId = mode === "babel" ? babelCaptain : mode === "fiesta" ? fiestaHost : null;
  const change = (id: number) => {
    if (id === captainId) return;
    if (mode === "babel") sendBabelAction({ type: "captain", id });
    else if (mode === "fiesta") passFiestaCaptain(id);
  };
  return {
    mode,
    captainId,
    canChange: mode !== null && (isHost || (captainId !== null && captainId === myId)),
    change,
  };
}
