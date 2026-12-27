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

/** Which letters a word has, a bit each (anything else shares one) */
const lettersMask = (word: string) => {
  let mask = 0;
  for (const c of word) {
    const i = ALPHABET.indexOf(c);
    mask |= 1 << (i < 0 ? 31 : i);
  }
  return mask;
};
/** Each dictionary's masks, worked out once: a board looks through the whole
 *  list, for many base words */
const masksOf = new WeakMap<readonly string[], Int32Array>();

/** Words of the list that the letters of `letters` form */
export function formable(letters: string, list: readonly string[], minLen: number, maxLen = letters.length): string[] {
  let masks = masksOf.get(list);
  if (!masks) {
    masks = Int32Array.from(list, lettersMask);
    masksOf.set(list, masks);
  }
  const others = ~lettersMask(letters);
  const pool = letterCounts(letters);
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    // (a letter that isn't there: out at once, as nearly every word)
    if (masks[i] & others) continue;
    const w = list[i];
    if (w.length >= minLen && w.length <= maxLen && canForm(w, pool)) out.push(w);
  }
  return out;
}

/** Words of the list (other than `base`) that the letters of `base` form */
export function subWords(
  base: string,
  list: readonly string[],
  minLen = 4,
  maxLen = base.length - 1,
): string[] {
  return formable(base, list, minLen, maxLen).filter((w) => w !== base);
}

/** The words not seen lately (all of them when hardly any is left) */
export function unseen(list: readonly string[], recent: Set<string> | undefined): readonly string[] {
  if (!recent?.size) return list;
  const fresh = list.filter((w) => !recent.has(w));
  return fresh.length >= 20 ? fresh : list;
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
  | "size"
  /** TELEPATÍA, FAROL: it doesn't start with those letters */
  | "start"
  /** FAROL: it had to be made up, and it exists */
  | "real"
  /** DERRUMBE: a word, but its letters aren't on the wall */
  | "letters"
  /** TIC TAC: a word of the letters, not what was asked for */
  | "order"
  /** SOPA GIGANTE: only a piece of a longer word */
  | "part";

/** Every word there is, in the party's language: the host's dictionaries, even
 *  the words no board has. The boards are made of the common ones, but any
 *  real word somebody comes up with counts (asked for by the user: «MARINO»
 *  didn't). Set by ./controller; without it, only each round's `valid` */
let everyWord: ReadonlySet<string> = new Set();
export const setEveryWord = (words: ReadonlySet<string>) => {
  everyWord = words;
};
export const isWord = (w: string) => everyWord.has(w.toLowerCase());

/** A real word the letters make, on the round's list or not */
export const makesWord = (round: { letters: string[]; valid: string[] }, w: string, minLen = 4) =>
  round.valid.includes(w) || (w.length >= minLen && isWord(w) && canForm(w, letterCounts(round.letters.join(""))));

export interface Attempt {
  word: string;
  ok: boolean;
  reason?: Refusal;
  /** When (the host's clock): the same word sent twice is two attempts */
  at?: number;
}
