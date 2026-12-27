/**
 * SOPA GIGANTE (long, needs the main screen): a huge word search on the TV,
 * the same for everyone. Whoever types a word first takes it. Words read left
 * to right, top to bottom or on a diagonal, never backwards.
 */
import { up, type GameDef, type PlayState } from "./games";
import { addFound, emptyBoard, fullBoard, progressOf, typed, withLast, wordsOutcomes, type BoardX } from "./games2";
import { byLength, isWord, pick, shuffle, unseen, type Rng } from "./words";

export const SOPA_MS = 90000;
export const SOPA_COLS = 18;
export const SOPA_ROWS = 9;
const MIN_LEN = 4;
const MAX_HIDDEN = 8;
/** This long without a word: where one starts lights up */
export const SOPA_HINT_MS = 9000;
/** Lit at once, at most */
export const SOPA_HINTS = 3;
/** Together: this share of the hidden words */
const GOAL_SHARE = 0.6;

/** Ways a word reads: [columns, rows] a letter */
export const SOPA_WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

/** Hidden words: more people, more to find */
export const sopaWords = (players: number) => Math.min(20, 12 + players);

export interface SopaRound {
  /** Row by row */
  letters: string[];
  cols: number;
  /** The hidden words */
  board: string[];
  /** Cells of every word that can be read, the hidden ones and the ones that
   *  came up by chance (they count too) */
  spots: Record<string, number[]>;
  /** Pieces of a hidden word (CASA in CASAS): they don't count */
  parts: string[];
  goal: number;
}

export interface SopaX extends BoardX {
  /** Hidden words whose first letter is lit */
  hints: string[];
  /** The last word or hint (ms) */
  at: number;
}

/** The cells of `len` letters from one, that way (null: out of the soup) */
export function sopaCells(start: number, way: readonly [number, number], len: number, cols: number, rows: number): number[] | null {
  const c = start % cols;
  const r = Math.floor(start / cols);
  const endC = c + way[0] * (len - 1);
  const endR = r + way[1] * (len - 1);
  if (endC >= cols || endR < 0 || endR >= rows) return null;
  return Array.from({ length: len }, (_, i) => (r + way[1] * i) * cols + c + way[0] * i);
}

/** Hides a word where it fits: crossing others when it can, so that they are
 *  not all apart */
function hide(grid: (string | null)[], word: string, rng: Rng): number[] | null {
  let best: { cells: number[]; shared: number } | null = null;
  for (let i = 0; i < 60; i++) {
    const cells = sopaCells(Math.floor(rng() * grid.length), pick(SOPA_WAYS, rng), word.length, SOPA_COLS, SOPA_ROWS);
    if (!cells || cells.some((c, k) => grid[c] !== null && grid[c] !== word[k])) continue;
    const shared = cells.filter((c) => grid[c] !== null).length;
    // (never over one it would share more than a crossing with)
    if (shared > 2) continue;
    if (!best || shared > best.shared) best = { cells, shared };
    if (best.shared && i > 20) break;
  }
  return best?.cells ?? null;
}

/** The count shown: together, every word found takes the team to its goal (the
 *  ones that come out by chance too); on your own, the hidden ones */
export const sopaCount = (round: SopaRound, x: SopaX | undefined, team: string | null) =>
  Object.keys(x?.words ?? {}).filter((w) => team === "juntos" || round.board.includes(w)).length;

export const sopa: GameDef<SopaRound> = {
  id: "sopa",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: SOPA_MS,
  create({ easy, rng, players, recent }) {
    const want = sopaWords(players.length);
    const known = new Set(easy);
    const real = (w: string) => known.has(w) || isWord(w);
    const pool = unseen(byLength(easy, MIN_LEN, MAX_HIDDEN), recent);
    for (let tries = 0; tries < 6; tries++) {
      const grid: (string | null)[] = Array(SOPA_COLS * SOPA_ROWS).fill(null);
      const hidden = new Map<string, number[]>();
      // The longest first: they need the most room
      const candidates = shuffle(pool, rng).slice(0, want * 2).sort((a, b) => b.length - a.length);
      const words = shuffle(candidates, rng).slice(0, want + 4).sort((a, b) => b.length - a.length);
      for (const w of words) {
        if (hidden.size >= want) break;
        if ([...hidden.keys()].some((h) => h.includes(w))) continue;
        const cells = hide(grid, w, rng);
        if (!cells) continue;
        cells.forEach((c, k) => (grid[c] = w[k]));
        hidden.set(w, cells);
      }
      if (hidden.size < want - 2) continue;
      // The rest, letters as often as the language uses them
      const letters = grid.map((c) => c ?? pick([...pick(pool, rng)], rng));
      const spots: Record<string, number[]> = {};
      const parts = new Set<string>();
      const lines = [...hidden.values()].map((c) => new Set(c));
      for (let start = 0; start < letters.length; start++)
        for (const way of SOPA_WAYS)
          for (let len = MIN_LEN; len <= SOPA_ROWS; len++) {
            const cells = sopaCells(start, way, len, SOPA_COLS, SOPA_ROWS);
            if (!cells) break;
            const w = cells.map((c) => letters[c]).join("");
            if (!real(w) || hidden.has(w)) continue;
            if (lines.some((l) => l.size > len && cells.every((c) => l.has(c)))) parts.add(up(w));
            else spots[up(w)] = cells;
          }
      for (const [w, cells] of hidden) spots[up(w)] = cells;
      return {
        letters: letters.map(up),
        cols: SOPA_COLS,
        board: fullBoard([...hidden.keys()]).map(up),
        spots,
        // (one that can also be read somewhere else counts there)
        parts: [...parts].filter((w) => !spots[w]),
        goal: Math.ceil(hidden.size * GOAL_SHARE),
      };
    }
    return null;
  },
  playMs: () => SOPA_MS,
  initState: (): PlayState => ({ answers: {}, x: { ...emptyBoard(), hints: [], at: 0 } satisfies SopaX }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as SopaX;
    if (x.words[w] !== undefined) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (w.length < MIN_LEN) return withLast(state, x, from, { word: w, ok: false, reason: "short" });
    if (!round.spots[w])
      return withLast(state, x, from, { word: w, ok: false, reason: round.parts.includes(w) ? "part" : "notOnBoard" });
    return addFound(state, { ...x, hints: x.hints.filter((h) => h !== w), at: ms }, from, w, ms, true);
  },
  onTick(round, state, ms, _players, rng) {
    const x = state.x as SopaX;
    if (ms - x.at < SOPA_HINT_MS || x.hints.length >= SOPA_HINTS) return null;
    const left = round.board.filter((w) => x.words[w] === undefined && !x.hints.includes(w));
    if (!left.length) return null;
    return { ...state, x: { ...x, hints: [...x.hints, pick(left, rng)], at: ms } };
  },
  done: (round, state) => round.board.every((w) => (state.x as SopaX).words[w] !== undefined),
  resolve(round, state, players, team) {
    const x = state.x as SopaX;
    const n = sopaCount(round, x, team);
    return {
      team,
      teamOk: n >= round.goal,
      progress: progressOf(n, round.goal),
      players: wordsOutcomes(x, players),
      revealKey: "fiesta.reveal.soup",
      revealWord: `${n} / ${team === "juntos" ? round.goal : round.board.length}`,
    };
  },
};
