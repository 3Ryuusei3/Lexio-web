/**
 * FIESTA games that need words typed (and PESCA). Same contract as ./games:
 * pure functions, rounds as plain data. A round carries the list of valid
 * words (`valid`, built by the host from its dictionaries) so answers can
 * be judged without the dictionaries at hand.
 */
import {
  RIGHT,
  SHORT_ROUNDS,
  everyoneAnswered,
  fakeWord,
  judgeEach,
  speedMs,
  up,
  type GameContext,
  type GameDef,
  type PlayState,
} from "./games";
import { boardComplete } from "./hints";
import type { FiestaPlayer, GameResult, PlayerOutcome } from "./types";
import { getLanguageConstants } from "../../constant";
import { MAX_SEEN_SHARE, seenShare } from "../../utils/pickBoard";
import {
  ALPHABET,
  byLength,
  cleanWord,
  formable,
  letterCounts,
  makesWord,
  missingLetters,
  shuffle,
  unseen,
  type Attempt,
  type Rng,
} from "./words";

export { cleanWord, type Attempt, type Refusal } from "./words";

export const POINTS_PER_LETTER = 10;
const MIN_LEN = 3;

/** Every word the letters make (3+ letters; the whole set too, if it's a word) */
export const validFrom = (letters: string, words: readonly string[]): string[] => formable(letters, words, MIN_LEN);

/** Every real word the letters make, the rare ones too: off the board, but
 *  not a mistake (PATATA doesn't burn time for them, and the phone says they
 *  aren't on the board) */
export const realWords = (letters: string, { easy, rare }: Pick<GameContext, "easy" | "rare">): string[] => [
  ...new Set([...validFrom(letters, easy), ...validFrom(letters, rare)]),
];

export const typed = (value: unknown) => (typeof value === "string" ? up(cleanWord(value)) : "");

/** Typed-word games keep their extra state here */
export interface WordsX {
  /** Words each player got */
  found: Record<number, string[]>;
  /** Last word each player sent, and how it went */
  last: Record<number, Attempt>;
  /** Real mistakes of each one (made-up or off-board words…) */
  wrong?: Record<number, number>;
  /** When each one got their first word (ms) */
  firstMs?: Record<number, number>;
}

/** Refusals that count as a mistake (not a repeat, nor waiting your turn) */
const MISTAKES = new Set(["notWord", "notOnBoard", "banned", "fake"]);

/** Games with one board for everyone: who found each of its words */
export interface BoardX extends WordsX {
  words: Record<string, number>;
}

export const emptyWords = (): WordsX => ({ found: {}, last: {} });
export const emptyBoard = (): BoardX => ({ ...emptyWords(), words: {} });
export const xOf = <X>(state: PlayState, init: () => X) => (state.x as X | undefined) ?? init();
export const withLast = <X extends WordsX>(state: PlayState, x: X, from: number, attempt: Attempt): PlayState => ({
  ...state,
  x: {
    ...x,
    last: { ...x.last, [from]: attempt },
    ...(!attempt.ok && attempt.reason && MISTAKES.has(attempt.reason)
      ? { wrong: { ...(x.wrong ?? {}), [from]: (x.wrong?.[from] ?? 0) + 1 } }
      : {}),
  },
});

/** What a player did in a words game: words found, mistakes, first word */
export const wordsStats = (x: WordsX, id: number) => ({
  hits: x.found[id]?.length ?? 0,
  misses: x.wrong?.[id] ?? 0,
  ms: x.firstMs?.[id],
});

/** How far the team got: n of the goal (0–1) */
export const progressOf = (n: number, goal: number) => (goal > 0 ? Math.min(1, n / goal) : 0);

/** A word found by `from` (its list, the shared board when it's on it) */
export function addFound<X extends WordsX & Partial<BoardX>>(
  state: PlayState,
  x: X,
  from: number,
  w: string,
  ms: number,
  onBoard = false,
): PlayState {
  const found = { ...x.found, [from]: [...(x.found[from] ?? []), w] };
  return {
    ...state,
    answers: { ...state.answers, [from]: { value: found[from].length, ms } },
    x: {
      ...x,
      found,
      ...(onBoard ? { words: { ...(x.words ?? {}), [w]: from } } : {}),
      last: { ...x.last, [from]: { word: w, ok: true } },
      firstMs: { ...(x.firstMs ?? {}), [from]: x.firstMs?.[from] ?? ms },
    },
  };
}

// ── SIN LA E ──────────────────────────────────────────────────────────────

export interface SinLaERound {
  letters: string[];
  banned: string;
  valid: string[];
}

export const sinLaE: GameDef<SinLaERound> = {
  id: "sinLaE",
  kind: "short",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, rng, recent }) {
    // Always the E, as the name says (the commonest letter: it hurts)
    const banned = "e";
    for (const base of shuffle(unseen(byLength(easy, 8, 9).filter((w) => w.includes(banned)), recent), rng).slice(0, 80)) {
      const valid = validFrom(base, easy).filter((w) => w.length >= 4 && !w.includes(banned));
      if (valid.length < 4) continue;
      return { letters: shuffle(up(base).split(""), rng), banned: up(banned), valid: valid.map(up) };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(14000, speed),
  initState: () => ({ answers: {}, x: emptyWords() }),
  act(round, state, from, value, ms) {
    if (state.answers[from]) return null;
    const w = typed(value);
    if (!w) return null;
    const x = xOf(state, emptyWords);
    if (w.includes(round.banned)) return withLast(state, x, from, { word: w, ok: false, reason: "banned" });
    if (!makesWord(round, w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    const next = withLast(state, x, from, { word: w, ok: true });
    return { ...next, answers: { ...state.answers, [from]: { value: w, ms } } };
  },
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(round, state, players, team) {
    const judged = judgeEach(state, players, () => true);
    for (const p of players) {
      const a = state.answers[p.id];
      if (!a) continue;
      // Its letters and its length: a long word with rare letters is worth
      // more than any quick one (half of it, at least the right answer's)
      judged.players[p.id].label = String(a.value);
      judged.players[p.id].points = Math.max(RIGHT, wordPoints(String(a.value)) * 2);
    }
    return { team, ...judged, revealKey: "fiesta.reveal.noLetter", revealWord: round.banned };
  },
};

// ── Shared by the long typing games ───────────────────────────────────────

/** A base word with plenty of words inside (and those words) */
export function boardFrom(
  bases: readonly string[],
  all: readonly string[],
  rng: Rng,
  minValid: number,
  maxValid = BOARD_MAX,
  recent?: Set<string>,
): { base: string; valid: string[] } | null {
  // A board always has every word its letters make, so the base is picked
  // for a board that fits the screen. One whose words were hardly seen
  // lately; failing that, the least seen
  let least: { base: string; valid: string[] } | null = null;
  let leastSeen = Infinity;
  for (const base of shuffle(bases, rng).slice(0, 300)) {
    const valid = validFrom(base, all);
    if (valid.length < minValid || valid.length > maxValid) continue;
    const seen = seenShare(base, valid, recent);
    if (seen <= MAX_SEEN_SHARE) return { base, valid };
    if (seen < leastSeen) {
      leastSeen = seen;
      least = { base, valid };
    }
  }
  return least;
}

/** Most words a board holds (it has all of them, so the base is chosen to fit) */
export const BOARD_MAX = 20;

/** The board: every word, shortest first, then alphabetical */
export const fullBoard = (valid: readonly string[]): string[] =>
  [...valid].sort((a, b) => a.length - b.length || a.localeCompare(b, "es"));

/** A word that isn't on the board: a real one (just not here) or not a word */
export const boardMiss = (round: { letters: string[]; valid: string[] }, w: string): "notOnBoard" | "notWord" =>
  makesWord(round, w, MIN_LEN) ? "notOnBoard" : "notWord";

/** The language the words are scored in (the host's, set with its
 *  dictionaries): each letter is worth what it is on the normal board */
let scoringLanguage = "es";
export const setScoringLanguage = (language: string) => {
  scoringLanguage = language === "en" ? "en" : "es";
};

/** A word's base points: its letters' values (rare ones more), ×10. Longer
 *  words have more letters, so they're worth more too */
export function wordPoints(w: string): number {
  const values = getLanguageConstants(scoringLanguage).POINTS_PER_LETTER as Record<string, number>;
  return w
    .toLowerCase()
    .split("")
    .reduce((n, c) => n + (values[c] ?? 1) * POINTS_PER_LETTER, 0);
}

/** Base points of a word list */
export const lettersPoints = (list: readonly string[]) =>
  list.reduce((n, w) => n + wordPoints(w), 0);

export function wordsOutcomes(x: WordsX, players: FiestaPlayer[]): Record<number, PlayerOutcome> {
  const out: Record<number, PlayerOutcome> = {};
  for (const p of players) {
    const list = x.found[p.id] ?? [];
    out[p.id] = {
      ok: list.length ? true : null,
      points: lettersPoints(list),
      label: String(list.length),
      ...wordsStats(x, p.id),
    };
  }
  return out;
}

// ── LETRAS QUE BAILAN ─────────────────────────────────────────────────────

/** Shortest word that counts (the board's: 3-letter words aren't on it) */
export const BAILAN_MIN_LEN = 4;

export interface BailanRound {
  letters: string[];
  valid: string[];
  /** The board (the first one to find each word gets its slot) */
  board: string[];
  /** The letters change places this often (TV) */
  shuffleMs: number;
  /** Together: words the team needs */
  goal: number;
}

export const bailan: GameDef<BailanRound> = {
  id: "bailan",
  kind: "long",
  // Taken out of the parties (Dec 2026): DERRUMBE takes its place
  retired: true,
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: 60000,
  create({ easy, rng, recent }) {
    const board = boardFrom(byLength(easy, 8, 8), easy, rng, 12, BOARD_MAX, recent);
    if (!board) return null;
    return {
      letters: shuffle(up(board.base).split(""), rng),
      valid: board.valid.filter((w) => w.length >= BAILAN_MIN_LEN).map(up),
      board: fullBoard(board.valid.filter((w) => w.length >= BAILAN_MIN_LEN)).map(up),
      shuffleMs: 1500,
      goal: Math.min(15, Math.ceil(board.valid.length * 0.35)),
    };
  },
  playMs: () => 60000,
  initState: () => ({ answers: {}, x: emptyBoard() }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = xOf(state, emptyBoard);
    const mine = x.found[from] ?? [];
    if (w.length < BAILAN_MIN_LEN) return withLast(state, x, from, { word: w, ok: false, reason: "short" });
    if (mine.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (!round.valid.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    // Its slot on the board goes to whoever found it first
    return addFound(state, x, from, w, ms, round.board.includes(w) && x.words[w] === undefined);
  },
  // (the board is full: whatever is left to write is there to read)
  done: (round, state) => boardComplete(round, state.x),
  resolve(round, state, players, team) {
    const x = xOf(state, emptyWords);
    const distinct = new Set(Object.values(x.found).flat());
    return {
      team,
      teamOk: distinct.size >= round.goal,
      progress: progressOf(distinct.size, round.goal),
      players: wordsOutcomes(x, players),
      revealKey: "fiesta.reveal.found",
      revealWord: String(distinct.size),
    };
  },
};

// ── PATATA CALIENTE ───────────────────────────────────────────────────────

/** The whole game's clock: when it runs out, whoever has the potato… */
export const POTATO_MS = 120000;
/** A wrong word burns this much of it */
export const POTATO_MISS_MS = 3000;

export interface PatataRound {
  letters: string[];
  valid: string[];
  /** The board: only its words pass the potato */
  board: string[];
  /** Together: words to send before it blows up */
  goal: number;
}

export interface PatataX extends BoardX {
  /** null for a moment while it passes to the next one */
  holder: number | null;
  /** Who had it last (it never goes back to them at once) */
  prev: number | null;
  /** Every word sent, in order */
  sent: string[];
  misses: number;
  /** The circle it goes round, always in this order */
  order: number[];
}

/**
 * Who gets it after `current`: the next one round the circle (people who
 * left are skipped, people who joined go at the end), so it reaches everyone
 */
export function nextInRing(order: readonly number[], players: readonly FiestaPlayer[], current: number | null): number | null {
  const here = new Set(players.map((p) => p.id));
  const ring = [...order.filter((id) => here.has(id) || id === current), ...players.map((p) => p.id).filter((id) => !order.includes(id))];
  if (!ring.length) return null;
  const at = current === null ? -1 : ring.indexOf(current);
  for (let k = 1; k <= ring.length; k++) {
    const id = ring[(at + k) % ring.length];
    if (here.has(id) && (id !== current || here.size === 1)) return id;
  }
  return players[0]?.id ?? null;
}

export const patata: GameDef<PatataRound> = {
  id: "patata",
  kind: "long",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: POTATO_MS,
  create({ easy, rare, rng, recent }) {
    const board = boardFrom(byLength(easy, 7, 8), easy, rng, 12, BOARD_MAX, recent);
    if (!board) return null;
    return {
      letters: shuffle(up(board.base).split(""), rng),
      valid: realWords(board.base, { easy, rare }).map(up),
      board: fullBoard(board.valid).map(up),
      goal: Math.min(10, Math.ceil(board.valid.length * 0.6)),
    };
  },
  playMs: () => POTATO_MS,
  initState: (_r, players, rng): PlayState => ({
    answers: {},
    cutMs: 0,
    x: {
      ...emptyBoard(),
      ...(() => {
        // A random circle; it starts with its first one
        const order = shuffle(players.map((p) => p.id), rng);
        return { order, holder: order[0] ?? null };
      })(),
      prev: null,
      sent: [],
      misses: 0,
    } satisfies PatataX,
  }),
  act(round, state, from, value, ms) {
    const x = state.x as PatataX;
    const w = typed(value);
    if (!w) return null;
    if (from !== x.holder) return withLast(state, x, from, { word: w, ok: false, reason: "turn" });
    if (x.sent.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    // Only the board's words (a real word off the board: no burn)
    if (!round.board.includes(w) && boardMiss(round, w) === "notOnBoard") {
      return withLast(state, x, from, { word: w, ok: false, reason: "notOnBoard" });
    }
    if (!round.board.includes(w)) {
      // A miss: the clock burns
      return {
        ...state,
        cutMs: (state.cutMs ?? 0) + POTATO_MISS_MS,
        x: {
          ...x,
          misses: x.misses + 1,
          wrong: { ...(x.wrong ?? {}), [from]: (x.wrong?.[from] ?? 0) + 1 },
          last: { ...x.last, [from]: { word: w, ok: false, reason: "notWord" } },
        },
      };
    }
    const next = addFound(state, x, from, w, ms, true);
    // It passes on (the clock picks who gets it, see onTick)
    return { ...next, x: { ...(next.x as PatataX), sent: [...x.sent, w], holder: null, prev: from } };
  },
  onTick(_round, state, _ms, players) {
    const x = state.x as PatataX;
    // Passing it (a word was sent), or its holder left: the next one round
    if (x.holder === null || !players.some((p) => p.id === x.holder)) {
      return { ...state, x: { ...x, holder: nextInRing(x.order ?? [], players, x.prev ?? x.holder) } };
    }
    return null;
  },
  done: (round, state) => (state.x as PatataX).sent.length >= round.board.length,
  resolve(round, state, players, team) {
    const x = state.x as PatataX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const list = x.found[p.id] ?? [];
      out[p.id] = { ok: list.length ? true : null, points: lettersPoints(list), label: String(list.length), ...wordsStats(x, p.id) };
    }
    // Time's up: whoever holds it, boom (keeps what they found)
    // (every word sent: there's nothing to blow up)
    const complete = boardComplete(round, x);
    if (!complete && x.holder !== null && out[x.holder]) out[x.holder] = { ...out[x.holder], ok: false, label: "fiesta.label.boom" };
    return {
      team,
      teamOk: x.sent.length >= round.goal,
      progress: progressOf(x.sent.length, round.goal),
      players: out,
      revealKey: complete ? "fiesta.reveal.board" : "fiesta.reveal.boom",
      revealWord: complete ? `${x.sent.length} / ${round.board.length}` : String(x.sent.length),
    };
  },
};

// ── PALABRA MÁS LARGA ─────────────────────────────────────────────────────

export const MAS_LARGA_MS = 60000;
/** Each other word as long as the longest, once you have one */
export const MAS_LARGA_EXTRA = 60;
/** Your best is one letter short of the longest */
export const MAS_LARGA_CLOSE = 50;

/** First letters of the longest word given, by how much of the time has gone */
export const masLargaHint = (gone: number) => (gone < 0.4 ? 0 : gone < 0.6 ? 1 : gone < 0.8 ? 2 : 3);

export interface MasLargaRound {
  letters: string[];
  valid: string[];
  /** Longest word possible: finding one completes the game */
  longest: number;
  longestWord: string;
}

export interface MasLargaX extends WordsX {
  /** Each player's best word and when (ms) */
  best: Record<number, { word: string; ms: number }>;
  /** Found one of the longest (ms): they're done… */
  done: Record<number, number>;
  /** …and hunt more words that long, for a bonus each */
  extra?: Record<number, string[]>;
}

export const masLarga: GameDef<MasLargaRound> = {
  id: "masLarga",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: MAS_LARGA_MS,
  create({ easy, rng, recent }) {
    const board = boardFrom(byLength(easy, 8, 9), easy, rng, 15, BOARD_MAX, recent);
    if (!board) return null;
    const valid = board.valid.filter((w) => w.length >= 4);
    const longest = Math.max(...valid.map((w) => w.length));
    const easySet = new Set(easy);
    const longs = valid.filter((w) => w.length === longest);
    return {
      letters: shuffle(up(board.base).split(""), rng),
      valid: valid.map(up),
      longest,
      longestWord: up(longs.find((w) => easySet.has(w)) ?? longs[0]),
    };
  },
  playMs: () => MAS_LARGA_MS,
  initState: (): PlayState => ({ answers: {}, x: { ...emptyWords(), best: {}, done: {} } satisfies MasLargaX }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as MasLargaX;
    if (x.done[from] !== undefined) {
      // Done: only other words just as long count (each one a bonus)
      const mine = x.extra?.[from] ?? [];
      if (w.length < round.longest) return withLast(state, x, from, { word: w, ok: false, reason: "done" });
      if (w === x.best[from]?.word || mine.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
      if (!makesWord(round, w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
      return {
        ...state,
        x: { ...x, extra: { ...x.extra, [from]: [...mine, w] }, last: { ...x.last, [from]: { word: w, ok: true } } },
      };
    }
    if (!makesWord(round, w)) return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
    const prev = x.best[from];
    const best = !prev || w.length > prev.word.length ? { ...x.best, [from]: { word: w, ms } } : x.best;
    const done = w.length >= round.longest ? { ...x.done, [from]: ms } : x.done;
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: best[from].word, ms: best[from].ms } },
      x: { ...x, best, done, last: { ...x.last, [from]: { word: w, ok: true } } },
    };
  },
  // (finding the longest doesn't end it: the others keep looking and you
  // hunt more of that length; it ends early only when nobody can add more)
  done: (round, state, players) => {
    const x = state.x as MasLargaX;
    const all = round.valid.filter((w) => w.length >= round.longest).length;
    return (
      players.length > 0 &&
      players.every((p) => x.done[p.id] !== undefined && 1 + (x.extra?.[p.id]?.length ?? 0) >= all)
    );
  },
  resolve(round, state, players, team) {
    const x = state.x as MasLargaX;
    const out: Record<number, PlayerOutcome> = {};
    let top = "";
    for (const p of players) {
      const b = x.best[p.id];
      const doneAt = x.done[p.id];
      if (b && b.word.length > top.length) top = b.word;
      if (doneAt !== undefined) {
        // The longest: points for the time it had left, and a bonus for
        // each other word just as long
        const extra = x.extra?.[p.id]?.length ?? 0;
        out[p.id] = {
          ok: true,
          points: RIGHT * 3 + extra * MAS_LARGA_EXTRA,
          speed: 1 - doneAt / MAS_LARGA_MS,
          label: b?.word,
          ms: doneAt,
          hits: 1 + extra,
          misses: x.wrong?.[p.id] ?? 0,
        };
      } else if (b) {
        // Not the longest: points by its size (one letter short: a bonus)
        out[p.id] = {
          ok: true,
          points: b.word.length * POINTS_PER_LETTER * 2 + (b.word.length >= round.longest - 1 ? MAS_LARGA_CLOSE : 0),
          label: b.word,
          ms: b.ms,
          hits: 1,
          misses: x.wrong?.[p.id] ?? 0,
        };
      } else out[p.id] = { ok: null, points: 0 };
    }
    const someoneDone = players.some((p) => x.done[p.id] !== undefined);
    return {
      team,
      teamOk: someoneDone || top.length >= round.longest - 1,
      progress: progressOf(top.length, round.longest),
      players: out,
      revealKey: "fiesta.reveal.longest",
      revealWord: someoneDone ? top : round.longestWord,
    };
  },
};

// ── TRIPLE MENTIRA ────────────────────────────────────────────────────────

export const MENTIRA_MS = 60000;
/** With this much time left, a fake letter is uncovered (if still hidden) */
export const MENTIRA_REVEALS_LEFT = [30000, 20000, 10000];

export interface MentiraRound {
  /** Board letters, the three fake ones mixed in */
  letters: string[];
  /** Which positions are fake */
  fakes: number[];
  valid: string[];
  /** The TV's board */
  board: string[];
  goal: number;
}

export interface MentiraX extends BoardX {
  /** Fake positions already uncovered */
  revealed: number[];
  /** Who uncovered each one (null: the clock) */
  revealedBy: (number | null)[];
  /** When the last one was uncovered (ms in the game: the TV's sign) */
  lastRevealAt: number | null;
  /** Words that used a fake letter, per player */
  fakeUses: Record<number, number>;
}

export const mentira: GameDef<MentiraRound> = {
  id: "mentira",
  kind: "long",
  // Taken out of the parties (it wasn't fun enough)
  retired: true,
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: MENTIRA_MS,
  create({ easy, rare, rng, recent }) {
    const board = boardFrom(byLength(easy, 7, 8), easy, rng, 12, BOARD_MAX, recent);
    if (!board) return null;
    const pool = ALPHABET.split("").filter((c) => !board.base.includes(c) && c !== "ñ");
    const fakeLetters = shuffle(pool, rng).slice(0, 3);
    const letters = shuffle([...board.base.split(""), ...fakeLetters], rng);
    const fakes: number[] = [];
    const left = [...fakeLetters];
    letters.forEach((c, i) => {
      const k = left.indexOf(c);
      if (k >= 0) {
        fakes.push(i);
        left.splice(k, 1);
      }
    });
    const targets = fullBoard(board.valid);
    return {
      letters: letters.map(up),
      fakes,
      valid: realWords(board.base, { easy, rare }).map(up),
      board: targets.map(up),
      goal: Math.ceil(targets.length * 0.6),
    };
  },
  playMs: () => MENTIRA_MS,
  initState: (): PlayState => ({
    answers: {},
    x: { ...emptyBoard(), revealed: [], revealedBy: [], lastRevealAt: null, fakeUses: {} } satisfies MentiraX,
  }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as MentiraX;
    const mine = x.found[from] ?? [];
    if (mine.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (round.valid.includes(w)) return addFound(state, x, from, w, ms, round.board.includes(w));
    // Used a fake letter: it gets uncovered for everyone (whatever the word,
    // a made-up one too: it was only uncovered when every letter fitted)
    const usesFake = round.fakes.some((i) => w.includes(round.letters[i]));
    if (usesFake) {
      const idx = round.fakes.find((i) => w.includes(round.letters[i]) && !x.revealed.includes(i));
      const fresh = idx !== undefined;
      return {
        ...state,
        x: {
          ...x,
          revealed: fresh ? [...x.revealed, idx] : x.revealed,
          revealedBy: fresh ? [...x.revealedBy, from] : x.revealedBy,
          lastRevealAt: fresh ? ms : x.lastRevealAt,
          fakeUses: { ...x.fakeUses, [from]: (x.fakeUses[from] ?? 0) + 1 },
          last: { ...x.last, [from]: { word: w, ok: false, reason: "fake" } },
        },
      };
    }
    return withLast(state, x, from, { word: w, ok: false, reason: "notWord" });
  },
  onTick(round, state, ms) {
    const x = state.x as MentiraX;
    // The clock uncovers one at 30, 20 and 10 s left
    const due = MENTIRA_REVEALS_LEFT.filter((left) => ms >= MENTIRA_MS - left).length;
    if (x.revealed.length >= due) return null;
    const idx = round.fakes.find((i) => !x.revealed.includes(i));
    if (idx === undefined) return null;
    return {
      ...state,
      x: { ...x, revealed: [...x.revealed, idx], revealedBy: [...x.revealedBy, null], lastRevealAt: ms },
    };
  },
  done: () => false,
  resolve(round, state, players, team) {
    const x = state.x as MentiraX;
    const out = wordsOutcomes(x, players);
    // Each fake letter used costs points (todos)
    for (const p of players) {
      const uses = x.fakeUses[p.id] ?? 0;
      if (uses) out[p.id] = { ...out[p.id], points: Math.max(0, out[p.id].points - uses * 50) };
    }
    const n = Object.keys(x.words).length;
    return {
      team,
      teamOk: n >= round.goal,
      progress: progressOf(n, round.goal),
      players: out,
      revealKey: "fiesta.reveal.fakes",
      revealWord: round.fakes.map((i) => round.letters[i]).join(" · "),
    };
  },
};

// ── COMPARTIR ES VIVIR ────────────────────────────────────────────────────

export interface CompartirRound {
  letters: string[];
  valid: string[];
  board: string[];
  /** Who writes (only them) */
  typist: number;
  /** Who sees which board words (by index) */
  boardBy: Record<number, number[]>;
  /** Who sees which letters (by index) */
  lettersBy: Record<number, number[]>;
}

export interface CompartirX extends WordsX {
  words: string[];
}

/** Splits `items` (indices) among `owners` in turns */
export const deal = (count: number, owners: number[]): Record<number, number[]> => {
  const out: Record<number, number[]> = {};
  owners.forEach((o) => (out[o] = []));
  for (let i = 0; i < count; i++) out[owners[i % owners.length]].push(i);
  return out;
};

export const compartir: GameDef<CompartirRound> = {
  id: "compartir",
  kind: "long",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: 90000,
  create({ easy, rare, rng, players, recent }) {
    if (!players.length) return null;
    const board = boardFrom(byLength(easy, 6, 7), easy, rng, 8, 14, recent);
    if (!board) return null;
    const ids = shuffle(players.map((p) => p.id), rng);
    const typist = ids[0];
    const rest = ids.slice(1);
    // Board for one (two with 5+ players); letters for the others
    let boardOwners = rest.length ? rest.slice(0, rest.length >= 4 ? 2 : 1) : [typist];
    let letterOwners = rest.slice(boardOwners.length);
    const targets = fullBoard(board.valid);
    const letters = shuffle(up(board.base).split(""), rng);
    // Many players: at most one letter each; whoever is left over shares the board
    if (letterOwners.length > letters.length) {
      boardOwners = [...boardOwners, ...letterOwners.slice(letters.length)];
      letterOwners = letterOwners.slice(0, letters.length);
    }
    return {
      letters,
      valid: realWords(board.base, { easy, rare }).map(up),
      board: targets.map(up),
      typist,
      boardBy: deal(targets.length, boardOwners),
      lettersBy: deal(letters.length, letterOwners.length ? letterOwners : boardOwners),
    };
  },
  // Someone else writes if it was them, and what they saw goes to another one
  // (whoever writes only sees something when there is nobody else)
  leave(round, gone, left) {
    const typist = gone.includes(round.typist) ? left[0].id : round.typist;
    const others = left.map((p) => p.id).filter((id) => id !== typist);
    const share = (by: Record<number, number[]>) => {
      const out: Record<number, number[]> = {};
      const loose: number[] = [];
      for (const [id, list] of Object.entries(by)) {
        if (left.some((p) => p.id === Number(id)) && (Number(id) !== typist || !others.length)) out[Number(id)] = [...list];
        else loose.push(...list);
      }
      const to = others.length ? others : [typist];
      loose.forEach((item, i) => (out[to[i % to.length]] ??= []).push(item));
      return out;
    };
    return { ...round, typist, boardBy: share(round.boardBy), lettersBy: share(round.lettersBy) };
  },
  playMs: () => 90000,
  initState: (): PlayState => ({ answers: {}, x: { ...emptyWords(), words: [] } satisfies CompartirX }),
  act(round, state, from, value, ms) {
    const w = typed(value);
    if (!w) return null;
    const x = state.x as CompartirX;
    if (from !== round.typist) return null;
    if (x.words.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: "repeat" });
    if (!round.board.includes(w)) return withLast(state, x, from, { word: w, ok: false, reason: boardMiss(round, w) });
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: x.words.length + 1, ms } },
      x: { ...x, words: [...x.words, w], last: { ...x.last, [from]: { word: w, ok: true } } },
    };
  },
  done: (round, state) => (state.x as CompartirX).words.length >= round.board.length,
  resolve(round, state, players, team): GameResult {
    const x = state.x as CompartirX;
    const n = x.words.length;
    const out: Record<number, PlayerOutcome> = {};
    // Everyone plays it (the typist types, the rest talk): the same for all
    for (const p of players) out[p.id] = { ok: n > 0 ? true : null, points: n * POINTS_PER_LETTER * 3, hits: n };
    return {
      team,
      teamOk: n >= Math.ceil(round.board.length / 2),
      progress: progressOf(n, Math.ceil(round.board.length / 2)),
      players: out,
      revealKey: "fiesta.reveal.board",
      revealWord: `${n} / ${round.board.length}`,
    };
  },
};

// ── PESCA ─────────────────────────────────────────────────────────────────

/** A bad fish: you can't fish for this long (a good one: 10 per letter) */
export const PESCA_BLOCK_MS = 2000;
export const PESCA_MS = 60000;
const FISH_LIFE_MS = 6500;
/** A golden fish (one of the longest words, rare) is worth this many times */
export const GOLD_TIMES = 3;
/** Bad fish in a pond (at most: the letters may give fewer) */
export const PESCA_BAD_FISH = 50;
/** A fish nobody caught swims again this much later (from, plus up to) */
const AGAIN_MS = [1500, 3500] as const;
export const FISH_LANES = 7;
/** Two fish of the same lane leave at least this apart: the longest word (8
 *  letters, golden) never touches the one ahead, on the narrowest phone */
export const FISH_GAP_MS = 2300;
/** One in this many sinks from the top down, crossing the lanes: the only ones
 *  that swim over others, never over each other */
const SINK_EVERY = 6;
/** Places across the pond they sink from */
export const SINK_LANES = 4;
/** Golden fish in a pond */
const GOLD_FISH = 2;
/** Good fish in a row: each one ×0.25 more (from the second), up to ×2 */
export const pescaStreak = (n: number) => (n < 2 ? 1 : Math.min(2, 1 + 0.25 * (n - 1)));
/** A good fish's points: its letters' value, golden ×3, by the streak it makes */
export const fishPoints = (f: Fish, streak: number) =>
  Math.round(wordPoints(f.word) * (f.gold ? GOLD_TIMES : 1) * pescaStreak(streak));

export interface Fish {
  word: string;
  good: boolean;
  /** When it shows up (ms in the game) */
  at: number;
  /** Lane (0–6) and direction it swims */
  lane: number;
  ltr: boolean;
  /** It sinks from the top down (its lane, then: SINK_LANES) */
  down?: boolean;
  /** A golden one: worth GOLD_TIMES */
  gold?: boolean;
}

export interface PescaRound {
  letters: string[];
  fish: Fish[];
  lifeMs: number;
  /** The good fish, as a board on the TV */
  board: string[];
}

/** One swim across the pond */
export interface Swim {
  at: number;
  lane: number;
  ltr: boolean;
  down?: boolean;
}

export interface PescaX {
  /** Fish index → who caught it */
  caught: Record<number, number>;
  /** Good fish nobody caught swim again (index → its new swim) */
  again: Record<number, Swim>;
  /** Who caught a bad one: can't fish until then (ms in the game) */
  blocked: Record<number, number>;
  /** Good fish in a row of each one (a bad one: back to 0) */
  streak?: Record<number, number>;
  /** Best streak of each one */
  bestStreak?: Record<number, number>;
  /** Points each one has fished (streak and golden ones counted) */
  pts?: Record<number, number>;
}

/** The good fish caught, as found words: each one's */
export const pescaFound = (round: PescaRound, x: PescaX | undefined): Record<string, number> =>
  Object.fromEntries(
    Object.entries(x?.caught ?? {}).flatMap(([i, who]) => {
      const f = round.fish[Number(i)];
      return f?.good ? [[f.word, who]] : [];
    }),
  );

/** The swim a fish is on now (its first one, or again if it got away) */
export const swimOf = (round: PescaRound, x: PescaX | undefined, i: number): Swim =>
  x?.again?.[i] ?? round.fish[i];

/** Swimming right now (and not caught) */
export const isSwimming = (round: PescaRound, x: PescaX | undefined, i: number, ms: number) => {
  if (x?.caught[i] !== undefined) return false;
  const at = swimOf(round, x, i).at;
  return ms >= at && ms < at + round.lifeMs;
};

/** Each lane's way */
const laneWays = (rng: Rng) => {
  const first = rng() < 0.5;
  return Array.from({ length: FISH_LANES }, (_, l) => (l % 2 === 0) === first);
};

/** The first swim from `from` on that fits (now and then, one that sinks): a
 *  lane with nobody just before nor just after, the same way as the rest of it
 *  (they swim all alike, so they never catch up) */
export function freeSwim(others: Swim[], from: number, rng: Rng): Swim {
  if (rng() < 1 / SINK_EVERY && !others.some((o) => o.down && Math.abs(o.at - from) < FISH_GAP_MS))
    return { at: from, lane: Math.floor(rng() * SINK_LANES), ltr: true, down: true };
  const slots = Array.from({ length: FISH_LANES }, (_, lane) => {
    const mates = others.filter((o) => !o.down && o.lane === lane).sort((a, b) => a.at - b.at);
    let at = from;
    for (const m of mates) if (Math.abs(m.at - at) < FISH_GAP_MS) at = m.at + FISH_GAP_MS;
    return { at, lane, ltr: mates.length ? mates[mates.length - 1].ltr : rng() < 0.5 };
  });
  const soonest = Math.min(...slots.map((s) => s.at));
  const free = slots.filter((s) => s.at === soonest);
  return free[Math.floor(rng() * free.length)];
}

/** Look-alike bad fish: made-up words that copy a good one's shape, real
 *  words that need one letter more, and real words with those letters
 *  plus one that isn't there */
function badFish(base: string, good: string[], easy: string[], dict: Set<string>, rng: Rng): string[] {
  const pool = letterCounts(base);
  const near = byLength(easy, 4, 7).filter((w) => missingLetters(w, pool).length === 1);
  const fakes: string[] = [];
  for (const g of shuffle(good, rng)) {
    const f = fakeWord(g, dict, rng);
    if (f && !fakes.includes(f)) fakes.push(f);
    if (fakes.length >= 22) break;
  }
  // Scrambled: the right letters in an order that isn't a word
  const scrambled: string[] = [];
  for (const g of shuffle(good, rng)) {
    const s = shuffle(g.split(""), rng).join("");
    if (s !== g && !dict.has(s) && !scrambled.includes(s)) scrambled.push(s);
    if (scrambled.length >= 12) break;
  }
  return [...shuffle(near, rng).slice(0, 20), ...fakes, ...scrambled];
}

export const pesca: GameDef<PescaRound> = {
  id: "pesca",
  kind: "long",
  // Everyone for themselves: whoever fishes more points wins (no lives)
  teams: ["todos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: PESCA_MS,
  create({ easy, dict, rng, recent }) {
    const board = boardFrom(byLength(easy, 7, 8), easy, rng, 12, BOARD_MAX, recent);
    if (!board) return null;
    // Every word of the letters swims (the board has them all)
    const good = shuffle(board.valid, rng);
    const bad = shuffle(badFish(board.base, good, easy, dict, rng), rng).slice(0, PESCA_BAD_FISH);
    if (good.length < 8 || bad.length < 12) return null;
    const words = shuffle([...good.map((w) => ({ w, good: true })), ...bad.map((w) => ({ w, good: false }))], rng);
    const span = PESCA_MS - FISH_LIFE_MS;
    // The golden ones: among the longest good words
    const longest = [...good].sort((a, b) => b.length - a.length);
    const gold = new Set(shuffle(longest.slice(0, GOLD_FISH + 2), rng).slice(0, GOLD_FISH));
    // (a whole lane swims the same way: two fish face to face always crossed)
    const ltr = laneWays(rng);
    return {
      letters: shuffle(up(board.base).split(""), rng),
      fish: words.map(({ w, good: g }, i) => ({
        word: up(w),
        good: g,
        at: Math.min(span, Math.round((i / words.length) * span + rng() * 900)),
        ...(i % SINK_EVERY === SINK_EVERY - 1
          ? { lane: Math.floor(rng() * SINK_LANES), ltr: true, down: true }
          : { lane: i % FISH_LANES, ltr: ltr[i % FISH_LANES] }),
        ...(g && gold.has(w) ? { gold: true } : {}),
      })),
      lifeMs: FISH_LIFE_MS,
      board: fullBoard(good).map(up),
    };
  },
  playMs: () => PESCA_MS,
  initState: (): PlayState => ({
    answers: {},
    x: { caught: {}, again: {}, blocked: {}, streak: {}, bestStreak: {}, pts: {} } satisfies PescaX,
  }),
  act(round, state, from, value, ms) {
    const x = state.x as PescaX;
    const i = typeof value === "number" ? value : -1;
    const fish = round.fish[i];
    if (!fish || x.caught[i] !== undefined) return null;
    // A bad one caught a moment ago: the rod is out of the water
    if ((x.blocked?.[from] ?? 0) > ms) return null;
    // Only while it is swimming (a little slack for the network)
    const at = swimOf(round, x, i).at;
    if (ms < at - 300 || ms > at + round.lifeMs + 600) return null;
    // A good one adds to the streak (and is worth more for it); a bad one
    // breaks it
    const streak = fish.good ? (x.streak?.[from] ?? 0) + 1 : 0;
    const pts = (x.pts?.[from] ?? 0) + (fish.good ? fishPoints(fish, streak) : 0);
    return {
      ...state,
      answers: { ...state.answers, [from]: { value: i, ms } },
      x: {
        ...x,
        caught: { ...x.caught, [i]: from },
        blocked: fish.good ? x.blocked : { ...x.blocked, [from]: ms + PESCA_BLOCK_MS },
        streak: { ...x.streak, [from]: streak },
        bestStreak: { ...x.bestStreak, [from]: Math.max(x.bestStreak?.[from] ?? 0, streak) },
        pts: { ...x.pts, [from]: pts },
      },
    };
  },
  // A fish that got away swims again a bit later (while there is time for
  // it): the good ones can still be caught, and the pond never empties
  onTick(round, state, ms, _players, rng) {
    const x = state.x as PescaX;
    let again: Record<number, Swim> | null = null;
    // The good ones first: the pond fills up, and they must have their place
    const order = round.fish.map((_f, i) => i).sort((a, b) => Number(round.fish[b].good) - Number(round.fish[a].good));
    order.forEach((i) => {
      if (x.caught[i] !== undefined) return;
      const swim = swimOf(round, x, i);
      if (ms < swim.at + round.lifeMs) return;
      const now = again ?? x.again;
      const others = round.fish.flatMap((f, j) => (j === i || x.caught[j] !== undefined ? [] : [now[j] ?? f]));
      const from = ms + AGAIN_MS[0] + Math.round(rng() * AGAIN_MS[1]);
      const next = freeSwim(others, from, rng);
      // A bad one never queues for a place: it waits for one to be free
      if (!round.fish[i].good && next.at > from) return;
      if (next.at + round.lifeMs > PESCA_MS) return;
      again = { ...now, [i]: next };
    });
    return again ? { ...state, x: { ...x, again } } : null;
  },
  // Over when every good fish has been caught
  done: (round, state) =>
    round.fish.every((f, i) => !f.good || (state.x as PescaX).caught[i] !== undefined),
  resolve(round, state, players, team) {
    const x = state.x as PescaX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = Object.entries(x.caught).filter(([, who]) => who === p.id).map(([i]) => round.fish[Number(i)]);
      const good = mine.filter((f) => f.good);
      const bad = mine.length - good.length;
      out[p.id] = {
        ok: mine.length ? good.length > bad : null,
        points: x.pts?.[p.id] ?? lettersPoints(good.map((f) => f.word)),
        label: mine.length ? `${good.length}${bad ? ` (-${bad})` : ""}` : undefined,
        hits: good.length,
        misses: bad,
      };
    }
    const goodCaught = Object.keys(x.caught).filter((i) => round.fish[Number(i)].good).length;
    return {
      team,
      teamOk: goodCaught > 0,
      players: out,
      revealKey: "fiesta.reveal.fish",
      revealWord: String(goodCaught),
    };
  },
};
