/**
 * Every word there is, for FIESTA's games in which you write the word you
 * like: src/data/es-full.json and en-full.json. The boards come from Estándar,
 * but "marino" is a word whatever the lists say (asked for by the user).
 *
 * Only the ones the other lists FIESTA loads don't have (Estándar, Difícil,
 * Experto and the -real ones), 4 to 9 letters. Sources: every list in ./source
 * but the ones only words3 or words4 have (English ones, places…) and FÁCIL
 * (Spanish); macOS's /usr/share/dict/web2 (English: Webster's 2nd, public
 * domain), without its names.
 *
 * Packed (data/fullWords.ts unpacks it): in alphabetical order, each word is
 * how many letters it shares with the one before and the rest: a quarter of
 * the size.
 *
 * Run: node src/scripts/generateFullWords.cjs
 */
const fs = require("fs");
const path = require("path");

const data = (f) => path.join(__dirname, "../data", f);
const words = (f) => JSON.parse(fs.readFileSync(data(f), "utf8")).words;
const clean = (w) =>
  w
    .toLowerCase()
    .split("ñ")
    .map((p) => p.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .join("ñ");

function spanish() {
  const out = new Set(words("kids.json"));
  for (const f of ["words", "words1", "words2", "words5"]) {
    // (each list has its own shape: every quoted word in it)
    const raw = fs.readFileSync(path.join(__dirname, "source", `${f}.json`), "utf8").normalize("NFC");
    for (const m of raw.matchAll(/"([^"\s]+)"/g)) out.add(clean(m[1]));
  }
  out.delete("words");
  return out;
}

const english = () =>
  new Set([...words("en-kids.json"), ...fs.readFileSync("/usr/share/dict/web2", "utf8").split("\n").filter((w) => /^[a-z]+$/.test(w))]);

function pack(list) {
  let prev = "";
  let out = "";
  for (const w of list) {
    let k = 0;
    while (k < prev.length && prev[k] === w[k]) k++;
    out += k + w.slice(k);
    prev = w;
  }
  return out;
}

for (const [language, all, lists] of [
  ["es", spanish(), ["easy", "medium", "hard", "es-real"]],
  ["en", english(), ["en-easy", "en-medium", "en-hard", "en-real"]],
]) {
  const has = new Set(lists.flatMap((f) => words(`${f}.json`)));
  const full = [...all].filter((w) => /^[a-zñ]{4,9}$/.test(w) && !has.has(w)).sort();
  fs.writeFileSync(data(`${language}-full.json`), JSON.stringify({ packed: pack(full) }));
  console.log(language, full.length, fs.statSync(data(`${language}-full.json`)).size);
}
