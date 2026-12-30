/**
 * The FIESTA games: how each one builds a round, takes answers and scores.
 * Pure functions: the host runs them (see ./controller) and the phones only
 * draw the round they receive. Rounds are plain data (they are broadcast).
 *
 * This file: the contract, shared helpers and the short games without a
 * keyboard (plus DESORDEN). Typing games: ./games2; team boards: ./games3.
 */
import type {
  Answer,
  FiestaGameId,
  FiestaPlayer,
  FiestaTeam,
  GameResult,
  PlayerOutcome,
} from "./types";
import {
  ALPHABET,
  partyAlphabet,
  CONSONANTS,
  VOWELS,
  byLength,
  cleanWord,
  letterCounts,
  makesWord,
  missingLetters,
  pick,
  shuffle,
  subWords,
  unseen,
  type Attempt,
  type Rng,
} from "./words";

export interface GameContext {
  /** Estándar: the boards and their words (where any word is good, every
   *  real one counts: `isWord`) */
  easy: string[];
  /** Experto: ¿EXISTE?'s real words, hard to believe */
  rare: string[];
  /** The ones only Experto has (not in Difícil either): FAROL's real words.
   *  Left out: `rare` */
  rarest?: string[];
  /** Every other word there is, the ones of ten letters too (DIEZ LETRAS) */
  full?: string[];
  /** Every word of both, and the real ones they don't have (es-real.json,
   *  en-real.json): nothing in it can pass for a made-up one, and a
   *  real word nobody asked for isn't told it doesn't exist */
  dict: Set<string>;
  /** Words seen lately, in any mode (none in a trial party: always the
   *  same boards) */
  recent?: Set<string>;
  rng: Rng;
  players: FiestaPlayer[];
}

/** What the host keeps while a game is played */
import type { BoardHints } from "./hints";

export interface PlayState {
  answers: Record<number, Answer>;
  /** ms taken off the game's clock (PATATA: a miss burns time) */
  cutMs?: number;
  /** Each game's own extra state (words found, the potato…) */
  x?: unknown;
  /** Board games: the hint letters on view (see ./hints; the engine keeps
   *  them, the games never touch them) */
  hints?: BoardHints;
}

export interface GameDef<R> {
  id: FiestaGameId;
  kind: "short" | "long";
  /** Ways it can be played, and how it plays in a MEZCLA party */
  teams: FiestaTeam[];
  defaultTeam: FiestaTeam;
  /** Rounds in a row each time it comes out */
  rounds: number;
  /** Someone is gone halfway: the round without them (left out: nothing in it
   *  was only theirs, or the game sees to it on its own clock) */
  leave?: (round: R, gone: number[], left: FiestaPlayer[]) => R;
  /** Answering early gives the speed bonus (see ./scoring) */
  speedBonus?: boolean;
  /** About how long it lasts (shown by the roulette) */
  nominalMs?: number;
  /** Out of the parties (kept so a party from an older app still draws) */
  retired?: boolean;
  /** No clock for the whole game on the screens (AHORCADO: only its turns) */
  noClock?: boolean;
  /** How long a practice round can last (left out: PRACTICE_MS) */
  practiceMs?: number;
  /** State when the round starts (default: no answers) */
  initState?(round: R, players: FiestaPlayer[], rng: Rng): PlayState;
  /** Called by the host's clock while it is played (timers inside a game) */
  onTick?(round: R, state: PlayState, ms: number, players: FiestaPlayer[], rng: Rng): PlayState | null;
  create(ctx: GameContext): R | null;
  playMs(round: R, speed: number): number;
  /** A phone's answer; null: ignored */
  act(round: R, state: PlayState, from: number, value: unknown, ms: number): PlayState | null;
  /** Everything needed is in: the round can end before its time */
  done(round: R, state: PlayState, players: FiestaPlayer[]): boolean;
  resolve(round: R, state: PlayState, players: FiestaPlayer[], team: FiestaTeam): GameResult;
}

export const up = (w: string) => w.toUpperCase();
/** A right answer's base points (the bonuses come on top, see ./scoring) */
export const RIGHT = 100;
/** Short games: rounds each time one comes out */
export const SHORT_ROUNDS = 5;
/** Faster as the party goes on, but never a blink (speed 4: ×0.74) */
/** A short game's time to answer: a third more than its base (it felt
 *  rushed), and the party's speed takes less of it away */
export const speedMs = (ms: number, speed: number) => Math.round((ms * 1.35) / (1 + 0.08 * (speed - 1)));

/** One answer per player; later ones are ignored */
export function firstAnswer(state: PlayState, from: number, value: unknown, ms: number): PlayState | null {
  if (state.answers[from]) return null;
  return { ...state, answers: { ...state.answers, [from]: { value, ms } } };
}

export const everyoneAnswered = (state: PlayState, players: FiestaPlayer[]) =>
  players.length > 0 && players.every((p) => state.answers[p.id]);

/** Right / wrong games (one right answer): points for each one right, and,
 *  played together, the team holds if at least half got it right */
export function judgeEach(
  state: PlayState,
  players: FiestaPlayer[],
  isRight: (value: unknown) => boolean,
): Pick<GameResult, "teamOk" | "players"> {
  const out: Record<number, PlayerOutcome> = {};
  let right = 0;
  for (const p of players) {
    const a = state.answers[p.id];
    if (!a) out[p.id] = { ok: null, points: 0 };
    else if (isRight(a.value)) {
      right++;
      out[p.id] = { ok: true, points: RIGHT };
    } else out[p.id] = { ok: false, points: 0 };
  }
  return { teamOk: players.length > 0 && right * 2 >= players.length, players: out };
}

// ── ¿EXISTE? ──────────────────────────────────────────────────────────────

export interface ExisteRound {
  word: string;
  real: boolean;
}

/** A made-up word that looks real: one or two letters swapped for others
 *  of the same kind (vowel for vowel, consonant for consonant) */
export function fakeWord(source: string, dict: Set<string>, rng: Rng): string | null {
  for (let attempt = 0; attempt < 30; attempt++) {
    const chars = source.split("");
    const changes = rng() < 0.6 ? 1 : 2;
    for (let c = 0; c < changes; c++) {
      const i = Math.floor(rng() * chars.length);
      const pool = VOWELS.includes(chars[i]) ? VOWELS : CONSONANTS;
      const options = pool.split("").filter((x) => x !== chars[i]);
      chars[i] = pick(options, rng);
    }
    const w = chars.join("");
    if (w !== source && !dict.has(w)) return w;
  }
  return null;
}

export const existe: GameDef<ExisteRound> = {
  id: "existe",
  kind: "short",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ rare, easy, dict, rng, recent }) {
    if (rng() < 0.5) {
      // Real: the rarer the better (not in the common list)
      const easySet = new Set(easy);
      const hard = byLength(rare, 6, 9).filter((w) => !easySet.has(w));
      const pool = unseen(hard.length ? hard : byLength(easy, 6, 9), recent);
      if (!pool.length) return null;
      return { word: up(pick(pool, rng)), real: true };
    }
    const source = byLength(easy, 6, 8);
    if (!source.length) return null;
    for (let i = 0; i < 10; i++) {
      const fake = fakeWord(pick(source, rng), dict, rng);
      if (fake) return { word: up(fake), real: false };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(7000, speed),
  act: (_r, state, from, value, ms) =>
    value === true || value === false ? firstAnswer(state, from, value, ms) : null,
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    return {
      team,
      ...judgeEach(state, players, (v) => v === round.real),
      revealKey: round.real ? "fiesta.reveal.exists" : "fiesta.reveal.madeUp",
      revealWord: round.word,
      revealTone: round.real ? "good" : "bad",
    };
  },
};

// ── INTRUSA ───────────────────────────────────────────────────────────────

export interface IntrusaRound {
  letters: string[];
  options: string[];
  intruder: number;
}

export const intrusa: GameDef<IntrusaRound> = {
  id: "intrusa",
  kind: "short",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, rng, recent }) {
    const bases = shuffle(unseen(byLength(easy, 7, 8), recent), rng).slice(0, 60);
    for (const base of bases) {
      const subs = subWords(base, easy, 4, 6);
      if (subs.length < 3) continue;
      const pool = letterCounts(base);
      // Looks like it fits, but one letter is not on the board
      const intruders = byLength(easy, 4, 6).filter(
        (w) => missingLetters(w, pool).length === 1,
      );
      if (!intruders.length) continue;
      const fits = shuffle(subs, rng).slice(0, 3);
      const bad = pick(intruders, rng);
      const options = shuffle([...fits, bad], rng);
      return {
        letters: shuffle(up(base).split(""), rng),
        options: options.map(up),
        intruder: options.indexOf(bad),
      };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(9000, speed),
  act: (round, state, from, value, ms) =>
    typeof value === "number" && value >= 0 && value < round.options.length
      ? firstAnswer(state, from, value, ms)
      : null,
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    return {
      team,
      ...judgeEach(state, players, (v) => v === round.intruder),
      revealKey: "fiesta.reveal.intruder",
      revealWord: round.options[round.intruder],
    };
  },
};

// ── DESORDEN ──────────────────────────────────────────────────────────────

export interface DesordenRound {
  /** The word's letters, scrambled */
  letters: string[];
  /** The word, and any other word with exactly those letters */
  valid: string[];
  word: string;
}

/** DESORDEN's own state: what each phone tried last */
export interface DesordenX {
  last: Record<number, Attempt>;
}

/** Letters given of the word (its first ones), by how much of the time has
 *  gone: one halfway, and on 5 letters or more another near the end */
export const desordenHint = (gone: number, letters: number) => (gone < 0.5 ? 0 : gone < 0.75 || letters < 5 ? 1 : 2);

export const desorden: GameDef<DesordenRound> = {
  id: "desorden",
  kind: "short",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, rng, recent }) {
    for (const word of shuffle(unseen(byLength(easy, 4, 6), recent), rng).slice(0, 40)) {
      let letters = shuffle(word.split(""), rng);
      for (let i = 0; i < 5 && letters.join("") === word; i++) letters = shuffle(word.split(""), rng);
      if (letters.join("") === word) continue;
      const anagrams = subWords(word, easy, word.length, word.length);
      return { letters: letters.map(up), valid: [word, ...anagrams].map(up), word: up(word) };
    }
    return null;
  },
  playMs: (round, speed) => speedMs(9000 + 900 * round.letters.length, speed),
  initState: () => ({ answers: {}, x: { last: {} } satisfies DesordenX }),
  act(round, state, from, value, ms) {
    if (state.answers[from] || typeof value !== "string") return null;
    const w = up(cleanWord(value));
    if (!w) return null;
    const x = (state.x as DesordenX | undefined) ?? { last: {} };
    if (w.length !== round.letters.length || !makesWord(round, w)) {
      return { ...state, x: { last: { ...x.last, [from]: { word: w, ok: false, reason: "notWord" } } } };
    }
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: w, ms } },
      x: { last: { ...x.last, [from]: { word: w, ok: true } } },
    };
  },
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    return {
      team,
      ...judgeEach(state, players, () => true),
      revealKey: "fiesta.reveal.word",
      revealWord: round.word,
    };
  },
};

// ── RELLENA ───────────────────────────────────────────────────────────────

export interface RellenaRound {
  /** The word with "_" in the hole */
  pattern: string;
  /** Letters that complete it */
  valid: string[];
  /** Buttons on the phones */
  options: string[];
}

/** Every letter that fits is taken: nobody else can make a word */
export const rellenaExhausted = (round: RellenaRound, state: PlayState) => {
  const taken = new Set(Object.values(state.answers).map((a) => a.value as string));
  return round.valid.every((c) => taken.has(c));
};

export const rellena: GameDef<RellenaRound> = {
  id: "rellena",
  kind: "short",
  teams: ["juntos", "todos"],
  defaultTeam: "juntos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, dict, rng, players, recent }) {
    const easySet = new Set(easy);
    // Usually enough letters for everyone; when not, the first ones get them
    const need = Math.max(2, Math.min(players.length, 4));
    const words = shuffle(unseen(byLength(easy, 4, 6), recent), rng).slice(0, 400);
    for (const w of words) {
      const pos = Math.floor(rng() * w.length);
      const filled = (c: string) => w.slice(0, pos) + c + w.slice(pos + 1);
      const valid = ALPHABET.split("").filter((c) => easySet.has(filled(c)));
      if (valid.length < need) continue;
      const shown = shuffle(valid, rng).slice(0, 9);
      const fillers = shuffle(
        // (never a letter that makes a rarer word: it would be a wrong answer)
        partyAlphabet().split("").filter((c) => !dict.has(filled(c))),
        rng,
      ).slice(0, Math.max(0, 12 - shown.length));
      return {
        pattern: up(w.slice(0, pos) + "_" + w.slice(pos + 1)),
        valid: shown.map(up),
        options: [...shown, ...fillers].map(up).sort((a, b) => a.localeCompare(b, "es")),
      };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(10000, speed),
  act(round, state, from, value, ms) {
    if (typeof value !== "string" || !round.options.includes(value)) return null;
    // A letter is for whoever takes it first
    if (Object.values(state.answers).some((a) => a.value === value)) return null;
    return firstAnswer(state, from, value, ms);
  },
  done: (round, state, players) => everyoneAnswered(state, players) || rellenaExhausted(round, state),
  resolve(round, state, players, team) {
    const exhausted = rellenaExhausted(round, state);
    const out: Record<number, PlayerOutcome> = {};
    let wrong = false;
    let missing = false;
    for (const p of players) {
      const a = state.answers[p.id];
      if (!a) {
        // No letters left for them: not their fault
        out[p.id] = { ok: null, points: 0, label: exhausted ? "fiesta.label.noLetters" : undefined };
        if (!exhausted) missing = true;
        continue;
      }
      const letter = a.value as string;
      const ok = round.valid.includes(letter);
      if (!ok) wrong = true;
      out[p.id] = { ok, points: ok ? RIGHT : 0, label: round.pattern.replace("_", letter) };
    }
    const someoneLeft = players.some((p) => !state.answers[p.id]);
    return {
      team,
      teamOk: players.length > 0 && !wrong && !missing,
      players: out,
      revealKey: "fiesta.reveal.fill",
      revealWord: round.valid.map((c) => round.pattern.replace("_", c)).join(" · "),
      endKey: exhausted && someoneLeft ? "fiesta.result.outOfLetters" : undefined,
    };
  },
};

// ── LA PALABRA CORRECTA ───────────────────────────────────────────────────

export interface BoardWord {
  word: string;
  /** Shown on the board (the others are empty slots) */
  shown: boolean;
  /** The slot the vote is about */
  target?: boolean;
}

export interface CorrectaRound {
  /** Board letters (all of them in sight) */
  letters: string[];
  board: BoardWord[];
  /** Words for the pink slot: only one can be made with the letters */
  options: string[];
  right: number;
}

/** Words offered for CORRECTA's slot (the right one and two decoys) */
export const CORRECTA_OPTIONS = 3;

/**
 * INTRUSA the other way round: a board with an empty pink slot and three
 * words of its size. Only one can be made with the letters; the others
 * each need one letter that isn't there.
 */
export const correcta: GameDef<CorrectaRound> = {
  id: "correcta",
  kind: "short",
  // Each one votes for themselves (together, the majority's vote counts)
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, rng, recent }) {
    for (const base of shuffle(unseen(byLength(easy, 7, 7), recent), rng).slice(0, 120)) {
      const subs = subWords(base, easy, 4, 6);
      if (subs.length < 5) continue;
      const pool = letterCounts(base);
      const target = pick(
        subs.filter((w) => w.length >= 5),
        rng,
      );
      if (!target) continue;
      // Decoys: same size, one letter missing from the board
      const decoys = shuffle(
        easy.filter((w) => w.length === target.length && missingLetters(w, pool).length === 1),
        rng,
      ).slice(0, CORRECTA_OPTIONS - 1);
      if (decoys.length < CORRECTA_OPTIONS - 1) continue;
      const others = shuffle(subs.filter((w) => w !== target), rng);
      const shown = others.slice(0, 3);
      const empty = others.slice(3, 5);
      const board: BoardWord[] = [
        ...shown.map((w) => ({ word: up(w), shown: true })),
        ...empty.map((w) => ({ word: up(w), shown: false })),
        { word: up(target), shown: false, target: true },
      ].sort((a, b) => a.word.length - b.word.length || a.word.localeCompare(b.word, "es"));
      const options = shuffle([target, ...decoys], rng);
      return {
        letters: shuffle(up(base).split(""), rng),
        board,
        options: options.map(up),
        right: options.indexOf(target),
      };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(15000, speed),
  act: (round, state, from, value, ms) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value < round.options.length
      ? // A vote can be changed until the round ends
        { ...state, answers: { ...state.answers, [from]: { value, ms } } }
      : null,
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    const votes = round.options.map(() => 0);
    const byTime = Object.values(state.answers).sort((a, b) => a.ms - b.ms);
    for (const a of byTime) votes[a.value as number]++;
    // The majority decides; a tie goes to whoever voted first among the tied
    const most = Math.max(...votes);
    const tied = votes.flatMap((n, i) => (n === most && n > 0 ? [i] : []));
    const chosen = tied.length === 1 ? tied[0] : byTime.find((a) => tied.includes(a.value as number))?.value;
    const judged = judgeEach(state, players, (v) => v === round.right);
    return {
      team,
      teamOk: chosen === round.right,
      players: judged.players,
      revealKey: "fiesta.reveal.word",
      revealWord: round.options[round.right],
    };
  },
};
