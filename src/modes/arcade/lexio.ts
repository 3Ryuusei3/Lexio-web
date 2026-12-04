/**
 * INFINITO arcade: the LEXIO bar. Every word charges it, more if it comes
 * less than 5 s after the last one (COMBO) or uses the X tile; full, it starts MODO LEXIO (bonus
 * multiplier and hint letters). It empties every round and fills at most
 * twice, the second time costing more.
 */
export const COMBO_WINDOW_MS = 5000;
/** Charge by position in the combo: 2nd word +15, 3rd +20, 4th on +25 */
export const COMBO_GAINS = [0, 0, 15, 20, 25];
/** Every word: this much per letter */
export const WORD_GAIN_PER_LETTER = 2;
/** Words of 4 letters charge half */
export const SHORT_WORD_FACTOR = 0.5;
export const X_TILE_GAIN = 12;
/** Only the first words with the X tile count */
export const X_TILE_MAX_WORDS = 5;
/** Bar size: this much per word on the board, between the two limits
 *  (some 6 words with the X tile fill it, 3 or 4 in combo) */
export const BAR_PER_BOARD_WORD = 6;
export const BAR_MIN = 45;
export const BAR_MAX = 100;
export const SECOND_FILL_FACTOR = 1.6;
export const MAX_FILLS = 2;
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
}

export const emptyLexio = (): LexioState => ({
  charge: 0,
  fills: 0,
  combo: 0,
  lastWordAt: null,
  xWords: 0,
  activeUntil: 0,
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

/** A word found: the new state and whether the bar just filled */
export function lexioOnWord(
  s: LexioState,
  w: LexioWord,
  tuning: LexioTuning = DEFAULT_LEXIO,
): { state: LexioState; filled: boolean } {
  const combo =
    s.lastWordAt !== null && w.at - s.lastWordAt <= tuning.comboWindowMs ? s.combo + 1 : 1;
  const xCounts = w.usesX && s.xWords < X_TILE_MAX_WORDS;
  const next: LexioState = {
    ...s,
    combo,
    lastWordAt: w.at,
    xWords: s.xWords + (xCounts ? 1 : 0),
  };
  // Nothing charges while MODO LEXIO runs or once it has filled twice
  if (w.at < s.activeUntil || s.fills >= tuning.maxFills) return { state: next, filled: false };
  const charge =
    s.charge +
    WORD_GAIN_PER_LETTER * w.length +
    comboGain(combo, w.length) +
    (xCounts ? X_TILE_GAIN : 0);
  const size = barSize(w.boardWords, s.fills, w.players, tuning.barFactor);
  if (charge < size) return { state: { ...next, charge }, filled: false };
  return { state: { ...next, charge: 0, fills: s.fills + 1 }, filled: true };
}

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
  hints: number;
}
/** Before the goal: ×2 for 6 s; past it: ×3 for 5 s. Both show 4 hint
 *  letters (LEXIO LARGO: they last × msFactor) */
export const lexioMode = (goalReached: boolean, msFactor = 1): LexioMode =>
  goalReached
    ? { multiplier: 3, ms: 5000 * msFactor, hints: 4 }
    : { multiplier: 2, ms: 6000 * msFactor, hints: 4 };

// ── Hints ─────────────────────────────────────────────────────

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

export const LIGHTNING_EVERY_MS = 15000;
export const LIGHTNING_WARN_MS = 1000;
export const LIGHTNING_BLACKOUT_MS = 1500;
export const LIGHTNING_LETTER_MS = 2000;

export type LightningPhase = "none" | "warn" | "blackout" | "letter";

/** Where in its cycle the lightning is, ms into the round: it warns 1 s, the
 *  word list goes dark 1,5 s, then that letter's cells 2 s more */
export function lightningPhase(elapsedMs: number): LightningPhase {
  if (elapsedMs < LIGHTNING_EVERY_MS - LIGHTNING_WARN_MS) return "none";
  const t = (elapsedMs + LIGHTNING_WARN_MS) % LIGHTNING_EVERY_MS;
  if (t < LIGHTNING_WARN_MS) return "warn";
  if (t < LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS) return "blackout";
  if (t < LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS + LIGHTNING_LETTER_MS) return "letter";
  return "none";
}

/** When (ms into the round) the lightning's phase changes next */
export function nextLightningChange(elapsedMs: number): number {
  const first = LIGHTNING_EVERY_MS - LIGHTNING_WARN_MS;
  if (elapsedMs < first) return first;
  const t = (elapsedMs + LIGHTNING_WARN_MS) % LIGHTNING_EVERY_MS;
  const bounds = [
    LIGHTNING_WARN_MS,
    LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS,
    LIGHTNING_WARN_MS + LIGHTNING_BLACKOUT_MS + LIGHTNING_LETTER_MS,
    LIGHTNING_EVERY_MS,
  ];
  const next = bounds.find((b) => b > t) ?? LIGHTNING_EVERY_MS;
  return elapsedMs + (next - t);
}
