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
 * The words to find of each board are worked out again with today's
 * dictionaries (same rule as the game: a word of the list made with the
 * board's letters). Rounds whose count no longer matches what the game had
 * (`total`: the dictionary changed since) are left out.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { canFormWord, countLetters } from "../src/utils/pickBoard";

const [file, language = "es", minArg = "5"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: word-stats.ts <export.csv> [es|en] [min boards]");
  process.exit(1);
}
const MIN_BOARDS = Number(minArg) || 5;
const LISTS = ["kids", "easy", "medium", "hard"] as const;
type List = (typeof LISTS)[number];

const load = (list: List): string[] =>
  JSON.parse(
    readFileSync(
      new URL(`../src/data/${language === "en" ? "en-" : ""}${list}.json`, import.meta.url),
      "utf8",
    ),
  ).words;
const dict = Object.fromEntries(LISTS.map((l) => [l, load(l)])) as Record<List, string[]>;
const counts = Object.fromEntries(LISTS.map((l) => [l, dict[l].map(countLetters)])) as Record<
  List,
  Record<string, number>[]
>;
/** The easiest list a word is in */
const easiest = new Map<string, List>();
for (const l of [...LISTS].reverse()) for (const w of dict[l]) easiest.set(w, l);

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

const rows = parseCsv(readFileSync(file, "utf8")).filter((r) => r.language === language);

// ── Each board: its words, which were found ─────────────────────────────
const stats = new Map<string, { boards: number; found: number; byList: Record<string, [number, number]> }>();
const possibleCache = new Map<string, string[]>();
let used = 0;
let skipped = 0;

for (const r of rows) {
  const list = (LISTS as readonly string[]).includes(r.difficulty) ? (r.difficulty as List) : null;
  const base = (r.word ?? "").toLowerCase();
  if (!list || !base) {
    skipped++;
    continue;
  }
  const key = `${list}|${base}`;
  let possible = possibleCache.get(key);
  if (!possible) {
    const have = countLetters(base);
    possible = dict[list].filter((w, i) => w.length <= base.length && canFormWord(counts[list][i], have));
    possibleCache.set(key, possible);
  }
  const total = Number(r.total);
  if (r.total && total !== possible.length) {
    skipped++;
    continue;
  }
  let found: string[] = [];
  try {
    found = (JSON.parse(r.found || "[]") as string[]).map((w) => w.toLowerCase());
  } catch {
    skipped++;
    continue;
  }
  const got = new Set(found);
  used++;
  for (const w of possible) {
    const s = stats.get(w) ?? { boards: 0, found: 0, byList: {} };
    s.boards++;
    if (got.has(w)) s.found++;
    const b = (s.byList[list] ??= [0, 0]);
    b[0]++;
    if (got.has(w)) b[1]++;
    stats.set(w, s);
  }
}

// ── Out ─────────────────────────────────────────────────────────────────
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const out = [...stats]
  .filter(([, s]) => s.boards >= MIN_BOARDS)
  .map(([word, s]) => {
    const list = easiest.get(word) ?? "";
    const rate = s.found / s.boards;
    // Only something to look at again, with the votes (see the top)
    const look =
      (list === "kids" || list === "easy") && rate < 0.15
        ? "POCO ENCONTRADA PARA SU LISTA"
        : (list === "medium" || list === "hard") && rate > 0.6
          ? "MUY ENCONTRADA PARA SU LISTA"
          : "";
    return { word, list, ...s, rate, look };
  })
  .sort((a, b) => a.rate - b.rate || b.boards - a.boards);

const csv = [
  "palabra,lista,tableros,encontrada,porcentaje,fácil,estándar,difícil,experto,revisar",
  ...out.map((o) =>
    [
      o.word,
      o.list,
      o.boards,
      o.found,
      `${pct(o.found, o.boards)}%`,
      ...LISTS.map((l) => (o.byList[l] ? `${pct(o.byList[l][1], o.byList[l][0])}% de ${o.byList[l][0]}` : "")),
      o.look,
    ].join(","),
  ),
].join("\n");
const target = join(dirname(file), `word-stats-${language}.csv`);
writeFileSync(target, csv + "\n");

console.log(`${used} rondas usadas, ${skipped} fuera (otro idioma, sin datos o diccionario cambiado).`);
console.log(`${out.length} palabras con ${MIN_BOARDS} tableros o más → ${target}`);
console.log(
  "Ojo: un porcentaje bajo no quiere decir que la palabra sea rara (las comunes también se olvidan). Compáralo con los votos antes de moverla de lista.",
);
