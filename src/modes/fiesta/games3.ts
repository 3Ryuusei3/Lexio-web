/**
 * FIESTA long games around one board for everyone, as in a normal LEXIO
 * round: MEMORIZA (the letters flash for a second, three times) and EN ORDEN (each
 * phone holds some letters: together, tapping in the right order).
 */
import { RIGHT, up, type GameDef, type PlayState } from "./games";
import {
  BOARD_MAX,
  addFound,
  boardFrom,
  boardMiss,
  deal,
  emptyBoard,
  fullBoard,
  progressOf,
  realWords,
  wordsStats,
  typed,
  withLast,
  wordsOutcomes,
  type BoardX,
} from "./games2";
import type { PlayerOutcome } from "./types";
import { byLength, shuffle, type Attempt } from "./words";

// ── MEMORIZA ──────────────────────────────────────────────────────────────

export const MEMORIZA_MS = 60000;
/** The letters show this long… */
export const MEMORIZA_FLASH_MS = 1000;
/** …at the start and every 20 s */
export const MEMORIZA_FLASHES = [0, 20000, 40000];
/** The phones say it this long before (a second is gone by the time you look
 *  up) */
export const MEMORIZA_WARN_MS = 3000;

/** The next time they show (undefined: no more) */
export const memorizaNext = (ms: number) => MEMORIZA_FLASHES.find((at) => at > ms);

export const memorizaShowing = (ms: number) =>
  MEMORIZA_FLASHES.some((at) => ms >= at && ms < at + MEMORIZA_FLASH_MS);

export interface MemorizaRound {
  /** The word's letters, in a random order (they flash) */
  letters: string[];
  valid: string[];
  board: string[];
  goal: number;
}

export const memoriza: GameDef<MemorizaRound> = {
  id: "memoriza",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: MEMORIZA_MS,
  create({ easy, rare, rng, recent }) {
    const board = boardFrom(byLength(easy, 7, 8), easy, rng, 12, BOARD_MAX, recent);
    if (!board) return null;
    const targets = fullBoard(board.valid);
    return {
      letters: shuffle(up(board.base).split(""), rng),
      valid: realWords(board.base, { easy, rare }).map(up),
      board: targets.map(up),
      goal: Math.ceil(targets.length * 0.6),
    };
  },
  playMs: () => MEMORIZA_MS,
  initState: (): PlayState => ({ answers: {}, x: emptyBoard() }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as BoardX;
    if (x.words[w] !== undefined) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (!round.board.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: boardMiss(round, w) });
    return addFound(state, x, from, w, ms, true);
  },
  done: (round, state) => Object.keys((state.x as BoardX).words).length >= round.board.length,
  resolve(round, state, players, team) {
    const x = state.x as BoardX;
    const n = Object.keys(x.words).length;
    return {
      team,
      teamOk: n >= round.goal,
      progress: progressOf(n, round.goal),
      players: wordsOutcomes(x, players),
      revealKey: "fiesta.reveal.board",
      revealWord: `${n} / ${round.board.length}`,
    };
  },
};

// ── EN ORDEN ──────────────────────────────────────────────────────────────

export const EN_ORDEN_MS = 90000;

export interface EnOrdenRound {
  letters: string[];
  /** Who holds each letter (with few players, several each) */
  owners: number[];
  /** Everyone, in a fixed order: with more players than letters, the
   *  letters move along it after each word, so everyone gets some */
  order: number[];
  valid: string[];
  board: string[];
  goal: number;
}

/** What the phones send */
export type EnOrdenMove = { k: "add"; i: number } | { k: "undo" } | { k: "send" };

export interface EnOrdenX extends BoardX {
  /** Letters tapped so far (their indices), in order */
  seq: number[];
  /** The last word sent, by whom and how it went (the TV shows it) */
  sent: (Attempt & { by: number }) | null;
  /** How far the letters have moved along the order (many players) */
  shift?: number;
}

/** Who holds each letter now: the deal, or (more players than letters) the
 *  next ones along the order after each word sent */
export function ownersNow(round: EnOrdenRound, x: EnOrdenX | undefined): number[] {
  const order = round.order ?? [];
  if (order.length <= round.letters.length) return round.owners;
  const shift = x?.shift ?? 0;
  return round.letters.map((_, i) => order[(i + shift) % order.length]);
}

const isMove = (v: unknown): v is EnOrdenMove => {
  if (!v || typeof v !== "object") return false;
  const k = (v as { k?: unknown }).k;
  return k === "undo" || k === "send" || (k === "add" && typeof (v as { i?: unknown }).i === "number");
};

export const enOrden: GameDef<EnOrdenRound> = {
  id: "enOrden",
  kind: "long",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: EN_ORDEN_MS,
  create({ easy, rare, rng, players, recent }) {
    if (!players.length) return null;
    const board = boardFrom(byLength(easy, 6, 7), easy, rng, 8, 14, recent);
    if (!board) return null;
    const targets = fullBoard(board.valid);
    const letters = shuffle(up(board.base).split(""), rng);
    const order = shuffle(players.map((p) => p.id), rng);
    const by = deal(letters.length, order);
    const owners: number[] = [];
    for (const [id, idx] of Object.entries(by)) for (const i of idx) owners[i] = Number(id);
    return {
      letters,
      owners,
      order,
      valid: realWords(board.base, { easy, rare }).map(up),
      board: targets.map(up),
      goal: Math.ceil(targets.length / 2),
    };
  },
  // Their letters go to the others
  leave(round, gone, left) {
    let k = 0;
    const heir = (id: number) => (gone.includes(id) ? left[k++ % left.length].id : id);
    return { ...round, owners: round.owners.map(heir), order: (round.order ?? []).map(heir) };
  },
  playMs: () => EN_ORDEN_MS,
  initState: (): PlayState => ({ answers: {}, x: { ...emptyBoard(), seq: [], sent: null } satisfies EnOrdenX }),
  act(round, state, from, value, ms) {
    if (!isMove(value)) return null;
    const x = state.x as EnOrdenX;
    if (value.k === "add") {
      // Only your own letters, each once per word
      if (ownersNow(round, x)[value.i] !== from || x.seq.includes(value.i)) return null;
      return { ...state, x: { ...x, seq: [...x.seq, value.i] } };
    }
    if (value.k === "undo") {
      if (!x.seq.length) return null;
      return { ...state, x: { ...x, seq: x.seq.slice(0, -1) } };
    }
    if (!x.seq.length) return null;
    const w = x.seq.map((i) => round.letters[i]).join("");
    // Every word sent, the letters move on to the next players (many players)
    const cleared = { ...x, seq: [], shift: (x.shift ?? 0) + round.letters.length };
    if (x.words[w] !== undefined) {
      return { ...state, x: { ...cleared, sent: { word: w, ok: false, reason: "repeat", by: from } } };
    }
    if (!round.board.includes(w)) {
      return { ...state, x: { ...cleared, sent: { word: w, ok: false, reason: boardMiss(round, w), by: from } } };
    }
    const next = addFound(state, cleared, from, w, ms, true);
    return { ...next, x: { ...(next.x as EnOrdenX), sent: { word: w, ok: true, by: from } } };
  },
  done: (round, state) => Object.keys((state.x as EnOrdenX).words).length >= round.board.length,
  resolve(round, state, players, team) {
    const x = state.x as EnOrdenX;
    const n = Object.keys(x.words).length;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = x.found[p.id]?.length ?? 0;
      out[p.id] = { ok: n ? true : null, points: mine * RIGHT, label: String(mine), ...wordsStats(x, p.id) };
    }
    return {
      team,
      teamOk: n >= round.goal,
      progress: progressOf(n, round.goal),
      players: out,
      revealKey: "fiesta.reveal.board",
      revealWord: `${n} / ${round.board.length}`,
    };
  },
};
