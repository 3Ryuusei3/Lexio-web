import useBabelStore from "../../store/useBabelStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";

/** Room: the captain's name (null when there is none yet) */
export default function useCaptainName(): string | null {
  const captainId = useBabelStore((s) => s.captainId);
  return useRoomRealtimeStore(
    (s) => s.players.find((p) => p.id === captainId)?.name ?? null,
  );
}
