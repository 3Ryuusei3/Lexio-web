/**
 * Two FIESTA long games with letters for everyone but no list to fill:
 * - DERRUMBE: a wall of letters; the ones a word uses break, the rest fall
 *   and new ones come in on top, so every word changes everybody's letters.
 * - TIC TAC: the same letters all along and an order every few seconds («DE 5
 *   LETRAS», «SIN LA A»…): each one obeyed in a row is worth more.
 */
import { up, type GameDef, type PlayState } from "./games";
import {
  addFound,
  boardFrom,
  emptyBoard,
  progressOf,
  typed,
  withLast,
  wordPoints,
  wordsStats,
  type BoardX,
} from "./games2";
import { TICTAC_ORDER_MS, type FiestaPlayer, type PlayerOutcome } from "./types";
import { VOWELS, byLength, canForm, formable, isWord, letterCounts, makesWord, pick, seededRng, shuffle, unseen, type Rng } from "./words";

const MIN_LEN = 4;

// ── DERRUMBE ──────────────────────────────────────────────────────────────

export const DERRUMBE_MS = 60000;
export const DERRUMBE_ROWS = 3;
/** With this many players or more, a wider wall (they take each other's
 *  letters all the time) */
export const DERRUMBE_CROWD = 6;
/** A word of letters that have just gone still counts for this long (someone
 *  was already writing it) */
export const DERRUMBE_GRACE_MS = 2500;
/** This long without a word: three blocks fall by themselves */
export const DERRUMBE_STUCK_MS = 12000;
const STUCK_BLOCKS = 3;
/** The last words, for the TV */
const FEED = 5;

export interface Block {
  id: number;
  c: string;
}

export interface DerrumbeRound {
  /** The first wall, row by row from the top */
  letters: string[];
  cols: number;
  /** The word the first wall is made of (and others, with the wide one) */
  word: string;
  /** The next letters come from it */
  seed: number;
  /** Together: letters to bring down */
  goal: number;
}

export interface DerrumbeX extends BoardX {
  wall: Block[];
  /** The next new block's id (also how many have come) */
  next: number;
  /** Letters that have just gone, and until when they still count */
  old: { letters: string; until: number }[];
  /** Letters brought down by the players */
  down: number;
  /** The last ones, newest first (by null: it fell by itself) */
  feed: { word: string; by: number | null; points: number }[];
  /** When it last fell (ms) */
  at: number;
  /** The longest word there is now */
  longest: number;
}

/** The words the wall is made for (Estándar; any other real one counts too):
 *  it changes, so they're checked on the host as they come (set by the controller and by the round's create) */
let list: readonly string[] = [];
let known = new Set<string>();
/** Every letter of a slice of the dictionary: drawing one from it gives each
 *  as often as the language does */
let bag: string[] = [];
export const setDerrumbeDictionary = (words: readonly string[]) => {
  if (words === list) return;
  list = words;
  known = new Set(words);
  bag = [...words.filter((_, i) => i % 40 === 0).join("")];
};

const lettersOf = (wall: readonly Block[]) => wall.map((b) => b.c).join("").toLowerCase();
/** Words the wall has now (not the ones already used) */
export const wallWords = (wall: readonly Block[], used: Record<string, number> = {}) =>
  formable(lettersOf(wall), list, MIN_LEN).filter((w) => used[up(w)] === undefined);

/** Enough to go on with a wall of this size */
const enough = (size: number) => (size > 9 ? 40 : 15);

/**
 * `n` letters that, with the ones left, give plenty of words: a few draws,
 * the first good one (or the best of them), so the wall never runs dry
 */
function drawLetters(left: string, n: number, used: Record<string, number>, rng: Rng): string[] {
  const size = left.length + n;
  let best: { letters: string[]; words: number } | null = null;
  for (let k = 0; k < 30; k++) {
    const letters = Array.from({ length: n }, () => pick(bag, rng));
    const all = left + letters.join("");
    const vowels = [...all].filter((c) => VOWELS.includes(c)).length / size;
    if (k < 24 && (vowels < 0.3 || vowels > 0.56 || Math.max(...letterCounts(all).values()) > (size > 9 ? 3 : 2))) continue;
    const words = formable(all, list, MIN_LEN).filter((w) => used[up(w)] === undefined).length;
    if (words >= enough(size)) return letters;
    if (!best || words > best.words) best = { letters, words };
  }
  return best!.letters;
}

/** These blocks go: in each column the ones above fall, new ones on top */
function collapse(wall: Block[], gone: Set<number>, cols: number, letters: string[], next: number): Block[] {
  const out: Block[] = [];
  let k = 0;
  for (let c = 0; c < cols; c++) {
    const column = wall.filter((_, i) => i % cols === c);
    const kept = column.filter((b) => !gone.has(b.id));
    const fresh = column.slice(kept.length).map(() => ({ id: next + k, c: up(letters[k++]) }));
    [...fresh, ...kept].forEach((b, row) => (out[row * cols + c] = b));
  }
  return out;
}

const longestOf = (wall: readonly Block[], used: Record<string, number>) =>
  wallWords(wall, used).reduce((n, w) => Math.max(n, w.length), 0);

/** Takes blocks out of the wall and fills it again */
function fall(round: DerrumbeRound, x: DerrumbeX, gone: Set<number>, ms: number): DerrumbeX {
  const rng = seededRng(round.seed + x.next * 7919);
  const left = lettersOf(x.wall.filter((b) => !gone.has(b.id)));
  const wall = collapse(x.wall, gone, round.cols, drawLetters(left, gone.size, x.words, rng), x.next);
  return {
    ...x,
    wall,
    next: x.next + gone.size,
    old: [...x.old.filter((o) => o.until >= ms), { letters: lettersOf(x.wall), until: ms + DERRUMBE_GRACE_MS }],
    at: ms,
    longest: longestOf(wall, x.words),
  };
}

/** A word's points: its letters, and a quarter more for each one over four
 *  (a long one risks somebody taking its letters first) */
export const derrumbePoints = (w: string) => Math.round((wordPoints(w) * (1 + 0.25 * (w.length - MIN_LEN))) / 10) * 10;

export const derrumbe: GameDef<DerrumbeRound> = {
  id: "derrumbe",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: DERRUMBE_MS,
  create({ easy, rng, players, recent }) {
    setDerrumbeDictionary(easy);
    const cols = players.length >= DERRUMBE_CROWD ? 4 : 3;
    const pool = unseen(byLength(easy, 9, 9), recent);
    if (!pool.length) return null;
    const word = pick(pool, rng);
    const more = drawLetters(word, cols * DERRUMBE_ROWS - word.length, {}, rng);
    return {
      letters: shuffle([...word, ...more], rng).map(up),
      cols,
      word: up(word),
      seed: Math.floor(rng() * 1e9),
      goal: Math.min(140, 20 + 12 * players.length),
    };
  },
  playMs: () => DERRUMBE_MS,
  initState(round): PlayState {
    const wall = round.letters.map((c, id) => ({ id, c }));
    return {
      answers: {},
      x: {
        ...emptyBoard(),
        wall,
        next: wall.length,
        old: [],
        down: 0,
        feed: [],
        at: 0,
        longest: longestOf(wall, {}),
      } satisfies DerrumbeX,
    };
  },
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as DerrumbeX;
    if (x.words[w] !== undefined) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (!known.has(w.toLowerCase()) && !(w.length >= MIN_LEN && isWord(w))) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    const need = w.toLowerCase();
    const onWall = canForm(need, letterCounts(lettersOf(x.wall)));
    // (its letters have just gone: it counts, and nothing else falls)
    if (!onWall && !x.old.some((o) => o.until >= ms && canForm(need, letterCounts(o.letters)))) {
      return withLast(state, x, from, { word: w, ok: false, reason: "letters" });
    }
    const points = derrumbePoints(w);
    const next = addFound(state, x, from, w, ms, true);
    const won: DerrumbeX = {
      ...(next.x as DerrumbeX),
      down: x.down + w.length,
      feed: [{ word: w, by: from, points }, ...x.feed].slice(0, FEED),
    };
    if (!onWall) return { ...next, x: won };
    // Its blocks, from the bottom up: more of the wall moves
    const gone = new Set<number>();
    const blocks = [...x.wall].reverse();
    for (const c of w) gone.add(blocks.find((b) => b.c === c && !gone.has(b.id))!.id);
    return { ...next, x: fall(round, won, gone, ms) };
  },
  onTick(round, state, ms) {
    const x = state.x as DerrumbeX;
    if (ms - x.at < DERRUMBE_STUCK_MS) return null;
    const gone = shuffle(x.wall, seededRng(round.seed + x.next)).slice(0, STUCK_BLOCKS);
    return { ...state, x: fall(round, x, new Set(gone.map((b) => b.id)), ms) };
  },
  done: () => false,
  resolve(round, state, players, team) {
    const x = state.x as DerrumbeX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = x.found[p.id] ?? [];
      out[p.id] = {
        ok: mine.length ? true : null,
        points: mine.reduce((n, w) => n + derrumbePoints(w), 0),
        label: String(mine.length),
        ...wordsStats(x, p.id),
      };
    }
    return {
      team,
      teamOk: x.down >= round.goal,
      progress: progressOf(x.down, round.goal),
      players: out,
      revealKey: "fiesta.reveal.down",
      revealWord: String(x.down),
    };
  },
};

// ── TIC TAC ───────────────────────────────────────────────────────────────

export const TICTAC_ORDERS = 6;
export { TICTAC_ORDER_MS };
/** After each one: who made it, and words that would have done */
export const TICTAC_SHOW_MS = 2800;
/** A word sent just before the TAC arrives a moment after it */
export const TICTAC_LATE_MS = 800;
/** An order obeyed, times how many in a row (up to TICTAC_TOP) */
export const TICTAC_POINTS = 30;
export const TICTAC_TOP = 4;
/** Together: this share of everybody's orders */
export const TICTAC_SHARE = 0.6;

export type OrderKind = "len" | "min" | "start" | "end" | "with" | "without" | "twice" | "vowel";
export interface Order {
  k: OrderKind;
  /** The letter, or how many of them */
  v?: string | number;
}

export function obeys(o: Order, w: string): boolean {
  const v = String(o.v ?? "");
  switch (o.k) {
    case "len":
      return w.length === o.v;
    case "min":
      return w.length >= Number(o.v);
    case "start":
      return w.startsWith(v);
    case "end":
      return w.endsWith(v);
    case "with":
      return w.includes(v);
    case "without":
      return !w.includes(v);
    case "twice":
      return new Set(w).size < w.length;
    case "vowel":
      return up(VOWELS).includes(w[0]);
  }
}

/**
 * Words an order needs. Nobody can use a word twice, and by the order `i`
 * (from 0) each one has used `i` at most: with these many, three are always
 * left for everyone, whatever they wrote before.
 */
export const wordsNeeded = (i: number) => Math.max(5, i + 3);
/** …and at most this share of all the words (else it isn't an order) */
const ORDER_MAX_SHARE = 0.6;

/** Six orders for these words, all of them possible (null: not with these) */
export function makeOrders(valid: readonly string[], rng: Rng): Order[] | null {
  const letters = [...new Set(valid.join(""))];
  const all: Order[] = [
    ...[4, 5, 6].map((v): Order => ({ k: "len", v })),
    ...[6, 7].map((v): Order => ({ k: "min", v })),
    ...letters.flatMap((v): Order[] => (["start", "end", "with", "without"] as const).map((k) => ({ k, v }))),
    { k: "twice" },
    { k: "vowel" },
  ];
  const options = all
    .map((o) => ({ o, n: valid.filter((w) => obeys(o, w)).length }))
    .filter(({ n }) => n <= valid.length * ORDER_MAX_SHARE);
  const out: Order[] = [];
  for (let i = 0; i < TICTAC_ORDERS; i++) {
    const can = options.filter(({ o, n }) => n >= wordsNeeded(i) && !out.includes(o));
    // A kind that hasn't come out yet (each one as likely, however many
    // letters it has); then one that wasn't the last
    const kinds = [...new Set(can.map(({ o }) => o.k))];
    const fresh = kinds.filter((k) => !out.some((o) => o.k === k));
    const others = kinds.filter((k) => k !== out[i - 1]?.k);
    const from = fresh.length ? fresh : others;
    if (!from.length) return null;
    const kind = pick(from, rng);
    out.push(pick(can.filter(({ o }) => o.k === kind), rng).o);
  }
  return out;
}

export interface TictacRound {
  letters: string[];
  valid: string[];
  orders: Order[];
  /** (nothing: a phone with an older app looks for it) */
  board: string[];
}

export interface TictacX extends BoardX {
  /** The order on, whether it's time to write or to see how it went, and
   *  since when (ms) */
  t: number;
  phase: "tic" | "tac" | "end";
  at: number;
  /** Each one's word for each order */
  obeyed: Record<number, Record<number, string>>;
  /** (for a phone with an older app) */
  readyAt: Record<number, number>;
}

/** Orders in a row this player had obeyed by the order `t` (0: not that one) */
export function tictacRun(x: Pick<TictacX, "obeyed">, id: number, t: number): number {
  let n = 0;
  while (t - n >= 0 && x.obeyed[id]?.[t - n]) n++;
  return n;
}
/** What the order `t` gave them */
export const tictacGain = (x: Pick<TictacX, "obeyed">, id: number, t: number) =>
  TICTAC_POINTS * Math.min(TICTAC_TOP, tictacRun(x, id, t));

/** Words that would have done, for the TV (common sizes, the same ones on
 *  every redraw) */
export const orderExamples = (round: Pick<TictacRound, "orders" | "valid">, t: number, n = 3): string[] =>
  shuffle(
    round.valid.filter((w) => obeys(round.orders[t], w)),
    seededRng(t + 1),
  )
    .sort((a, b) => a.length - b.length)
    .slice(0, n);

const everyoneObeyed = (x: TictacX, players: FiestaPlayer[]) =>
  players.length > 0 && players.every((p) => x.obeyed[p.id]?.[x.t]);

export const tictac: GameDef<TictacRound> = {
  id: "tictac",
  kind: "long",
  teams: ["juntos", "todos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: TICTAC_ORDERS * (TICTAC_ORDER_MS + TICTAC_SHOW_MS),
  // (its clock is each order's)
  noClock: true,
  practiceMs: 2 * (TICTAC_ORDER_MS + TICTAC_SHOW_MS),
  create({ easy, rng, recent }) {
    for (let k = 0; k < 20; k++) {
      const board = boardFrom(byLength(easy, 8, 9), easy, rng, 30, Infinity, recent);
      if (!board) return null;
      const valid = board.valid.filter((w) => w.length >= MIN_LEN).map(up);
      const orders = makeOrders(valid, rng);
      if (orders) return { letters: shuffle(up(board.base).split(""), rng), valid, orders, board: [] };
    }
    return null;
  },
  playMs: (round) => round.orders.length * (TICTAC_ORDER_MS + TICTAC_SHOW_MS),
  initState: (): PlayState => ({
    answers: {},
    x: { ...emptyBoard(), t: 0, phase: "tic", at: 0, obeyed: {}, readyAt: {} } satisfies TictacX,
  }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as TictacX;
    const order = round.orders[x.t];
    const mine = x.obeyed[from] ?? {};
    // (what was already on its way when the TAC came still counts)
    const open = x.phase === "tic" || (x.phase === "tac" && ms - x.at <= TICTAC_LATE_MS);
    if (!order || !open || mine[x.t]) return withLast(state, x, from, { word: w, ok: false, reason: "wait" });
    if (!makesWord(round, w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    if (!obeys(order, w)) return withLast(state, x, from, { word: w, ok: false, reason: "order" });
    // Each one's own words only: the others may write the same
    if (x.found[from]?.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    const next = addFound(state, x, from, w, ms, x.words[w] === undefined);
    return { ...next, x: { ...(next.x as TictacX), obeyed: { ...x.obeyed, [from]: { ...mine, [x.t]: w } } } };
  },
  onTick(round, state, ms, players) {
    const x = state.x as TictacX;
    if (x.phase === "tic" && (ms - x.at >= TICTAC_ORDER_MS || everyoneObeyed(x, players))) {
      return { ...state, x: { ...x, phase: "tac", at: ms } };
    }
    if (x.phase === "tac" && ms - x.at >= TICTAC_SHOW_MS) {
      const last = x.t + 1 >= round.orders.length;
      return { ...state, x: last ? { ...x, phase: "end", at: ms } : { ...x, t: x.t + 1, phase: "tic", at: ms } };
    }
    return null;
  },
  done: (_r, state) => (state.x as TictacX).phase === "end",
  resolve(round, state, players, team) {
    const x = state.x as TictacX;
    const played = x.t + 1;
    const out: Record<number, PlayerOutcome> = {};
    let total = 0;
    for (const p of players) {
      const n = Object.keys(x.obeyed[p.id] ?? {}).length;
      total += n;
      let points = 0;
      for (let t = 0; t < round.orders.length; t++) points += tictacGain(x, p.id, t);
      out[p.id] = { ok: n ? true : null, points, label: `${n} / ${played}`, ...wordsStats(x, p.id), misses: played - n };
    }
    const all = players.length * played;
    const goal = Math.ceil(all * TICTAC_SHARE);
    return {
      team,
      teamOk: all > 0 && total >= goal,
      progress: progressOf(total, goal),
      players: out,
      revealKey: "fiesta.reveal.orders",
      revealWord: `${total} / ${all}`,
    };
  },
};
