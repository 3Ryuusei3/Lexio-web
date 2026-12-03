/**
 * Daily Challenge Generator Script for LEXIO
 * Generates 100 daily challenges using the easy.json word database
 * Outputs SQL INSERT statements ready for Supabase
 *
 * Run: node src/scripts/generateDailyChallengesLexio.cjs
 */

const fs = require("fs");
const path = require("path");

// Load the dictionary
const dictionaryPath = path.join(__dirname, "../data/easy.json");
const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, "utf8"));
const WORDS = dictionary.words.map((w) => w.toUpperCase());

// Difficulty settings for daily challenges
const DIFFICULTY_CONFIG = {
  easy: {
    weight: 30,
    letterCount: { min: 4, max: 5 },
    timeSeconds: 120,
    targetWords: { min: 5, max: 10 },
    rewardGems: 25,
    revealRange: { min: 60, max: 70 },
    mechanicChance: 0.0,
  },
  medium: {
    weight: 45,
    letterCount: { min: 5, max: 6 },
    timeSeconds: 120,
    targetWords: { min: 8, max: 15 },
    rewardGems: 25,
    revealRange: { min: 50, max: 65 },
    mechanicChance: 0.3,
  },
  hard: {
    weight: 25,
    letterCount: { min: 5, max: 7 },
    timeSeconds: 120,
    targetWords: { min: 10, max: 22 },
    rewardGems: 25,
    revealRange: { min: 45, max: 55 },
    mechanicChance: 0.5,
  },
};

// All possible mechanics
const MECHANICS_KEYS = [
  "still_mechanic",
  "dark_mechanic",
  "fake_mechanic",
  "hidden_mechanic",
  "changing_mechanic",
  "first_letter_mechanic",
];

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
 * Count letters in a word
 */
function countLetters(word) {
  return word.split("").reduce((acc, letter) => {
    acc[letter] = (acc[letter] || 0) + 1;
    return acc;
  }, {});
}

/**
 * Check if a word can be formed from available letters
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
 * Get all possible words that can be formed from a set of letters using the dictionary
 */
function getPossibleWords(letters) {
  const lettersStr = letters.map((l) => l.char).join("");
  const lettersCount = countLetters(lettersStr);
  const filteredWords = WORDS.filter((w) => w.length >= 4 && w.length <= 9);
  return filteredWords.filter((w) => canFormWord(countLetters(w), lettersCount));
}

/**
 * Pick a weighted random difficulty
 */
function pickDifficulty() {
  const total = Object.values(DIFFICULTY_CONFIG).reduce(
    (sum, d) => sum + d.weight,
    0,
  );
  let rand = Math.random() * total;
  for (const [key, config] of Object.entries(DIFFICULTY_CONFIG)) {
    rand -= config.weight;
    if (rand <= 0) return key;
  }
  return "medium";
}

/**
 * Select a base word from the dictionary that produces an appropriate number of valid words
 */
function selectBaseWord(difficulty, usedWords) {
  const config = DIFFICULTY_CONFIG[difficulty];
  const filteredWords = WORDS.filter((w) => {
    const len = w.length;
    return len >= config.letterCount.min && len <= config.letterCount.max;
  });

  const availableWords = filteredWords.filter(
    (w) => !usedWords.includes(w),
  );
  const wordsToUse =
    availableWords.length >= 10 ? availableWords : filteredWords;

  const maxAttempts = 200;
  let bestWord = null;
  let bestLetters = [];
  let bestPossibleWords = [];
  let bestScore = Infinity;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const word = randomElement(wordsToUse);
    const letters = shuffleArray(word.split("")).map((char) => ({ char }));
    const possibleWords = getPossibleWords(letters);

    if (
      possibleWords.length >= config.targetWords.min &&
      possibleWords.length <= config.targetWords.max
    ) {
      return { word, letters, possibleWords };
    }

    const targetMid =
      (config.targetWords.min + config.targetWords.max) / 2;
    const score = Math.abs(possibleWords.length - targetMid);

    if (score < bestScore) {
      bestScore = score;
      bestWord = word;
      bestLetters = letters;
      bestPossibleWords = possibleWords;
    }
  }

  // Fallback: use the best found
  const letters = shuffleArray(bestWord.split("")).map((char) => ({ char }));
  const possibleWords = getPossibleWords(letters);
  return { word: bestWord, letters, possibleWords };
}

/**
 * Generate random mechanics for a challenge based on difficulty
 */
function generateMechanics(difficulty, letters) {
  const config = DIFFICULTY_CONFIG[difficulty];
  const mechanics = {
    still_mechanic: false,
    dark_mechanic: false,
    fake_mechanic: false,
    hidden_mechanic: false,
    changing_mechanic: false,
    first_letter_mechanic: false,
  };

  if (difficulty === "easy") return { mechanics, letters };

  // For medium/hard, randomly activate some mechanics
  const possibleMechanics = [
    "still_mechanic",
    "dark_mechanic",
    "hidden_mechanic",
    "first_letter_mechanic",
  ];

  const activeMechanics = possibleMechanics.filter(
    () => Math.random() < config.mechanicChance,
  );

  for (const m of activeMechanics) {
    mechanics[m] = true;
  }

  // Apply still to a letter
  if (mechanics.still_mechanic) {
    const idx = randomInt(0, letters.length - 1);
    letters[idx].isStill = true;
  }

  // Apply hidden to a letter (not the same as still)
  if (mechanics.hidden_mechanic) {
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

  // Fake mechanic: add an extra fake letter
  if (Math.random() < config.mechanicChance && difficulty === "hard") {
    mechanics.fake_mechanic = true;
    letters.push({
      char: randomElement(FAKE_LETTERS),
      isFake: true,
    });
  }

  return { mechanics, letters };
}

/**
 * Generate a single daily challenge
 */
function generateChallenge(date, usedWords) {
  const difficulty = pickDifficulty();
  const config = DIFFICULTY_CONFIG[difficulty];

  const { word, letters: baseLetters, possibleWords } = selectBaseWord(
    difficulty,
    usedWords,
  );

  const { mechanics, letters } = generateMechanics(difficulty, baseLetters);

  const reveal = randomInt(config.revealRange.min, config.revealRange.max);

  // Sort valid words by length then alphabetically
  const validWords = [...possibleWords].sort(
    (a, b) => a.length - b.length || a.localeCompare(b),
  );

  return {
    date,
    letters,
    difficulty,
    language: "es",
    timeSeconds: config.timeSeconds,
    reveal,
    mechanics,
    validWords,
    rewardGems: config.rewardGems,
    _originalWord: word,
    _possibleWordsCount: possibleWords.length,
  };
}

/**
 * Format a date as YYYY-MM-DD
 */
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Escape single quotes for SQL
 */
function escapeSQL(str) {
  return str.replace(/'/g, "''");
}

/**
 * Generate SQL INSERT for a challenge
 */
function toSQL(challenge) {
  // Build letters JSON — only include char + mechanic flags if present
  const lettersJSON = challenge.letters.map((l) => {
    const obj = { char: l.char };
    if (l.isStill) obj.isStill = true;
    if (l.isHidden) obj.isHidden = true;
    if (l.isFake) obj.isFake = true;
    return obj;
  });

  // Build mechanics JSON with snake_case keys matching the DB schema
  const mechanicsJSON = {
    still_mechanic: challenge.mechanics.still_mechanic,
    dark_mechanic: challenge.mechanics.dark_mechanic,
    fake_mechanic: challenge.mechanics.fake_mechanic,
    hidden_mechanic: challenge.mechanics.hidden_mechanic,
    changing_mechanic: challenge.mechanics.changing_mechanic,
    first_letter_mechanic: challenge.mechanics.first_letter_mechanic,
  };

  const lettersStr = escapeSQL(JSON.stringify(lettersJSON));
  const mechanicsStr = escapeSQL(JSON.stringify(mechanicsJSON));
  const validWordsStr = escapeSQL(JSON.stringify(challenge.validWords));

  return `INSERT INTO daily_challenges (challenge_date, letters, difficulty, language, time_seconds, reveal, mechanics, valid_words, reward_gems)
VALUES (
    '${challenge.date}',
    '${lettersStr}'::jsonb,
    '${challenge.difficulty}', '${challenge.language}', ${challenge.timeSeconds}, ${challenge.reveal},
    '${mechanicsStr}'::jsonb,
    '${validWordsStr}'::jsonb,
    ${challenge.rewardGems}
);`;
}

/**
 * Main execution
 */
function main() {
  const TOTAL_CHALLENGES = 100;
  // Start date: tomorrow
  const startDate = new Date();
  startDate.setDate(startDate.getDate() + 1);
  // Reset time
  startDate.setHours(0, 0, 0, 0);

  console.log(
    `🎯 Generating ${TOTAL_CHALLENGES} daily challenges for Lexio...\n`,
  );
  console.log(
    `📅 Date range: ${formatDate(startDate)} → ${formatDate(new Date(startDate.getTime() + (TOTAL_CHALLENGES - 1) * 86400000))}\n`,
  );

  const challenges = [];
  const usedWords = [];
  const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
  const mechanicCounts = {};
  MECHANICS_KEYS.forEach((k) => (mechanicCounts[k] = 0));

  for (let i = 0; i < TOTAL_CHALLENGES; i++) {
    const date = new Date(startDate.getTime() + i * 86400000);
    const challenge = generateChallenge(formatDate(date), usedWords);
    challenges.push(challenge);
    usedWords.push(challenge._originalWord);

    difficultyCounts[challenge.difficulty]++;
    for (const key of MECHANICS_KEYS) {
      if (challenge.mechanics[key]) mechanicCounts[key]++;
    }
  }

  // Build SQL output
  const sqlStatements = challenges.map(toSQL);
  const sqlOutput = `-- Daily Challenges for LEXIO\n-- Generated: ${new Date().toISOString()}\n-- Total: ${TOTAL_CHALLENGES} challenges\n\n${sqlStatements.join("\n\n")}`;

  // Write SQL file
  const outputPath = path.join(
    __dirname,
    "generated-daily-challenges-lexio.sql",
  );
  fs.writeFileSync(outputPath, sqlOutput, "utf8");

  // Also write JSON for reference
  const jsonOutput = challenges.map((c) => ({
    date: c.date,
    letters: c.letters,
    difficulty: c.difficulty,
    language: c.language,
    timeSeconds: c.timeSeconds,
    reveal: c.reveal,
    mechanics: c.mechanics,
    validWords: c.validWords,
    rewardGems: c.rewardGems,
  }));
  const jsonOutputPath = path.join(
    __dirname,
    "generated-daily-challenges-lexio.json",
  );
  fs.writeFileSync(jsonOutputPath, JSON.stringify(jsonOutput, null, 2), "utf8");

  // Summary
  console.log("📊 Difficulty Distribution:");
  console.log(`   - Easy:   ${difficultyCounts.easy} challenges`);
  console.log(`   - Medium: ${difficultyCounts.medium} challenges`);
  console.log(`   - Hard:   ${difficultyCounts.hard} challenges`);
  console.log("");

  console.log("🔧 Mechanics Distribution:");
  for (const [key, count] of Object.entries(mechanicCounts)) {
    console.log(`   - ${key}: ${count} challenges`);
  }
  console.log("");

  // Possible words stats
  const wordCounts = challenges.map((c) => c._possibleWordsCount);
  const avg = (wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length).toFixed(1);
  const min = Math.min(...wordCounts);
  const max = Math.max(...wordCounts);

  console.log("📝 Valid Words Distribution:");
  console.log(`   - Average: ${avg}`);
  console.log(`   - Min: ${min}, Max: ${max}`);
  console.log("");

  console.log(`✅ SQL output: ${outputPath}`);
  console.log(`📁 JSON output: ${jsonOutputPath}`);
  console.log("");

  // Show first 3 challenges as preview
  console.log("🔍 Preview (first 3 challenges):");
  for (let i = 0; i < 3 && i < challenges.length; i++) {
    const c = challenges[i];
    const lettersStr = c.letters.map((l) => l.char).join(",");
    const activeMechanics = MECHANICS_KEYS.filter((k) => c.mechanics[k]);
    console.log(
      `   ${c.date} | ${c.difficulty.padEnd(6)} | letters: [${lettersStr}] | words: ${c._possibleWordsCount} | reveal: ${c.reveal}% | mechanics: ${activeMechanics.length > 0 ? activeMechanics.join(", ") : "none"}`,
    );
  }
  console.log("");
  console.log("✨ Done! Copy the SQL from the .sql file into Supabase.");
}

main();
