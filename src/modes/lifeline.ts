/**
 * SALVAVIDAS (INFINITO and BABEL; asked for by the user, December 2026): with
 * LIFELINE_MS left on the round's clock and its goal not reached, a few of
 * the missing words show one letter more, more words on a bigger board. Once a
 * round, and only then: whoever has the goal already doesn't need it.
 */
import { byBoardSize } from "../utils/boardSize";
import { sfx } from "../utils/sfx";
import { pickStartHint, type Hint } from "./arcade/lexio";

export const LIFELINE_MS = 12000;
/** Words it starts: on the smallest board, on the biggest */
export const LIFELINE_WORDS = { min: 3, max: 6 } as const;
export const lifelineWords = (boardWords: number) => byBoardSize(LIFELINE_WORDS.min, LIFELINE_WORDS.max, boardWords);

export const lifelineDue = (timeLeftMs: number, goalReached: boolean) =>
  !goalReached && timeLeftMs > 0 && timeLeftMs <= LIFELINE_MS;

/** One letter of `n` missing words, as they start: the first one, or the next
 *  not shown yet (two were too much help: the user). First the words whose
 *  start isn't on view, the shortest ones before (the quickest to finish).
 *  Never a secret letter (`banned`) */
export function pickLifeline(missing: string[], shown: Hint[], n: number, banned?: ReadonlySet<string>): Hint[] {
  const started = (w: string) => Number(shown.some((h) => h.word === w && h.index === 0));
  return [...missing]
    .sort((a, b) => started(a) - started(b) || a.length - b.length || a.localeCompare(b))
    .flatMap((w) => pickStartHint([w], shown, Math.random, banned) ?? [])
    .slice(0, n);
}

/** Its sound: the sign on the clock (RoundTimer) and the letters say the rest */
export const lifelineSound = () => sfx("goldHints", { volume: 0.7, rate: 0.85 });
