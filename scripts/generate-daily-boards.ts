/**
 * The daily challenges' boards (table daily_boards), Spanish and English.
 * Each one is made whole (src/modes/daily/board.ts) and goes to the
 * database as SQL to paste in Supabase's SQL Editor, one file per language.
 *
 * The files are ignored by git on purpose: the repository is public and
 * they hold the words of the coming days. Keep them: each run reads the
 * ones made before, so no word of the day comes back and the first new
 * boards don't look like the last old ones. It goes on where they end.
 *
 *   npm run daily:boards -- [--days 400] [--from 2026-12-24] [--lang es]
 *
 * Days already there are replaced only if they haven't come yet: today's
 * and the past ones stay as they were.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

import { getLanguageConstants } from "../src/constant";
import {
  dailySeconds,
  drawDailyMechanics,
  makeDailyBoard,
  pickDailyWord,
  type DailyBoard,
  type DailyDifficulty,
} from "../src/modes/daily/board";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const DAY_MS = 86_400_000;
/** Challenge #1's day (public.daily_number in the database) */
const FIRST_DAY = Date.parse("2026-01-30T00:00:00Z");
const numberOf = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - FIRST_DAY) / DAY_MS) + 1;
const from = arg("from", "");
const days = Number(arg("days", "400"));
if (!(days > 0)) throw new Error("Bad --days");

/** The words of this many boards back count as seen */
const RECENT_BOARDS = 30;
const DIFFICULTIES: DailyDifficulty[] = ["easy", "medium", "hard"];
const rand = Math.random;
const load = (file: string): string[] =>
  JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), "utf8")).words;

const out = new URL("../daily-boards/", import.meta.url);
mkdirSync(out, { recursive: true });

/** The boards of the files made before, by challenge number */
function boardsMade(language: string) {
  const made = new Map<number, { difficulty: DailyDifficulty; board: DailyBoard }>();
  for (const file of readdirSync(out).filter((f) => f.startsWith(`${language}-`) && f.endsWith(".sql"))) {
    const sql = readFileSync(new URL(file, out), "utf8");
    for (const [, n, difficulty, board] of sql.matchAll(/^\((\d+),'\w+','(\w+)',\d+,'(\{.*\})'\)/gm))
      made.set(Number(n), { difficulty: difficulty as DailyDifficulty, board: JSON.parse(board) });
  }
  return made;
}

const only = arg("lang", "");
for (const language of ["es", "en"].filter((l) => !only || l === only)) {
  const prefix = language === "en" ? "en-" : "";
  const lists = { easy: load(`${prefix}easy`), medium: load(`${prefix}medium`), hard: load(`${prefix}hard`) };
  const known = load(`${prefix}kids`);
  const { LETTERS, RARE_LETTERS } = getLanguageConstants(language);
  const made = boardsMade(language);
  const firstNumber = from
    ? numberOf(from)
    : Math.max(numberOf(new Date().toISOString().slice(0, 10)), ...[...made.keys()].map((n) => n + 1));
  if (!Number.isInteger(firstNumber) || firstNumber < 1) throw new Error("Bad --from");
  // (the days made again now don't count)
  const others = [...made]
    .filter(([n]) => n < firstNumber || n >= firstNumber + days)
    .sort(([a], [b]) => a - b);
  const before = others.filter(([n]) => n < firstNumber).map(([, b]) => b);
  const used = new Set(others.map(([, b]) => b.board.word));
  const recent = before.slice(-RECENT_BOARDS).map((b) => b.board.words);
  const picked: DailyDifficulty[] = before.slice(-2).map((b) => b.difficulty);
  const rows: string[] = [];
  for (let i = 0; i < days; i++) {
    // At random, but never the same difficulty three days running
    const [a, b] = picked.slice(-2);
    const options = DIFFICULTIES.filter((d) => !(d === a && d === b));
    const difficulty = options[Math.floor(rand() * options.length)];
    picked.push(difficulty);
    const { word, words } = pickDailyWord({
      difficulty,
      lists,
      known,
      rareLetters: RARE_LETTERS,
      used,
      seen: new Set(recent.flat()),
      rand,
    });
    used.add(word);
    recent.push(words);
    if (recent.length > RECENT_BOARDS) recent.shift();
    const board = makeDailyBoard({
      word,
      words,
      mechanics: drawDailyMechanics(difficulty, rand),
      letters: LETTERS,
      rareLetters: RARE_LETTERS,
      rand,
    });
    // (letters a–z and ñ only: nothing to escape)
    rows.push(
      `(${firstNumber + i},'${language}','${difficulty}',${dailySeconds(words.length)},'${JSON.stringify(board)}')`,
    );
  }
  const sql = `insert into public.daily_boards as b (challenge_number, language, difficulty, time_seconds, board) values
${rows.join(",\n")}
on conflict (language, challenge_number) do update
  set difficulty = excluded.difficulty, time_seconds = excluded.time_seconds, board = excluded.board
  where b.challenge_number > public.daily_number();
`;
  const name = `${language}-${firstNumber}-${firstNumber + days - 1}.sql`;
  writeFileSync(new URL(name, out), sql);
  const count = DIFFICULTIES.map((d) => `${d} ${picked.slice(-days).filter((p) => p === d).length}`).join(", ");
  console.log(`${language}: #${firstNumber}–#${firstNumber + days - 1} (${count}), ${Math.round(sql.length / 1024)} KB → daily-boards/${name}, ${made.size} made before`);
}
