/** Small word helpers for the FIESTA games (dictionaries are lower case) */

export type Rng = () => number;

/** Deterministic random numbers (tests, and one seed per game if needed) */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(list: readonly T[], rng: Rng): T =>
  list[Math.floor(rng() * list.length)];

export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const VOWELS = "aeiou";
export const ALPHABET = "abcdefghijklmnñopqrstuvwxyz";
/** The party's alphabet (keyboards, filler letters): English has no ñ */
export const alphabetFor = (language: string) =>
  language === "en" ? ALPHABET.replace("ñ", "") : ALPHABET;
let partyLanguage = "es";
/** The host sets the room's language when the party's dictionaries load */
export function setPartyLanguage(language: string) {
  partyLanguage = language;
}
export const partyAlphabet = () => alphabetFor(partyLanguage);
/** Common consonants (fake words should look Spanish) */
export const CONSONANTS = "bcdfglmnprstv";

export function letterCounts(word: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of word) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

/** Letters `word` needs that `pool` doesn't have (with repeats) */
export function missingLetters(word: string, pool: Map<string, number>): string[] {
  const left = new Map(pool);
  const missing: string[] = [];
  for (const c of word) {
    const n = left.get(c) ?? 0;
    if (n > 0) left.set(c, n - 1);
    else missing.push(c);
  }
  return missing;
}

export const canForm = (word: string, pool: Map<string, number>) =>
  missingLetters(word, pool).length === 0;

/** Words of the list (other than `base`) that the letters of `base` form */
export function subWords(
  base: string,
  list: readonly string[],
  minLen = 4,
  maxLen = base.length - 1,
): string[] {
  const pool = letterCounts(base);
  return list.filter(
    (w) => w !== base && w.length >= minLen && w.length <= maxLen && canForm(w, pool),
  );
}

export const byLength = (list: readonly string[], min: number, max: number) =>
  list.filter((w) => w.length >= min && w.length <= max);

/** Lower case, without accents (ñ stays): how the dictionaries write words */
export function cleanWord(raw: string): string {
  // ñ kept aside while accents are stripped (NFD would split it too)
  return raw
    .toLowerCase()
    .split("ñ")
    .map((part) => part.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    .join("ñ")
    .replace(/[^a-zñ]/g, "");
}

/** Why a typed word was refused (shown on the phone) */
export type Refusal =
  | "notWord"
  | "notOnBoard"
  | "repeat"
  | "banned"
  | "fake"
  | "turn"
  | "wait"
  | "short"
  | "done"
  | "wrongSolve"
  /** ESCALERA: more than one letter changed */
  | "oneLetter"
  /** ESCALERA: no way to the last word from there */
  | "noPath"
  /** LEXIDLE: not as long as the word */
  | "size";

export interface Attempt {
  word: string;
  ok: boolean;
  reason?: Refusal;
}
