import Word from "../types/Word";

import { LEVELS_TO_ADVANCE } from "../constant";

const generateRandomRoomCode = () =>{
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  const charactersLength = characters.length;
  for (let i = 0; i < 6; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }
  return result.toUpperCase();
}

/**
 * Player / group names: uppercase A-Z, digits and common symbols that the
 * display font draws, Ñ too (accents lose their mark, spaces become "_",
 * anything else is dropped), 3-12 characters with at least 3 letters/digits.
 */
const NAME_SYMBOLS = "_-.,!?*#@&+$%~()";
const NAME_DROP = /[^A-ZÑ0-9_\-.,!?*#@&+$%~()]/g;
const NAME_VALID = /^[A-ZÑ0-9_\-.,!?*#@&+$%~()]{3,12}$/;

const sanitizePlayerName = (raw: string) =>
  raw
    .toUpperCase()
    .normalize("NFD")
    // (the Ñ whole again: it stays)
    .replace(/N\u0303/g, "\u00d1")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_")
    .replace(NAME_DROP, "")
    .slice(0, 12);

/** Letters and digits only: names that differ just in symbols ("PEPE",
 *  "PE-PE", "PEPE!") share it, so they count as the same name. Ñ counts as
 *  N, as in the database (name_key): PEÑA and PENA are the same name */
const playerNameKey = (name: string) => name.replace(/Ñ/g, "N").replace(/[^A-Z0-9]/g, "");

const isValidPlayerName = (name: string) =>
  NAME_VALID.test(name) && playerNameKey(name).length >= 3;

const calculateProbability = (
  level: number,
  range: {
    START: {
      LEVEL: number;
      PERCENTAGE: number;
    },
    END: {
      LEVEL: number;
      PERCENTAGE: number;
    }
  }
): number => {
  if (level < range.START.LEVEL) return range.START.PERCENTAGE;
  if (level > range.END.LEVEL) return range.END.PERCENTAGE;

  const levelProgress = (level - range.START.LEVEL) / (range.END.LEVEL - range.START.LEVEL);
  const percentageRange = range.END.PERCENTAGE - range.START.PERCENTAGE;
  return Math.floor(range.START.PERCENTAGE + (levelProgress * percentageRange));
};

const getMostCommonLetter = (possibleWords: string[], lastLevelWords: Word[], levelsToAdvance: number) => {
  const doesHighlightCommonLetters = levelsToAdvance >= LEVELS_TO_ADVANCE.THREE_STAR;
  if (!doesHighlightCommonLetters || lastLevelWords.length <= 1) return [];

  const letterFrequency: { [key: string]: number } = {};
  possibleWords.forEach(word => {
    word.split('').forEach(letter => {
      letterFrequency[letter] = (letterFrequency[letter] || 0) + 1;
    });
  });

  const mostCommonLetters = Object.entries(letterFrequency)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(entry => entry[0]);

  return mostCommonLetters;
}

const getThisWeekDateRange = () => {
  const now = new Date();
  const currentDay = now.getDay()
  const daysSinceMonday = currentDay === 0 ? 6 : currentDay - 1;

  const monday = new Date(now);
  monday.setDate(now.getDate() - daysSinceMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const formatDate = (date: Date) => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}`;
  };

  return {
    formatted: `${formatDate(monday)}-${formatDate(sunday)}`,
    start: monday.toISOString(),
    end: sunday.toISOString()
  };
}

const getDictionaryUrl = (word: string, language: string): string => {
  if (language === "en") {
    return `https://www.merriam-webster.com/dictionary/${word.toLowerCase()}`;
  }
  return `https://dle.rae.es/${word}`;
};

const countLetters = (word: string): { [key: string]: number } => {
  return word.split("").reduce((acc: { [key: string]: number }, letter: string) => {
    acc[letter] = (acc[letter] || 0) + 1;
    return acc;
  }, {});
};

const canFormWord = (
  wordCount: { [key: string]: number },
  lettersCount: { [key: string]: number },
): boolean => {
  return Object.keys(wordCount).every((key) => (lettersCount[key] || 0) >= wordCount[key]);
};

export {
  generateRandomRoomCode,
  isValidPlayerName,
  sanitizePlayerName,
  playerNameKey,
  NAME_SYMBOLS,
  calculateProbability,
  getMostCommonLetter,
  getThisWeekDateRange,
  getDictionaryUrl,
  countLetters,
  canFormWord,
};
