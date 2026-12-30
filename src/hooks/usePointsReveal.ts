import { useEffect, useState } from "react";

import { afterFanfare } from "./useTallySound";

/** Before the words, once the screen is there */
const START_MS = 250;
/** Each word after the one before, and how long one takes (pointsWords.scss:
 *  `points-in`) */
const WORD_MS = 28;
const WORD_IN_MS = 240;
/** All the words in: a moment to look at them */
const LOOK_MS = 200;
/** The sum's box comes in (pointsWords.scss: `sheet-in`) */
const SHEET_MS = 320;

const START = -2;
const WORDS = -1;

/**
 * A level's or a floor's points (INFINITO, BABEL), one thing at a time: first
 * the box of the words, with each one coming in; once they are all there, the
 * box of the sum, and then its lines one by one with their sounds. (Asked for
 * by the user: both boxes were there from the start, empty, and the sum was
 * counting, and sounding, while the words came in.)
 */
export default function usePointsReveal({
  words,
  steps,
  stepMs,
  instant = false,
  wait = false,
}: {
  /** How many words come in */
  words: number;
  /** The sum's lines, its total included */
  steps: number;
  /** Between two lines */
  stepMs: number;
  /** Looked at again: all there at once */
  instant?: boolean;
  /** Something is still over the screen (BABEL's tower) */
  wait?: boolean;
}) {
  const [step, setStep] = useState(instant ? steps : START);
  const [skipped, setSkipped] = useState(instant);
  const done = step >= steps;
  useEffect(() => {
    if (done || wait) return;
    const next = () => setStep((n) => n + 1);
    // (the sum sounds: it waits for the round's fanfare to pass; the words,
    // silent, come in under it)
    if (step === WORDS) return afterFanfare(words * WORD_MS + WORD_IN_MS + LOOK_MS, next);
    const id = setTimeout(next, step === START ? START_MS : step === 0 ? SHEET_MS : stepMs);
    return () => clearTimeout(id);
  }, [step, done, wait, words, stepMs]);
  const skip = () => {
    setSkipped(true);
    setStep(steps);
  };
  return {
    /** The words are coming in, or there */
    wordsIn: step >= WORDS,
    /** The sum's box is there */
    sheetIn: step >= 0,
    /** How many of its lines */
    shown: Math.max(0, step),
    done,
    skipped,
    skip,
  };
}
