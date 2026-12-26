/**
 * INFINITO and BABEL: the goal, the clock and the free letters depend on
 * how many play. Two heads think more than one: alone the goal is a little
 * lower, two play the table's; from three on it climbs with each player,
 * the clock is a little shorter and fewer letters come for free (December
 * 2026: five people find some 85–90 % of a board, and the goal only went
 * up 5). A group stays a bit easier than two, never harder.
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

/** Points of % the goal moves: alone −5, two 0, then more with each one */
export const groupGoalDelta = (players: number) =>
  players <= 1 ? -5
  : players === 2 ? 0
  : players === 3 ? 6
  : players === 4 ? 10
  : players === 5 ? 14
  : players <= 7 ? 17
  : 20;

/** No group's goal goes past this % of the board */
export const GROUP_GOAL_MAX = 90;

/** The round's clock × this (what cards, rules or carried seconds add stays
 *  whole) */
export const groupTimeFactor = (players: number) =>
  players <= 2 ? 1
  : players === 3 ? 0.95
  : players === 4 ? 0.92
  : players === 5 ? 0.9
  : players <= 7 ? 0.87
  : 0.85;

/** Share of the hints a group gets: many heads need far fewer (a table of
 *  five had the floors done for them). INFINITO and BABEL */
export const hintShare = (players: number) =>
  players <= 2 ? 1 : players === 3 ? 0.75 : players === 4 ? 0.6 : players === 5 ? 0.5 : players <= 7 ? 0.4 : 0.3;

/** Of something given `n` at a time, how many for the group (never none) */
export const shareOf = (n: number, share: number) => (n <= 0 ? 0 : Math.max(1, Math.round(n * share)));

/** Of a thing given with each of these (`before` so far, `more` now): how
 *  many are given now, so that all in all it is the share */
export const shareStep = (before: number, more: number, share: number) =>
  Math.floor((before + more) * share + 1e-9) - Math.floor(before * share + 1e-9);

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
