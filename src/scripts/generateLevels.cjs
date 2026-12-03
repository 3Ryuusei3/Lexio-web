/**
 * Level Generator Script for LEXIO
 * Generates 60 easy levels with progressive mechanics introduction
 * Uses the actual dictionary from easy.json and follows word generation rules from useRandomWords.tsx
 *
 * Mechanics introduction:
 * - Level 13: Still mechanic
 * - Level 25: Fake mechanic
 * - Level 37: Dark mechanic
 * - Level 49: Hidden mechanic
 * - Level 61: First mechanic
 *
 * Levels x12 are harder with all mechanics seen so far
 *
 * Run: node src/scripts/generateLevels.cjs
 */

const fs = require("fs");
const path = require("path");

// Load the dictionary
const dictionaryPath = path.join(__dirname, "../data/easy.json");
const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, "utf8"));
const WORDS = dictionary.words.map((w) => w.toUpperCase());

// Constants from the game - Updated for progressive introduction
const LEVEL_RANGES = {
  STILL_LETTER: { START: 13, END: 72 },
  FAKE_LETTER: { START: 25, END: 72 },
  DARK_LETTER: { START: 37, END: 72 },
  HIDDEN_LETTER: { START: 49, END: 72 },
  FIRST_LETTER: { START: 61, END: 72 },
};

const SHOW_LETTERS_RANGE = {
  START: { LEVEL: 7, PERCENTAGE: 70 },
  END: { LEVEL: 72, PERCENTAGE: 45 },
};

// Word generation rules based on level (from useRandomWords.tsx)
const WORD_LEVEL_RANGES = {
  START: {
    MIN: 1,
    MAX: 20,
    LETTERS: ["AR", "ER", "IR", "AS", "ES", "OS", "AN", "EN", "AL", "EL"],
  },
  MID: {
    MIN: 21,
    MAX: 40,
    LETTERS: ["Ñ", "Q", "V", "B", "F", "G", "H", "J"],
  },
};

// Target range for possible words (from useRandomWords.tsx)
const TARGET_POSSIBLE_WORDS = { MIN: 12, MAX: 22 };

// Word targets by level ranges
const WORD_TARGETS = {
  EARLY: { MIN: 5, MAX: 8, LEVELS: [1, 12] }, // First 12 levels
  MID: { MIN: 8, MAX: 12, LEVELS: [13, 36] }, // Next 24 levels
  LATE: { MIN: 10, MAX: 20, LEVELS: [37, 72] }, // Last levels
};

// Fake letters (less common in Spanish)
const FAKE_LETTERS = ["W", "K", "X", "Z", "Y"];

/**
 * Shuffle array using Fisher-Yates algorithm
 */
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Get random element from array
 */
function randomElement(array) {
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * Get random integer between min and max (inclusive)
 */
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Check if a word has any of the letter combinations (from useRandomWords.tsx)
 */
function hasLetterCombination(word, combinations) {
  return combinations.some((combo) => word.includes(combo));
}

/**
 * Check if a word has any of the specified letters (from useRandomWords.tsx)
 */
function hasAnyLetter(word, letters) {
  return letters.some((letter) => word.includes(letter));
}

/**
 * Count letters in a word (from useRandomWords.tsx)
 */
function countLetters(word) {
  return word.split("").reduce((acc, letter) => {
    acc[letter] = (acc[letter] || 0) + 1;
    return acc;
  }, {});
}

/**
 * Check if a word can be formed from available letters (from useRandomWords.tsx)
 */
function canFormWord(wordCount, lettersCount) {
  for (const letter in wordCount) {
    if (!lettersCount[letter] || lettersCount[letter] < wordCount[letter]) {
      return false;
    }
  }
  return true;
}

/**
 * Get all possible words that can be formed from a base word using the dictionary
 * This mirrors the logic in useRandomWords.tsx
 */
function getPossibleWords(baseWord) {
  const wordCount = countLetters(baseWord);
  const filteredWords = WORDS.filter((w) => w.length >= 4 && w.length <= 9);
  return filteredWords.filter((w) => canFormWord(countLetters(w), wordCount));
}

/**
 * Filter words that haven't been used yet
 */
function filterUsedWords(words, usedWords) {
  return words.filter((word) => !usedWords.includes(word.toUpperCase()));
}

/**
 * Check if a mechanic should be active for a given level
 */
function isMechanicActive(levelId, mechanicRange) {
  return levelId >= mechanicRange.START && levelId <= mechanicRange.END;
}

/**
 * Check if level is a milestone level (x12)
 */
function isMilestoneLevel(levelId) {
  return levelId % 12 === 0;
}

/**
 * Check if level is an introduction level for a mechanic
 */
function isIntroductionLevel(levelId) {
  return (
    levelId === 13 ||
    levelId === 25 ||
    levelId === 37 ||
    levelId === 49 ||
    levelId === 61
  );
}

/**
 * Calculate probability of applying a mechanic based on level progress
 */
function getMechanicProbability(levelId, mechanicRange, mechanicType) {
  if (levelId < mechanicRange.START) return 0;

  // Introduction level - always apply the mechanic being introduced
  if (isIntroductionLevel(levelId)) {
    if (mechanicType === "still" && levelId === 13) return 1.0;
    if (mechanicType === "fake" && levelId === 25) return 1.0;
    if (mechanicType === "dark" && levelId === 37) return 1.0;
    if (mechanicType === "hidden" && levelId === 49) return 1.0;
    if (mechanicType === "first" && levelId === 61) return 1.0;
  }

  // Milestone levels (x12) - higher probability for all available mechanics
  if (isMilestoneLevel(levelId)) {
    return 0.8; // 80% chance to apply each available mechanic
  }

  // Early introduction phase (first 3 levels after introduction)
  const levelsSinceIntro = levelId - mechanicRange.START;
  if (levelsSinceIntro <= 3) {
    return 0.5; // 50% to help user get used to it
  }

  // Rest periods - sometimes no mechanics
  if (levelId % 5 === 2 || levelId % 5 === 3) {
    return 0.2; // 20% - rest period
  }

  // Normal progression
  const progress = levelsSinceIntro / (mechanicRange.END - mechanicRange.START);
  return Math.min(0.3 + progress * 0.3, 0.6); // 30% to 60% probability
}

/**
 * Calculate time for a level (decreases as levels progress)
 */
function calculateTime(levelId) {
  // Milestone levels (x12) always have 100s
  if (isMilestoneLevel(levelId)) {
    return 100;
  }

  // Start at 120s, decrease to 110s by level 72 (minimum 110s)
  const baseTime = 120;
  const minTime = 110;
  const decrease = (baseTime - minTime) * (levelId / 72);
  return Math.max(Math.round(baseTime - decrease), minTime);
}

/**
 * Calculate reveal percentage for a level
 */
function calculateReveal(levelId) {
  if (levelId < SHOW_LETTERS_RANGE.START.LEVEL) {
    return 70; // First levels show more
  }

  const startPercentage = SHOW_LETTERS_RANGE.START.PERCENTAGE;
  const endPercentage = SHOW_LETTERS_RANGE.END.PERCENTAGE;
  const startLevel = SHOW_LETTERS_RANGE.START.LEVEL;
  const endLevel = SHOW_LETTERS_RANGE.END.LEVEL;

  const progress = (levelId - startLevel) / (endLevel - startLevel);
  const calculated = Math.round(
    startPercentage - progress * (startPercentage - endPercentage),
  );
  return Math.max(calculated, endPercentage); // Minimum 45
}

/**
 * Calculate number of letters based on level
 */
function calculateLetterCount(levelId) {
  if (levelId <= 5) return 4;
  if (levelId <= 15) return randomInt(4, 5);
  if (levelId <= 30) return randomInt(5, 6);
  return randomInt(5, 7);
}

/**
 * Select base word based on level rules (mirrors useRandomWords.tsx logic)
 * Uses the actual dictionary and validates possible words count
 */
function selectBaseWordByLevel(levelId, usedWords = []) {
  // Filter words by length (4-9 characters as in useRandomWords)
  const filteredWords = WORDS.filter((w) => w.length >= 4 && w.length <= 9);
  const availableWords = filterUsedWords(filteredWords, usedWords);
  const wordsToUse =
    availableWords.length >= 5 ? availableWords : filteredWords;

  /**
   * Get word based on level rules (from useRandomWords.tsx)
   */
  const getWordBasedOnLevel = (words) => {
    if (
      levelId >= WORD_LEVEL_RANGES.START.MIN &&
      levelId <= WORD_LEVEL_RANGES.START.MAX
    ) {
      // Early levels: prefer words with common letter combinations
      const validWords = words.filter((word) =>
        hasLetterCombination(word, WORD_LEVEL_RANGES.START.LETTERS),
      );
      return validWords.length > 0
        ? randomElement(validWords)
        : randomElement(words);
    } else if (
      levelId >= WORD_LEVEL_RANGES.MID.MIN &&
      levelId <= WORD_LEVEL_RANGES.MID.MAX
    ) {
      // Mid levels: prefer words with less common letters
      const validWords = words.filter((word) =>
        hasAnyLetter(word, WORD_LEVEL_RANGES.MID.LETTERS),
      );
      return validWords.length > 0
        ? randomElement(validWords)
        : randomElement(words);
    } else {
      return randomElement(words);
    }
  };

  // Try to find a word with optimal possible words count (12-22)
  // This mirrors the logic in useRandomWords.tsx
  const maxAttempts = 100;
  let bestWord = null;
  let bestPossibleWords = [];
  let bestScore = Infinity;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const word = getWordBasedOnLevel(wordsToUse);
    const possibleWords = getPossibleWords(word);

    // Determine target range based on level
    let targetMin, targetMax;

    if (levelId <= WORD_TARGETS.EARLY.LEVELS[1]) {
      // First 12 levels: 5-8 words
      targetMin = WORD_TARGETS.EARLY.MIN;
      targetMax = WORD_TARGETS.EARLY.MAX;
    } else if (levelId <= WORD_TARGETS.MID.LEVELS[1]) {
      // Next 24 levels: 8-12 words
      targetMin = WORD_TARGETS.MID.MIN;
      targetMax = WORD_TARGETS.MID.MAX;
    } else {
      // Last levels: 10-20 words
      targetMin = WORD_TARGETS.LATE.MIN;
      targetMax = WORD_TARGETS.LATE.MAX;
    }

    // Milestone levels get more words
    if (isMilestoneLevel(levelId)) {
      targetMax += 3; // Add 3 more words for milestone levels
    }

    // Check if within target range
    if (
      possibleWords.length >= targetMin &&
      possibleWords.length <= targetMax
    ) {
      return { word, possibleWords };
    }

    // Track the best word found so far
    const targetMid = (targetMin + targetMax) / 2;
    const score = Math.abs(possibleWords.length - targetMid);

    if (score < bestScore) {
      bestScore = score;
      bestWord = word;
      bestPossibleWords = possibleWords;
    }
  }

  // Return the best word found
  return { word: bestWord, possibleWords: bestPossibleWords };
}

/**
 * Generate letters for a level with appropriate mechanics
 */
function generateLetters(levelId, usedWords = []) {
  // Select word using the same logic as useRandomWords.tsx
  const { word, possibleWords } = selectBaseWordByLevel(levelId, usedWords);

  // Convert word to array of characters and shuffle
  const baseWord = word.split("");
  const shuffledLetters = shuffleArray(baseWord);

  // Apply mechanics based on level ranges
  const letters = shuffledLetters.map((char) => ({ char }));

  // Still mechanic
  if (isMechanicActive(levelId, LEVEL_RANGES.STILL_LETTER)) {
    const prob = getMechanicProbability(
      levelId,
      LEVEL_RANGES.STILL_LETTER,
      "still",
    );
    if (Math.random() < prob) {
      const idx = randomInt(0, letters.length - 1);
      letters[idx].isStill = true;
    }
  }

  // Hidden mechanic
  if (isMechanicActive(levelId, LEVEL_RANGES.HIDDEN_LETTER)) {
    const prob = getMechanicProbability(
      levelId,
      LEVEL_RANGES.HIDDEN_LETTER,
      "hidden",
    );
    if (Math.random() < prob) {
      let idx;
      let attempts = 0;
      do {
        idx = randomInt(0, letters.length - 1);
        attempts++;
      } while (letters[idx].isStill && attempts < 10);
      if (attempts < 10) {
        letters[idx].isHidden = true;
      }
    }
  }

  // Fake mechanic - add an extra fake letter
  if (isMechanicActive(levelId, LEVEL_RANGES.FAKE_LETTER)) {
    const prob = getMechanicProbability(
      levelId,
      LEVEL_RANGES.FAKE_LETTER,
      "fake",
    );
    if (Math.random() < prob) {
      letters.push({
        char: randomElement(FAKE_LETTERS),
        isFake: true,
      });
    }
  }

  return { letters, word, possibleWords };
}

/**
 * Generate mechanics object for a level
 */
function generateMechanics(levelId, letters) {
  const hasStill = letters.some((l) => l.isStill);
  const hasHidden = letters.some((l) => l.isHidden);
  const hasFake = letters.some((l) => l.isFake);

  return {
    stillMechanic: hasStill,
    darkMechanic:
      isMechanicActive(levelId, LEVEL_RANGES.DARK_LETTER) &&
      Math.random() <
        getMechanicProbability(levelId, LEVEL_RANGES.DARK_LETTER, "dark"),
    fakeMechanic: hasFake,
    hiddenMechanic: hasHidden,
    firstLetterMechanic:
      isMechanicActive(levelId, LEVEL_RANGES.FIRST_LETTER) &&
      Math.random() <
        getMechanicProbability(levelId, LEVEL_RANGES.FIRST_LETTER, "first"),
    changingMechanic: false, // Not used in easy levels
  };
}

/**
 * Format valid words with definitions placeholder
 * Uses the actual possible words from the dictionary
 */
function formatValidWords(possibleWords) {
  // Sort by length then alphabetically (same as useRandomWords.tsx)
  const sortedWords = [...possibleWords].sort(
    (a, b) => a.length - b.length || a.localeCompare(b),
  );

  return sortedWords.map((word) => word.toUpperCase());
}

/**
 * Generate a single level
 */
function generateLevel(id, usedWords = []) {
  const { letters, word, possibleWords } = generateLetters(id, usedWords);
  const mechanics = generateMechanics(id, letters);

  return {
    id,
    letters,
    difficulty: "easy",
    language: "es",
    timeSeconds: calculateTime(id),
    reveal: calculateReveal(id),
    mechanics,
    validWords: formatValidWords(possibleWords),
    // Store the original word for reference (can be removed in production)
    _originalWord: word,
    _possibleWordsCount: possibleWords.length,
  };
}

/**
 * Generate all levels
 */
function generateAllLevels(count = 72) {
  const levels = [];
  const usedWords = [];

  for (let i = 1; i <= count; i++) {
    const level = generateLevel(i, usedWords);
    levels.push(level);
    // Track used words to avoid repetition
    usedWords.push(level._originalWord);
  }

  return {
    schemaVersion: 1,
    levels,
  };
}

/**
 * Main execution
 */
function main() {
  console.log("🎮 Generating 72 easy levels for LEXIO...\n");

  const data = generateAllLevels(72);

  // Summary of mechanics introduction
  console.log("📊 Mechanics Introduction Summary:");
  console.log(
    `   - Still Letter: Levels ${LEVEL_RANGES.STILL_LETTER.START}-${LEVEL_RANGES.STILL_LETTER.END}`,
  );
  console.log(
    `   - Dark Letter: Levels ${LEVEL_RANGES.DARK_LETTER.START}-${LEVEL_RANGES.DARK_LETTER.END}`,
  );
  console.log(
    `   - Fake Letter: Levels ${LEVEL_RANGES.FAKE_LETTER.START}-${LEVEL_RANGES.FAKE_LETTER.END}`,
  );
  console.log(
    `   - Hidden Letter: Levels ${LEVEL_RANGES.HIDDEN_LETTER.START}-${LEVEL_RANGES.HIDDEN_LETTER.END}`,
  );
  console.log(
    `   - First Letter: Levels ${LEVEL_RANGES.FIRST_LETTER.START}-${LEVEL_RANGES.FIRST_LETTER.END}`,
  );
  console.log("");

  // Count mechanics per level range
  const mechanicCounts = {
    still: 0,
    dark: 0,
    fake: 0,
    hidden: 0,
    firstLetter: 0,
  };

  data.levels.forEach((level) => {
    if (level.mechanics.stillMechanic) mechanicCounts.still++;
    if (level.mechanics.darkMechanic) mechanicCounts.dark++;
    if (level.mechanics.fakeMechanic) mechanicCounts.fake++;
    if (level.mechanics.hiddenMechanic) mechanicCounts.hidden++;
    if (level.mechanics.firstLetterMechanic) mechanicCounts.firstLetter++;
  });

  console.log("📈 Generated Mechanics Distribution:");
  console.log(`   - Still: ${mechanicCounts.still} levels`);
  console.log(`   - Dark: ${mechanicCounts.dark} levels`);
  console.log(`   - Fake: ${mechanicCounts.fake} levels`);
  console.log(`   - Hidden: ${mechanicCounts.hidden} levels`);
  console.log(`   - First Letter: ${mechanicCounts.firstLetter} levels`);
  console.log("");

  // Write to file
  const outputPath = path.join(__dirname, "generated-levels.json");
  fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), "utf8");

  console.log(`✅ Successfully generated ${data.levels.length} levels!`);
  console.log(`📁 Output: ${outputPath}`);
  console.log("");

  // Show possible words distribution
  const possibleWordsCounts = data.levels.map((l) => l._possibleWordsCount);
  const avgPossibleWords =
    possibleWordsCounts.reduce((a, b) => a + b, 0) / possibleWordsCounts.length;
  const minPossibleWords = Math.min(...possibleWordsCounts);
  const maxPossibleWords = Math.max(...possibleWordsCounts);
  const inRangeCount = possibleWordsCounts.filter((c, index) => {
    const levelId = index + 1;
    let min, max;

    if (levelId <= WORD_TARGETS.EARLY.LEVELS[1]) {
      min = WORD_TARGETS.EARLY.MIN;
      max = WORD_TARGETS.EARLY.MAX;
    } else if (levelId <= WORD_TARGETS.MID.LEVELS[1]) {
      min = WORD_TARGETS.MID.MIN;
      max = WORD_TARGETS.MID.MAX;
    } else {
      min = WORD_TARGETS.LATE.MIN;
      max = WORD_TARGETS.LATE.MAX;
    }

    // Adjust for milestone levels
    if (isMilestoneLevel(levelId)) {
      max += 3;
    }

    return c >= min && c <= max;
  }).length;

  console.log("📝 Possible Words Distribution:");
  console.log(
    `   - Target range: 5-8 (Levels 1-12), 8-12 (Levels 13-36), 10-20 (Levels 37-72)`,
  );
  console.log(`   - Milestone levels (x12): +3 words`);
  console.log(
    `   - Levels in target range: ${inRangeCount}/${data.levels.length}`,
  );
  console.log(`   - Average: ${avgPossibleWords.toFixed(1)}`);
  console.log(`   - Min: ${minPossibleWords}, Max: ${maxPossibleWords}`);
  console.log("");
  console.log("✨ Words are validated against the easy.json dictionary!");
  console.log("✨ Milestone levels (x12) have 100s time and more words!");
}

main();
