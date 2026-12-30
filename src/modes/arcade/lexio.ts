import { SCREEN_SIGN_MS } from "../../constant";
import { byBoardSize } from "../../utils/boardSize";
import { BOARD_WORDS } from "../infinite";
/**
 * INFINITO arcade: the LEXIO bar. Every word charges it a little, much more
 * if it comes less than 5 s after the last one (COMBO) or uses the X tile;
 * full, it starts MODO LEXIO (12 s of bonus multiplier and how a few missing
 * words start). It empties every round.
 *
 * A ladder, not a switch: during MODO LEXIO the bar charges again, towards
 * SÚPER LEXIO (stronger, two more words' starts), and during SÚPER LEXIO
 * towards HIPER LEXIO (once a level: the first letter of every missing
 * word). When a step's clock runs out the player goes down one step with a
 * few seconds to climb again, not out; and once out, the bar charges again
 * in the same level, each time a bit bigger (so does each climb).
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
/** Each time the bar has filled in the level, the next one is this much
 *  bigger (RECARGA: the same size every time); no more after a few */
export const REFILL_FACTOR = 1.3;
export const REFILL_GROWTH_MAX = 4;
/** Rooms: every extra player makes the bar this much bigger, in steps that
 *  stop (INFINITO and BABEL): 2 players ×1,25, 3 or 4 ×1,5, 5 to 7 ×1,75,
 *  8 or more ×2 */
export const ROOM_EXTRA_PER_PLAYER = 0.25;
/** Extra players counted: 2 at most up to 4 players, 3 from 5, 4 from 8 */
export const ROOM_BIG_FROM = 5;
export const ROOM_HUGE_FROM = 8;
export const roomBarFactor = (players = 1) =>
  1 +
  ROOM_EXTRA_PER_PLAYER *
    (players >= ROOM_HUGE_FROM
      ? 4
      : players >= ROOM_BIG_FROM
        ? 3
        : Math.min(2, Math.max(0, players - 1)));

/** The ladder's steps */
export const TIER_LEXIO = 1;
export const TIER_SUPER = 2;
export const TIER_HYPER = 3;

export interface LexioState {
  charge: number;
  fills: number;
  combo: number;
  lastWordAt: number | null;
  xWords: number;
  /** The step running (0: none) and until when (ms) */
  tier: number;
  activeUntil: number;
  /** During a step: the charge towards the next one */
  superCharge: number;
  /** Steps climbed past MODO LEXIO in this level (each costs more) */
  climbs: number;
}

/** The steps' bars, by board (December 2026): this much per word on the
 *  board, so that HIPER LEXIO can be reached on every board, a small one
 *  too. Entering MODO LEXIO already takes some 6 words chained (its bar
 *  never goes under BAR_MIN); then SÚPER LEXIO some 3 more on a 12-word
 *  board up to 4–5 on a 24-word one, and HIPER LEXIO about as many again:
 *  11 to 15 words chained in all, nearly the whole board on small ones.
 *  (It was a whole MODO LEXIO bar each, at least 60: some 11 words just to
 *  get to SÚPER LEXIO, so on small boards HIPER was out of reach.) The
 *  era's growth of the bar stops at ×1 here (TIER_ERA_MAX): past it the
 *  steps asked for 6–7 words in 10 s, out of reach */
export const SUPER_PER_BOARD_WORD = 4.5;
export const HYPER_PER_BOARD_WORD = 3.75;
export const TIER_ERA_MAX = 1;
/** Each climb in the level makes the next one this much bigger */
export const CLIMB_FACTOR = 1.25;

export const emptyLexio = (): LexioState => ({
  charge: 0,
  fills: 0,
  combo: 0,
  lastWordAt: null,
  xWords: 0,
  tier: 0,
  activeUntil: 0,
  superCharge: 0,
  climbs: 0,
});

/** What an era's rules change in the bar (see ./eraRules) */
export interface LexioTuning {
  comboWindowMs: number;
  /** The bar's size × this */
  barFactor: number;
  /** Each refill in a level × this */
  refillFactor: number;
  /** Every step lasts × this (LEXIO LARGO) */
  msFactor?: number;
}

export const DEFAULT_LEXIO: LexioTuning = {
  comboWindowMs: COMBO_WINDOW_MS,
  barFactor: 1,
  refillFactor: REFILL_FACTOR,
};

export const barSize = (
  boardWords: number,
  fills: number,
  players = 1,
  factor = 1,
  refill = REFILL_FACTOR,
) =>
  Math.round(
    Math.min(BAR_MAX, Math.max(BAR_MIN, BAR_PER_BOARD_WORD * boardWords)) *
      Math.pow(refill, Math.min(REFILL_GROWTH_MAX, Math.max(0, fills))) *
      roomBarFactor(players) *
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
  /** The highest step that can be reached */
  maxTier?: number;
}

/** Every step's clock (10 s until December 2026: it fell too fast) */
export const LEXIO_MODE_MS = 12000;
/** A step's clock ran out: this long one step down, to climb again (was 5 s) */
export const LEXIO_DROP_MS = 7000;
/** Every word found while it runs keeps it going a little longer: MODO
 *  LEXIO half a second, SÚPER and HIPER LEXIO a whole one */
export const LEXIO_WORD_MS = 500;
export const SUPER_WORD_MS = 1000;
/** SÚPER / HIPER LEXIO comes in: its sign crosses the screen and the
 *  round's clock stops meanwhile (that time is given back to the round;
 *  the sign's animation in index.scss lasts the same) */
export const LEXIO_BANNER_MS = SCREEN_SIGN_MS;
/** …and so does MODO LEXIO's quicker one (index.scss,
 *  `.lexio-sign-layer--step`): how long the clocks stop when a step starts */
export const LEXIO_STEP_MS = 1100;
export const lexioSignMs = (big: boolean) => (big ? LEXIO_BANNER_MS : LEXIO_STEP_MS);

/** The state at `now`: a step whose clock ran out goes one down (with
 *  LEXIO_DROP_MS from then), MODO LEXIO out */
export function lexioSettle(s: LexioState, now: number, tuning: LexioTuning = DEFAULT_LEXIO): LexioState {
  let out = s;
  while (out.tier > 0 && now >= out.activeUntil) {
    out =
      out.tier > TIER_LEXIO
        ? {
            ...out,
            tier: out.tier - 1,
            activeUntil: out.activeUntil + LEXIO_DROP_MS * (tuning.msFactor ?? 1),
            superCharge: 0,
          }
        : { ...out, tier: 0, superCharge: 0 };
  }
  return out;
}

/** A word found: the new state, whether the bar just filled (MODO LEXIO)
 *  or a step was climbed in it (`tierUp`: the step reached; SÚPER LEXIO
 *  also as `superFilled`) */
export function lexioOnWord(
  before: LexioState,
  w: LexioWord,
  tuning: LexioTuning = DEFAULT_LEXIO,
): { state: LexioState; filled: boolean; superFilled?: boolean; tierUp?: number } {
  const s = lexioSettle(before, w.at, tuning);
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
  const ms = LEXIO_MODE_MS * (tuning.msFactor ?? 1);
  // A step running: the word keeps it going, and charges towards the next
  if (s.tier > 0) {
    next.activeUntil = s.activeUntil + (s.tier > TIER_LEXIO ? SUPER_WORD_MS : LEXIO_WORD_MS);
    if (s.tier >= (w.maxTier ?? TIER_HYPER)) return { state: next, filled: false };
    const superCharge = s.superCharge + gain;
    if (superCharge < tierSize(s.tier + 1, s.climbs, w.boardWords, w.players, tuning))
      return { state: { ...next, superCharge }, filled: false };
    const tier = s.tier + 1;
    return {
      state: { ...next, tier, superCharge: 0, climbs: s.climbs + 1, activeUntil: w.at + ms },
      filled: false,
      superFilled: tier === TIER_SUPER,
      tierUp: tier,
    };
  }
  const charge = s.charge + gain;
  const size = barSize(w.boardWords, s.fills, w.players, tuning.barFactor, tuning.refillFactor);
  if (charge < size) return { state: { ...next, charge }, filled: false };
  return {
    state: { ...next, charge: 0, fills: s.fills + 1, tier: TIER_LEXIO, superCharge: 0, activeUntil: w.at + ms },
    filled: true,
  };
}

/** The bar towards a step (by board; bigger with every climb already made
 *  in the level, but for HIPER LEXIO the climb to SÚPER LEXIO just made,
 *  which it always needs) */
export const tierSize = (
  tier: number,
  climbs: number,
  boardWords: number,
  players = 1,
  tuning: LexioTuning = DEFAULT_LEXIO,
) =>
  Math.round(
    (tier >= TIER_HYPER ? HYPER_PER_BOARD_WORD : SUPER_PER_BOARD_WORD) *
      boardWords *
      roomBarFactor(players) *
      Math.min(TIER_ERA_MAX, tuning.barFactor) *
      Math.pow(CLIMB_FACTOR, Math.max(0, climbs - (tier >= TIER_HYPER ? 1 : 0))),
  );

/** SÚPER LEXIO's first bar in a level */
export const superSize = (boardWords: number, players = 1, tuning: LexioTuning = DEFAULT_LEXIO) =>
  tierSize(TIER_SUPER, 0, boardWords, players, tuning);

/** 0–1: during a step, how near the next one is (1: no step above) */
export const superFill = (
  s: LexioState,
  boardWords: number,
  players = 1,
  tuning: LexioTuning = DEFAULT_LEXIO,
  maxTier = TIER_HYPER,
) =>
  s.tier >= maxTier
    ? 1
    : Math.min(1, s.superCharge / tierSize(s.tier + 1, s.climbs, boardWords, players, tuning));

/** 0–1: how full the bar is */
export const lexioFill = (
  s: LexioState,
  boardWords: number,
  players = 1,
  tuning: LexioTuning = DEFAULT_LEXIO,
) =>
  Math.min(1, s.charge / barSize(boardWords, s.fills, players, tuning.barFactor, tuning.refillFactor));

export interface LexioMode {
  multiplier: number;
  ms: number;
  /** Missing words it shows the start of (WORD_START_LETTERS each) */
  starts: number;
}
/** ×1,5 before the goal, ×2 past it; it shows how 4 to 7 missing words
 *  start, by board (modeStarts; LEXIO LARGO: it lasts × msFactor) */
export const lexioMode = (goalReached: boolean, msFactor = 1, boardWords: number = BOARD_WORDS.MIN): LexioMode => ({
  multiplier: goalReached ? 2 : 1.5,
  ms: LEXIO_MODE_MS * msFactor,
  starts: modeStarts(boardWords),
});

/** MODO LEXIO's word starts by board: 4 on a 12-word board up to 7 on a
 *  24-word one (the biggest boards), in between in proportion. (4 to 8, then
 *  3 to 6 for two days in December 2026: too few, even for someone who plays
 *  a lot; his games had 15 % fewer letters and he found fewer words) */
export const modeStarts = (boardWords: number) => byBoardSize(4, 7, boardWords);

/** SÚPER LEXIO: it starts the clock over (LEXIO LARGO too), ×3 before the
 *  goal and ×4 past it, and shows how 2 more missing words start (4 letters) */
export const lexioSuper = (goalReached: boolean, msFactor = 1): LexioMode => ({
  multiplier: goalReached ? 4 : 3,
  ms: LEXIO_MODE_MS * msFactor,
  starts: 2,
});

/** HIPER LEXIO (once a level): ×5 before the goal and ×6 past it, and the
 *  first letter of every missing word (`starts`: all of them) */
export const lexioHyper = (goalReached: boolean, msFactor = 1): LexioMode => ({
  multiplier: goalReached ? 6 : 5,
  ms: LEXIO_MODE_MS * msFactor,
  starts: Infinity,
});

/** A multiplier as it reads: ×1,5 (×1.5 in English) */
export const fmtMultiplier = (n: number, lang = "es") =>
  n.toLocaleString(lang.startsWith("en") ? "en-US" : "es-ES", { maximumFractionDigits: 2 });

/** A step's multiplier, hints and clock */
export const lexioTier = (
  tier: number,
  goalReached: boolean,
  msFactor = 1,
  boardWords: number = BOARD_WORDS.MIN,
): LexioMode =>
  tier >= TIER_HYPER
    ? lexioHyper(goalReached, msFactor)
    : tier === TIER_SUPER
      ? lexioSuper(goalReached, msFactor)
      : lexioMode(goalReached, msFactor, boardWords);

/** INFINITO's word starts for a step (December 2026, a little fewer than
 *  lexioTier's, BABEL's): MODO LEXIO 3 on a 12-word board up to 6 on a
 *  24-word one (3 to 7, then 2 to 5: too few, see modeStarts), SÚPER 2 more
 *  (4 letters), HIPER the first letter of every missing word */
export const ARCADE_MODE_STARTS = { min: 3, max: 6 } as const;
export const ARCADE_SUPER_STARTS = 2;
export const arcadeTierStarts = (tier: number, boardWords: number = BOARD_WORDS.MIN): number =>
  tier >= TIER_HYPER
    ? Infinity
    : tier === TIER_SUPER
      ? ARCADE_SUPER_STARTS
      : byBoardSize(ARCADE_MODE_STARTS.min, ARCADE_MODE_STARTS.max, boardWords);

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

/** HIPER LEXIO: a letter of every missing word: its first one, or the
 *  next one not shown yet (never a `banned` letter) when it already shows */
export const pickFirstLetters = (missing: string[], shown: Hint[], banned?: ReadonlySet<string>): Hint[] =>
  missing.flatMap((word) => {
    for (let index = 0; index < word.length; index++)
      if (
        !shown.some((h) => h.word === word && h.index === index) &&
        (!banned || !banned.has(word[index].toLowerCase()))
      )
        return [{ word, index }];
    return [];
  });

/** 15 s without a word: a letter of a missing word shows */
export const AUTO_HINT_MS = 15000;
export const MAX_AUTO_HINTS = 3;
/** Every this many words found out of MODO LEXIO (its steps give their
 *  own letters), a letter of a missing word (INFINITO and BABEL) */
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
  for (const word of missing)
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
  for (const word of missing)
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
