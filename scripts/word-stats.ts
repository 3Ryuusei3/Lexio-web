/**
 * How often each word is found, from the game history (games.data rounds).
 * A signal to put next to the players' votes when sorting words into FÁCIL /
 * ESTÁNDAR / DIFÍCIL / EXPERTO: never a reason by itself. Players forget
 * very common words (a short word among long ones, a plural…), so a low
 * share doesn't mean a word is rare. It changes no list.
 *
 * Export the rounds from Supabase's SQL Editor ("Download CSV"):
 *   select mode, difficulty, language, word, found, total from admin.word_rounds;
 * then:
 *   node node_modules/vite-node/vite-node.mjs scripts/word-stats.ts <export.csv> [es|en] [min boards]
 * It writes word-stats-<language>.csv next to the export.
 *
 * Same numbers as the admin panel (PALABRAS › ESTADÍSTICA): both use
 * src/domain/wordStats.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { computeWordStats, WORD_LISTS, type PlayedBoard, type WordList } from "../src/domain/wordStats";

const [file, language = "es", minArg = "5"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: word-stats.ts <export.csv> [es|en] [min boards]");
  process.exit(1);
}
const MIN_BOARDS = Number(minArg) || 5;

const load = (list: WordList): string[] =>
  JSON.parse(
    readFileSync(
      new URL(`../src/data/${language === "en" ? "en-" : ""}${list}.json`, import.meta.url),
      "utf8",
    ),
  ).words;
const dict = Object.fromEntries(WORD_LISTS.map((l) => [l, load(l)])) as Record<WordList, string[]>;

// ── The export (CSV with a header; JSON in quotes) ──────────────────────
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ""));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""])));
}

// Each round is a board played once
let bad = 0;
const boards: PlayedBoard[] = [];
for (const r of parseCsv(readFileSync(file, "utf8"))) {
  if (r.language !== language) continue;
  try {
    const found = JSON.parse(r.found || "[]") as string[];
    boards.push({
      d: r.difficulty,
      w: r.word,
      n: r.total ? Number(r.total) : null,
      r: 1,
      f: Object.fromEntries([...new Set(found.map((w) => w.toLowerCase()))].map((w) => [w, 1])),
    });
  } catch {
    bad++;
  }
}
const { words, used, skipped } = computeWordStats(boards, dict, MIN_BOARDS);

// ── Out ─────────────────────────────────────────────────────────────────
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const LOOK = { rare: "POCO ENCONTRADA PARA SU LISTA", common: "MUY ENCONTRADA PARA SU LISTA" };
const csv = [
  "palabra,lista,tableros,encontrada,porcentaje,fácil,estándar,difícil,experto,revisar",
  ...words.map((o) =>
    [
      o.word,
      o.list,
      o.boards,
      o.found,
      `${pct(o.found, o.boards)}%`,
      ...WORD_LISTS.map((l) => {
        const b = o.byList[l];
        return b ? `${pct(b[1], b[0])}% de ${b[0]}` : "";
      }),
      o.look ? LOOK[o.look] : "",
    ].join(","),
  ),
].join("\n");
const target = join(dirname(file), `word-stats-${language}.csv`);
writeFileSync(target, csv + "\n");

console.log(`${used} rondas usadas, ${skipped + bad} fuera (sin datos o diccionario cambiado).`);
console.log(`${words.length} palabras con ${MIN_BOARDS} tableros o más → ${target}`);
console.log(
  "Ojo: un porcentaje bajo no quiere decir que la palabra sea rara (las comunes también se olvidan). Compáralo con los votos antes de moverla de lista.",
);
