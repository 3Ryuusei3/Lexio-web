import { SCREEN_SIGN_MS } from "../../constant";
/**
 * INFINITO arcade: the LEXIO bar. Every word charges it a little, much more
 * if it comes less than 5 s after the last one (COMBO) or uses the X tile;
 * full, it starts MODO LEXIO (10 s of bonus multiplier and how two missing
 * words start). It empties every round and fills once (SEGUNDA CARGA: twice,
 * the second costing more). Sizes calibrated with the simulator: a normal
 * player fills it about one level in two, an expert nearly every level.
 * During MODO LEXIO the bar charges again, towards SÚPER LEXIO (three
 * quarters of the bar): full before the mode ends, it starts over as SÚPER LEXIO, stronger
 * and with three more words' starts (6 letters). Once per MODO LEXIO.
 */
export const COMBO_WINDOW_MS = 5000;
/** Charge by position in the combo: 2nd word +15, 3rd +20, 4th on +25 */
export const COMBO_GAINS = [0, 0, 15, 20, 25];
/** Every word: this much per letter */
export const WORD_GAIN_PER_LETTER = 1;
/** Words of 4 letters charge half */
export const SHORT_WORD_FACTOR = 0.5;
export const X_TILE_GAIN = 12;
/** Only the first words with the X tile count */
export const X_TILE_MAX_WORDS = 5;
/** Bar size: this much per word on the board, between the two limits */
export const BAR_PER_BOARD_WORD = 7;
export const BAR_MIN = 60;
/** (100: bigger boards, from era 2, made it too long to fill) */
export const BAR_MAX = 100;
export const SECOND_FILL_FACTOR = 1.6;
export const MAX_FILLS = 1;
/** Rooms: every extra player makes the bar this much bigger */
export const ROOM_EXTRA_PER_PLAYER = 0.25;

export interface LexioState {
  charge: number;
  fills: number;
  combo: number;
  lastWordAt: number | null;
  xWords: number;
  /** MODO LEXIO running until (ms), 0 if not */
  activeUntil: number;
  /** During MODO LEXIO: the charge towards SÚPER LEXIO */
  superCharge: number;
  /** This MODO LEXIO already went SÚPER (once each) */
  superOn: boolean;
}

/** SÚPER LEXIO's bar: this part of the MODO LEXIO bar it comes from (half
 *  was too easy: MODO LEXIO's hints and combos fill it in a moment) */
export const SUPER_BAR_FACTOR = 0.75;

export const emptyLexio = (): LexioState => ({
  charge: 0,
  fills: 0,
  combo: 0,
  lastWordAt: null,
  xWords: 0,
  activeUntil: 0,
  superCharge: 0,
  superOn: false,
});

/** What an era's rules change in the bar (see ./eraRules) */
export interface LexioTuning {
  comboWindowMs: number;
  /** The bar's size × this */
  barFactor: number;
  maxFills: number;
}

export const DEFAULT_LEXIO: LexioTuning = {
  comboWindowMs: COMBO_WINDOW_MS,
  barFactor: 1,
  maxFills: MAX_FILLS,
};

export const barSize = (boardWords: number, fills: number, players = 1, factor = 1) =>
  Math.round(
    Math.min(BAR_MAX, Math.max(BAR_MIN, BAR_PER_BOARD_WORD * boardWords)) *
      (fills >= 1 ? SECOND_FILL_FACTOR : 1) *
      (1 + ROOM_EXTRA_PER_PLAYER * Math.max(0, players - 1)) *
      factor,
  );

export const comboGain = (combo: number, wordLength: number) => {
  const g = COMBO_GAINS[Math.min(combo, COMBO_GAINS.length - 1)] ?? 0;
  return wordLength <= 4 ? g * SHORT_WORD_FACTOR : g;
};

export interface LexioWord {
  at: number;
  length: number;
  usesX: boolean;
  boardWords: number;
  players?: number;
}

/** A word found: the new state, whether the bar just filled (MODO LEXIO)
 *  or filled again in it (SÚPER LEXIO) */
export function lexioOnWord(
  s: LexioState,
  w: LexioWord,
  tuning: LexioTuning = DEFAULT_LEXIO,
): { state: LexioState; filled: boolean; superFilled?: boolean } {
  const combo =
    s.lastWordAt !== null && w.at - s.lastWordAt <= tuning.comboWindowMs ? s.combo + 1 : 1;
  const xCounts = w.usesX && s.xWords < X_TILE_MAX_WORDS;
  const next: LexioState = {
    ...s,
    combo,
    lastWordAt: w.at,
    xWords: s.xWords + (xCounts ? 1 : 0),
  };
  const gain = WORD_GAIN_PER_LETTER * w.length + comboGain(combo, w.length) + (xCounts ? X_TILE_GAIN : 0);
  // MODO LEXIO running: towards SÚPER LEXIO (once; nothing once it is on)
  if (w.at < s.activeUntil) {
    if (s.superOn) return { state: next, filled: false };
    const superCharge = s.superCharge + gain;
    if (superCharge < superSize(w.boardWords, w.players, tuning)) return { state: { ...next, superCharge }, filled: false };
    return { state: { ...next, superCharge: 0, superOn: true }, filled: false, superFilled: true };
  }
  // Nothing charges once it has filled (twice with SEGUNDA CARGA)
  if (s.fills >= tuning.maxFills) return { state: next, filled: false };
  const charge = s.charge + gain;
  const size = barSize(w.boardWords, s.fills, w.players, tuning.barFactor);
  if (charge < size) return { state: { ...next, charge }, filled: false };
  return { state: { ...next, charge: 0, fills: s.fills + 1, superCharge: 0, superOn: false }, filled: true };
}

/** SÚPER LEXIO's bar (SUPER_BAR_FACTOR of the first MODO LEXIO bar) */
export const superSize = (boardWords: number, players = 1, tuning: LexioTuning = DEFAULT_LEXIO) =>
  Math.round(barSize(boardWords, 0, players, tuning.barFactor) * SUPER_BAR_FACTOR);

/** 0–1: during MODO LEXIO, how near SÚPER LEXIO is */
export const superFill = (s: LexioState, boardWords: number, players = 1, tuning: LexioTuning = DEFAULT_LEXIO) =>
  s.superOn ? 1 : Math.min(1, s.superCharge / superSize(boardWords, players, tuning));

/** 0–1: how full the bar is */
export const lexioFill = (
  s: LexioState,
  boardWords: number,
  players = 1,
  tuning: LexioTuning = DEFAULT_LEXIO,
) =>
  s.fills >= tuning.maxFills
    ? 1
    : Math.min(1, s.charge / barSize(boardWords, s.fills, players, tuning.barFactor));

export interface LexioMode {
  multiplier: number;
  ms: number;
  /** Missing words it shows the start of (WORD_START_LETTERS each) */
  starts: number;
}
export const LEXIO_MODE_MS = 10000;
/** Every word found while it runs keeps it going a little longer: MODO
 *  LEXIO half a second, SÚPER LEXIO a whole one */
export const LEXIO_WORD_MS = 500;
export const SUPER_WORD_MS = 1000;
/** MODO LEXIO / SÚPER LEXIO comes in: its sign crosses the screen and the
 *  round's clock stops meanwhile (that time is given back to the round;
 *  the sign's animation in index.scss lasts the same) */
export const LEXIO_BANNER_MS = SCREEN_SIGN_MS;
/** 10 s: ×2 before the goal, ×3 past it; it shows how 2 missing words
 *  start (LEXIO LARGO: it lasts × msFactor) */
export const lexioMode = (goalReached: boolean, msFactor = 1): LexioMode => ({
  multiplier: goalReached ? 3 : 2,
  ms: LEXIO_MODE_MS * msFactor,
  starts: 2,
});

/** SÚPER LEXIO: it starts the clock over (LEXIO LARGO too), ×4 before the
 *  goal and ×5 past it, and shows how 3 more missing words start (6 letters) */
export const lexioSuper = (goalReached: boolean, msFactor = 1): LexioMode => ({
  multiplier: goalReached ? 5 : 4,
  ms: LEXIO_MODE_MS * msFactor,
  starts: 3,
});

// ── Hints ─────────────────────────────────────────────────────

/** MODO LEXIO's help: the first letters of a word (not scattered ones) */
export const WORD_START_LETTERS = 2;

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
    .filter((w) => !startShown(w))
    .sort((a, b) => a.length - b.length || shownIn(a) - shownIn(b) || a.localeCompare(b))
    .slice(0, n);
  const out: Hint[] = [];
  for (const word of words)
    for (let index = 0; index < Math.min(WORD_START_LETTERS, word.length); index++)
      if (!shown.some((h) => h.word === word && h.index === index)) out.push({ word, index });
  return out;
}

/** 15 s without a word: a letter of a missing word shows */
export const AUTO_HINT_MS = 15000;
export const MAX_AUTO_HINTS = 3;

export interface Hint {
  word: string;
  index: number;
}

/** A letter of a missing word, at a random place, not shown yet */
export function pickHint(
  missing: string[],
  shown: Hint[],
  rand: () => number = Math.random,
): Hint | null {
  const options: Hint[] = [];
  for (const word of missing)
    for (let index = 0; index < word.length; index++)
      if (!shown.some((h) => h.word === word && h.index === index)) options.push({ word, index });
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
