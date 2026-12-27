/**
 * Three quick FIESTA games to play together (always as a team, at least
 * MIN_PAIR: alone there is nobody to agree with):
 * - CUENTA EXACTA (short): everyone writes a word with the same letters, and
 *   all of them have to add up to exactly so many letters.
 * - ABECEDARIO (short): each one has words nobody else sees; they are laid
 *   down in alphabetical order, without a word. One too early ends it.
 * - A GRITOS (long): your order is a scrambled word that is on somebody
 *   else's button. You shout it, they press it.
 */
import { RIGHT, SHORT_ROUNDS, speedMs, up, type GameDef, type PlayState } from "./games";
import { emptyWords, progressOf, typed, validFrom, withLast, type WordsX } from "./games2";
import { languageOf, nounLike } from "./games6";
import type { FiestaPlayer, PlayerOutcome } from "./types";
import { ALPHABET, byLength, makesWord, pick, seededRng, shuffle, unseen, type Attempt, type Rng } from "./words";

/** Players these games need (see GAME_INFO.minPlayers) */
export const MIN_PAIR = 2;

const idsOf = (players: FiestaPlayer[]) => players.map((p) => p.id);
const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id, i) => id === b[i]);

// ── CUENTA EXACTA ─────────────────────────────────────────────────────────

const CUENTA_MIN_LEN = 4;

export interface CuentaRound {
  letters: string[];
  valid: string[];
  /** Letters all the words have to add up to */
  target: number;
}
export interface CuentaX extends WordsX {
  /** Who plays (an answer is judged without the players at hand) */
  ids: number[];
  /** When it was exact with everyone in (ms): the round is over */
  hit?: number;
}

const wordOf = (state: Pick<PlayState, "answers">, id: number) => state.answers[id]?.value as string | undefined;
/** Letters the words of these players add up to */
export const cuentaTotal = (state: Pick<PlayState, "answers">, ids: readonly number[]) =>
  ids.reduce((n, id) => n + (wordOf(state, id)?.length ?? 0), 0);

/** Everyone in and exactly those letters: it's over (and it counts as done
 *  then for all of them, whoever wrote last) */
function closeCuenta(round: CuentaRound, state: PlayState, ms: number): PlayState {
  const x = state.x as CuentaX;
  if (x.hit !== undefined || !x.ids.length || !x.ids.every((id) => state.answers[id])) return state;
  if (cuentaTotal(state, x.ids) !== round.target) return state;
  const answers = Object.fromEntries(Object.entries(state.answers).map(([id, a]) => [id, { ...a, ms }]));
  return { ...state, answers, x: { ...x, hit: ms } };
}

export const cuenta: GameDef<CuentaRound> = {
  id: "cuenta",
  kind: "short",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: SHORT_ROUNDS,
  speedBonus: true,
  create({ easy, rng, recent, players }) {
    const n = Math.max(MIN_PAIR, players.length);
    let best: { base: string; valid: string[] } | null = null;
    for (const base of shuffle(unseen(byLength(easy, 7, 9), recent), rng).slice(0, 200)) {
      const valid = validFrom(base, easy).filter((w) => w.length >= CUENTA_MIN_LEN);
      // (several sizes, or there is nothing to change)
      if (new Set(valid.map((w) => w.length)).size < 3) continue;
      if (!best || valid.length > best.valid.length) best = { base, valid };
      // No two may write the same: words to spare for everyone
      if (valid.length >= Math.max(18, n * 3) && valid.length <= 120) {
        best = { base, valid };
        break;
      }
    }
    if (!best || best.valid.length < n) return null;
    // A sum that some words do give. Not the one of all the shortest ones,
    // which is what everybody writes first: at least one is longer
    let target = 0;
    for (let k = 0; k < 30; k++) {
      const long = pick(best.valid.filter((w) => w.length > CUENTA_MIN_LEN), rng);
      const rest = shuffle(best.valid.filter((w) => w !== long), rng).slice(0, n - 1);
      target = [long, ...rest].reduce((sum, w) => sum + w.length, 0);
      if (target > n * CUENTA_MIN_LEN + 1) break;
    }
    return { letters: shuffle(up(best.base).split(""), rng), valid: best.valid.map(up), target };
  },
  playMs: (_r, speed) => speedMs(21000, speed),
  initState: (_r, players): PlayState => ({ answers: {}, x: { ...emptyWords(), ids: idsOf(players) } satisfies CuentaX }),
  act(round, state, from, value, ms) {
    const x = state.x as CuentaX;
    const w = typed(value);
    if (!w || x.hit !== undefined || wordOf(state, from) === w) return null;
    const no = (reason: "short" | "notWord" | "repeat") => withLast(state, x, from, { word: w, ok: false, reason });
    if (w.length < CUENTA_MIN_LEN) return no("short");
    if (!makesWord(round, w)) return no("notWord");
    if (x.ids.some((id) => id !== from && wordOf(state, id) === w)) return no("repeat");
    // It takes the place of the one they had
    const next = withLast(state, x, from, { word: w, ok: true });
    return closeCuenta(round, { ...next, answers: { ...state.answers, [from]: { value: w, ms } } }, ms);
  },
  onTick(round, state, ms, players) {
    const x = state.x as CuentaX;
    const ids = idsOf(players);
    if (sameIds(x.ids, ids)) return null;
    // (someone left or came in)
    return closeCuenta(round, { ...state, x: { ...x, ids } }, ms);
  },
  done: (_r, state) => (state.x as CuentaX).hit !== undefined,
  resolve(round, state, players, team) {
    const total = cuentaTotal(state, idsOf(players));
    // (time's up: exact is exact, even if somebody wrote nothing)
    const exact = total === round.target;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const w = wordOf(state, p.id);
      out[p.id] = { ok: w ? exact : null, points: w && exact ? RIGHT : 0, label: w };
    }
    return {
      team,
      teamOk: exact,
      players: out,
      ...(exact
        ? { revealKey: "fiesta.reveal.exact", revealWord: String(total), revealTone: "good" as const }
        : { revealKey: "fiesta.reveal.notExact", revealWord: `${total} / ${round.target}`, revealTone: "bad" as const }),
    };
  },
};

// ── ABECEDARIO ────────────────────────────────────────────────────────────

/** Two pressed almost at once: the later one in the alphabet waits this
 *  long for the other (the phones don't get here at the same speed) */
export const ABECEDARIO_GRACE_MS = 500;
/** One too soon goes back to the hand and burns the clock (the user: ending
 *  the round there was too harsh) */
export const ABECEDARIO_MISS_MS = 3000;

export interface AbecedarioRound {
  /** In alphabetical order */
  words: string[];
  /** Whose each one is */
  owners: number[];
}
export interface AbecedarioX {
  /** Words laid down (indexes), in order */
  laid: number[];
  /** Pressed with others before it still missing, and since when (ms) */
  pending: Record<number, number>;
  /** Words of someone who left: nobody waits for them */
  gone: number[];
  /** Laid too soon: how many times, and the last one */
  misses: number;
  miss: { i: number; by: number } | null;
}

/** Alphabetical, ñ after n (the letters' codes would send it to the end) */
export function compareWords(a: string, b: string): number {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return ALPHABET.indexOf(x[i]) - ALPHABET.indexOf(y[i]);
  }
  return x.length - y.length;
}

/** Words each one has: enough to have to think, few enough to be quick */
export const wordsEach = (players: number) => (players <= 1 ? 6 : players === 2 ? 3 : players <= 4 ? 2 : 1);

/** The one that goes now (-1: all of them are down) */
export const nextWord = (round: Pick<AbecedarioRound, "words">, x: Pick<AbecedarioX, "laid" | "gone">) =>
  round.words.findIndex((_, i) => !x.laid.includes(i) && !x.gone.includes(i));

/** The words this player still has, the first one first */
export const wordsLeft = (round: AbecedarioRound, x: Pick<AbecedarioX, "laid">, id: number): number[] =>
  round.words.map((_, i) => i).filter((i) => round.owners[i] === id && !x.laid.includes(i));

/** Lays down the ones waiting whose turn it is by now */
function layPending(round: AbecedarioRound, x: AbecedarioX): AbecedarioX {
  let now = x;
  for (let i = nextWord(round, now); i >= 0 && now.pending[i] !== undefined; i = nextWord(round, now)) {
    const { [i]: _down, ...pending } = now.pending;
    void _down;
    now = { ...now, laid: [...now.laid, i], pending };
  }
  return now;
}

/** …and who has none left has answered */
function withLaid(round: AbecedarioRound, state: PlayState, x: AbecedarioX, ms: number): PlayState {
  const answers = { ...state.answers };
  for (const id of new Set(round.owners)) {
    if (!answers[id] && !wordsLeft(round, x, id).length) answers[id] = { value: true, ms };
  }
  return { ...state, answers, x };
}

/** Words far apart in the alphabet, but for a pair or two that start the
 *  same (that is where it goes wrong) */
function spreadWords(pool: string[], total: number, rng: Rng): { words: string[]; pairs: [string, string][] } | null {
  const words: string[] = [];
  const pairs: [string, string][] = [];
  const free = (w: string) => !words.some((k) => k[0] === w[0]);
  for (let want = Math.max(1, Math.floor(total / 5)), tries = 0; want > 0 && tries < 200; tries++) {
    const a = pick(pool, rng);
    if (!free(a)) continue;
    const near = pool.filter((w) => w !== a && w.slice(0, 2) === a.slice(0, 2) && w[2] !== a[2]);
    if (!near.length) continue;
    const b = pick(near, rng);
    words.push(a, b);
    pairs.push([a, b]);
    want--;
  }
  for (let tries = 0; words.length < total && tries < 2000; tries++) {
    const w = pick(pool, rng);
    // (with many players there may be no letter left)
    if (free(w) || (tries > 1000 && !words.includes(w))) words.push(w);
  }
  return words.length === total && pairs.length ? { words, pairs } : null;
}

export const abecedario: GameDef<AbecedarioRound> = {
  id: "abecedario",
  kind: "short",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: SHORT_ROUNDS,
  create({ easy, rng, recent, players }) {
    if (!players.length) return null;
    const set = new Set(easy);
    const language = languageOf(set);
    const pool = [...unseen(byLength(easy, 4, 6).filter((w) => nounLike(w, set, language)), recent)];
    if (pool.length < 100) return null;
    const total = players.length * wordsEach(players.length);
    const made = spreadWords(pool, total, rng);
    if (!made) return null;
    const words = [...made.words].sort(compareWords);
    const order = shuffle(idsOf(players), rng);
    const owners = shuffle(words.map((_, i) => order[i % order.length]), rng);
    // The two of a pair, never with the same player: they'd know
    for (const [a, b] of made.pairs) {
      const [i, j] = [words.indexOf(a), words.indexOf(b)];
      if (owners[i] !== owners[j]) continue;
      const other = owners.findIndex((o, k) => o !== owners[j] && !made.pairs.some((p) => p.includes(words[k])));
      const swap = other >= 0 ? other : owners.findIndex((o) => o !== owners[j]);
      if (swap >= 0) [owners[j], owners[swap]] = [owners[swap], owners[j]];
    }
    return { words: words.map(up), owners };
  },
  playMs: (round, speed) => speedMs(7000 + 1100 * round.words.length, speed),
  initState: (): PlayState => ({ answers: {}, x: { laid: [], pending: {}, gone: [], misses: 0, miss: null } satisfies AbecedarioX }),
  act(round, state, from, value, ms) {
    const x = state.x as AbecedarioX;
    if (typeof value !== "string") return null;
    const i = round.words.indexOf(value);
    // Theirs, and the first one they have (not one on its way already)
    if (i < 0 || x.pending[i] !== undefined) return null;
    if (wordsLeft(round, x, from).find((k) => x.pending[k] === undefined) !== i) return null;
    return withLaid(round, state, layPending(round, { ...x, pending: { ...x.pending, [i]: ms } }), ms);
  },
  onTick(round, state, ms, players) {
    let x = state.x as AbecedarioX;
    const here = new Set(idsOf(players));
    const gone = round.words.map((_, i) => i).filter((i) => !here.has(round.owners[i]) && !x.laid.includes(i));
    const left = !sameIds(gone, x.gone);
    if (left) x = layPending(round, { ...x, gone });
    const first = nextWord(round, x);
    const early = Object.keys(x.pending)
      .map(Number)
      .find((i) => ms - x.pending[i] >= ABECEDARIO_GRACE_MS);
    if (early !== undefined && first >= 0) {
      // Back to their hands, all those waiting (the clock jumps: they'd be
      // late too), and it's paid once
      x = { ...x, pending: {}, misses: x.misses + 1, miss: { i: early, by: round.owners[early] } };
      return { ...withLaid(round, state, x, ms), cutMs: (state.cutMs ?? 0) + ABECEDARIO_MISS_MS };
    }
    return left ? withLaid(round, state, x, ms) : null;
  },
  done: (round, state) => nextWord(round, state.x as AbecedarioX) < 0,
  resolve(round, state, players, team) {
    const x = state.x as AbecedarioX;
    const next = nextWord(round, x);
    const teamOk = next < 0 && x.laid.length > 0;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = round.words.map((_, i) => i).filter((i) => round.owners[i] === p.id);
      const down = mine.length > 0 && mine.every((i) => x.laid.includes(i));
      // (time's up is nobody's fault; whoever had laid theirs did well)
      const ok = down ? true : null;
      out[p.id] = { ok, points: ok ? RIGHT : 0, label: mine.map((i) => round.words[i]).join(" · ") || undefined };
    }
    return {
      team,
      teamOk,
      players: out,
      ...(teamOk
        ? { revealKey: "fiesta.reveal.inOrder", revealWord: String(x.laid.length), revealTone: "good" as const }
        : { revealKey: "fiesta.reveal.before", revealWord: round.words[Math.max(0, next)], revealTone: "bad" as const }),
    };
  },
};

// ── A GRITOS ──────────────────────────────────────────────────────────────

export const GRITOS_MS = 60_000;
export const GRITOS_BUTTONS = 4;
/** For each word: to who shouted it and to who pressed it */
export const GRITOS_POINTS = 20;
/** Pressing one nobody asked for burns the clock */
export const GRITOS_MISS_MS = 2000;
/** How long an order lasts: a bit less with each word, down to a point */
export const gritosOrderMs = (done: number) => Math.max(10_000, 18_000 - 400 * done);
/** Words to make it, together */
export const gritosGoal = (players: number) => Math.round(4 + 2.5 * players);
/** The letters given of an order's word, as its time goes (0–1) */
export const gritosHint = (gone: number) => (gone < 0.45 ? 0 : gone < 0.7 ? 1 : 2);
const GRITOS_FEED = 5;

export interface GritosRound {
  /** The buttons' words, in the order they come out (longer and longer) */
  bank: string[];
  /** The orders' dice (an answer has none of its own) */
  seed: number;
  goal: number;
}
export interface GritosOrder {
  word: string;
  letters: string[];
  /** Since when, and for how long (ms) */
  at: number;
  ms: number;
}
export interface GritosX {
  buttons: Record<number, string[]>;
  orders: Record<number, GritosOrder>;
  /** Words of the bank used, and orders given */
  used: number;
  given: number;
  /** Words pressed right, together */
  n: number;
  hits: Record<number, number>;
  misses: Record<number, number>;
  firstMs: Record<number, number>;
  /** Each one's last press */
  last: Record<number, Attempt>;
  /** The last words, newest first: who shouted and who pressed */
  feed: { word: string; from: number; by: number }[];
}

/** An order's letters, with the first ones of the word already in place */
export function gritosLetters(order: Pick<GritosOrder, "word" | "letters">, given: number): string[] {
  const rest = [...order.letters];
  const start = order.word.slice(0, given).split("");
  for (const c of start) rest.splice(rest.indexOf(c), 1);
  return [...start, ...rest];
}

/** The next word for a button (the bank over: any that isn't on one) */
function nextButton(round: GritosRound, x: GritosX): [string, GritosX] {
  const on = new Set(Object.values(x.buttons).flat());
  for (let k = 0; k < round.bank.length; k++) {
    const word = round.bank[(x.used + k) % round.bank.length];
    if (!on.has(word)) return [word, { ...x, used: x.used + k + 1 }];
  }
  return [round.bank[0], x];
}

function withButtons(round: GritosRound, x: GritosX, id: number): GritosX {
  let now: GritosX = { ...x, buttons: { ...x.buttons, [id]: [] } };
  for (let i = 0; i < GRITOS_BUTTONS; i++) {
    const [word, next] = nextButton(round, now);
    now = { ...next, buttons: { ...next.buttons, [id]: [...next.buttons[id], word] } };
  }
  return now;
}

/** A new order for this player: a word on somebody else's button that no one
 *  is asked for, from whoever has fewest to press */
function withOrder(round: GritosRound, x: GritosX, id: number, ms: number): GritosX {
  const { [id]: old, ...orders } = x.orders;
  const asked = new Set(Object.values(orders).map((o) => o.word));
  const others = Object.keys(x.buttons)
    .map(Number)
    .filter((k) => k !== id)
    .map((k) => ({ words: x.buttons[k].filter((w) => !asked.has(w) && w !== old?.word), busy: x.buttons[k].filter((w) => asked.has(w)).length }))
    .filter((k) => k.words.length);
  if (!others.length) return { ...x, orders };
  const rng = seededRng(round.seed + x.given * 7919);
  const least = Math.min(...others.map((k) => k.busy));
  const word = pick(pick(others.filter((k) => k.busy === least), rng).words, rng);
  let letters = shuffle(word.split(""), rng);
  for (let k = 0; k < 10 && letters.slice(0, 2).join("") === word.slice(0, 2); k++) letters = shuffle(letters, rng);
  return { ...x, given: x.given + 1, orders: { ...orders, [id]: { word, letters, at: ms, ms: gritosOrderMs(x.n) } } };
}

const sorted = (w: string) => [...w].sort().join("");
/** The words that can be asked for: only one word has their letters, so
 *  there is no doubt which one to shout (worked out once a dictionary) */
const gritosWords = new WeakMap<readonly string[], string[]>();
function wordsToShout(easy: readonly string[]): string[] {
  let out = gritosWords.get(easy);
  if (!out) {
    const set = new Set(easy);
    const language = languageOf(set);
    const same = new Map<string, number>();
    for (const w of easy) same.set(sorted(w), (same.get(sorted(w)) ?? 0) + 1);
    out = byLength(easy, 4, 7).filter((w) => same.get(sorted(w)) === 1 && nounLike(w, set, language));
    gritosWords.set(easy, out);
  }
  return out;
}

export const gritos: GameDef<GritosRound> = {
  id: "gritos",
  kind: "long",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: 1,
  nominalMs: GRITOS_MS,
  create({ easy, rng, recent, players }) {
    const n = Math.max(MIN_PAIR, players.length);
    const pool = shuffle(unseen(wordsToShout(easy), recent), rng);
    const first = GRITOS_BUTTONS * n;
    const later = 4 + 3 * n;
    const bank: string[] = [];
    for (const [min, max, count] of [[4, 5, first], [5, 6, later], [6, 7, later]]) {
      bank.push(...pool.filter((w) => w.length >= min && w.length <= max && !bank.includes(w)).slice(0, count));
    }
    if (bank.length < first + n) return null;
    return { bank: bank.map(up), seed: Math.floor(rng() * 1e9), goal: gritosGoal(n) };
  },
  playMs: () => GRITOS_MS,
  initState(round, players): PlayState {
    let x: GritosX = { buttons: {}, orders: {}, used: 0, given: 0, n: 0, hits: {}, misses: {}, firstMs: {}, last: {}, feed: [] };
    for (const p of players) x = withButtons(round, x, p.id);
    for (const p of players) x = withOrder(round, x, p.id, 0);
    return { answers: {}, x };
  },
  act(round, state, from, value, ms) {
    const x = state.x as GritosX;
    const mine = x.buttons[from];
    // (one that isn't there any more: too late, not a mistake)
    if (typeof value !== "string" || !mine?.includes(value)) return null;
    const asker = Object.keys(x.orders)
      .map(Number)
      .find((id) => id !== from && x.orders[id].word === value);
    if (asker === undefined) {
      return {
        ...state,
        cutMs: (state.cutMs ?? 0) + GRITOS_MISS_MS,
        x: { ...x, misses: { ...x.misses, [from]: (x.misses[from] ?? 0) + 1 }, last: { ...x.last, [from]: { word: value, ok: false } } } satisfies GritosX,
      };
    }
    const one = <T,>(all: Record<number, T>, of: (id: number) => T) => ({ ...all, [from]: of(from), [asker]: of(asker) });
    let next: GritosX = {
      ...x,
      n: x.n + 1,
      hits: one(x.hits, (id) => (x.hits[id] ?? 0) + 1),
      firstMs: one(x.firstMs, (id) => x.firstMs[id] ?? ms),
      last: { ...x.last, [from]: { word: value, ok: true } },
      feed: [{ word: value, from: asker, by: from }, ...x.feed].slice(0, GRITOS_FEED),
    };
    // Another word on the button, another order for who shouted
    const [word, after] = nextButton(round, next);
    next = { ...after, buttons: { ...after.buttons, [from]: mine.map((w) => (w === value ? word : w)) } };
    return { ...state, x: withOrder(round, next, asker, ms) };
  },
  onTick(round, state, ms, players) {
    const before = state.x as GritosX;
    const ids = idsOf(players);
    let x = before;
    // Someone left, or came in
    const gone = Object.keys(x.buttons).map(Number).filter((id) => !ids.includes(id));
    if (gone.length) {
      const keep = <T,>(all: Record<number, T>) =>
        Object.fromEntries(Object.entries(all).filter(([id]) => !gone.includes(Number(id)))) as Record<number, T>;
      x = { ...x, buttons: keep(x.buttons), orders: keep(x.orders) };
    }
    for (const id of ids) if (!x.buttons[id]) x = withButtons(round, x, id);
    // Time's up for an order, or nobody has its word now
    const on = new Set(Object.values(x.buttons).flat());
    for (const id of ids) {
      const o = x.orders[id];
      if (o ? ms - o.at >= o.ms || !on.has(o.word) : ids.length > 1) x = withOrder(round, x, id, ms);
    }
    return x === before ? null : { ...state, x };
  },
  // (past the goal it goes on: more points)
  done: () => false,
  resolve(round, state, players, team) {
    const x = state.x as GritosX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const hits = x.hits[p.id] ?? 0;
      out[p.id] = {
        ok: hits ? true : null,
        points: hits * GRITOS_POINTS,
        label: "fiesta.games.gritos.did",
        labelVars: { n: hits },
        hits,
        misses: x.misses[p.id] ?? 0,
        ms: x.firstMs[p.id],
      };
    }
    return {
      team,
      teamOk: x.n >= round.goal,
      progress: progressOf(x.n, round.goal),
      players: out,
      revealKey: "fiesta.reveal.shouted",
      revealWord: `${x.n} / ${round.goal}`,
    };
  },
};
