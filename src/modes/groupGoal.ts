/**
 * INFINITO and BABEL: the goal depends on how many play. Two heads think
 * more than one: alone it is a little lower, two play the table's goal,
 * three a little higher, four or more higher still (points of %).
 *
 * In a room everyone counts the same players (the room's list, the host
 * when it plays): every screen gets the same goal without sending it. The
 * count is kept while a round is being played (someone coming in mid-round
 * waits for the next one and doesn't move the goal).
 */
import { useEffect } from "react";
import { create } from "zustand";

import useGameStore from "../store/useGameStore";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import useHostPlays from "../hooks/useHostPlays";

/** Points of % the goal moves: alone −5, two 0, three +2, four or more +5 */
export const groupGoalDelta = (players: number) =>
  players <= 1 ? -5 : players === 2 ? 0 : players === 3 ? 2 : 5;

/** Only these modes (the others keep their goals) */
export const GROUP_GOAL_MODES = ["arcade", "babel"];

const useGroupSizeStore = create<{ size: number | null }>(() => ({ size: null }));

/** How many play the game now (1 alone) */
export const groupSize = () => {
  const g = useGameStore.getState();
  if (g.players !== "multi") return 1;
  return useGroupSizeStore.getState().size ?? 1;
};

/** The goal's change for the game being played */
export const currentGroupGoalDelta = () => groupGoalDelta(groupSize());

/** The same, in React (re-renders when it changes) */
export const useGroupSize = () => {
  const multi = useGameStore((s) => s.players === "multi");
  const size = useGroupSizeStore((s) => s.size);
  return multi ? (size ?? 1) : 1;
};

/** Mounted once (GamePage): keeps the room's count of players */
export function useTrackGroupSize() {
  const multi = useGameStore((s) => s.players === "multi");
  const mode = useGameStore((s) => s.mode);
  const hostPlays = useHostPlays();
  const listed = useRoomRealtimeStore((s) => s.players.filter((p) => p.role === "player").length);
  const live = listed + (hostPlays ? 1 : 0);
  useEffect(() => {
    if (!multi) {
      useGroupSizeStore.setState({ size: null });
      return;
    }
    // (the room's list not there yet)
    if (live === 0) return;
    // During a round the count stays (unless it wasn't known: a reload)
    if (mode === "game" && useGroupSizeStore.getState().size !== null) return;
    useGroupSizeStore.setState({ size: live });
  }, [multi, mode, live]);
}
