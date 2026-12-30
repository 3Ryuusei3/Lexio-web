import { useEffect, useState } from "react";

/** Before each piece: the words' box, the sum's and the game's score; and
 *  what the score takes to count up (atoms/CountUp) */
const WAITS = [120, 480, 480, 560];

/**
 * A level's or a floor's points (INFINITO, BABEL), one box after another, in
 * reading order: the words, the sum and the game's score. Each comes in
 * whole, with all its words or numbers, and only the score counts up. (Asked
 * for by the user, twice: boxes that were there with gaps, filled in line by
 * line, looked odd and took too long.)
 */
export default function usePointsReveal({
  instant = false,
  wait = false,
}: {
  /** Looked at again: all there at once */
  instant?: boolean;
  /** Something is still over the screen (BABEL's tower) */
  wait?: boolean;
}) {
  const [step, setStep] = useState(instant ? WAITS.length : 0);
  const [skipped, setSkipped] = useState(instant);
  const done = step >= WAITS.length;
  useEffect(() => {
    if (done || wait) return;
    const id = setTimeout(() => setStep((n) => n + 1), WAITS[step]);
    return () => clearTimeout(id);
  }, [step, done, wait]);
  const skip = () => {
    setSkipped(true);
    setStep(WAITS.length);
  };
  return {
    wordsIn: step >= 1,
    sheetIn: step >= 2,
    scoreIn: step >= 3,
    /** How many of the two that sound: the sum and the score */
    sounds: Math.min(2, Math.max(0, step - 1)),
    done,
    skipped,
    skip,
  };
}
