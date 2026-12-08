/**
 * A room's round is over: what a phone shows (the last round's words, with
 * who found each one) and the screen it goes to. The database's room state
 * says so (useRoomSync), but it comes a moment after the host's own run
 * (BABEL, INFINITO): the phones leave the round with whichever comes first.
 */
import useGameStore from "../store/useGameStore";
import { useRoomRealtimeStore, type RtCorrectWord } from "./roomRealtime";
import type Word from "../types/Word";

export function buildLastLevelWords(possible: string[], correct: RtCorrectWord[]): Word[] {
  const byWord = new Map(correct.map((c) => [c.word, c]));
  return possible.map((word) => {
    const c = byWord.get(word);
    return c
      ? ({ word, guessed: true, guessedByName: c.player_name } as Word)
      : { word, guessed: false };
  });
}

/** A phone in a round: the host's run says it's over, so it goes on now
 *  (the room's state, when it comes, only completes the words) */
export function endRoundOnPhone(target: "lobby" | "lost") {
  const s = useGameStore.getState();
  if (s.players !== "multi" || s.role !== "player" || s.mode !== "game") return;
  const rt = useRoomRealtimeStore.getState();
  const roundId = rt.round?.id;
  const correct = roundId ? (rt.wordsByRound[roundId] ?? []) : [];
  s.setLastLevelWords(buildLastLevelWords(s.possibleWords, correct));
  s.setLastRoundPoints(0);
  s.setMode(target);
}
