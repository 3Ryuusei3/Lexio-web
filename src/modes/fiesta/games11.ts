/**
 * DIEZ LETRAS (FIESTA, long): as in the TV quiz. Everyone votes how many
 * vowels come out (3 to 6), ten letters drop at random, and each one makes
 * the longest word they can, in secret. Three times.
 *
 * What sets it apart from PALABRA MÁS LARGA (./games2), whose letters are a
 * common word of 8 or 9 scrambled: here nothing is hidden in them, nobody is
 * told how long the best one is, any word there is counts (also those of ten
 * letters, which no other list has) and what the others have is only seen at
 * the end of each turn.
 */
import { ROUND_INTRO_MS } from "../../constant";
import { up, type GameDef, type PlayState } from "./games";
import { POINTS_PER_LETTER, emptyWords, progressOf, typed, withLast, type WordsX } from "./games2";
import type { FiestaPlayer, PlayerOutcome } from "./types";
import { canForm, formable, isWord, letterCounts, partyAlphabet, pick, shuffle, type Refusal, type Rng } from "./words";

export const DIEZ_LETTERS = 10;
/** What can be voted */
export const DIEZ_VOWELS = [3, 4, 5, 6];
export const DIEZ_TURNS = 3;
export const DIEZ_VOTE_MS = 10_000;
export const DIEZ_WRITE_MS = 30_000;
export const DIEZ_SHOW_MS = 9_000;
/** Sent just before the time was up: it still counts */
export const DIEZ_GRACE_MS = 800;
/** For the longest word of the turn (everyone who has one that long) */
export const DIEZ_LONGEST = 50;
/** Together: letters that the group's longest words of the turns add up to */
export const DIEZ_GOAL = 20;
const MIN_LEN = 4;
/** Every hand has a common word (Estándar) at least this long */
export const DIEZ_COMMON = 7;
/** The same letter, at most */
const MAX_SAME = 2;
const TURN_MS = DIEZ_VOTE_MS + ROUND_INTRO_MS + DIEZ_WRITE_MS + DIEZ_SHOW_MS;

/** The bags the letters come out of: the more common, the more of them */
const BAGS = {
  es: {
    vowels: "aaaaaaaaaaaaeeeeeeeeeeeeooooooooiiiiiiuuuu",
    consonants: "sssssssnnnnnnrrrrrrlllllttttdddddccccmmmppbbggvvhfjyqñzx",
  },
  en: {
    vowels: "aaaaaaaaaeeeeeeeeeeeeiiiiiiiioooooooouuuu",
    consonants: "nnnnnnrrrrrrttttttllllssssddddgggbbccmmppffhhvvwwyykjxzq",
  },
};

export interface DiezHand {
  letters: string;
  /** The longest word there is in them (of those that long, a common one) */
  best: string;
}
export interface DiezRound {
  /** Turn → a hand for each number of vowels that can be voted */
  turns: DiezHand[][];
  goal: number;
}

export type DiezPhase = "vote" | "write" | "show" | "end";
export interface DiezX extends WordsX {
  t: number;
  phase: DiezPhase;
  /** When the phase started; writing, when its letters have dropped (ms) */
  at: number;
  /** How many vowels each one votes */
  votes: Record<number, number>;
  /** What came out in each turn already voted */
  vowels: number[];
  /** Turn → each one's longest word */
  best: Record<number, string>[];
}

/** Every word there is, the most common lists first (set by the controller,
 *  also after a reload, and by each round's create) */
let lists: readonly (readonly string[])[] = [];
export const setDiezDictionary = (all: readonly (readonly string[])[]) => {
  lists = all;
  made.clear();
};

/** The words some letters make (the last few hands are kept) */
const made = new Map<string, Set<string>>();
export function diezWords(letters: string): Set<string> {
  let words = made.get(letters);
  if (!words) {
    words = new Set(lists.flatMap((l) => formable(letters.toLowerCase(), l, MIN_LEN).map(up)));
    if (made.size > 20) made.clear();
    made.set(letters, words);
  }
  return words;
}

const longestOf = (letters: string, list: readonly string[], min: number) =>
  formable(letters, list, min).reduce((a, b) => (b.length > a.length ? b : a), "");

function draw(vowels: number, language: "es" | "en", rng: Rng): string {
  const out: string[] = [];
  const take = (bag: string, upTo: number) => {
    for (const c of shuffle([...bag], rng)) {
      if (out.length >= upTo) return;
      // (a Q without its U is a letter less)
      if (out.filter((o) => o === c).length >= MAX_SAME || (c === "q" && !out.includes("u"))) continue;
      out.push(c);
    }
  };
  take(BAGS[language].vowels, vowels);
  take(BAGS[language].consonants, DIEZ_LETTERS);
  return shuffle(out, rng).join("");
}

function makeHand(vowels: number, easy: readonly string[], language: "es" | "en", rng: Rng): DiezHand | null {
  for (let k = 0; k < 200; k++) {
    const letters = draw(vowels, language, rng);
    if (!longestOf(letters, easy, DIEZ_COMMON)) continue;
    const best = lists.reduce((top, l) => {
      const w = longestOf(letters, l, DIEZ_COMMON);
      return w.length > top.length ? w : top;
    }, "");
    return { letters: up(letters), best: up(best) };
  }
  return null;
}

/** The turn's hand: the one with the vowels voted (null: still voting) */
export const diezHand = (round: DiezRound, x: DiezX, t = x.t): DiezHand | null =>
  x.vowels[t] === undefined ? null : round.turns[t][DIEZ_VOWELS.indexOf(x.vowels[t])];

/** How long the turn's longest word is (somebody's) */
export const diezTop = (x: DiezX, t = x.t) => Math.max(0, ...Object.values(x.best[t] ?? {}).map((w) => w.length));

/** What a turn gives a player */
export function diezGain(x: DiezX, id: number, t = x.t): number {
  const n = x.best[t]?.[id]?.length ?? 0;
  return n ? n * POINTS_PER_LETTER + (n === diezTop(x, t) ? DIEZ_LONGEST : 0) : 0;
}

/** Together: the letters so far */
export const diezTotal = (x: DiezX) => x.best.reduce((n, _, t) => n + diezTop(x, t), 0);

export const diezPhaseMs = (phase: DiezPhase | undefined) =>
  phase === "write" ? DIEZ_WRITE_MS : phase === "show" || phase === "end" ? DIEZ_SHOW_MS : DIEZ_VOTE_MS;

/** The most voted; a tie (or no votes at all): drawn among them */
export function countVotes(votes: Record<number, number>, rng: Rng): number {
  const n = DIEZ_VOWELS.map((v) => Object.values(votes).filter((k) => k === v).length);
  const top = Math.max(...n);
  return pick(DIEZ_VOWELS.filter((_, i) => n[i] === top), rng);
}

export const diez: GameDef<DiezRound> = {
  id: "diez",
  kind: "long",
  teams: ["todos", "juntos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: DIEZ_TURNS * TURN_MS,
  // (each phase has its own)
  noClock: true,
  // (one turn, start to end)
  practiceMs: TURN_MS,
  create({ easy, rare, full, rng }) {
    setDiezDictionary([easy, rare, ...(full ? [full] : [])]);
    const language = partyAlphabet().includes("ñ") ? "es" : "en";
    const turns: DiezHand[][] = [];
    for (let t = 0; t < DIEZ_TURNS; t++) {
      const hands = DIEZ_VOWELS.map((v) => makeHand(v, easy, language, rng));
      if (hands.some((h) => !h)) return null;
      turns.push(hands as DiezHand[]);
    }
    return { turns, goal: DIEZ_GOAL };
  },
  playMs: () => DIEZ_TURNS * TURN_MS,
  initState: (): PlayState => ({
    answers: {},
    x: { ...emptyWords(), t: 0, phase: "vote", at: 0, votes: {}, vowels: [], best: [] } satisfies DiezX,
  }),
  act(round, state, from, value, ms) {
    const x = state.x as DiezX;
    // A vote { v, t } or a word { w, t }, for the turn it was sent in
    const { v, w: raw, t } = (value ?? {}) as { v?: unknown; w?: unknown; t?: unknown };
    if (t !== x.t) return null;
    if (v !== undefined) {
      if (x.phase !== "vote" || x.votes[from] !== undefined || !DIEZ_VOWELS.includes(v as number)) return null;
      return { ...state, x: { ...x, votes: { ...x.votes, [from]: v as number } } };
    }
    if (x.phase !== "write" && !(x.phase === "show" && ms < x.at + DIEZ_GRACE_MS)) return null;
    const w = typed(raw);
    const hand = diezHand(round, x);
    if (!w || !hand) return null;
    const refuse = (reason: Refusal) => withLast(state, x, from, { word: w, ok: false, reason });
    if (w.length < MIN_LEN) return refuse("short");
    if (!canForm(w, letterCounts(hand.letters))) return refuse("letters");
    if (w !== hand.best && !diezWords(hand.letters).has(w) && !isWord(w)) return refuse("notWord");
    if (w.length <= (x.best[x.t]?.[from]?.length ?? 0)) return refuse("done");
    const best = x.best.map((b, i) => (i === x.t ? { ...b, [from]: w } : b));
    const next = withLast(state, { ...x, best }, from, { word: w, ok: true });
    return { ...next, answers: { ...state.answers, [from]: { value: w, ms: state.answers[from]?.ms ?? ms } } };
  },
  // Voted → written → shown → the next turn
  onTick(round, state, ms, players, rng) {
    const x = state.x as DiezX;
    const over = ms >= x.at + diezPhaseMs(x.phase);
    const all = (ok: (id: number) => boolean) => players.length > 0 && players.every((p) => ok(p.id));
    const to = (next: Partial<DiezX>): PlayState => ({ ...state, x: { ...x, at: ms, ...next } });
    switch (x.phase) {
      case "vote":
        // (the letters drop first: that time isn't theirs)
        return over || all((id) => x.votes[id] !== undefined)
          ? to({ phase: "write", at: ms + ROUND_INTRO_MS, vowels: [...x.vowels, countVotes(x.votes, rng)], best: [...x.best, {}] })
          : null;
      case "write": {
        // (nobody can do any better)
        const most = diezHand(round, x)!.best.length;
        return over || all((id) => (x.best[x.t][id]?.length ?? 0) >= most) ? to({ phase: "show" }) : null;
      }
      case "show":
        if (!over) return null;
        return x.t + 1 >= round.turns.length ? to({ phase: "end" }) : to({ phase: "vote", t: x.t + 1, votes: {} });
      default:
        return null;
    }
  },
  done: (_r, state) => (state.x as DiezX).phase === "end",
  resolve(round, state, players, team) {
    const x = state.x as DiezX;
    const longer = (a: string, b: string) => (b.length > a.length ? b : a);
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const mine = x.best.map((b) => b[p.id]).filter(Boolean);
      out[p.id] = {
        ok: mine.length ? true : null,
        points: x.best.reduce((n, _, t) => n + diezGain(x, p.id, t), 0),
        label: mine.length ? mine.reduce(longer) : undefined,
        hits: mine.length,
        misses: x.wrong?.[p.id] ?? 0,
        ms: state.answers[p.id]?.ms,
      };
    }
    const total = diezTotal(x);
    const top = x.best.flatMap((b) => Object.values(b)).reduce(longer, "");
    return {
      team,
      teamOk: total >= round.goal,
      progress: progressOf(total, round.goal),
      players: out,
      revealKey: "fiesta.reveal.longest",
      revealWord: top || diezHand(round, x, x.best.length - 1)?.best,
    };
  },
};

/** The words of the whole game and whose they are, and the best one of each
 *  turn if nobody had it */
export function diezReview(round: DiezRound, x: DiezX, players: FiestaPlayer[]) {
  const nameOf = (id: string) => players.find((p) => p.id === Number(id))?.name;
  const seen = new Set<string>();
  const words = x.best.flatMap((b, t) => [
    ...Object.entries(b).map(([id, word]) => ({ word, guessed: true, guessedByName: nameOf(id) })),
    { word: diezHand(round, x, t)!.best, guessed: false, guessedByName: undefined },
  ]);
  return words.filter(({ word }) => !seen.has(word) && seen.add(word));
}
