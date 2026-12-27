import { useEffect } from "react";

import { recentWords, rememberBoard } from "../utils/recentWords";
import useGameFields from "../store/useGameFields";
import useLanguageWords from "./useLanguageWords";

import Difficulty from "../types/Difficulty";

import { getLanguageConstants } from "../constant";
import { useActiveMode, useLevelConfig } from "../modes";

import { pickBoard } from "../utils/pickBoard";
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
    dailyBoard,
    players,
    role,
  } = useGameFields(
    "setRandomWord",
    "setPossibleWords",
    "level",
    "setHiddenLetterIndex",
    "previousRoundsWords",
    "dailyBoard",
    "players",
    "role",
  );
  const mode = useActiveMode();
  const { words, easyWords } = useLanguageWords(difficulty);
  const { board } = useLevelConfig(level);

  useEffect(() => {
    // Daily challenge: the day's board (no dictionary needed)
    if (mode.id === "daily") {
      if (!dailyBoard || skipGeneration || players === "multi") return;
      setRandomWord(dailyBoard.word);
      setPossibleWords(dailyBoard.words);
      setHiddenLetterIndex(dailyBoard.hidden ?? 0);
      rememberBoard(dailyBoard.word, dailyBoard.words);
      return;
    }

    if (words && words.length > 0) {
      if (players === "multi" && role === "player") {
        return;
      }

      if (skipGeneration) {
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
    dailyBoard,
    mode,
    players,
    role,
    skipGeneration,
  ]);
};

export default useRandomWords;
