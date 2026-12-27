/**
 * Five more FIESTA games:
 * - SE DESTAPA (short): a word's tiles show up one by one; write it first.
 * - ESCALERA (long): from one word to another changing one letter, in turns.
 * - LEXIDLE (long): one Wordle for everyone at once; the TV shows the group.
 * - PAREJAS (long): anagram pairs, a memory game on each phone; a race.
 */
import { RIGHT, SHORT_ROUNDS, everyoneAnswered, up, type GameDef, type PlayState } from "./games";
import { emptyWords, nextInRing, typed, withLast, type WordsX } from "./games2";
import type { PlayerOutcome } from "./types";
import { ALPHABET, byLength, cleanWord, isWord, pick, seededRng, shuffle, unseen } from "./words";

const plain = (w: string) => [...w].every((c) => ALPHABET.includes(c));

/** The words that count (Estándar), for games that check them on the host as
 *  they come (set by the controller and by each round's create) */
let dictionary: Set<string> | null = null;
let dictionaryOf: readonly string[] | null = null;
export const setGamesDictionary = (words: readonly string[]) => {
  if (words !== dictionaryOf) {
    dictionaryOf = words;
    dictionary = new Set(words);
    graphs.clear();
    byLen.clear();
  }
};
/** (a rare word is a step or a try as good as any) */
const known = (w: string) => !!dictionary?.has(w.toLowerCase()) || isWord(w);

/** Dev lab bots: any dictionary word of this length */
const byLen = new Map<number, string[]>();
export function someWord(len: number): string | null {
  let list = byLen.get(len);
  if (!list) {
    list = [...(dictionary ?? [])].filter((w) => w.length === len && plain(w));
    byLen.set(len, list);
  }
  return list.length ? up(list[Math.floor(Math.random() * list.length)]) : null;
}

// ── SE DESTAPA ────────────────────────────────────────────────────────────

/** A new tile every this long (the last one never shows) */
export const DESTAPA_STEP_MS = 1700;
/** To write it once the last tile that shows is up (its own step apart):
 *  without it whoever only saw it then had no time */
export const DESTAPA_WRITE_MS = 8000;
/** A wrong word: no other try for this long */
export const DESTAPA_BLOCK_MS = 1500;
/** For each tile still hidden when it was written */
export const DESTAPA_HIDDEN_POINTS = 25;

export interface DestapaRound {
  word: string;
  /** Order the tiles show up in (indices of the word) */
  order: number[];
}

export interface DestapaX extends WordsX {
  blocked: Record<number, number>;
}

/** Tiles showing at this moment: one at the start, one more every step,
 *  never all of them */
export const destapaShown = (round: DestapaRound, ms: number) =>
  Math.min(round.word.length - 1, 1 + Math.floor(Math.max(0, ms) / DESTAPA_STEP_MS));

export const destapaTiles = (round: DestapaRound, ms: number) => {
  const shown = new Set(round.order.slice(0, destapaShown(round, ms)));
  return round.word.split("").map((c, i) => (shown.has(i) ? c : ""));
};

export const destapa: GameDef<DestapaRound> = {
  id: "destapa",
  kind: "short",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  create({ easy, rng, recent }) {
    setGamesDictionary(easy);
    const pool = byLength(easy, 5, 8).filter(plain);
    if (!pool.length) return null;
    const word = up(pick(unseen(pool, recent), rng));
    return { word, order: shuffle([...word].map((_, i) => i), rng) };
  },
  // Every tile but the last, and time to write it
  playMs: (round) => DESTAPA_STEP_MS * (round.word.length - 1) + DESTAPA_WRITE_MS,
  initState: () => ({ answers: {}, x: { ...emptyWords(), blocked: {} } satisfies DestapaX }),
  act(round, state, from, value, ms) {
    if (state.answers[from]) return null;
    const w = typed(value);
    if (!w) return null;
    const x = state.x as DestapaX;
    if ((x.blocked[from] ?? 0) > ms) return withLast(state, x, from, { word: w, ok: false, reason: "wait" });
    if (w !== round.word) {
      return {
        ...state,
        x: {
          ...x,
          blocked: { ...x.blocked, [from]: ms + DESTAPA_BLOCK_MS },
          wrong: { ...(x.wrong ?? {}), [from]: (x.wrong?.[from] ?? 0) + 1 },
          last: { ...x.last, [from]: { word: w, ok: false, reason: "wrongSolve" } },
        },
      };
    }
    const hidden = round.word.length - destapaShown(round, ms);
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: hidden, ms } },
      x: { ...x, last: { ...x.last, [from]: { word: w, ok: true } } },
    };
  },
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    const x = state.x as DestapaX;
    const out: Record<number, PlayerOutcome> = {};
    let right = 0;
    for (const p of players) {
      const a = state.answers[p.id];
      const misses = x.wrong?.[p.id] ?? 0;
      if (a) {
        right++;
        const hidden = Number(a.value) || 0;
        out[p.id] = { ok: true, points: RIGHT + hidden * DESTAPA_HIDDEN_POINTS, label: `+${hidden}`, ms: a.ms, misses };
      } else out[p.id] = { ok: misses ? false : null, points: 0, misses };
    }
    return {
      team,
      teamOk: players.length > 0 && right * 2 >= players.length,
      players: out,
      revealKey: "fiesta.reveal.word",
      revealWord: round.word,
    };
  },
};

// ── ESCALERA ──────────────────────────────────────────────────────────────

export const ESCALERA_MS = 120000;
export const ESCALERA_TURN_MS = 15000;
/** Each step, and more when it got closer */
export const ESCALERA_STEP_POINTS = 30;
export const ESCALERA_CLOSER_POINTS = 20;
/** Reaching the last word; in the fewest steps possible, more */
export const ESCALERA_DONE_POINTS = 150;
export const ESCALERA_PERFECT_POINTS = 100;
/** Stuck on a word (December 2026): this far into a turn, the letter to
 *  change is marked; still stuck on the next turn, the one to put too */
export const ESCALERA_HINT_MS = 6000;
const LADDER_LEN = 4;

/** Words of one length by pattern ("C_SA" → CASA, COSA…): who is one letter away */
const graphs = new Map<number, Map<string, string[]>>();
function graphOf(len: number): Map<string, string[]> {
  let g = graphs.get(len);
  if (g) return g;
  g = new Map();
  for (const w of dictionary ?? []) {
    if (w.length !== len || !plain(w)) continue;
    for (let i = 0; i < len; i++) {
      const key = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      const list = g.get(key);
      if (list) list.push(w);
      else g.set(key, [w]);
    }
  }
  graphs.set(len, g);
  return g;
}

/** Words one letter away from `w` (lower case) */
export function ladderNeighbours(w: string): string[] {
  const g = graphOf(w.length);
  const out = new Set<string>();
  for (let i = 0; i < w.length; i++) {
    for (const n of g.get(`${w.slice(0, i)}_${w.slice(i + 1)}`) ?? []) if (n !== w) out.add(n);
  }
  return [...out];
}

/** Fewest steps from one word to another (Infinity: no way, or too far) */
export function ladderDistance(from: string, to: string, max = 12): number {
  const a = from.toLowerCase();
  const b = to.toLowerCase();
  if (a === b) return 0;
  let frontier = [a];
  const seen = new Set(frontier);
  for (let d = 1; d <= max && frontier.length; d++) {
    const next: string[] = [];
    for (const w of frontier) {
      for (const n of ladderNeighbours(w)) {
        if (n === b) return d;
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

/** Letters that differ (same length) */
const changes = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;

export interface EscaleraRound {
  start: string;
  target: string;
  /** Fewest steps possible from the start */
  min: number;
}

export interface EscaleraEvent {
  kind: "closer" | "same" | "farther" | "done" | "timeout";
  by: number;
  word?: string;
  at: number;
}

export interface EscaleraX extends WordsX {
  /** The ladder so far (the start first) and who put each step */
  chain: string[];
  by: number[];
  /** Fewest steps left from the last word */
  dist: number;
  turn: number | null;
  turnAt: number;
  prev: number | null;
  order: number[];
  pts: Record<number, number>;
  reachedBy: number | null;
  event: EscaleraEvent | null;
  /** The hint for the last word (none: not yet): which letter to change,
   *  the one to put from the second time on, and when it was given */
  hint?: { index: number; letter?: string; at: number } | null;
}

/** A step that gets closer to the target from the ladder's last word */
function closerStep(chain: string[], target: string, dist: number): { index: number; letter: string } | null {
  const current = chain[chain.length - 1];
  const next = ladderNeighbours(current.toLowerCase())
    .sort()
    .find((w) => !chain.includes(up(w)) && ladderDistance(w, target, dist) < dist);
  if (!next) return null;
  const word = up(next);
  const index = [...word].findIndex((c, i) => c !== current[i]);
  return { index, letter: word[index] };
}

export const escalera: GameDef<EscaleraRound> = {
  id: "escalera",
  kind: "long",
  teams: ["juntos", "todos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: ESCALERA_MS,
  create({ easy, rng, recent }) {
    setGamesDictionary(easy);
    const common = new Set(byLength(easy, LADDER_LEN, LADDER_LEN).filter(plain));
    // A common start, and a common end 4–6 steps away
    for (const start of shuffle(unseen([...common], recent), rng).slice(0, 60)) {
      let frontier = [start];
      const dist = new Map([[start, 0]]);
      for (let d = 1; d <= 6 && frontier.length; d++) {
        const next: string[] = [];
        for (const w of frontier) {
          for (const n of ladderNeighbours(w)) {
            if (dist.has(n)) continue;
            dist.set(n, d);
            next.push(n);
          }
        }
        frontier = next;
      }
      const ends = [...dist].filter(([w, d]) => d >= 4 && common.has(w));
      if (!ends.length) continue;
      const [target, min] = pick(ends, rng);
      return { start: up(start), target: up(target), min };
    }
    return null;
  },
  playMs: () => ESCALERA_MS,
  initState: (round, players, rng): PlayState => {
    const order = shuffle(
      players.map((p) => p.id),
      rng,
    );
    return {
      answers: {},
      x: {
        ...emptyWords(),
        chain: [round.start],
        by: [],
        dist: round.min,
        turn: order[0] ?? null,
        turnAt: 0,
        prev: null,
        order,
        pts: {},
        reachedBy: null,
        event: null,
      } satisfies EscaleraX,
    };
  },
  act(round, state, from, value, ms) {
    const x = state.x as EscaleraX;
    if (x.reachedBy !== null) return null;
    const w = typed(value);
    if (!w) return null;
    if (from !== x.turn) return withLast(state, x, from, { word: w, ok: false, reason: "turn" });
    const current = x.chain[x.chain.length - 1];
    if (w.length !== current.length || changes(w, current) !== 1) {
      return withLast(state, x, from, { word: w, ok: false, reason: "oneLetter" });
    }
    if (x.chain.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (!known(w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    const dist = ladderDistance(w, round.target);
    if (dist === Infinity) return withLast(state, x, from, { word: w, ok: false, reason: "noPath" });
    const reached = dist === 0;
    const steps = x.chain.length;
    const perfect = reached && steps === round.min;
    const points =
      ESCALERA_STEP_POINTS +
      (dist < x.dist ? ESCALERA_CLOSER_POINTS : 0) +
      (reached ? ESCALERA_DONE_POINTS + (perfect ? ESCALERA_PERFECT_POINTS : 0) : 0);
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: (x.pts[from] ?? 0) + points, ms: state.answers[from]?.ms ?? ms } },
      x: {
        ...x,
        chain: [...x.chain, w],
        by: [...x.by, from],
        dist,
        turn: null,
        prev: from,
        pts: { ...x.pts, [from]: (x.pts[from] ?? 0) + points },
        found: { ...x.found, [from]: [...(x.found[from] ?? []), w] },
        firstMs: { ...(x.firstMs ?? {}), [from]: x.firstMs?.[from] ?? ms },
        reachedBy: reached ? from : null,
        hint: null,
        last: { ...x.last, [from]: { word: w, ok: true } },
        event: { kind: reached ? "done" : dist < x.dist ? "closer" : dist > x.dist ? "farther" : "same", by: from, word: w, at: ms },
      },
    };
  },
  onTick(round, state, ms, players) {
    const x = state.x as EscaleraX;
    if (x.reachedBy !== null) return null;
    if (x.turn === null || !players.some((p) => p.id === x.turn)) {
      return { ...state, x: { ...x, turn: nextInRing(x.order, players, x.prev ?? x.turn), turnAt: ms } };
    }
    if (ms - x.turnAt > ESCALERA_TURN_MS) {
      return {
        ...state,
        x: { ...x, prev: x.turn, turn: nextInRing(x.order, players, x.turn), turnAt: ms, event: { kind: "timeout", by: x.turn, at: ms } },
      };
    }
    // Stuck: a hint a turn, the letter to change and then what to put
    if (ms - x.turnAt >= ESCALERA_HINT_MS && !x.hint?.letter && (!x.hint || x.hint.at < x.turnAt)) {
      const step = closerStep(x.chain, round.target, x.dist);
      if (step) {
        return { ...state, x: { ...x, hint: { index: step.index, at: ms, ...(x.hint ? { letter: step.letter } : {}) } } };
      }
    }
    return null;
  },
  done: (_r, state) => (state.x as EscaleraX).reachedBy !== null,
  resolve(round, state, players, team) {
    const x = state.x as EscaleraX;
    const reached = x.reachedBy !== null;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const pts = x.pts[p.id] ?? 0;
      const steps = x.found[p.id]?.length ?? 0;
      const tried = steps > 0 || (x.wrong?.[p.id] ?? 0) > 0;
      out[p.id] = {
        ok: pts > 0 ? true : tried ? false : null,
        points: pts,
        label: x.reachedBy === p.id ? "fiesta.label.solved" : steps ? `+${steps}` : undefined,
        hits: steps,
        misses: x.wrong?.[p.id] ?? 0,
        ms: x.firstMs?.[p.id],
      };
    }
    const perfect = reached && x.chain.length - 1 === round.min;
    return {
      team,
      teamOk: reached,
      progress: reached ? 1 : Math.max(0, (round.min - x.dist) / round.min),
      players: out,
      revealKey: "fiesta.reveal.ladder",
      revealWord: String(x.chain.length - 1),
      revealTone: reached ? "good" : "bad",
      endKey: perfect ? "fiesta.games.escalera.perfect" : reached ? undefined : "fiesta.games.escalera.notReached",
    };
  },
};

// ── LEXIDLE ───────────────────────────────────────────────────────────────

export const LEXIDLE_LEN = 5;
export const LEXIDLE_TRIES = 6;
/** Time to send each try (it's revealed sooner if everyone sent theirs) */
export const LEXIDLE_GUESS_MS = 20000;
/** The reveal stays on the TV this long before the next try */
export const LEXIDLE_SHOW_MS = 3500;
export const LEXIDLE_MS = LEXIDLE_TRIES * (LEXIDLE_GUESS_MS + LEXIDLE_SHOW_MS);
/** The closest word of a try (each one, if tied) */
export const LEXIDLE_BEST_POINTS = 25;
/** Getting it: this, less for each try it took */
export const LEXIDLE_SOLVE_POINTS = 300;
export const LEXIDLE_SOLVE_STEP = 40;
/** Rows of the reveal the TV shows (the closest ones) */
export const LEXIDLE_SHOWN = 3;

/** g: right letter in its place · y: in the word, elsewhere · x: not in it */
export type Mark = "g" | "y" | "x";

export function lexMarks(guess: string, secret: string): Mark[] {
  const out: Mark[] = Array(guess.length).fill("x");
  const left = new Map<string, number>();
  [...secret].forEach((c, i) => {
    if (guess[i] === c) out[i] = "g";
    else left.set(c, (left.get(c) ?? 0) + 1);
  });
  [...guess].forEach((c, i) => {
    if (out[i] === "g") return;
    const n = left.get(c) ?? 0;
    if (n > 0) {
      out[i] = "y";
      left.set(c, n - 1);
    }
  });
  return out;
}

/** How close a try is: a green counts two, a yellow one */
export const lexScore = (m: Mark[]) => m.reduce((n, k) => n + (k === "g" ? 2 : k === "y" ? 1 : 0), 0);

export interface LexTry {
  word: string;
  m: Mark[];
}

export interface LexidleRound {
  word: string;
}

export interface LexidleX extends WordsX {
  /** Try being played now (0–5); LEXIDLE_TRIES: no more */
  r: number;
  /** When this try opened (ms in the game) */
  at: number;
  /** Words sent for this try (secret until it's revealed) */
  pending: Record<number, string>;
  /** Each one's tries so far, with their colours */
  tries: Record<number, LexTry[]>;
  /** The last reveal's closest tries (the TV shows them) */
  best: { id: number; word: string; m: Mark[] }[];
  /** What the group knows: letters in place, in the word, not in it */
  greens: string[];
  yellows: string[];
  greys: string[];
  solvedBy: number[];
  pts: Record<number, number>;
}

/** What a try's reveal teaches everyone */
function learn(x: LexidleX, secret: string, tries: LexTry[]): Pick<LexidleX, "greens" | "yellows" | "greys"> {
  const greens = [...x.greens];
  const yellows = new Set(x.yellows);
  const greys = new Set(x.greys);
  for (const { word, m } of tries) {
    [...word].forEach((c, i) => {
      if (m[i] === "g") greens[i] = c;
      else if (m[i] === "y") yellows.add(c);
      else if (!secret.includes(c)) greys.add(c);
    });
  }
  // A letter whose every place in the word is known is green, not yellow
  for (const c of [...yellows]) {
    const inWord = [...secret].filter((s) => s === c).length;
    if (greens.filter((g) => g === c).length >= inWord) yellows.delete(c);
  }
  return { greens, yellows: [...yellows].sort(), greys: [...greys].sort() };
}

export const lexidle: GameDef<LexidleRound> = {
  id: "lexidle",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: LEXIDLE_MS,
  create({ easy, rng, recent }) {
    setGamesDictionary(easy);
    const pool = byLength(easy, LEXIDLE_LEN, LEXIDLE_LEN).filter(plain);
    if (!pool.length) return null;
    return { word: up(pick(unseen(pool, recent), rng)) };
  },
  playMs: () => LEXIDLE_MS,
  initState: (): PlayState => ({
    answers: {},
    x: {
      ...emptyWords(),
      r: 0,
      at: 0,
      pending: {},
      tries: {},
      best: [],
      greens: Array(LEXIDLE_LEN).fill(""),
      yellows: [],
      greys: [],
      solvedBy: [],
      pts: {},
    } satisfies LexidleX,
  }),
  act(_round, state, from, value, ms) {
    const x = state.x as LexidleX;
    if (x.solvedBy.length || x.r >= LEXIDLE_TRIES || x.pending[from]) return null;
    const w = typed(value);
    if (!w) return null;
    if (ms < x.at) return withLast(state, x, from, { word: w, ok: false, reason: "wait" });
    if (w.length !== LEXIDLE_LEN) return withLast(state, x, from, { word: w, ok: false, reason: "size" });
    if (!known(w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    return {
      ...state,
      answers: { ...state.answers, [from]: state.answers[from] ?? { value: 1, ms } },
      x: { ...x, pending: { ...x.pending, [from]: w }, last: { ...x.last, [from]: { word: w, ok: true } } },
    };
  },
  // Everyone sent theirs, or the try's time is up: its reveal
  onTick(round, state, ms, players) {
    const x = state.x as LexidleX;
    if (x.solvedBy.length || x.r >= LEXIDLE_TRIES || ms < x.at) return null;
    const all = players.length > 0 && players.every((p) => x.pending[p.id]);
    if (!all && ms < x.at + LEXIDLE_GUESS_MS) return null;
    const tries = { ...x.tries };
    const sent: { id: number; word: string; m: Mark[] }[] = [];
    for (const [id, word] of Object.entries(x.pending)) {
      const m = lexMarks(word, round.word);
      tries[Number(id)] = [...(tries[Number(id)] ?? []), { word, m }];
      sent.push({ id: Number(id), word, m });
    }
    const ranked = sent.sort((a, b) => lexScore(b.m) - lexScore(a.m));
    const top = ranked.length ? lexScore(ranked[0].m) : 0;
    const solvedBy = sent.filter((s) => s.word === round.word).map((s) => s.id);
    const pts = { ...x.pts };
    for (const s of sent) {
      if (s.word === round.word) pts[s.id] = (pts[s.id] ?? 0) + LEXIDLE_SOLVE_POINTS - LEXIDLE_SOLVE_STEP * x.r;
      else if (top > 0 && lexScore(s.m) === top) pts[s.id] = (pts[s.id] ?? 0) + LEXIDLE_BEST_POINTS;
    }
    return {
      ...state,
      x: {
        ...x,
        ...learn(x, round.word, sent),
        r: x.r + 1,
        at: ms + LEXIDLE_SHOW_MS,
        pending: {},
        tries,
        best: ranked.slice(0, LEXIDLE_SHOWN),
        solvedBy,
        pts,
        found: Object.fromEntries(Object.entries(tries).map(([id, t]) => [id, t.map((k) => k.word)])),
      },
    };
  },
  done: (_r, state) => {
    const x = state.x as LexidleX;
    return x.solvedBy.length > 0 || x.r >= LEXIDLE_TRIES;
  },
  resolve(round, state, players, team) {
    const x = state.x as LexidleX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = x.tries[p.id] ?? [];
      const solved = x.solvedBy.includes(p.id);
      const pts = x.pts[p.id] ?? 0;
      out[p.id] = {
        ok: solved || pts > 0 ? true : mine.length ? false : null,
        points: pts,
        label: solved ? "fiesta.label.solved" : mine.length ? `${Math.max(...mine.map((k) => lexScore(k.m)))}/${LEXIDLE_LEN * 2}` : undefined,
        hits: mine.length,
        ms: state.answers[p.id]?.ms,
      };
    }
    return {
      team,
      teamOk: x.solvedBy.length > 0,
      progress: Math.min(1, x.greens.filter(Boolean).length / LEXIDLE_LEN),
      players: out,
      revealKey: "fiesta.reveal.word",
      revealWord: round.word,
      revealTone: x.solvedBy.length ? "good" : "bad",
    };
  },
};

// ── PAREJAS ───────────────────────────────────────────────────────────────

export const PAREJAS_MS = 90000;
/** The words on the TV before the cards can be turned */
export const PAREJAS_PREVIEW_MS = 7000;
export const PAREJAS_PAIRS = 6;
export const PAREJAS_PAIR_POINTS = 40;
/** The first ones to finish */
export const PAREJAS_PLACE_POINTS = [150, 100, 60];

export interface ParejasRound {
  /** Each pair: two words with the same letters */
  pairs: [string, string][];
  /** Every card's layout comes from this and the player (each phone its own) */
  seed: number;
}

export interface ParejasX {
  /** Pairs each one has made (indices of round.pairs) */
  matched: Record<number, number[]>;
  misses: Record<number, number>;
  /** When each one finished (ms) */
  finish: Record<number, number>;
  /** Who finished, in order */
  podium: number[];
}

/** The cards on a player's phone: [word, its pair] in their own order */
export function parejasCards(round: ParejasRound, playerId: number): { word: string; pair: number }[] {
  const cards = round.pairs.flatMap(([a, b], pair) => [
    { word: a, pair },
    { word: b, pair },
  ]);
  return shuffle(cards, seededRng(round.seed + playerId * 7919));
}

/** Two cards make a pair: the same letters (and not the same word) */
export const isAnagramPair = (a: string, b: string) =>
  a !== b && [...a].sort().join("") === [...b].sort().join("");

/** Groups of common words with the same letters (cached per list) */
let groupsOf: { list: readonly string[]; groups: string[][] } | null = null;
function anagramGroups(easy: readonly string[]): string[][] {
  if (groupsOf?.list === easy) return groupsOf.groups;
  const by = new Map<string, string[]>();
  for (const w of byLength(easy, 4, 6)) {
    if (!plain(cleanWord(w))) continue;
    const key = [...w].sort().join("");
    const list = by.get(key);
    if (list) list.push(w);
    else by.set(key, [w]);
  }
  const groups = [...by.values()].filter((g) => g.length >= 2);
  groupsOf = { list: easy, groups };
  return groups;
}

/** Pairs not seen lately (all of them when they'd not be enough) */
const freshGroups = (groups: string[][], recent: Set<string> | undefined) => {
  const fresh = recent?.size ? groups.filter((g) => !g.some((w) => recent.has(w))) : groups;
  return fresh.length >= PAREJAS_PAIRS * 2 ? fresh : groups;
};

export const parejas: GameDef<ParejasRound> = {
  id: "parejas",
  kind: "long",
  // A race, each on their own phone
  teams: ["todos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: PAREJAS_MS,
  create({ easy, rng, recent }) {
    const groups = anagramGroups(easy);
    if (groups.length < PAREJAS_PAIRS) return null;
    const pairs = shuffle(freshGroups(groups, recent), rng)
      .slice(0, PAREJAS_PAIRS)
      .map((g) => shuffle(g, rng).slice(0, 2).map(up) as [string, string]);
    return { pairs, seed: Math.floor(rng() * 1e6) };
  },
  playMs: () => PAREJAS_MS,
  initState: () => ({ answers: {}, x: { matched: {}, misses: {}, finish: {}, podium: [] } satisfies ParejasX }),
  act(round, state, from, value, ms) {
    if (ms < PAREJAS_PREVIEW_MS - 300) return null;
    const x = state.x as ParejasX;
    if (x.finish[from] !== undefined) return null;
    const v = value as { pair?: unknown; miss?: unknown } | null;
    if (v && v.miss === true) return { ...state, x: { ...x, misses: { ...x.misses, [from]: (x.misses[from] ?? 0) + 1 } } };
    const pair = typeof v?.pair === "number" ? v.pair : -1;
    const mine = x.matched[from] ?? [];
    if (pair < 0 || pair >= round.pairs.length || mine.includes(pair)) return null;
    const matched = [...mine, pair];
    const finished = matched.length >= round.pairs.length;
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: matched.length, ms: state.answers[from]?.ms ?? ms } },
      x: {
        ...x,
        matched: { ...x.matched, [from]: matched },
        ...(finished ? { finish: { ...x.finish, [from]: ms }, podium: [...x.podium, from] } : {}),
      },
    };
  },
  done: (_r, state, players) => players.length > 0 && players.every((p) => (state.x as ParejasX).finish[p.id] !== undefined),
  resolve(round, state, players, team) {
    const x = state.x as ParejasX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const pairs = x.matched[p.id]?.length ?? 0;
      const place = x.podium.indexOf(p.id);
      const done = x.finish[p.id];
      out[p.id] = {
        ok: done !== undefined ? true : pairs ? true : (x.misses[p.id] ?? 0) > 0 ? false : null,
        points: pairs * PAREJAS_PAIR_POINTS + (place >= 0 ? (PAREJAS_PLACE_POINTS[place] ?? 0) : 0),
        // Finishing early: the speed bonus, by the time left
        speed: done !== undefined ? 1 - (done - PAREJAS_PREVIEW_MS) / (PAREJAS_MS - PAREJAS_PREVIEW_MS) : 0,
        label: place >= 0 ? `${place + 1}.º` : `${pairs}/${round.pairs.length}`,
        hits: pairs,
        misses: x.misses[p.id] ?? 0,
        ms: done,
      };
    }
    return {
      team,
      teamOk: x.podium.length > 0,
      players: out,
      revealKey: "fiesta.reveal.pairs",
      revealWord: String(x.podium.length),
    };
  },
};
