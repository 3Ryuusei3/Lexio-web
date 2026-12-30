/**
 * The event's test (asked for by the user): before its rewards, five short
 * games of FIESTA's, all different, one question of each and its rules
 * before it. How many are right decides how good the three rewards come:
 * normal, bronze, silver or gold. Solo, or in a room everyone together, game
 * by game (the group's average): it starts on every screen at once, when all
 * have read its rules, and its time ends on all of them at once too (each one
 * started alone, and some answered while others read; asked for by the user).
 * The result of each one stays on view until someone goes on (also asked for:
 * it used to go on by itself).
 *
 * This file is only the rules and the questions (FIESTA's generators and its
 * lists come with `makeTrial`, the first time one is played).
 */
import { dropMs } from "../../utils/dropTiles";
import type { BabelTrial, BabelTrialGame, BabelTrialRound, EventTier } from "../../store/useBabelStore";

export const TRIAL_ROUNDS = 5;
/**
 * Time for each question, by game: about 40 % less than in a FIESTA (it was
 * too easy; the user asked for less time twice). FÁCIL gets `KIDS_TIME` more.
 */
const TRIAL_MS: Record<BabelTrialGame, number> = { existe: 6000, intrusa: 7000, correcta: 7000, desorden: 10000, parejas: 7000 };
export const KIDS_TIME = 1.4;
export const trialMs = (game: BabelTrialGame, kids = false) => TRIAL_MS[game] * (kids ? KIDS_TIME : 1);
/** Words to choose from: four, so that guessing them all is worth little
 *  (DESORDEN has none; with ¿EXISTE?'s yes or no, half were right by luck) */
export const TRIAL_OPTIONS = 4;
/** Right answers needed for each: normal, bronze, silver, gold */
export const TRIAL_TIERS = [0, 2, 4, 5] as const;

export const trialTier = (hits: number): EventTier =>
  hits >= TRIAL_TIERS[3] ? 3 : hits >= TRIAL_TIERS[2] ? 2 : hits >= TRIAL_TIERS[1] ? 1 : 0;

/** Has this player done that game? */
export const hasAnswered = ({ hits, answers }: Pick<BabelTrial, "hits" | "answers">, player: string, at: number) =>
  hits[player] !== undefined || typeof answers?.[player]?.[at] === "boolean";

/** How many right it comes to: alone, theirs; a room, the average of each
 *  game among who answered it (someone who left or came late counts for the
 *  ones they played; nobody: none right) */
export const trialTotal = ({ hits, answers = {} }: Pick<BabelTrial, "hits" | "answers">) => {
  let total = 0;
  for (let i = 0; i < TRIAL_ROUNDS; i++) {
    const got = [
      ...Object.entries(answers).flatMap(([id, a]) =>
        hits[id] === undefined && typeof a[i] === "boolean" ? [a[i] ? 1 : 0] : [],
      ),
      ...Object.values(hits).map((n) => n / TRIAL_ROUNDS),
    ];
    if (got.length) total += got.reduce((s, n) => s + n, 0) / got.length;
  }
  return Math.round(total + 1e-9);
};

/** A room: the rules of a game go on their own after this (alone they wait) */
export const TRIAL_HOWTO_MS = 20000;
/** A room: everyone ready, the game starts this long after, so that the news
 *  has reached every screen and it starts on all of them at once */
export const TRIAL_LEAD_MS = 700;
/** A room: the time is up, and the last answers are on their way */
const TRIAL_GRACE_MS = 1500;
/** What a game takes from its start: its tiles coming down and its time */
export const trialPlayMs = ({ game, letters }: Pick<BabelTrialRound, "game" | "letters">, kids = false) =>
  trialFallMs({ letters }) + trialMs(game, kids);
export const trialFallMs = ({ letters }: Pick<BabelTrialRound, "letters">) => (letters?.length ? dropMs(letters.length) : 0);
/** A room: when what it is on (the rules, the game) ends by itself, by the
 *  host's clock */
export const trialEndsAt = ({ rounds, at = 0, startsAt, goAt = 0 }: BabelTrial, kids = false) =>
  startsAt ? startsAt + trialPlayMs(rounds[at], kids) + TRIAL_GRACE_MS : goAt;

/** The example of each game's rules (`right`: the option marked; a test
 *  checks them) */
export const TRIAL_EXAMPLES: Record<"es" | "en", BabelTrialRound[]> = {
  es: [
    { game: "existe", options: ["VERANO", "MOLUGA", "CAMISA", "PUENTE"], right: 1 },
    { game: "intrusa", letters: ["S", "O", "L", "A", "P"], options: ["PALO", "SOPA", "LUPA", "SOLA"], right: 2 },
    { game: "correcta", letters: ["S", "O", "L", "A", "P"], options: ["PISO", "SOPA", "LUPA", "SOFA"], right: 1 },
    { game: "desorden", letters: ["S", "C", "A", "A"], options: ["CASA", "SACA"], right: 0 },
    { game: "parejas", letters: ["S", "O", "P", "A"], options: ["PISO", "PATO", "PASO", "SOLA"], right: 2 },
  ],
  en: [
    { game: "existe", options: ["WINTER", "PLONET", "GARDEN", "BRIDGE"], right: 1 },
    { game: "intrusa", letters: ["S", "T", "O", "N", "E"], options: ["NOTE", "NEST", "STAR", "TONE"], right: 2 },
    { game: "correcta", letters: ["S", "T", "O", "N", "E"], options: ["SAND", "NEST", "STAR", "LOST"], right: 1 },
    { game: "desorden", letters: ["M", "E", "H", "O"], options: ["HOME"], right: 0 },
    { game: "parejas", letters: ["S", "T", "O", "P"], options: ["STEP", "SHOT", "POST", "SPIN"], right: 2 },
  ],
};

type Games = typeof import("../fiesta/games");
type Words = typeof import("../fiesta/words");
interface Lists {
  /** The words the player knows (FÁCIL's own, or Estándar) */
  easy: string[];
  /** Every real word there is */
  dict: Set<string>;
}
/** The words of a question's answer: none twice in a game */
const answerOf = (r: Pick<BabelTrialRound, "options" | "right">) => r.options[r.right];

const GAMES: BabelTrialGame[] = ["existe", "intrusa", "correcta", "desorden", "parejas"];
/** Every real word, this long at most to come */
const DICT_MS = 5000;

/** One question of each game, in any order. Without the lists of every real
 *  word (no connection) there is no ¿EXISTE? and another one comes twice.
 *  Null: no words at all (then the event has only its rewards) */
export async function makeTrial(
  language: "es" | "en",
  { kids = false, rand = Math.random }: { kids?: boolean; rand?: () => number } = {},
): Promise<{ rounds: BabelTrialRound[] } | null> {
  const [games, words, { soundsReal }, { loadWordList }, { recentWords }] = await Promise.all([
    import("../fiesta/games"),
    import("../fiesta/words"),
    import("../fiesta/games6"),
    import("../../data/wordLists"),
    import("../../utils/recentWords"),
  ]);
  const list = (id: string) => loadWordList(`${language}-${id}` as Parameters<typeof loadWordList>[0]);
  const easy = await list(kids ? "kids" : "easy");
  const everyWord = async () => {
    const { loadFullWords } = await import("../../data/fullWords");
    return Promise.all([list("easy"), list("medium"), list("hard"), list("real"), loadFullWords(language)]);
  };
  const every = await Promise.race([
    everyWord().catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), DICT_MS)),
  ]);
  const lists: Lists = { easy, dict: new Set([...easy, ...(every ?? []).flat()]) };
  const recent = new Set(recentWords());
  const order = words.shuffle(
    GAMES.filter((g) => every || g !== "existe"),
    rand,
  );
  const rounds: BabelTrialRound[] = [];
  const add = (game: BabelTrialGame) => {
    for (let i = 0; i < 300; i++) {
      const next = question(game, lists, games, words, soundsReal, recent, rand);
      if (next && !rounds.some((r) => answerOf(r) === answerOf(next))) return void rounds.push({ game, ...next });
    }
  };
  for (const game of order) add(game);
  for (let i = 0; i < 10 && rounds.length < TRIAL_ROUNDS; i++) add(order[i % order.length]);
  return rounds.length === TRIAL_ROUNDS ? { rounds } : null;
}

function question(
  game: BabelTrialGame,
  { easy, dict }: Lists,
  games: Games,
  words: Words,
  soundsReal: (w: string, easy: readonly string[]) => boolean,
  recent: Set<string>,
  rng: () => number,
): Omit<BabelTrialRound, "game"> | null {
  const { byLength, letterCounts, missingLetters, pick, shuffle, subWords, unseen } = words;
  const { up, fakeWord } = games;
  if (game === "intrusa") {
    const r = games.intrusa.create({ easy, rare: [], dict, rng, players: [], recent });
    return r && { letters: r.letters, options: r.options, right: r.intruder };
  }
  if (game === "existe") {
    // Three words anyone knows and one made up that could be another
    const pool = unseen(byLength(easy, 6, 8), recent);
    if (pool.length < 40) return null;
    const fake = fakeWord(pick(pool, rng), dict, rng);
    if (!fake || !soundsReal(fake, easy)) return null;
    const real = new Set<string>();
    while (real.size < TRIAL_OPTIONS - 1) real.add(pick(pool, rng));
    const options = shuffle([fake, ...real], rng);
    return { options: options.map(up), right: options.indexOf(fake) };
  }
  if (game === "correcta") {
    // One can be made with the letters; the others, as long, each need one
    // that isn't there
    const base = pick(unseen(byLength(easy, 7, 7), recent), rng);
    if (!base) return null;
    const target = pick(subWords(base, easy, 5, 6), rng);
    if (!target) return null;
    const have = letterCounts(base);
    const near = byLength(easy, target.length, target.length).filter((w) => missingLetters(w, have).length === 1);
    if (near.length < TRIAL_OPTIONS - 1) return null;
    const options = shuffle([target, ...shuffle(near, rng).slice(0, TRIAL_OPTIONS - 1)], rng);
    return { letters: shuffle(up(base).split(""), rng), options: options.map(up), right: options.indexOf(target) };
  }
  const sorted = (w: string) => [...w].sort().join("");
  if (game === "parejas") {
    // One has exactly its letters (AMOR, ROMA); the others, all but one
    const base = pick(unseen(byLength(easy, 5, 7), recent), rng);
    if (!base) return null;
    const as = byLength(easy, base.length, base.length).filter((w) => w !== base);
    const pairs = as.filter((w) => sorted(w) === sorted(base));
    if (!pairs.length) return null;
    const have = letterCounts(base);
    const near = as.filter((w) => missingLetters(w, have).length === 1);
    if (near.length < TRIAL_OPTIONS - 1) return null;
    const pair = pick(pairs, rng);
    const options = shuffle([pair, ...shuffle(near, rng).slice(0, TRIAL_OPTIONS - 1)], rng);
    return { letters: up(base).split(""), options: options.map(up), right: options.indexOf(pair) };
  }
  // DESORDEN: any word with exactly its letters is right
  const word = pick(unseen(byLength(easy, 5, 6), recent), rng);
  if (!word) return null;
  const same = [...dict].filter((w) => w.length === word.length && w !== word && sorted(w) === sorted(word));
  const letters = shuffle(word.split(""), rng);
  if (letters.join("") === word || same.includes(letters.join(""))) return null;
  return { letters: letters.map(up), options: [word, ...same].map(up), right: 0 };
}
