/**
 * The words of exactly 10 letters, for FIESTA's DIEZ LETRAS (ten letters at
 * random: a word with all of them has to count): src/data/es-ten.json and
 * en-ten.json. Every other list stops at 9.
 *
 * Sources: the open spelling dictionaries of LibreOffice (npm packages
 * dictionary-es and dictionary-en; notices in src/data/ten-LICENSE.txt),
 * whose rules give the plurals and the verbs' forms, without their names nor
 * the words they mark as offensive; plus the words of that length in
 * ./source/words5.json (Spanish) and macOS's web2 (English), as in
 * generateFullWords.cjs. Packed the same way (data/fullWords.ts).
 *
 * Run, with both packages unpacked somewhere outside the project
 * (npm pack dictionary-es dictionary-en):
 *   node src/scripts/generateTenWords.cjs <dictionary-es> <dictionary-en>
 */
const fs = require("fs");
const path = require("path");

const LETTERS = 10;
const clean = (w) =>
  w
    .toLowerCase()
    .split("ñ")
    .map((p) => p.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .join("ñ");

/** Every form of a hunspell dictionary's words, through its prefixes and
 *  suffixes (and a suffix on a suffix) */
function* forms(dir) {
  const affixes = new Map();
  let skip = "";
  for (const line of fs.readFileSync(path.join(dir, "index.aff"), "utf8").normalize("NFC").split("\n")) {
    const [kind, flag, a, b, cond] = line.trim().split(/\s+/);
    if (kind === "NOSUGGEST" || kind === "ONLYINCOMPOUND" || kind === "FORBIDDENWORD" || kind === "NEEDAFFIX") skip += flag;
    if (kind !== "SFX" && kind !== "PFX") continue;
    if (!affixes.has(flag)) {
      // (its header: whether it goes with the other kind)
      affixes.set(flag, { kind, cross: a === "Y", rules: [] });
      continue;
    }
    const [add, more = ""] = b.split("/");
    const test = !cond || cond === "." ? null : new RegExp(kind === "SFX" ? `${cond}$` : `^${cond}`);
    affixes.get(flag).rules.push({ strip: a === "0" ? "" : a, add: add === "0" ? "" : add, more, test });
  }
  const put = (w, { kind, rules }) =>
    rules.flatMap((r) => {
      if (r.test && !r.test.test(w)) return [];
      if (kind === "SFX") return w.endsWith(r.strip) ? [[w.slice(0, w.length - r.strip.length) + r.add, r.more]] : [];
      return w.startsWith(r.strip) ? [[r.add + w.slice(r.strip.length), r.more]] : [];
    });
  for (const line of fs.readFileSync(path.join(dir, "index.dic"), "utf8").normalize("NFC").split("\n").slice(1)) {
    const [word, flags = ""] = line.trim().split(/\s+/)[0].split("/");
    // (capitals: names and abbreviations)
    if (!word || word !== word.toLowerCase() || [...flags].some((f) => skip.includes(f))) continue;
    yield word;
    const mine = [...flags].map((f) => affixes.get(f)).filter(Boolean);
    const prefixes = mine.filter((k) => k.kind === "PFX");
    for (const p of prefixes) for (const [w] of put(word, p)) yield w;
    for (const s of mine.filter((k) => k.kind === "SFX")) {
      for (const [w, more] of put(word, s)) {
        yield w;
        for (const f of more) if (affixes.has(f)) for (const [again] of put(w, affixes.get(f))) yield again;
        if (s.cross) for (const p of prefixes) if (p.cross) for (const [both] of put(w, p)) yield both;
      }
    }
  }
}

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

const [esDir, enDir] = process.argv.slice(2);
if (!esDir || !enDir) throw new Error("Usage: generateTenWords.cjs <dictionary-es> <dictionary-en>");
const spanish = fs.readFileSync(path.join(__dirname, "source/words5.json"), "utf8").normalize("NFC");
const more = {
  es: [...spanish.matchAll(/"([^"\s]+)"/g)].map((m) => m[1]),
  en: fs.readFileSync("/usr/share/dict/web2", "utf8").split("\n").filter((w) => /^[a-z]+$/.test(w)),
};
for (const [language, dir] of [["es", esDir], ["en", enDir]]) {
  const out = new Set();
  for (const list of [forms(dir), more[language]]) {
    for (const raw of list) {
      const w = clean(raw);
      if (w.length === LETTERS && /^[a-zñ]+$/.test(w)) out.add(w);
    }
  }
  const file = path.join(__dirname, "../data", `${language}-ten.json`);
  fs.writeFileSync(file, JSON.stringify({ packed: pack([...out].sort()) }));
  console.log(language, out.size, fs.statSync(file).size);
}
