/**
 * TABLERO FALSO (FIESTA, long): a LEXIO board already filled in, but three of
 * its words are made up, with the same letters as the others. Everyone looks
 * for them on their phone: the sooner, the more points; touching a real one
 * leaves you frozen for a while. Three boards in a row, each one bigger.
 */
import { up, type GameDef, type PlayState } from "./games";
import { boardFrom, progressOf } from "./games2";
import { soundsReal } from "./games6";
import type { FiestaPlayer, PlayerOutcome } from "./types";
import { VOWELS, byLength, canForm, letterCounts, shuffle, type Rng } from "./words";

export const FALSO_FAKES = 3;
/** Words on each board, the made-up ones included */
export const FALSO_SIZES = [9, 12, 15];
export const FALSO_LOOK_MS = 30000;
/** …and then, which ones they were */
export const FALSO_SHOW_MS = 6000;
/** A real one touched: frozen this long, and a bit more each time on the same
 *  board (touching them all has to be worse than looking) */
export const FALSO_FREEZE_MS = 3000;
export const FALSO_FREEZE_MORE_MS = 2000;
/** What finding one is worth, by who got there first; the rest, the last */
export const FALSO_POINTS = [60, 50, 40, 30];
/** Together: this share of everybody's finds */
export const FALSO_SHARE = 0.6;
const MIN_LEN = 4;
const MAX_LEN = 7;

export interface FalsoBoard {
  letters: string[];
  words: string[];
  /** Which of them are made up (their places in `words`) */
  fakes: number[];
}
export interface FalsoRound {
  boards: FalsoBoard[];
}

export interface FalsoX {
  /** The board on, whether it's time to look or to see which they were, and
   *  since when (ms) */
  t: number;
  phase: "look" | "show" | "end";
  at: number;
  /** Who found each one, in order: board → word → players */
  finders: Record<number, Record<number, number[]>>;
  /** Real ones each player has touched on this board */
  touched: Record<number, number[]>;
  /** …and in the whole game */
  misses: Record<number, number>;
  frozenUntil: Record<number, number>;
}

/** It would pass for a word: readable, and not a real one in disguise (the
 *  lists don't have every plural) */
function madeUp(w: string, dict: Set<string>, easy: readonly string[]): boolean {
  if (dict.has(w) || dict.has(`${w}s`) || dict.has(`${w}es`)) return false;
  if (w.endsWith("s") && (dict.has(w.slice(0, -1)) || dict.has(w.slice(0, -2)))) return false;
  return soundsReal(w, easy);
}

/**
 * Made-up words out of the same letters: each one a real word of the board
 * with a letter or two changed for others of the board, or two swapped
 */
export function fakesFor(
  letters: string,
  sources: readonly string[],
  dict: Set<string>,
  easy: readonly string[],
  n: number,
  rng: Rng,
): string[] {
  const pool = letterCounts(letters);
  const out: string[] = [];
  const kind = (c: string) => VOWELS.includes(c);
  for (const source of shuffle(sources, rng)) {
    if (out.length >= n) break;
    const tries = new Set<string>();
    for (let i = 0; i < source.length; i++) {
      for (const c of pool.keys()) {
        // (a vowel for a vowel: it still reads)
        if (c !== source[i] && kind(c) === kind(source[i])) tries.add(source.slice(0, i) + c + source.slice(i + 1));
      }
      for (let j = i + 1; j < source.length; j++) {
        if (source[i] === source[j] || kind(source[i]) !== kind(source[j])) continue;
        const cs = [...source];
        [cs[i], cs[j]] = [cs[j], cs[i]];
        tries.add(cs.join(""));
      }
    }
    // (one from each word, not two that look alike, and only one of the
    // shortest: they're the ones that turn out to be some odd real word)
    if (source.length === MIN_LEN && out.some((o) => o.length === MIN_LEN)) continue;
    const good = shuffle([...tries], rng).find(
      (w) => canForm(w, pool) && !out.some((o) => alike(o, w)) && madeUp(w, dict, easy),
    );
    if (good) out.push(good);
  }
  return out;
}

/** The same but for a letter */
const alike = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length <= 1;

/** One board: real words of its letters, and three that aren't */
function makeBoard(
  size: number,
  easy: string[],
  dict: Set<string>,
  rng: Rng,
  /** On the boards before this one: never again */
  used: Set<string>,
  recent?: Set<string>,
): FalsoBoard | null {
  for (let k = 0; k < 15; k++) {
    const board = boardFrom(byLength(easy, 7, 8), easy, rng, size + 4, 60, recent);
    if (!board) return null;
    const pool = board.valid.filter((w) => w.length >= MIN_LEN && w.length <= MAX_LEN && !used.has(w));
    if (pool.length < size - FALSO_FAKES) continue;
    // Not all of the shortest: the longer ones are the hard ones to judge
    const real = shuffle(pool, rng).slice(0, size - FALSO_FAKES);
    const fakes = fakesFor(board.base, shuffle(pool, rng), dict, easy, FALSO_FAKES, rng);
    if (fakes.length < FALSO_FAKES || fakes.some((w) => used.has(w))) continue;
    // Shortest first, as on every board
    const words = [...real, ...fakes].sort((a, b) => a.length - b.length || a.localeCompare(b, "es"));
    return {
      letters: shuffle(up(board.base).split(""), rng),
      words: words.map(up),
      fakes: fakes.map((w) => words.indexOf(w)).sort((a, b) => a - b),
    };
  }
  return null;
}

/** The ones a player has found on a board */
export const falsoFound = (x: FalsoX, id: number, t = x.t): number[] =>
  Object.entries(x.finders[t] ?? {})
    .filter(([, ids]) => ids.includes(id))
    .map(([i]) => Number(i));
/** …and what they gave them */
export const falsoGain = (x: FalsoX, id: number, t = x.t): number =>
  Object.values(x.finders[t] ?? {}).reduce((n, ids) => {
    const at = ids.indexOf(id);
    return at < 0 ? n : n + FALSO_POINTS[Math.min(at, FALSO_POINTS.length - 1)];
  }, 0);

export const falsoPhaseMs = (phase: FalsoX["phase"] | undefined) => (phase === "look" ? FALSO_LOOK_MS : FALSO_SHOW_MS);

const isTouch = (v: unknown): v is { i: number; t: number } =>
  !!v && typeof v === "object" && typeof (v as { i?: unknown }).i === "number" && typeof (v as { t?: unknown }).t === "number";

const allFound = (round: FalsoRound, x: FalsoX, players: FiestaPlayer[]) =>
  players.length > 0 && players.every((p) => falsoFound(x, p.id).length >= round.boards[x.t].fakes.length);

export const falso: GameDef<FalsoRound> = {
  id: "falso",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: FALSO_SIZES.length * (FALSO_LOOK_MS + FALSO_SHOW_MS),
  // (its clock is each board's)
  noClock: true,
  practiceMs: FALSO_LOOK_MS + FALSO_SHOW_MS,
  create({ easy, dict, rng, recent }) {
    const boards: FalsoBoard[] = [];
    const used = new Set<string>();
    for (const size of FALSO_SIZES) {
      const b = makeBoard(size, easy, dict, rng, used, recent);
      if (!b) return null;
      boards.push(b);
      for (const w of b.words) used.add(w.toLowerCase());
    }
    return { boards };
  },
  playMs: (round) => round.boards.length * (FALSO_LOOK_MS + FALSO_SHOW_MS),
  initState: (): PlayState => ({
    answers: {},
    x: { t: 0, phase: "look", at: 0, finders: {}, touched: {}, misses: {}, frozenUntil: {} } satisfies FalsoX,
  }),
  act(round, state, from, value, ms) {
    const x = state.x as FalsoX;
    const board = round.boards[x.t];
    // (a touch for a board that has just gone)
    if (!isTouch(value) || value.t !== x.t || x.phase !== "look" || !board.words[value.i]) return null;
    if ((x.frozenUntil[from] ?? 0) > ms) return null;
    const { i } = value;
    const here = x.finders[x.t] ?? {};
    const touched = x.touched[from] ?? [];
    if (here[i]?.includes(from) || touched.includes(i)) return null;
    if (board.fakes.includes(i)) {
      const n = Object.values(x.finders).reduce((k, b) => k + Object.values(b).filter((ids) => ids.includes(from)).length, 1);
      return {
        ...state,
        answers: { ...state.answers, [from]: { value: n, ms: state.answers[from]?.ms ?? ms } },
        x: { ...x, finders: { ...x.finders, [x.t]: { ...here, [i]: [...(here[i] ?? []), from] } } },
      };
    }
    return {
      ...state,
      x: {
        ...x,
        touched: { ...x.touched, [from]: [...touched, i] },
        misses: { ...x.misses, [from]: (x.misses[from] ?? 0) + 1 },
        frozenUntil: { ...x.frozenUntil, [from]: ms + FALSO_FREEZE_MS + FALSO_FREEZE_MORE_MS * touched.length },
      },
    };
  },
  onTick(round, state, ms, players) {
    const x = state.x as FalsoX;
    if (x.phase === "look" && (ms - x.at >= FALSO_LOOK_MS || allFound(round, x, players))) {
      return { ...state, x: { ...x, phase: "show", at: ms } };
    }
    if (x.phase === "show" && ms - x.at >= FALSO_SHOW_MS) {
      const last = x.t + 1 >= round.boards.length;
      return {
        ...state,
        x: last ? { ...x, phase: "end", at: ms } : { ...x, t: x.t + 1, phase: "look", at: ms, touched: {}, frozenUntil: {} },
      };
    }
    return null;
  },
  done: (_r, state) => (state.x as FalsoX).phase === "end",
  resolve(round, state, players, team) {
    const x = state.x as FalsoX;
    const played = round.boards.slice(0, x.t + 1);
    const each = played.reduce((n, b) => n + b.fakes.length, 0);
    const out: Record<number, PlayerOutcome> = {};
    let total = 0;
    for (const p of players) {
      let n = 0;
      let points = 0;
      played.forEach((_, t) => {
        n += falsoFound(x, p.id, t).length;
        points += falsoGain(x, p.id, t);
      });
      const misses = x.misses[p.id] ?? 0;
      total += n;
      out[p.id] = {
        ok: n ? true : misses ? false : null,
        points,
        label: `${n} / ${each}`,
        hits: n,
        misses,
        ms: state.answers[p.id]?.ms,
      };
    }
    const goal = Math.ceil(players.length * each * FALSO_SHARE);
    const last = played[played.length - 1];
    return {
      team,
      teamOk: goal > 0 && total >= goal,
      progress: progressOf(total, goal),
      players: out,
      revealKey: "fiesta.reveal.fakes",
      revealWord: last.fakes.map((i) => last.words[i]).join(" · "),
    };
  },
};
