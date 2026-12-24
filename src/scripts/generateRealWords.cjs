/**
 * Real words the game's dictionaries don't have ("obtuve", "prenda",
 * "ninja"…), so that no game calls them made up: src/data/es-real.json and
 * en-real.json. They're never shown nor accepted anywhere, they only join
 * FIESTA's `dict` (¿EXISTE?, RELLENA, FAROL, TABLERO FALSO…).
 *
 * Only the ones those games could come up with: a letter away from a word of
 * Estándar (or two of its letters swapped). Sources: every list in ./source
 * (Spanish), macOS's /usr/share/dict (English: Webster's 2nd, public domain),
 * the first names and places below, and the forms no list has: verbs with
 * their pronouns ("dame", "hacerlo"), diminutives ("casita"), voseo
 * ("tenes"), and what comes from words of three letters ("raws").
 *
 * Run: node src/scripts/generateRealWords.cjs
 */
const fs = require("fs");
const path = require("path");

const data = (f) => path.join(__dirname, "../data", f);
const words = (f) => JSON.parse(fs.readFileSync(data(f), "utf8")).words;
const MIN = 4;
const MAX = 8;
const LETTERS = "abcdefghijklmnñopqrstuvwxyz";
const isVowel = (c) => "aeiou".includes(c);
const clean = (w) =>
  w
    .toLowerCase()
    .split("ñ")
    .map((p) => p.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .join("ñ");

const NAMES = `
cafe cafes fiance fiancee naive resume decor isis osiris samu omar mali lodio
aaron adam adrian africa aida alan albert alex alice alicia alison alonso amanda amelia andrea andres andrew
angela anna anne annie antonio argelia ariel arnold aron arturo asia aurora austria barbara beatriz belgica
benito berlin bernard bolivia boston brasil brazil brian bruce bruno cadiz canada canarias carla carlos carmen
carol carolina caroline catherine celia cesar charles chile china chris claire clara colin corea craig
cristina croacia cuba dallas dan daniel daniela dario dave david dennis denver diana diane diego donald doris
dorothy dublin dylan edgar edith edwin egipto egypt elaine eleanor elena elias elisa ellen elsa emilia emilio
england enrique eric erica ernest ernesto eslovenia espana esteban ester estonia ethel europa eva evan felipe
france frances francia gabriel gareth gary george gerald gerardo germany gloria gordon grecia greece helen
henry howard iceland india ines iran ireland irene iris irlanda isaac isabel ismael israel italia italy ivan
jacob jaen jaime james jane janet japan japon jason javier jean jesse jesus joan joanne joel john jorge jose
juan judith julia julian karen keith kelly kenia kenneth kenya kevin korea larry laura lauren leandro leon
leonard leonardo leslie letonia lima linda lisa lituania london londres lorena lorenzo louis lucas lucia luis
madrid malaga malta manuel mara marcelo marcos maria marian mariana marie marina mario marisa marta martin
mary mateo mexico michael miguel milan miriam monaco monica nadia natalia nathan neil nepal nerea nicolas
nigeria noelia nora norman noruega norway olga oliver oscar oslo pablo panama paola paris patricia patrick
paul paula pedro peru peter philip pilar poland polonia portugal rachel rafael ralph ramon raquel raul raymond
rebecca ricardo richard robert roberto rocio rodrigo roger roma rome ronald rosa rose ross ruben rusia russia
samuel sandra santiago sara sarah saul scotland scott senegal serbia sergio sharon silvia simon siria sofia
sonia soria spain stan stella stephen steven stuart sudan suecia suiza susan susana sweden teresa teruel texas
theresa thomas tina toledo tomas trevor turquia ucrania valeria valerie vernon victor vincent violeta virginia
wales walter wendy yolanda
`
  .trim()
  .split(/\s+/);

const PRONOUNS = ["me", "te", "se", "le", "lo", "la", "nos", "os", "les", "los", "las"];
/** Short or irregular ones the rules below don't reach */
const SHORT_VERBS = "dar ver ser ir oir".split(" ");
const IMPERATIVES = "da di haz pon ven ten sal ve se oye den digan hagan pongan vengan tengan vean diga haga ponga venga tenga vea".split(" ");

/** @param known every word there is */
function spanishForms(known) {
  const out = new Set();
  const withPronouns = (w) => {
    for (const p of PRONOUNS) out.add(w + p);
  };
  for (const w of [...known, ...SHORT_VERBS]) {
    const ending = w.slice(-2);
    if ((w.length >= 4 && ["ar", "er", "ir"].includes(ending)) || SHORT_VERBS.includes(w)) {
      const stem = w.slice(0, -2);
      const own = ending === "ar" ? "a" : "e";
      const other = ending === "ar" ? "e" : "a";
      withPronouns(w);
      // mira-me, mire-me, miren-me, mirad-me, mira-os (only forms that exist:
      // the irregular ones too, "piensa-lo", further down)
      for (const f of [stem + own, stem + other, `${stem}${other}n`]) if (known.has(f)) withPronouns(f);
      const you = w.slice(0, -1) + "d";
      withPronouns(you);
      out.add(`${w.slice(0, -1)}os`);
      out.add(`${stem}${ending === "ar" ? "as" : ending === "er" ? "es" : "is"}`);
    }
    // Diminutives: casa-casita, poco-poquito, vaso-vasito, flor-florcita
    if (/[oa]s?$/.test(w)) {
      const [, base, end] = w.match(/^(.*?)([oa]s?)$/);
      const soft = base.replace(/c$/, "qu").replace(/g$/, "gu").replace(/z$/, "c");
      out.add(`${soft}it${end}`);
    } else if (/[lj]$/.test(w)) {
      for (const e of ["ito", "ita", "itos", "itas"]) out.add(w + e);
    }
  }
  // Stem-changing imperatives: any present ending in A or E of a known plural
  // (piensa / piensan, vuelve / vuelven)
  for (const w of known) if (/[ae]$/.test(w) && known.has(`${w}n`) && known.has(`${w}s`)) withPronouns(w);
  for (const w of IMPERATIVES) withPronouns(w);
  return out;
}

/** What comes from an English word: raw-raws, sad-sadder */
function englishForms(w) {
  const out = [];
  const twice = /[^aeiou][aeiou][bdgklmnprt]$/.test(w) ? w + w.at(-1) : null;
  const stem = w.endsWith("e") ? w.slice(0, -1) : w;
  out.push(`${w}s`, `${w}es`, `${stem}ed`, `${stem}er`, `${stem}ers`, `${stem}est`, `${stem}ing`, `${stem}ings`, `${stem}y`);
  if (twice) out.push(`${twice}ed`, `${twice}er`, `${twice}ers`, `${twice}est`, `${twice}ing`, `${twice}y`);
  if (w.endsWith("y")) out.push(...["ies", "ied", "ier", "iest", "ily"].map((e) => w.slice(0, -1) + e));
  return out;
}

function spanish() {
  const out = new Set();
  const dir = path.join(__dirname, "source");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    // (each list has its own shape: every quoted word in it)
    for (const m of fs.readFileSync(path.join(dir, f), "utf8").normalize("NFC").matchAll(/"([^"\s]+)"/g)) out.add(clean(m[1]));
  }
  for (const w of [...words("hard.json"), ...words("easy.json")]) out.add(w);
  // (its forms, from the game's own words: the raw lists have odd verbs)
  for (const w of spanishForms(new Set([...words("hard.json"), ...words("easy.json")]))) out.add(w);
  return out;
}

function english() {
  const out = new Set();
  for (const f of ["web2", "propernames"]) {
    for (const w of fs.readFileSync(`/usr/share/dict/${f}`, "utf8").split("\n")) if (/^[A-Za-z]+$/.test(w)) out.add(w.toLowerCase());
  }
  // (its plurals and verb forms aren't in it)
  for (const w of [...out].filter((k) => k.length === 3).concat(words("en-hard.json"))) for (const f of englishForms(w)) out.add(f);
  return out;
}

/** A letter away from one of `easy`, or with two of its letters swapped */
function near(w, easy) {
  for (let i = 0; i < w.length; i++) {
    for (const c of LETTERS) if (c !== w[i] && easy.has(w.slice(0, i) + c + w.slice(i + 1))) return true;
    for (let j = i + 1; j < w.length; j++) {
      if (w[i] === w[j] || isVowel(w[i]) !== isVowel(w[j])) continue;
      const k = [...w];
      [k[i], k[j]] = [k[j], k[i]];
      if (easy.has(k.join(""))) return true;
    }
  }
  return false;
}

for (const [language, all, easyFile, hardFile] of [
  ["es", spanish(), "easy.json", "hard.json"],
  ["en", english(), "en-easy.json", "en-hard.json"],
]) {
  const easy = new Set(words(easyFile));
  const has = new Set([...easy, ...words(hardFile)]);
  const real = [...new Set([...all, ...NAMES])]
    .filter((w) => w.length >= MIN && w.length <= MAX && /^[a-zñ]+$/.test(w) && !has.has(w) && near(w, easy))
    .sort();
  fs.writeFileSync(data(`${language}-real.json`), JSON.stringify({ words: real }));
  console.log(language, real.length, fs.statSync(data(`${language}-real.json`)).size);
}
