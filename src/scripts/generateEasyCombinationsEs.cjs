/**
 * Genera hasta 200 combinaciones (easy / es) desde easy.json:
 * - Palabras a adivinar: longitud 4–5, formables con las letras de una palabra base.
 * - Entre 4 y 8 palabras por combinación.
 * - Salida: palabras ordenadas + letras de la palabra base (array de caracteres).
 *
 * Run: node src/scripts/generateEasyCombinationsEs.cjs
 */

const fs = require("fs");
const path = require("path");

const dictionaryPath = path.join(__dirname, "../data/easy.json");
const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, "utf8"));
const WORDS = dictionary.words.map((w) => w.toUpperCase());

const MIN_WORD_LEN = 4;
const MAX_WORD_LEN = 5;
const MIN_WORDS = 4;
const MAX_WORDS = 8;
const MAX_COMBINATIONS = 200;
/** Longitud mínima/máxima de la palabra base (letras del tablero). */
const MIN_BASE_LEN = 4;
const MAX_BASE_LEN = 6;

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function countLetters(word) {
  return word.split("").reduce((acc, letter) => {
    acc[letter] = (acc[letter] || 0) + 1;
    return acc;
  }, {});
}

function canFormWord(wordCount, lettersCount) {
  for (const letter in wordCount) {
    if (!lettersCount[letter] || lettersCount[letter] < wordCount[letter]) {
      return false;
    }
  }
  return true;
}

function getPossibleWordsShort(baseWord) {
  const lettersCount = countLetters(baseWord);
  return WORDS.filter((w) => {
    if (w.length < MIN_WORD_LEN || w.length > MAX_WORD_LEN) return false;
    return canFormWord(countLetters(w), lettersCount);
  });
}

function sortWords(words) {
  return [...words].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

function main() {
  const baseCandidates = WORDS.filter(
    (w) => w.length >= MIN_BASE_LEN && w.length <= MAX_BASE_LEN,
  );
  const shuffledBases = shuffleArray(baseCandidates);

  const seen = new Set();
  const combinations = [];

  for (const baseWord of shuffledBases) {
    if (combinations.length >= MAX_COMBINATIONS) break;

    const possible = getPossibleWordsShort(baseWord);
    if (possible.length < MIN_WORDS || possible.length > MAX_WORDS) continue;

    const sorted = sortWords(possible);
    const key = sorted.join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    combinations.push({
      palabraBase: baseWord,
      palabras: sorted,
      letras: baseWord.split(""),
    });
  }

  const output = {
    schemaVersion: 1,
    difficulty: "easy",
    language: "es",
    constraints: {
      wordLength: { min: MIN_WORD_LEN, max: MAX_WORD_LEN },
      wordsPerCombination: { min: MIN_WORDS, max: MAX_WORDS },
      baseWordLength: { min: MIN_BASE_LEN, max: MAX_BASE_LEN },
    },
    generated: combinations.length,
    combinations,
  };

  const outputPath = path.join(
    __dirname,
    "generated-easy-combinations-es.json",
  );
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf8");

  console.log(
    `Generadas ${combinations.length} combinaciones (máx. ${MAX_COMBINATIONS}).`,
  );
  console.log(`Archivo: ${outputPath}`);
}

main();
