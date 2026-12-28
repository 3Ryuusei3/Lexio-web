/**
 * SALVAVIDAS (INFINITO and BABEL; asked for by the user, December 2026): with
 * LIFELINE_MS left on the round's clock and its goal not reached, a few of
 * the missing words show how they start, more on a bigger board. Once a
 * round, and only then: whoever has the goal already doesn't need it.
 */
import { byBoardSize } from "../utils/boardSize";
import { sfx } from "../utils/sfx";
import { allowedHints, pickStartHint, pickWordStarts, type Hint } from "./arcade/lexio";

export const LIFELINE_MS = 15000;
/** Words it starts: on the smallest board, on the biggest */
export const LIFELINE_WORDS = { min: 3, max: 6 } as const;
export const lifelineWords = (boardWords: number) => byBoardSize(LIFELINE_WORDS.min, LIFELINE_WORDS.max, boardWords);

export const lifelineDue = (timeLeftMs: number, goalReached: boolean) =>
  !goalReached && timeLeftMs > 0 && timeLeftMs <= LIFELINE_MS;

/** The first two letters of `n` missing words, the shortest first (the
 *  quickest to finish); when there aren't so many without them, one letter
 *  more of the others. Never a secret letter (`banned`) */
export function pickLifeline(missing: string[], shown: Hint[], n: number, banned?: ReadonlySet<string>): Hint[] {
  const out = allowedHints(pickWordStarts(missing, shown, n), banned);
  const helped = new Set(out.map((h) => h.word));
  while (helped.size < Math.min(n, missing.length)) {
    const h = pickStartHint(
      missing.filter((w) => !helped.has(w)),
      [...shown, ...out],
      Math.random,
      banned,
    );
    if (!h) break;
    out.push(h);
    helped.add(h.word);
  }
  return out;
}

/** Its sound: the sign on the clock (RoundTimer) and the letters say the rest */
export const lifelineSound = () => sfx("goldHints", { volume: 0.7, rate: 0.85 });
