/**
 * AHORCADO: a long word hidden on the main screen. Taking turns, each player
 * asks for a letter from their phone (points for every time it's in the
 * word); anyone can try to solve it at any moment. Seven wrong letters and
 * the man is hanged.
 */
import { up, type GameDef, type PlayState } from "./games";
import { emptyWords, nextInRing, typed, withLast, type WordsX } from "./games2";
import type { PlayerOutcome } from "./types";
import { ALPHABET, byLength, pick, shuffle, unseen } from "./words";

/** No clock for the whole game (only each turn's): it ends when the word
 *  is found, every letter is out or the man is hanged. This is only a
 *  safety net */
export const AHORCADO_MS = 15 * 60000;
/** Wrong letters until the drawing is done: each one adds a piece, from the
 *  ground up (ground, post, beam, rope, head, body, arms, legs) */
export const AHORCADO_LIVES = 10;
/** A turn not used in this long passes to the next one */
export const AHORCADO_TURN_MS = 12000;
/** After a wrong guess at the word: no other guess for this long (and the
 *  next turn is lost) */
export const AHORCADO_BLOCK_MS = 8000;
/** Each time the asked letter is in the word */
export const AHORCADO_LETTER_POINTS = 30;
/** Solving it: this, and more for each letter still hidden */
export const AHORCADO_SOLVE_POINTS = 150;
export const AHORCADO_HIDDEN_POINTS = 25;

export interface AhorcadoRound {
  word: string;
}

/** The last thing that happened (the main screen shows it) */
export interface AhorcadoEvent {
  kind: "hit" | "miss" | "solved" | "wrongSolve" | "timeout";
  by: number;
  letter?: string;
  /** hit: times it's in the word */
  n?: number;
  /** ms in the game (to show it once) */
  at: number;
}

export interface AhorcadoX extends WordsX {
  /** Letters asked, in order */
  asked: string[];
  misses: number;
  /** Whose turn it is to ask (null for a moment while it passes) */
  turn: number | null;
  turnAt: number;
  prev: number | null;
  order: number[];
  /** Lose their next turn (a wrong guess at the word) */
  skip: number[];
  /** Can't guess the word again until then (ms in the game) */
  blockedUntil: Record<number, number>;
  /** Points from the letters asked */
  letterPts: Record<number, number>;
  solvedBy: number | null;
  /** Hidden letters when it was solved */
  hiddenLeft: number;
  event: AhorcadoEvent | null;
}

/** The word as the main screen shows it: its letters asked, "" the rest */
export const shownWord = (word: string, asked: readonly string[]) =>
  word.split("").map((c) => (asked.includes(c) ? c : ""));

const hiddenCount = (word: string, asked: readonly string[]) =>
  word.split("").filter((c) => !asked.includes(c)).length;

/** The next one to ask, skipping those who lost their turn */
function nextTurn(x: AhorcadoX, players: Parameters<typeof nextInRing>[1]): Pick<AhorcadoX, "turn" | "skip"> {
  let skip = [...x.skip];
  let current = x.prev ?? x.turn;
  for (let k = 0; k < players.length + 1; k++) {
    const id = nextInRing(x.order, players, current);
    if (id === null) return { turn: null, skip };
    if (!skip.includes(id) || skip.length >= players.length) {
      return { turn: id, skip: skip.filter((s) => s !== id) };
    }
    skip = skip.filter((s) => s !== id);
    current = id;
  }
  return { turn: players[0]?.id ?? null, skip };
}

export const ahorcado: GameDef<AhorcadoRound> = {
  id: "ahorcado",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  noClock: true,
  create({ easy, rng, recent }) {
    // A common long word, with enough different letters to ask for
    const pool = byLength(easy, 8, 11).filter(
      (w) => [...w].every((c) => ALPHABET.includes(c)) && new Set(w).size >= 6,
    );
    if (!pool.length) return null;
    return { word: up(pick(unseen(pool, recent), rng)) };
  },
  playMs: () => AHORCADO_MS,
  initState: (_r, players, rng): PlayState => {
    const order = shuffle(
      players.map((p) => p.id),
      rng,
    );
    return {
      answers: {},
      x: {
        ...emptyWords(),
        asked: [],
        misses: 0,
        turn: order[0] ?? null,
        turnAt: 0,
        prev: null,
        order,
        skip: [],
        blockedUntil: {},
        letterPts: {},
        solvedBy: null,
        hiddenLeft: 0,
        event: null,
      } satisfies AhorcadoX,
    };
  },
  act(round, state, from, value, ms) {
    const x = state.x as AhorcadoX;
    if (x.solvedBy !== null) return null;
    const w = typed(value);
    if (!w) return null;
    // One letter: asking for it (on your turn)
    if (w.length === 1) {
      if (from !== x.turn) return withLast(state, x, from, { word: w, ok: false, reason: "turn" });
      if (x.asked.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
      const n = round.word.split("").filter((c) => c === w).length;
      const base = {
        ...x,
        asked: [...x.asked, w],
        turn: null,
        prev: from,
        last: { ...x.last, [from]: { word: w, ok: n > 0 } },
      };
      if (n === 0) {
        return {
          ...state,
          answers: { ...state.answers, [from]: state.answers[from] ?? { value: 0, ms } },
          x: {
            ...base,
            misses: x.misses + 1,
            wrong: { ...(x.wrong ?? {}), [from]: (x.wrong?.[from] ?? 0) + 1 },
            event: { kind: "miss", by: from, letter: w, at: ms },
          },
        };
      }
      return {
        ...state,
        answers: { ...state.answers, [from]: { value: 1, ms: state.answers[from]?.ms ?? ms } },
        x: {
          ...base,
          letterPts: { ...x.letterPts, [from]: (x.letterPts[from] ?? 0) + n * AHORCADO_LETTER_POINTS },
          found: { ...x.found, [from]: [...(x.found[from] ?? []), w] },
          firstMs: { ...(x.firstMs ?? {}), [from]: x.firstMs?.[from] ?? ms },
          event: { kind: "hit", by: from, letter: w, n, at: ms },
        },
      };
    }
    // A word: guessing it (anyone, any time; not right after a wrong guess)
    if ((x.blockedUntil[from] ?? 0) > ms) return withLast(state, x, from, { word: w, ok: false, reason: "wait" });
    if (w === round.word) {
      return {
        ...state,
        answers: { ...state.answers, [from]: { value: 1, ms } },
        x: {
          ...x,
          solvedBy: from,
          hiddenLeft: hiddenCount(round.word, x.asked),
          last: { ...x.last, [from]: { word: w, ok: true } },
          event: { kind: "solved", by: from, at: ms },
        },
      };
    }
    return {
      ...state,
      x: {
        ...x,
        skip: x.skip.includes(from) ? x.skip : [...x.skip, from],
        blockedUntil: { ...x.blockedUntil, [from]: ms + AHORCADO_BLOCK_MS },
        // (it was their turn: it passes)
        ...(x.turn === from ? { turn: null, prev: from } : {}),
        wrong: { ...(x.wrong ?? {}), [from]: (x.wrong?.[from] ?? 0) + 1 },
        last: { ...x.last, [from]: { word: w, ok: false, reason: "wrongSolve" } },
        event: { kind: "wrongSolve", by: from, at: ms },
      },
    };
  },
  onTick(_round, state, ms, players) {
    const x = state.x as AhorcadoX;
    if (x.solvedBy !== null) return null;
    // Passing the turn (a letter was asked), or its owner left
    if (x.turn === null || !players.some((p) => p.id === x.turn)) {
      return { ...state, x: { ...x, ...nextTurn(x, players), turnAt: ms } };
    }
    // A turn not used: the next one
    if (ms - x.turnAt > AHORCADO_TURN_MS) {
      const passed = { ...x, prev: x.turn };
      return {
        ...state,
        x: { ...passed, ...nextTurn(passed, players), turnAt: ms, event: { kind: "timeout", by: x.turn, at: ms } },
      };
    }
    return null;
  },
  done: (round, state) => {
    const x = state.x as AhorcadoX;
    return x.solvedBy !== null || x.misses >= AHORCADO_LIVES || hiddenCount(round.word, x.asked) === 0;
  },
  resolve(round, state, players, team) {
    const x = state.x as AhorcadoX;
    const out: Record<number, PlayerOutcome> = {};
    const hanged = x.solvedBy === null && x.misses >= AHORCADO_LIVES;
    for (const p of players) {
      const letters = x.letterPts[p.id] ?? 0;
      const solved = x.solvedBy === p.id;
      const points = letters + (solved ? AHORCADO_SOLVE_POINTS + x.hiddenLeft * AHORCADO_HIDDEN_POINTS : 0);
      const tried = state.answers[p.id] !== undefined || (x.wrong?.[p.id] ?? 0) > 0;
      out[p.id] = {
        ok: points > 0 ? true : tried ? false : null,
        points,
        label: solved ? "fiesta.label.solved" : letters ? `+${letters}` : undefined,
        hits: x.found[p.id]?.length ?? 0,
        misses: x.wrong?.[p.id] ?? 0,
        ms: x.firstMs?.[p.id] ?? (solved ? state.answers[p.id]?.ms : undefined),
      };
    }
    return {
      team,
      // Together: the word was found before the man was hanged
      teamOk: !hanged,
      players: out,
      revealKey: "fiesta.reveal.word",
      revealWord: round.word,
      revealTone: hanged ? "bad" : "good",
      endKey: hanged ? "fiesta.games.ahorcado.hanged" : undefined,
    };
  },
};
