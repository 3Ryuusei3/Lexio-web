/**
 * Three FIESTA games about the other players (at least MIN_CROWD of them:
 * with two there is nobody to fool, avoid or read):
 * - ÚNICA (short): the same letters for all; a word only counts if nobody
 *   else wrote it.
 * - TELEPATÍA (short, together): a word that starts like this one; it counts
 *   if somebody else wrote the same.
 * - FAROL (long): everyone makes a word up, the main screen mixes them with a
 *   real one hardly anyone knows, and all vote which one exists.
 */
import { RIGHT, SHORT_ROUNDS, everyoneAnswered, fakeWord, speedMs, up, type GameContext, type GameDef, type PlayState } from "./games";
import { emptyWords, typed, validFrom, withLast, wordPoints, xOf, type WordsX } from "./games2";
import type { FiestaPlayer, PlayerOutcome } from "./types";
import { byLength, isWord, makesWord, pick, shuffle, unseen, type Refusal, type Rng } from "./words";

/** Players these games need (see GAME_INFO.minPlayers) */
export const MIN_CROWD = 3;
/** Longest word of the dictionaries */
const MAX_LEN = 9;

/** Most likely a noun or an adjective, not a verb's form: it has a plural
 *  and none of a verb's other endings. The lists only say which words exist */
export function nounLike(w: string, dict: Set<string>, language: "es" | "en"): boolean {
  if (language === "en") return !w.endsWith("s") && dict.has(`${w}s`) && !dict.has(`${w}d`) && !dict.has(`${w}ed`);
  const plural = /[aeo]$/.test(w) ? `${w}s` : `${w}es`;
  return dict.has(plural) && !dict.has(`${w}n`) && !dict.has(`${w}r`);
}
/** Which language a dictionary is in (words each one has and the other
 *  hasn't) */
export const languageOf = (dict: Set<string>): "es" | "en" => (dict.has("with") ? "en" : "es");

/** One word each: refused until it's a good one (a try costs nothing) */
function oneWord(
  good: (w: string) => boolean,
  state: PlayState,
  from: number,
  value: unknown,
  ms: number,
  why: (w: string) => Refusal | null = () => null,
): PlayState | null {
  if (state.answers[from]) return null;
  const w = typed(value);
  if (!w) return null;
  const x = xOf(state, emptyWords);
  if (!good(w)) return withLast(state, x, from, { word: w, ok: false, reason: why(w) ?? "notWord" });
  const next = withLast(state, x, from, { word: w, ok: true });
  return { ...next, answers: { ...state.answers, [from]: { value: w, ms } } };
}

/** How many wrote each word */
export function countWords(state: PlayState, players: FiestaPlayer[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const p of players) {
    const w = state.answers[p.id]?.value;
    if (typeof w === "string") n.set(w, (n.get(w) ?? 0) + 1);
  }
  return n;
}

// ── ÚNICA ─────────────────────────────────────────────────────────────────

export interface UnicaRound {
  letters: string[];
  valid: string[];
}

export const unica: GameDef<UnicaRound> = {
  id: "unica",
  kind: "short",
  teams: ["todos"],
  defaultTeam: "todos",
  rounds: SHORT_ROUNDS,
  create({ easy, rng, recent }) {
    for (const base of shuffle(unseen(byLength(easy, 7, 8), recent), rng).slice(0, 120)) {
      // Enough to hide among, not so many that nobody ever meets
      const valid = validFrom(base, easy).filter((w) => w.length >= 4);
      if (valid.length < 10 || valid.length > 40) continue;
      return { letters: shuffle(up(base).split(""), rng), valid: valid.map(up) };
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(16000, speed),
  initState: () => ({ answers: {}, x: emptyWords() }),
  act: (round, state, from, value, ms) => oneWord((w) => makesWord(round, w), state, from, value, ms),
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(_round, state, players, team) {
    const n = countWords(state, players);
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const w = state.answers[p.id]?.value as string | undefined;
      const only = !!w && n.get(w) === 1;
      // As in SIN LA E: a long word (or one with rare letters) is worth more
      out[p.id] = { ok: w ? only : null, points: only ? Math.max(RIGHT, wordPoints(w) * 2) : 0, label: w };
    }
    const repeated = [...n].filter(([, k]) => k > 1).map(([w]) => w);
    return {
      team,
      teamOk: Object.values(out).some((o) => o.ok),
      players: out,
      ...(repeated.length
        ? { revealKey: "fiesta.reveal.repeated", revealWord: repeated.join(" · "), revealTone: "bad" as const }
        : { revealKey: "fiesta.reveal.noneRepeated", revealWord: String(n.size), revealTone: "good" as const }),
    };
  },
};

// ── TELEPATÍA ─────────────────────────────────────────────────────────────

export interface TelepatiaRound {
  /** How the word starts */
  start: string;
  /** The word the start was taken from (it joins the ones seen lately) */
  word: string;
  valid: string[];
}

export const TELEPATIA_START = 3;
/** For each one who wrote the same, from the second on */
export const TELEPATIA_MORE = 50;

export const telepatia: GameDef<TelepatiaRound> = {
  id: "telepatia",
  kind: "short",
  teams: ["juntos"],
  defaultTeam: "juntos",
  rounds: SHORT_ROUNDS,
  create({ easy, rng, recent }) {
    const set = new Set(easy);
    const language = languageOf(set);
    // (never a start that came up a moment ago)
    const used = new Set([...(recent ?? [])].map((w) => w.slice(0, TELEPATIA_START)));
    const bases = shuffle(byLength(easy, 5, 7), rng);
    for (const pool of [bases.filter((w) => !used.has(w.slice(0, TELEPATIA_START))), bases]) {
      for (const base of pool.slice(0, 400)) {
        if (!nounLike(base, set, language)) continue;
        const start = base.slice(0, TELEPATIA_START);
        const valid = easy.filter((w) => w.length > TELEPATIA_START && w.startsWith(start));
        if (valid.length < 8 || valid.length > 80) continue;
        return { start: up(start), word: up(base), valid: valid.map(up) };
      }
    }
    return null;
  },
  playMs: (_r, speed) => speedMs(15000, speed),
  initState: () => ({ answers: {}, x: emptyWords() }),
  act: (round, state, from, value, ms) =>
    oneWord(
      // (the first word everyone thinks of may well not be on a board's list)
      (w) => round.valid.includes(w) || (w.startsWith(round.start) && w.length > round.start.length && isWord(w)),
      state,
      from,
      value,
      ms,
      (w) => (!w.startsWith(round.start) ? "start" : w.length > MAX_LEN ? "size" : null),
    ),
  done: (_r, state, players) => everyoneAnswered(state, players),
  resolve(_round, state, players, team) {
    const n = countWords(state, players);
    const out: Record<number, PlayerOutcome> = {};
    let met = 0;
    for (const p of players) {
      const w = state.answers[p.id]?.value as string | undefined;
      const same = w ? n.get(w)! : 0;
      if (same > 1) met++;
      out[p.id] = { ok: w ? same > 1 : null, points: same > 1 ? RIGHT + TELEPATIA_MORE * (same - 2) : 0, label: w };
    }
    const [top, times] = [...n].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const all = players.length > 1 && times === players.length;
    return {
      team,
      // At least half of them wrote somebody else's word
      teamOk: players.length > 0 && met * 2 >= players.length,
      players: out,
      ...(times > 1
        ? { revealKey: "fiesta.reveal.together", revealWord: `${top} ×${times}`, revealTone: "good" as const }
        : { revealKey: "fiesta.reveal.nobodyTogether", revealWord: "0", revealTone: "bad" as const }),
      ...(all ? { endKey: "fiesta.label.telepathy" } : {}),
    };
  },
};

// ── FAROL ─────────────────────────────────────────────────────────────────

/** Words per game: each one is written, voted and shown (asked for by the
 *  user: they were 3) */
export const FAROL_TURNS = 5;
export const FAROL_WRITE_MS = 30_000;
export const FAROL_VOTE_MS = 20_000;
export const FAROL_SHOW_MS = 8_000;
const FAROL_TURN_MS = FAROL_WRITE_MS + FAROL_VOTE_MS + FAROL_SHOW_MS;
/** For finding the real one, and for each one who falls for yours */
export const FAROL_RIGHT = RIGHT;
export const FAROL_BITE = 50;
const FAROL_START = 2;
const FAROL_MIN_LEN = 4;
/** At least these words to choose from: the main screen makes up the ones
 *  missing */
export const FAROL_OPTIONS = 4;

export interface FarolTurn {
  /** The real one */
  word: string;
  /** How they all start */
  start: string;
  /** Made up by the main screen, in case not enough people write */
  fillers: string[];
}
export interface FarolRound {
  turns: FarolTurn[];
}

export type FarolPhase = "write" | "vote" | "show" | "end";
export interface FarolOption {
  word: string;
  /** Who made it up; null: nobody (the real one, or the main screen's) */
  by: number | null;
  real?: boolean;
}
export interface FarolX extends WordsX {
  /** Word being played (0…) */
  t: number;
  phase: FarolPhase;
  /** When the phase started (ms) */
  at: number;
  /** This word's made-up ones, by player */
  fakes: Record<number, string>;
  options: FarolOption[];
  /** Index of the option each one voted */
  votes: Record<number, number>;
  pts: Record<number, number>;
  /** Real ones found, votes that missed and people fooled, by player */
  right: Record<number, number>;
  missed: Record<number, number>;
  fooled: Record<number, number>;
}

/** Every real word: a made-up one can't be in it (set by the controller and
 *  by each round's create) */
let realOnes: Set<string> | null = null;
export const setFarolDictionary = (dict: Set<string>) => {
  realOnes = dict;
};

export const farolPhaseMs = (phase: FarolPhase | undefined) =>
  phase === "vote" ? FAROL_VOTE_MS : phase === "show" || phase === "end" ? FAROL_SHOW_MS : FAROL_WRITE_MS;

/** The groups of three letters of the common words, their ends included: a
 *  made-up word without a strange one can be read, and looks real */
let soundsOf: readonly string[] | null = null;
let sounds = new Set<string>();
const triples = (w: string) => {
  const k = `^${w}$`;
  return Array.from({ length: k.length - 2 }, (_, i) => k.slice(i, i + 3));
};
export function soundsReal(w: string, easy: readonly string[]): boolean {
  if (soundsOf !== easy) {
    soundsOf = easy;
    sounds = new Set(easy.flatMap(triples));
  }
  return triples(w).every((k) => sounds.has(k));
}

/** A word made up by the main screen that starts the same way */
function filler(
  start: string,
  sources: readonly string[],
  { dict, easy, rng }: Pick<GameContext, "dict" | "easy" | "rng">,
): string | null {
  for (let i = 0; i < 40 && sources.length; i++) {
    const w = fakeWord(pick(sources, rng), dict, rng);
    if (w?.startsWith(start) && soundsReal(w, easy)) return w;
  }
  return null;
}

/** Nothing common inside, at its start nor at its end (SUB·TYPE, SPACE·R):
 *  nobody can work out that it exists */
const rootless = (w: string, common: Set<string>) => {
  for (let k = 4; k < w.length; k++) if (common.has(w.slice(0, k)) || common.has(w.slice(-k))) return false;
  return !common.has(`${w}s`) && !common.has(`${w}es`);
};

/** English: its rarest list has too many words everyone knows (PAJAMA) and
 *  names (NAPOLEON), so the real ones are picked by hand (only the ones the
 *  dictionary has are used) */
const FAROL_EN = (
  "acolyte actin alkyl allele amide amine anther apostate bezel bogie bollard cirque cistern cleat cockle copse " +
  "cornice coulter croft crofter crore culvert dinar dobbin dragoon easement egret florin frond galleon gendarme " +
  "halide heifer hominid incisor ingot joist joule ketone laird latrine libation ligand lozenge lumen macaque " +
  "marque marten minaret minnow monger morpheme nematode nodule oocyte ordinate paladin palisade peptide petiole " +
  "phenol pincer plantain plasmid polyp prelate prion purveyor pylon quasar rhizome rowan scrum shallot shekel " +
  "sortie spline splint sprocket stile stirrup tannin tassel terrapin thane tincture triton trove tuple vesicle " +
  "vesper vestige vignette whorl yearling zealot"
).split(" ");

/** The words of the vote: the real one, everyone's and, if they are few, the
 *  main screen's */
function ballot(turn: FarolTurn, fakes: Record<number, string>, rng: Rng): FarolOption[] {
  const out: FarolOption[] = [
    { word: turn.word, by: null, real: true },
    ...Object.entries(fakes).map(([id, word]) => ({ word, by: Number(id) })),
  ];
  for (const word of turn.fillers) {
    if (out.length >= FAROL_OPTIONS) break;
    if (!out.some((o) => o.word === word)) out.push({ word, by: null });
  }
  return shuffle(out, rng);
}

/** The vote is over: who found the real one and who fell for whose */
function count(x: FarolX): FarolX {
  const pts = { ...x.pts };
  const right = { ...x.right };
  const missed = { ...x.missed };
  const fooled = { ...x.fooled };
  const add = (m: Record<number, number>, id: number, n: number) => (m[id] = (m[id] ?? 0) + n);
  for (const [who, i] of Object.entries(x.votes)) {
    const o = x.options[i];
    if (!o) continue;
    if (o.real) {
      add(right, Number(who), 1);
      add(pts, Number(who), FAROL_RIGHT);
      continue;
    }
    add(missed, Number(who), 1);
    if (o.by !== null) {
      add(fooled, o.by, 1);
      add(pts, o.by, FAROL_BITE);
    }
  }
  return { ...x, pts, right, missed, fooled };
}

export const farol: GameDef<FarolRound> = {
  id: "farol",
  kind: "long",
  teams: ["todos"],
  defaultTeam: "todos",
  rounds: 1,
  nominalMs: 200_000,
  // Each phase has its own clock
  noClock: true,
  // (one word, start to end)
  practiceMs: FAROL_TURN_MS,
  create({ easy, rare, rarest, dict, rng, recent }) {
    setFarolDictionary(dict);
    const language = languageOf(dict);
    const common = new Set(easy);
    // As unknown as they come, and never a verb's form (it would give itself
    // away among the made-up ones)
    const hard = byLength(rarest?.length ? rarest : rare, 5, 8).filter((w) => !common.has(w));
    const nouns =
      language === "en"
        ? FAROL_EN.filter((w) => dict.has(w) && !common.has(w))
        : hard.filter((w) => nounLike(w, dict, language) && rootless(w, common));
    const turns: FarolTurn[] = [];
    for (const w of shuffle(unseen(nouns.length >= 20 ? nouns : hard, recent), rng)) {
      const start = w.slice(0, FAROL_START);
      if (turns.some((t) => t.start === up(start))) continue;
      const sources = byLength(easy, 5, 8).filter((s) => s.startsWith(start));
      const fillers: string[] = [];
      for (let i = 0; i < 12 && fillers.length < FAROL_OPTIONS - 1; i++) {
        const f = filler(start, sources, { dict, easy, rng });
        if (f && !fillers.includes(up(f))) fillers.push(up(f));
      }
      // (a start hardly any word has is no fun to write either)
      if (fillers.length < FAROL_OPTIONS - 1) continue;
      turns.push({ word: up(w), start: up(start), fillers });
      if (turns.length === FAROL_TURNS) return { turns };
    }
    return null;
  },
  playMs: () => FAROL_TURN_MS * FAROL_TURNS,
  initState: () => ({
    answers: {},
    x: {
      ...emptyWords(),
      t: 0,
      phase: "write",
      at: 0,
      fakes: {},
      options: [],
      votes: {},
      pts: {},
      right: {},
      missed: {},
      fooled: {},
    } satisfies FarolX,
  }),
  act(round, state, from, value, ms) {
    const x = state.x as FarolX;
    const answers = { ...state.answers, [from]: state.answers[from] ?? { value: 1, ms } };
    // Voting: { v: the option, t: the word it's for }
    if (typeof value === "object" && value !== null) {
      const { v, t } = value as { v?: unknown; t?: unknown };
      if (x.phase !== "vote" || t !== x.t || x.votes[from] !== undefined || typeof v !== "number") return null;
      const o = x.options[v];
      // (never your own)
      if (!o || o.by === from) return null;
      return { ...state, answers, x: { ...x, votes: { ...x.votes, [from]: v } } };
    }
    if (x.phase !== "write" || x.fakes[from]) return null;
    const w = typed(value);
    if (!w) return null;
    const refuse = (reason: Refusal) => withLast(state, x, from, { word: w, ok: false, reason });
    if (!w.startsWith(round.turns[x.t].start)) return refuse("start");
    if (w.length < FAROL_MIN_LEN || w.length > MAX_LEN) return refuse("size");
    if (realOnes?.has(w.toLowerCase())) return refuse("real");
    if (Object.values(x.fakes).includes(w)) return refuse("repeat");
    return withLast({ ...state, answers }, { ...x, fakes: { ...x.fakes, [from]: w } }, from, { word: w, ok: true });
  },
  // Written → voted → shown → the next word
  onTick(round, state, ms, players, rng) {
    const x = state.x as FarolX;
    const over = ms >= x.at + farolPhaseMs(x.phase);
    const all = (m: Record<number, unknown>) => players.length > 0 && players.every((p) => m[p.id] !== undefined);
    const to = (next: Partial<FarolX>): PlayState => ({ ...state, x: { ...x, at: ms, ...next } });
    switch (x.phase) {
      case "write":
        return over || all(x.fakes) ? to({ phase: "vote", options: ballot(round.turns[x.t], x.fakes, rng), votes: {} }) : null;
      case "vote":
        return over || all(x.votes) ? to({ ...count(x), at: ms, phase: "show" }) : null;
      case "show":
        if (!over) return null;
        return x.t + 1 >= round.turns.length
          ? to({ phase: "end" })
          : to({ phase: "write", t: x.t + 1, fakes: {}, options: [], votes: {} });
      default:
        return null;
    }
  },
  done: (_r, state) => (state.x as FarolX).phase === "end",
  resolve(round, state, players, team) {
    const x = state.x as FarolX;
    const out: Record<number, PlayerOutcome> = {};
    for (const p of players) {
      const right = x.right[p.id] ?? 0;
      const fooled = x.fooled[p.id] ?? 0;
      const points = x.pts[p.id] ?? 0;
      out[p.id] = {
        ok: points > 0 ? true : state.answers[p.id] ? false : null,
        points,
        label: state.answers[p.id] ? "fiesta.games.farol.tally" : undefined,
        labelVars: { right, fooled },
        hits: right + fooled,
        misses: x.missed[p.id] ?? 0,
      };
    }
    // (cut short, as in a practice round: only the ones already shown)
    const shown = round.turns.slice(0, x.t + (x.phase === "show" || x.phase === "end" ? 1 : 0));
    return {
      team,
      teamOk: Object.values(out).some((o) => o.ok),
      players: out,
      revealKey: "fiesta.reveal.trueOnes",
      revealWord: shown.map((k) => k.word).join(" · ") || undefined,
    };
  },
};
