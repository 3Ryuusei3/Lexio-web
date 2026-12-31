/**
 * Each floor's words with what they gave, for its summary from the tower
 * (BabelFloorWindow). The run only carries the last floor's: these stay on
 * this device alone, so neither the room's messages nor the database grow.
 * A floor played on another device just has no words to show.
 */
import { useEffect } from "react";
import { create } from "zustand";

import type Word from "../../types/Word";
import type { WordScores } from "../../types/WordScore";
import type { OwnedCard } from "./cards";
import type { FloorResult } from "./economy";
import useBabelStore from "../../store/useBabelStore";

export interface FloorWords {
  /** The floor they are from (`signOf`) */
  sign: string;
  words: Word[];
  scores: WordScores;
  /** The cards as they were then (improved later, they'd say more) */
  cards: OwnedCard[];
}

const KEY = "woses-babel-floors";

/** What tells a floor from the same one of another run (what the event adds
 *  to it later doesn't change it) */
export const signOf = (r: FloorResult) =>
  [r.floor, r.wordsFound, r.timeLeft, r.goal, r.pointsFrom?.base, r.scoreBefore].join(":");

const load = (): Record<number, FloorWords> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
};

/** By their place in the run's `results` */
export const useFloorWordsStore = create<{ floors: Record<number, FloorWords> }>()(() => ({ floors: load() }));

export function keepFloorWords(at: number, kept: FloorWords) {
  const { floors } = useFloorWordsStore.getState();
  // (a run's first floor: the last run's go)
  const next = at === 0 ? { 0: kept } : { ...floors, [at]: kept };
  useFloorWordsStore.setState({ floors: next });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* no room, or no storage: only until the page is closed */
  }
}

export const floorWordsOf = (floors: Record<number, FloorWords>, at: number, r: FloorResult) =>
  floors[at]?.sign === signOf(r) ? floors[at] : null;

/** The floor just played: its words are kept while its screen shows them (in
 *  a room, who found each one can come a moment later) */
export default function useKeepFloorWords(at: number, words: Word[], scores: WordScores, cards: OwnedCard[]) {
  const result = useBabelStore((s) => s.results[at]);
  useEffect(() => {
    if (!result || !words.length) return;
    const sign = signOf(result);
    const had = floorWordsOf(useFloorWordsStore.getState().floors, at, result);
    // (given up on a floor being played again: its last try's stay)
    if (had && !Object.keys(scores).length) return;
    // (looked at again later: the cards stay the ones it was played with)
    keepFloorWords(at, { sign, words, scores, cards: had?.cards ?? cards });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, result, words, scores]);
}
