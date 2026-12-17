import { useEffect, useState } from "react";

import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { roomHostId, roomVoters, voteWinner } from "./controller";
import { canSteer } from "./room";

/**
 * Room vote (the cards after a floor, the event's rewards): everyone votes,
 * the captain and the host too. It closes when everyone voted or, after
 * VOTE_MS, when the captain (or the host) says so: the most voted wins, a
 * tie is the host's vote.
 */
export default function useRoomVote(votes: Record<string, string>, options: readonly string[]) {
  const multi = useBabelStore((s) => s.multi);
  const voteEndsAt = useBabelStore((s) => s.voteEndsAt);
  const myId = useGameStore((s) => s.playerId);
  // (who's in the room: read here so the count follows it)
  useRoomRealtimeStore((s) => s.players);
  useRoomRealtimeStore((s) => s.online);
  const [now, setNow] = useState(Date.now());
  // Only the moment the vote can be closed matters: one timer, not a tick
  useEffect(() => {
    if (!multi) return;
    setNow(Date.now());
    const wait = voteEndsAt - Date.now();
    if (wait <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), wait + 20);
    return () => clearTimeout(id);
  }, [multi, voteEndsAt]);

  const voters = multi ? roomVoters() : [];
  const everyoneVoted = voters.length > 0 && voters.every((p) => votes[String(p.id)]);
  return {
    myVote: myId !== null ? votes[String(myId)] : undefined,
    countFor: (id: string) => Object.values(votes).filter((v) => v === id).length,
    canClose: multi && canSteer() && (everyoneVoted || now >= voteEndsAt),
    /** What wins now (none: nobody voted, or a tie the host didn't break) */
    leading: multi ? voteWinner(votes, options, roomHostId()) : null,
  };
}
