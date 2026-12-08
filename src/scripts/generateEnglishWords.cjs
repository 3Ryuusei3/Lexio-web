/**
 * English dictionaries, step 2 of 2 (step 1: englishWordsCollect.py).
 *
 * rows.json (SCOWL size + Zipf frequency of each word) -> the three lists,
 * each one inside the next, sized like the Spanish ones:
 * - Estándar (en-easy):   SCOWL ≤ 35 and frequency ≥ 3.1
 * - Difícil (en-medium):  SCOWL ≤ 50 and frequency ≥ 2.7
 * - Experto (en-hard):    SCOWL ≤ 70 and frequency ≥ 2.2
 * An inflection (plural, -ed, -ing, -er…) counts with its base's frequency
 * minus a bit (theirs alone is low: "lamest", "burps"). Offensive words out
 * (LDNOOBW's English list, with their inflections; ALLOW below keeps the
 * ordinary words it catches).
 *
 * Run: node src/scripts/generateEnglishWords.cjs rows.json <ldnoobw>/en
 */
const fs = require("fs");
const path = require("path");
const [rowsPath, badPath] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(rowsPath, "utf8"));
const bad = new Set(fs.readFileSync(badPath, "utf8").split("\n").map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z]+$/.test(l)));

function bases(w) {
  const out = [];
  const add = (b) => b.length >= 3 && b !== w && out.push(b);
  for (const [suf, rep] of [["ies", "y"], ["ied", "y"], ["ier", "y"], ["iest", "y"], ["ily", "y"], ["s", ""], ["es", ""], ["ed", ""], ["ed", "e"], ["d", ""], ["ing", ""], ["ing", "e"], ["er", ""], ["er", "e"], ["est", ""], ["est", "e"], ["ly", ""], ["ness", ""]]) {
    if (w.endsWith(suf)) {
      const stem = w.slice(0, -suf.length);
      add(stem + rep);
      // doubled consonant: stopped -> stop, biggest -> big
      if (!rep && stem.length > 3 && stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
    }
  }
  return out;
}
// Ordinary words the list (or its inflections) catches by mistake
const ALLOW = new Set(`butter scatter scatted scatting spiced spices spicing spicer titter titer
escort escorted escorting escorts snatch snatched snatches snatching snatcher fingering shrimping
pegging butted butting buttes twinkly monger cocker cocked cocking skeeter bustier dicker sucker
suck sucked sucking sucks grope groped gropes groping groper playboy playboys hardcore eunuch eunuchs
bondage bareback fecal bastinado strappado sexes sexual sexually sexuality`.split(/\s+/));
const isBad = (w) => !ALLOW.has(w) && (bad.has(w) || bases(w).some((b) => bad.has(b)));
const PENALTY = 0.6;
const eff = {};
for (const [w, [lvl, z]] of Object.entries(rows)) {
  let e = z;
  for (const b of bases(w)) if (rows[b] && rows[b][0] <= lvl) e = Math.max(e, rows[b][1] - PENALTY);
  eff[w] = e;
}
const all = Object.keys(rows).filter((w) => !isBad(w));
console.log("bad removed:", Object.keys(rows).length - all.length);
const pick = (maxLvl, minZ) => all.filter((w) => rows[w][0] <= maxLvl && eff[w] >= minZ).sort();
// The three lists (each one inside the next): Estándar, Difícil, Experto
const easy = pick(35, 3.1);
const medium = pick(50, 2.7);
const hard = pick(70, 2.2);
const lens = (a) => JSON.stringify(a.reduce((m, w) => ((m[w.length] = (m[w.length] || 0) + 1), m), {}));
for (const [n, a] of [["easy", easy], ["medium", medium], ["hard", hard]]) console.log(n, a.length, lens(a));
for (const [n, a] of [["easy", easy], ["medium", medium], ["hard", hard]])
  fs.writeFileSync(path.join(__dirname, `../data/en-${n}.json`), JSON.stringify({ words: a }, null, 2) + "\n");
