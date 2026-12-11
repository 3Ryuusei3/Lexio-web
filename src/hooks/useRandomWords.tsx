import { useEffect } from "react";

import { recentWords, rememberBoard } from "../utils/recentWords";
import useGameStore from "../store/useGameStore";
import useLanguageWords from "./useLanguageWords";

import Difficulty from "../types/Difficulty";

import { getLanguageConstants } from "../constant";
import { useActiveMode, useLevelConfig } from "../modes";

import { canFormWord, countLetters, pickBoard } from "../utils/pickBoard";
import { usePlayLanguage } from "../i18n/playLanguage";

const useRandomWords = (
  difficulty: Difficulty = "hard",
  skipGeneration: boolean = false,
) => {
  const playLanguage = usePlayLanguage();
  const {
    setRandomWord,
    setPossibleWords,
    level,
    setHiddenLetterIndex,
    previousRoundsWords,
    dailyChallengeWord,
    players,
    role,
  } = useGameStore();
  const mode = useActiveMode();
  const { words, easyWords } = useLanguageWords(difficulty);
  const { board } = useLevelConfig(level);

  useEffect(() => {
    if (words && words.length > 0) {
      if (players === "multi" && role === "player") {
        return;
      }

      if (skipGeneration) {
        return;
      }

      // Daily challenge: the day's word
      if (mode.id === "daily") {
        if (!dailyChallengeWord) {
          return;
        }

        const word = dailyChallengeWord;
        const wordCount = countLetters(word);
        const filteredWords = words.filter(
          (w) =>
            w.length >= board.wordLength[0] && w.length <= board.wordLength[1],
        );
        const possibleWordsList = filteredWords.filter((w) =>
          canFormWord(countLetters(w), wordCount),
        );

        possibleWordsList.sort(
          (a, b) => a.length - b.length || a.localeCompare(b),
        );

        setRandomWord(word);
        setPossibleWords(possibleWordsList);
        setHiddenLetterIndex(Math.floor(Math.random() * word.length));
        return;
      }

      // Board of this level, as the mode's BoardSpec says
      const { RARE_LETTERS } = getLanguageConstants(playLanguage);
      const { word, possibleWords: possibleWordsList } = pickBoard({
        words,
        easyWords,
        board,
        rareLetters: RARE_LETTERS,
        previousRoundsWords,
        // (words seen lately, any mode, any game: fresh boards first)
        seenWords: recentWords(),
      });
      rememberBoard(word, possibleWordsList);

      setRandomWord(word);
      setPossibleWords(possibleWordsList);
      setHiddenLetterIndex(Math.floor(Math.random() * word.length));
    }
  }, [
    words,
    easyWords,
    level,
    board,
    setRandomWord,
    setPossibleWords,
    setHiddenLetterIndex,
    difficulty,
    playLanguage,
    previousRoundsWords,
    dailyChallengeWord,
    mode,
    players,
    role,
    skipGeneration,
  ]);
};

export default useRandomWords;
