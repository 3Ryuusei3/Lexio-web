import type { KeyboardEvent } from "react";

import { answerFx } from "../utils/answerFx";
import { sfx } from "../utils/sfx";

/** Enter on a word: sends it and shows (and, unless `quiet`, sounds) how it
 *  went. The hit sound is the word list's, as the word turns found. */
export default function useInputResponse(
  possibleWords: string[],
  inputWord: string,
  correctWords: string[],
  handleKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void,
  quiet = false,
) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    handleKeyDown(event);
    // (Enter on an empty field is a command, climb or finish: not a word)
    const word = inputWord.trim();
    if (event.key !== "Enter" || !word) return;
    if (!possibleWords.includes(word)) {
      answerFx(input, word, "wrong");
      if (!quiet) sfx("wrong");
    } else if (correctWords.includes(word)) {
      answerFx(input, word, "repeated");
      if (!quiet) sfx("repeat");
    } else answerFx(input, word, "ok");
  };
}
