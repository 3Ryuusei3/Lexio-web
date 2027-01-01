import { SCREEN_SIGN_MS } from "../../constant";
/**
 * INFINITO and BABEL: the LEXIO bar (rewritten in December 2026: the user
 * found the old ladder, which had to be kept going against the clock, unfair
 * whenever no word came to mind).
 *
 * One bar for the whole level that never goes down: every word found fills it
 * with its letters, and half as much again if it comes right after another
 * (quickFill; waiting takes nothing away). 35 % of the board's letters, MODO
 * LEXIO: every word is worth ×2 until the level ends and gives a hint letter.
 * 60 %, SÚPER LEXIO: ×3 until the end, and three words show how they
 * start as it comes in. Nothing to lose: once in, it stays.
 */

/** The bar's two marks */
export const TIER_LEXIO = 1;
export const TIER_SUPER = 2;

/** How much of the board's letters each mark asks for. Rooms: everyone's
 *  words fill it, and a group finds nearly the whole board, so more. (Tried
 *  with a simulation: at 25 % and 45 % the points doubled; at 50 % and 75 %,
 *  as it began, a usual player of INFINITO got to MODO in 1 level of 5: now,
 *  in most. BABEL: MODO on every floor, SÚPER on half of them) */
export const lexioShares = (players = 1): { mode: number; super: number } =>
  players >= 5
    ? { mode: 0.55, super: 0.75 }
    : players >= 3
      ? { mode: 0.45, super: 0.7 }
      : { mode: 0.35, super: 0.6 };
/** Whatever asks for more (BARRA PESADA), never past these */
export const MODE_SHARE_MAX = 0.85;
export const SUPER_SHARE_MAX = 0.95;

/** INFINITO: the golden words and those with the X tile fill it twice */
export const SPECIAL_FILL = 2;
/** CARGA LARGA: from this many letters a word fills twice */
export const LONG_FILL_LETTERS = 6;
/** CARGA CORTA: up to this many, half */
export const SHORT_FILL_LETTERS = 4;

export interface LexioState {
  /** Letters in the bar */
  charge: number;
  /** The mark passed (0: none) */
  tier: number;
}

/** What an era's rules or BABEL's cards change in the bar */
export interface LexioTuning {
  /** What the marks ask for × this */
  barFactor: number;
  /** Long and short words fill × this */
  longFill?: number;
  shortFill?: number;
  /** The level starts with this part of the bar full (0–1) */
  start?: number;
}

export const DEFAULT_LEXIO: LexioTuning = { barFactor: 1 };

/** What a word puts in the bar */
export const wordCharge = (length: number, special = false, tuning: LexioTuning = DEFAULT_LEXIO) =>
  length *
  (special ? SPECIAL_FILL : 1) *
  (length >= LONG_FILL_LETTERS ? (tuning.longFill ?? 1) : 1) *
  (length <= SHORT_FILL_LETTERS ? (tuning.shortFill ?? 1) : 1);

/** COMBO: a word this soon after the same player's last one… */
export const QUICK_MS = 6000;
/** …fills this many times more, until SÚPER LEXIO: who strings words together
 *  gets there more often, on purpose (the user). Going slowly loses nothing */
export const QUICK_FILL = 1.5;
/** What a word's charge is multiplied by (`last`: when the same player found
 *  the one before, or later if MODO LEXIO's sign stopped the clock since) */
export const quickFill = (last: number | undefined, now: number, ms = QUICK_MS) =>
  isCombo(last, now, ms) ? QUICK_FILL : 1;
/** (`ms`: how long a combo lasts, BABEL's cards change it) */
export const isCombo = (last: number | undefined, now: number, ms = QUICK_MS) =>
  last !== undefined && now - last <= ms;

/** What a whole board would put in it (the special words count twice here
 *  too, so they get there sooner but the marks don't move; the rules on
 *  long and short words don't, or they would change nothing) */
export const boardCharge = (words: readonly string[], special: (word: string) => boolean = () => false) =>
  words.reduce((sum, w) => sum + wordCharge(w.length, special(w)), 0);

export interface LexioMarks {
  mode: number;
  /** The end of the bar */
  super: number;
}

/** Where the marks are on a board that would put `total` in the bar */
export function lexioMarks(total: number, players = 1, tuning: LexioTuning = DEFAULT_LEXIO): LexioMarks {
  const shares = lexioShares(players);
  // (a hair less: 60 × 0.7 isn't 42 for a computer)
  const at = (share: number, max: number) =>
    Math.max(1, Math.ceil(total * Math.min(max, share * tuning.barFactor) - 1e-6));
  return { mode: at(shares.mode, MODE_SHARE_MAX), super: at(shares.super, SUPER_SHARE_MAX) };
}

/** The bar as a level starts */
export const emptyLexio = (marks?: LexioMarks, tuning: LexioTuning = DEFAULT_LEXIO): LexioState => ({
  // (never in MODO LEXIO from the start)
  charge: marks ? Math.min(marks.mode - 1, Math.round(marks.super * (tuning.start ?? 0))) : 0,
  tier: 0,
});

/** A word found: the bar, and the marks it passed, if any (`tierUp`: the one
 *  reached; `climbed`: how many, a long word may pass both) */
export function lexioOnWord(
  s: LexioState,
  gain: number,
  marks: LexioMarks,
): { state: LexioState; tierUp?: number; climbed: number } {
  const charge = s.charge + gain;
  const tier = Math.max(s.tier, charge >= marks.super ? TIER_SUPER : charge >= marks.mode ? TIER_LEXIO : 0);
  return { state: { charge, tier }, tierUp: tier > s.tier ? tier : undefined, climbed: tier - s.tier };
}

/** 0–1: how full the bar is */
export const lexioFill = (s: LexioState, marks: LexioMarks) => Math.min(1, s.charge / marks.super);
/** 0–1: where on it MODO LEXIO is */
export const lexioMark = (marks: LexioMarks) => Math.min(1, marks.mode / marks.super);

/** (what most boards have: for a host on an app from before, that doesn't say) */
export const LEXIO_MARK = 2 / 3;

/** Points in MODO LEXIO and in SÚPER LEXIO */
export const LEXIO_STEPS: readonly [number, number] = [2, 3];
/** The multiplier of a mark passed (0: ×1) */
export const lexioMultiplier = (tier: number, steps: readonly number[] = LEXIO_STEPS) =>
  tier <= 0 ? 1 : steps[Math.min(tier, steps.length) - 1];

/** Words that show how they start as each one comes in */
export const lexioStarts = (tier: number) => (tier >= TIER_SUPER ? 3 : 0);
/** Hint letters each word found in either of them gives */
export const MODE_HINTS = 1;

/** It lasts until the level ends. (The screens still get a time, far away: an
 *  app from before asks for one) */
export const LEXIO_KEEPS_MS = 60 * 60 * 1000;

/** SÚPER LEXIO comes in: its sign crosses the screen and the
 *  round's clock stops meanwhile (that time is given back to the round;
 *  the sign's animation in index.scss lasts the same) */
export const LEXIO_BANNER_MS = SCREEN_SIGN_MS;
/** …and so does MODO LEXIO's quicker one (index.scss,
 *  `.lexio-sign-layer--step`): how long the clocks stop when it starts */
export const LEXIO_STEP_MS = 1100;
export const lexioSignMs = (big: boolean) => (big ? LEXIO_BANNER_MS : LEXIO_STEP_MS);

/** A multiplier as it reads: ×1,5 (×1.5 in English) */
export const fmtMultiplier = (n: number, lang = "es") =>
  n.toLocaleString(lang.startsWith("en") ? "en-US" : "es-ES", { maximumFractionDigits: 2 });

// ── Hints ─────────────────────────────────────────────────────

/** SÚPER LEXIO's help: the first letters of a word (not scattered ones) */
export const WORD_START_LETTERS = 2;

/** A hint never finishes a word: one of its letters, at least, is for the
 *  player to find (a board ended with whole words in hints) */
export const canHint = (word: string, shown: readonly Hint[]) =>
  new Set(shown.filter((h) => h.word === word).map((h) => h.index)).size < word.length - 1;

/** The hints of several sources together, under the same rule */
export function neverWhole<T extends Hint>(hints: T[]): T[] {
  const seen = new Map<string, Set<number>>();
  const out = hints.filter(({ word, index }) => {
    const at = seen.get(word) ?? new Set<number>();
    if (!at.has(index) && at.size >= word.length - 1) return false;
    seen.set(word, at.add(index));
    return true;
  });
  return out.length === hints.length ? hints : out;
}

/**
 * How `n` missing words start: their first WORD_START_LETTERS letters, the
 * shortest words first (the easiest to finish), and those that show the
 * least already. Letters already shown aren't repeated.
 */
export function pickWordStarts(missing: string[], shown: Hint[], n: number): Hint[] {
  const shownIn = (w: string) => shown.filter((h) => h.word === w).length;
  const startShown = (w: string) =>
    Array.from({ length: Math.min(WORD_START_LETTERS, w.length) }, (_, i) => i).every((i) =>
      shown.some((h) => h.word === w && h.index === i),
    );
  const words = missing
    .filter((w) => !startShown(w) && canHint(w, shown))
    .sort((a, b) => a.length - b.length || shownIn(a) - shownIn(b) || a.localeCompare(b))
    .slice(0, n);
  const out: Hint[] = [];
  for (const word of words)
    for (let index = 0; index < Math.min(WORD_START_LETTERS, word.length); index++)
      if (!shown.some((h) => h.word === word && h.index === index) && canHint(word, [...shown, ...out]))
        out.push({ word, index });
  return out;
}

/** 15 s without a word: a letter of a missing word shows */
export const AUTO_HINT_MS = 15000;
export const MAX_AUTO_HINTS = 3;
/** Every this many words found out of MODO LEXIO (in it, every word
 *  gives one), a letter of a missing word (INFINITO and BABEL) */
export const WORDS_PER_HINT = 3;

export interface Hint {
  word: string;
  index: number;
}

/** Letters no hint may show (the hidden tile's, the fake one's): a hint
 *  never gives a secret letter away */
export const hintAllowed = (h: Hint, banned?: ReadonlySet<string>) =>
  !banned || !banned.has((h.word[h.index] ?? "").toLowerCase());
export const allowedHints = (hints: Hint[], banned?: ReadonlySet<string>) =>
  banned && banned.size > 0 ? hints.filter((h) => hintAllowed(h, banned)) : hints;

/** The same letters once each (two sources can show the same cell) */
export function uniqueHints<T extends Hint>(hints: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const h of hints) {
    const key = `${h.word}:${h.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(h);
  }
  return out.length === hints.length ? hints : out;
}

/**
 * How a missing word starts: its first letter not shown yet, counting from
 * the start (never a `banned` one: the next). The words with fewer letters
 * on view first, so they spread out (INFINITO from era 5, the perfect
 * prize)
 */
export function pickStartHint(
  missing: string[],
  shown: Hint[],
  rand: () => number = Math.random,
  banned?: ReadonlySet<string>,
): Hint | null {
  const options: Hint[] = [];
  for (const word of missing.filter((w) => canHint(w, shown)))
    for (let index = 0; index < word.length; index++) {
      if (shown.some((h) => h.word === word && h.index === index)) continue;
      if (!hintAllowed({ word, index }, banned)) continue;
      options.push({ word, index });
      break;
    }
  if (options.length === 0) return null;
  const shownIn = (w: string) => shown.filter((h) => h.word === w).length;
  const least = Math.min(...options.map((o) => shownIn(o.word)));
  const pool = options.filter((o) => shownIn(o.word) === least);
  return pool[Math.floor(rand() * pool.length)];
}

/** A letter of a missing word, at a random place, not shown yet (never
 *  one of the `banned` letters) */
export function pickHint(
  missing: string[],
  shown: Hint[],
  rand: () => number = Math.random,
  banned?: ReadonlySet<string>,
): Hint | null {
  const options: Hint[] = [];
  for (const word of missing.filter((w) => canHint(w, shown)))
    for (let index = 0; index < word.length; index++)
      if (!shown.some((h) => h.word === word && h.index === index) && hintAllowed({ word, index }, banned))
        options.push({ word, index });
  // Words with fewer letters shown first, so the hints spread out
  if (options.length === 0) return null;
  const shownIn = (w: string) => shown.filter((h) => h.word === w).length;
  const least = Math.min(...options.map((o) => shownIn(o.word)));
  const pool = options.filter((o) => shownIn(o.word) === least);
  return pool[Math.floor(rand() * pool.length)];
}

// ── RELÁMPAGO ─────────────────────────────────────────────────

export const LIGHTNING_WARN_MS = 1000;
export const LIGHTNING_BLACKOUT_MS = 2000;
export const LIGHTNING_LETTER_MS = 1000;
const LIGHTNING_CYCLE_MS = LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS + LIGHTNING_LETTER_MS;
/** None in the round's first seconds (the board is being read)… */
const LIGHTNING_FIRST_MS = 4000;
/** …nor right before the letters show */
const LIGHTNING_MARGIN_MS = 3000;
/** Less than this until the letters show: two strikes, not three */
export const LIGHTNING_THREE_FROM_MS = 22000;

export type LightningPhase = "none" | "warn" | "blackout" | "letter";

/**
 * When each strike starts (ms into the round): three before the letters
 * show (two if they show in under 22 s, fewer if even those don't fit),
 * spread evenly between the round's first seconds and a margin before the
 * reveal. Each one: its tiles flicker 1 s (a failing light), the word list
 * goes dark 2 s, then only that letter's cells 1 s more.
 */
export function lightningSchedule(revealMs: number, maxStrikes = 3): number[] {
  const from = LIGHTNING_FIRST_MS;
  const to = revealMs - LIGHTNING_MARGIN_MS;
  // (BABEL, Tormenta with Tijeras: two at most)
  let n = Math.min(maxStrikes, revealMs >= LIGHTNING_THREE_FROM_MS ? 3 : 2);
  while (n > 0 && (to - from) / n < LIGHTNING_CYCLE_MS) n--;
  if (n === 0) return [];
  const slot = (to - from) / n;
  return Array.from({ length: n }, (_, i) =>
    Math.round(from + i * slot + (slot - LIGHTNING_CYCLE_MS) / 2),
  );
}

/** Where the lightning is, ms into the round, with its strikes' starts */
export function lightningPhase(elapsedMs: number, starts: number[]): LightningPhase {
  for (const s of starts) {
    const t = elapsedMs - s;
    if (t < 0 || t >= LIGHTNING_CYCLE_MS) continue;
    if (t < LIGHTNING_WARN_MS) return "warn";
    if (t < LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS) return "blackout";
    return "letter";
  }
  return "none";
}

/** When (ms into the round) the lightning's phase changes next (Infinity:
 *  no more strikes) */
export function nextLightningChange(elapsedMs: number, starts: number[]): number {
  const bounds = starts.flatMap((s) => [
    s,
    s + LIGHTNING_WARN_MS,
    s + LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS,
    s + LIGHTNING_CYCLE_MS,
  ]);
  return bounds.find((b) => b > elapsedMs) ?? Infinity;
}
