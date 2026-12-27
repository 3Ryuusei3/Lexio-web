import { useState, useEffect, useRef } from "react";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";

import { getMostCommonLetter } from "../utils";

import { getLanguageConstants, LEVELS_TO_ADVANCE } from "../constant";

import ShuffledWordObjectType from "../types/ShuffledWordObject";
import Mechanics from "../types/Mechanics";
import Word from "../types/Word";

import shuffleSound from "../assets/sounds/shuffle.mp3";
import { playSound, preloadSound } from "../utils/sound";
import { usePlayLanguage } from "../i18n/playLanguage";

const createLetterObject = (
  word: string,
  gameMechanics: Mechanics,
  fakeLetter: string,
  hiddenLetterIndex: number,
  possibleWords: string[],
  lastLevelWords: Word[],
  levelsToAdvance: number,
  stillLetterIndex: number,
  fakeLetterIndex: number,
  finalStillPosition: number,
  initialDarkIndex: number,
  lightningIndex: number,
  xIndex: number,
) => {
  const mostCommonLetter = getMostCommonLetter(
    possibleWords,
    lastLevelWords,
    levelsToAdvance,
  );

  let commonLetterFlags =
    levelsToAdvance === LEVELS_TO_ADVANCE.FIVE_STAR
      ? 2
      : levelsToAdvance === LEVELS_TO_ADVANCE.THREE_STAR
        ? 1
        : 0;

  const letterObject = word.split("").map((letter, index) => {
    const shouldBeCommon =
      commonLetterFlags > 0 &&
      mostCommonLetter.includes(letter) &&
      index !== hiddenLetterIndex;

    if (shouldBeCommon) {
      commonLetterFlags--;
    }

    return {
      letter,
      isFake: false,
      isHidden: index === hiddenLetterIndex,
      isDark: gameMechanics.dark && index === initialDarkIndex,
      isCommon: shouldBeCommon,
      isStill: gameMechanics.still && index === stillLetterIndex,
      isMirrored: gameMechanics.mirrored,
      isLightning: !!gameMechanics.lightning && index === lightningIndex,
      isLexioX: index === xIndex,
    };
  });

  if (gameMechanics.fake) {
    const insertIndex = fakeLetterIndex;

    letterObject.splice(insertIndex, 0, {
      letter: fakeLetter,
      isFake: true,
      isHidden: false,
      isDark: gameMechanics.dark && insertIndex === initialDarkIndex,
      isCommon: false,
      isStill: gameMechanics.still && insertIndex === stillLetterIndex,
      isMirrored: gameMechanics.mirrored,
      isLightning: false,
      isLexioX: false,
    });
  }

  const shuffledLetters = [...letterObject];

  if (gameMechanics.still) {
    const stillLetters = shuffledLetters.filter((letter) => letter.isStill);
    if (stillLetters.length > 1) {
      let foundFirst = false;
      shuffledLetters.forEach((letter) => {
        if (letter.isStill && !foundFirst) {
          foundFirst = true;
        } else if (letter.isStill) {
          letter.isStill = false;
        }
      });
    }
  }

  if (gameMechanics.still && finalStillPosition >= 0) {
    const stillLetterObj = shuffledLetters.find((letter) => letter.isStill);

    if (stillLetterObj) {
      const stillLetterCurrentIndex = shuffledLetters.findIndex(
        (letter) => letter.isStill,
      );
      shuffledLetters.splice(stillLetterCurrentIndex, 1);

      for (let i = shuffledLetters.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledLetters[i], shuffledLetters[j]] = [
          shuffledLetters[j],
          shuffledLetters[i],
        ];
      }

      shuffledLetters.splice(finalStillPosition, 0, stillLetterObj);
    }
  } else if (!gameMechanics.still) {
    for (let i = shuffledLetters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledLetters[i], shuffledLetters[j]] = [
        shuffledLetters[j],
        shuffledLetters[i],
      ];
    }
  }

  if (gameMechanics.dark) {
    shuffledLetters.forEach((letter) => (letter.isDark = false));

    const stillLetter = shuffledLetters.find((letter) => letter.isStill);
    const wasStillLetterOriginallyDark =
      gameMechanics.still && stillLetterIndex === initialDarkIndex;

    if (wasStillLetterOriginallyDark && stillLetter) {
      stillLetter.isDark = true;
    } else {
      let availableIndices = shuffledLetters.map((_, index) => index);
      if (gameMechanics.still && finalStillPosition >= 0) {
        availableIndices = availableIndices.filter(
          (index) => index !== finalStillPosition,
        );
      }

      if (availableIndices.length > 0) {
        const randomIndex =
          availableIndices[Math.floor(Math.random() * availableIndices.length)];
        shuffledLetters[randomIndex].isDark = true;
      }
    }
  }

  return shuffledLetters;
};

const useShuffledWord = (
  word: string,
  gameMechanics: Mechanics,
  intervalTime: number,
  shouldShuffle: boolean,
  possibleWords: string[],
  lastLevelWords: Word[],
  levelsToAdvance: number,
  volume: number,
  /** INFINITO arcade: one tile is the X (LEXIO bar) */
  withXTile = false,
) => {
  const playLanguage = usePlayLanguage();
  const { LETTERS } = getLanguageConstants(playLanguage);
  const { level, hiddenLetterIndex } = useGameFields("level", "hiddenLetterIndex");

  const [shuffledWordObject, setShuffledWordObject] = useState<
    ShuffledWordObjectType[]
  >([]);
  const [initialShuffledWord, setInitialShuffledWord] = useState<string[]>([]);
  const [fakeLetter, setFakeLetter] = useState<string>("");
  const [initialDarkIndex, setInitialDarkIndex] = useState<number>(0);
  const [stillLetterIndex, setStillLetterIndex] = useState<number>(-1);
  const [fakeLetterIndex, setFakeLetterIndex] = useState<number>(-1);
  const [finalStillPosition, setFinalStillPosition] = useState<number>(-1);
  const [lightningIndex, setLightningIndex] = useState<number>(-1);
  const [xIndex, setXIndex] = useState<number>(-1);
  const volumeRef = useRef(volume);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    if (initialShuffledWord.length === 0) {
      const shuffledArray = word.split("").sort(() => Math.random() - 0.5);
      setInitialShuffledWord(shuffledArray);
    }

    if (fakeLetter === "") {
      let newFakeLetter;
      do {
        newFakeLetter = LETTERS[Math.floor(Math.random() * LETTERS.length)];
      } while (newFakeLetter === word[hiddenLetterIndex]);
      setFakeLetter(newFakeLetter);
    }

    let stillIndex = stillLetterIndex;
    if (gameMechanics.still && stillLetterIndex === -1) {
      stillIndex = Math.floor(Math.random() * word.length);
      setStillLetterIndex(stillIndex);
    }

    // RELÁMPAGO: one of the word's letters, never the hidden one nor the
    // stuck one (each tile keeps a single look)
    let lightIndex = lightningIndex;
    if (gameMechanics.lightning && lightningIndex === -1 && word.length > 0) {
      const free = word
        .split("")
        .map((_, i) => i)
        .filter(
          (i) =>
            !(gameMechanics.hidden && i === hiddenLetterIndex) &&
            !(gameMechanics.still && i === stillIndex),
        );
      if (free.length > 0) {
        lightIndex = free[Math.floor(Math.random() * free.length)];
        setLightningIndex(lightIndex);
      }
    }

    // INFINITO arcade: the X tile, on a letter with no other look
    if (withXTile && xIndex === -1 && word.length > 0) {
      const free = word
        .split("")
        .map((_, i) => i)
        .filter(
          (i) =>
            !(gameMechanics.hidden && i === hiddenLetterIndex) &&
            !(gameMechanics.still && i === stillIndex) &&
            i !== lightIndex,
        );
      if (free.length > 0) setXIndex(free[Math.floor(Math.random() * free.length)]);
    }

    if (gameMechanics.fake && fakeLetterIndex === -1) {
      setFakeLetterIndex(Math.floor(Math.random() * word.length));
    }

    if (gameMechanics.dark && initialDarkIndex === 0) {
      const totalLength = word.length + (gameMechanics.fake ? 1 : 0);
      setInitialDarkIndex(Math.floor(Math.random() * totalLength));
    }

    if (gameMechanics.still && finalStillPosition === -1) {
      let position;
      if (gameMechanics.fake) {
        const totalLetters = word.length + 1;
        position = Math.floor(Math.random() * totalLetters);
      } else {
        position = Math.floor(Math.random() * word.length);
      }
      setFinalStillPosition(position);
    }

    const initialLetterObject = createLetterObject(
      word,
      gameMechanics,
      fakeLetter,
      hiddenLetterIndex,
      possibleWords,
      lastLevelWords,
      levelsToAdvance,
      stillLetterIndex,
      fakeLetterIndex,
      finalStillPosition,
      initialDarkIndex,
      lightningIndex,
      xIndex,
    );
    setShuffledWordObject(initialLetterObject);

    if (!shouldShuffle) return;

    const shuffleAndAddLetter = () => {
      const letterObject = createLetterObject(
        word,
        gameMechanics,
        fakeLetter,
        hiddenLetterIndex,
        possibleWords,
        lastLevelWords,
        levelsToAdvance,
        stillLetterIndex,
        fakeLetterIndex,
        finalStillPosition,
        initialDarkIndex,
        lightningIndex,
        xIndex,
      );
      setShuffledWordObject(letterObject);

      // Mute shuffle for players in multiplayer
      const { players, role } = useGameStore.getState();
      const effectiveVol =
        players === "multi" && role === "player" ? 0 : volumeRef.current;
      if (effectiveVol > 0) {
        // One element for the whole board (not a new one every shuffle)
        audio ??= new Audio(shuffleSound);
        audio.volume = effectiveVol;
        playSound(audio);
      }
    };

    let audio: HTMLAudioElement | null = null;
    preloadSound(shuffleSound);
    const interval = setInterval(shuffleAndAddLetter, intervalTime);
    return () => clearInterval(interval);
  }, [
    word,
    intervalTime,
    shouldShuffle,
    initialShuffledWord,
    fakeLetter,
    level,
    hiddenLetterIndex,
    initialDarkIndex,
    gameMechanics,
    lastLevelWords,
    levelsToAdvance,
    possibleWords,
    stillLetterIndex,
    fakeLetterIndex,
    finalStillPosition,
    lightningIndex,
    xIndex,
    withXTile,
    LETTERS,
  ]);

  return shuffledWordObject;
};

export default useShuffledWord;
