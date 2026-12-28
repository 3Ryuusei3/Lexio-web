/**
 * Floor 10: the boss. Instead of a goal it has a life bar; every word found
 * takes away its points. At 66 % and 33 % of its life it gets harder (three
 * phases): its own rule grows, and in the last phase it adds another one.
 */
export type BossId =
  | "silencer"
  | "blackout"
  | "whirl"
  | "thief"
  | "fog"
  | "echo"
  | "chameleon"
  | "hydra"
  | "bat";

export interface BossRules {
  /** Only one word every N ms */
  cooldownMs?: number;
  /** El Apagón, an eclipse: every N ms one more letter goes dark, and stays
   *  so until a word that has it is found. `dimKeep`: always this many lit */
  dimEveryMs?: number;
  dimKeep?: number;
  /** Letters shuffle every N ms */
  shuffleEveryMs?: number;
  /** El Ladrón: every N ms it takes tiles off the board for a while (the
   *  words can still be written: you just don't see those letters) */
  stealEveryMs?: number;
  stealForMs?: number;
  /** How many tiles it takes each time */
  stealCount?: number;
  /** …and a word already found, that is given back by writing it again (as
   *  the pact of the same name does) */
  stealWordMs?: number;
  /** The list doesn't show how many letters each word has */
  hideWordLengths?: boolean;
  /** Wrong or repeated words heal it this % of its life */
  healOnWrongPct?: number;
  /** El Remolino: every `eyeEveryMs` its eye opens on a letter for
   *  `eyeForMs`; meanwhile a word with that letter doesn't hurt it */
  eyeEveryMs?: number;
  eyeForMs?: number;
  /** El Camaleón: after this many words in a row as long as each other, the
   *  next ones of that length hurt it less (guardShare) */
  guardAfter?: number;
  /** What a word it is guarded from loses (1: all its points; default) */
  guardShare?: number;
  /** La Hidra: this long without a good word and it grows this % of its
   *  life back (its elites: the goal grows), never past what it had */
  growEveryMs?: number;
  growPct?: number;
  /** El Murciélago: every `hangEveryMs` it hangs and turns the letters
   *  upside down for `hangForMs` */
  hangEveryMs?: number;
  hangForMs?: number;
  /** …the list's too */
  hangRows?: boolean;
  /** …and it doesn't leave until it is beaten */
  hangAlways?: boolean;
  // ── Only its elites use these (a taste of the boss on floors 4 and 8) ──
  /** The fog covers only the list's last N columns (the longest words) */
  fogColumns?: number;
  /** Each wrong or repeated word raises the floor's goal this % */
  goalUpOnWrongPct?: number;
}

export interface BossDefinition {
  id: BossId;
  /** Rules of each phase (100–66 %, 66–33 %, 33–0 %) */
  phases: [BossRules, BossRules, BossRules];
}

export const BOSSES: BossDefinition[] = [
  {
    id: "silencer",
    phases: [
      { cooldownMs: 3000 },
      { cooldownMs: 4000 },
      { cooldownMs: 4000, dimEveryMs: 4000, dimKeep: 4 },
    ],
  },
  {
    id: "blackout",
    phases: [
      // (December 2026, asked for by the user: all the letters off for a
      // moment was too much like RELÁMPAGO, and nothing to be done about it)
      { dimEveryMs: 3000, dimKeep: 4 },
      { dimEveryMs: 2500, dimKeep: 3 },
      { dimEveryMs: 2000, dimKeep: 2 },
    ],
  },
  {
    id: "whirl",
    phases: [
      // (December 2026: it only shuffled, and it was the easiest of all, 6
      // words to beat it; its eye makes you choose what to write)
      { shuffleEveryMs: 6000, eyeEveryMs: 10000, eyeForMs: 5000 },
      { shuffleEveryMs: 5000, eyeEveryMs: 9000, eyeForMs: 5000 },
      { shuffleEveryMs: 4000, eyeEveryMs: 8000, eyeForMs: 5000 },
    ],
  },
  {
    id: "thief",
    phases: [
      { stealEveryMs: 9000, stealForMs: 4000, stealCount: 1 },
      { stealEveryMs: 8000, stealForMs: 4000, stealCount: 2, stealWordMs: 14000 },
      { stealEveryMs: 7000, stealForMs: 5000, stealCount: 3, stealWordMs: 10000 },
    ],
  },
  {
    id: "fog",
    phases: [
      { hideWordLengths: true },
      // (nobody shuffles faster than El Remolino)
      { hideWordLengths: true, shuffleEveryMs: 6000 },
      { hideWordLengths: true, shuffleEveryMs: 5000, cooldownMs: 2000 },
    ],
  },
  {
    id: "echo",
    phases: [
      { healOnWrongPct: 5 },
      { healOnWrongPct: 8 },
      { healOnWrongPct: 10, dimEveryMs: 4000, dimKeep: 4 },
    ],
  },
  {
    id: "chameleon",
    phases: [
      // (half, never nothing, and not at once: often only words of one
      // length come to mind)
      { guardAfter: 2, guardShare: 0.5 },
      { guardAfter: 2, guardShare: 0.5, shuffleEveryMs: 6000 },
      { guardAfter: 1, guardShare: 0.5, shuffleEveryMs: 5000 },
    ],
  },
  {
    id: "hydra",
    phases: [
      { growEveryMs: 9000, growPct: 3 },
      { growEveryMs: 8000, growPct: 4 },
      { growEveryMs: 7000, growPct: 5 },
    ],
  },
  {
    id: "bat",
    phases: [
      { hangEveryMs: 9000, hangForMs: 3000 },
      { hangEveryMs: 9000, hangForMs: 4000, hangRows: true },
      { hangAlways: true, hangRows: true },
    ],
  },
];

/**
 * The elite floors (crossroads, floors 4 and 8) take the run's boss power,
 * a part of it: the first one less, the second one more (the boss is known
 * from the start). It replaces the elite's extra challenge.
 */
export const ELITE_RULES: Record<BossId, [BossRules, BossRules]> = {
  silencer: [{ cooldownMs: 1000 }, { cooldownMs: 2000 }],
  blackout: [
    { dimEveryMs: 4000, dimKeep: 4 },
    { dimEveryMs: 3000, dimKeep: 4 },
  ],
  whirl: [
    { shuffleEveryMs: 8000, eyeEveryMs: 12000, eyeForMs: 4000 },
    { shuffleEveryMs: 7000, eyeEveryMs: 10000, eyeForMs: 4000 },
  ],
  thief: [
    { stealEveryMs: 12000, stealForMs: 3000, stealCount: 1 },
    { stealEveryMs: 10000, stealForMs: 4000, stealCount: 1, stealWordMs: 15000 },
  ],
  fog: [
    { hideWordLengths: true, fogColumns: 1 },
    { hideWordLengths: true, fogColumns: 2 },
  ],
  echo: [{ goalUpOnWrongPct: 0.5 }, { goalUpOnWrongPct: 1 }],
  chameleon: [
    { guardAfter: 3, guardShare: 0.5 },
    { guardAfter: 2, guardShare: 0.5 },
  ],
  hydra: [
    { growEveryMs: 12000, growPct: 2 },
    { growEveryMs: 10000, growPct: 3 },
  ],
  bat: [
    // (its first two phases, whole: asked for by the user)
    { hangEveryMs: 9000, hangForMs: 3000 },
    { hangEveryMs: 9000, hangForMs: 4000, hangRows: true },
  ],
};

/** An elite floor's rules: its boss's, part of them (tier 0: the first) */
export const eliteRules = (bossId: BossId, tier: number): BossRules =>
  ELITE_RULES[bossId][Math.min(1, Math.max(0, tier))];

/** A run's two minions, floors 4 and 8: other bosses' (asked for by the
 *  user), so that a tower has three powers and not one three times */
export const drawMinions = (bossId: BossId, rand: () => number = Math.random): BossId[] => {
  const first = randomBossId([bossId], rand);
  return [first, randomBossId([bossId, first], rand)];
};

/** Whose minion an elite floor has. An older run (or host): its boss's */
export const minionOf = (
  bossId: BossId | null,
  minions: BossId[] | null | undefined,
  tier: number,
): BossId | null => {
  if (tier < 0) return null;
  const own = minions?.[tier];
  return own && ELITE_RULES[own] ? own : bossId;
};

/** The board's tiles by letter and occurrence ("e#1", "e#2"), as SelectedWord
 *  names them: a shuffle doesn't change them */
export const tileKeys = (letters: string) => {
  const seen: Record<string, number> = {};
  return [...letters].map((l) => `${l}#${(seen[l] = (seen[l] ?? 0) + 1)}`);
};

/** El Apagón: one more letter goes dark, unless only `keep` are lit */
export const dimOne = (letters: string, dark: string[], keep: number, rand: () => number = Math.random) => {
  const lit = tileKeys(letters).filter((k) => !dark.includes(k));
  return lit.length <= keep ? dark : [...dark, lit[Math.floor(rand() * lit.length)]];
};

/** …and a word found lights its own again */
export const relight = (dark: string[], word: string) => dark.filter((k) => !word.includes(k.split("#")[0]));

export const BOSS_BY_ID = Object.fromEntries(
  BOSSES.map((b) => [b.id, b]),
) as Record<BossId, BossDefinition>;

export const randomBossId = (
  exclude: BossId[] = [],
  rand: () => number = Math.random,
): BossId => {
  const pool = BOSSES.filter((b) => !exclude.includes(b.id));
  return pool[Math.floor(rand() * pool.length)].id;
};

/** Phase by life left: 0 (100–66 %), 1 (66–33 %), 2 (33–0 %) */
export const bossPhase = (lifeLeftPct: number): 0 | 1 | 2 =>
  lifeLeftPct > 66 ? 0 : lifeLeftPct > 33 ? 1 : 2;

/** Boss life: this share of all the points of its board */
// (63: 60 before MODO LEXIO came to BABEL)
export const BOSS_LIFE_SHARE = 63;

// ── What some bosses are guarded from (El Remolino's eye, El Camaleón) ─────

/** What doesn't hurt the boss now. In the run (every screen of a room shows
 *  it); the host works it out */
export interface BossGuard {
  /** The eye's letters */
  letters: string[];
  /** The lengths it took the colour of */
  lengths: number[];
  /** What a guarded word loses (1: everything) */
  share: number;
  /** When it changed (host's clock), and what it was before */
  at: number;
  before?: { letters: string[]; lengths: number[] };
}

/** A word already on its way when the guard moved: it counts if what there
 *  was before let it through */
export const GUARD_GRACE_MS = 1000;

const guards = (word: string, g: { letters: string[]; lengths: number[] }) =>
  g.lengths.includes(word.length) || g.letters.some((l) => word.includes(l));

/** The share of its points a word loses now (0: none) */
export const guardedShare = (word: string, guard: BossGuard | null | undefined, now: number) => {
  if (!guard || !guards(word, guard)) return 0;
  if (guard.before && now - guard.at < GUARD_GRACE_MS && !guards(word, guard.before)) return 0;
  return guard.share;
};

/** The eye guards at least this share of the words left, and at most… (on
 *  the boss's boards, a common letter is in two words of every three) */
const EYE_MIN = 0.25;
const EYE_MAX = 0.7;

/**
 * Where the eye opens: a letter in a fair part of the words left, never in
 * all of them (there is always one to write), and not where it was. Few
 * words left: the letter closest to half of them, or none (""). `secret`:
 * the letters the board hides now (it would give them away).
 */
export const pickEye = (pending: string[], last = "", rand: () => number = Math.random, secret = ""): string => {
  const open = [...new Set(pending.join(""))]
    .sort()
    .filter((l) => l !== last && !secret.includes(l))
    .map((l) => ({ l, share: pending.filter((w) => w.includes(l)).length / pending.length }))
    .filter((o) => o.share < 1);
  if (open.length === 0) return "";
  const fair = open.filter((o) => o.share >= EYE_MIN && o.share <= EYE_MAX);
  if (fair.length > 0) return fair[Math.floor(rand() * fair.length)].l;
  return open.reduce((a, b) => (Math.abs(b.share - 0.5) < Math.abs(a.share - 0.5) ? b : a)).l;
};

/**
 * The length El Camaleón is used to: the last `after` words', when they were
 * all as long. Only words of that length left: none (it lets go).
 */
export const guardedLengths = (found: string[], pending: string[], after: number): number[] => {
  const last = found.slice(-after);
  const length = last[0]?.length;
  if (last.length < after || last.some((w) => w.length !== length)) return [];
  return pending.some((w) => w.length !== length) ? [length] : [];
};

/** La Hidra: what grows back, never past the life it had. `goal`: what the
 *  share is of; `heal`: what it grew already; `points`: what it lost */
export const hydraGrowth = (goal: number, pct: number, heal: number, points: number) =>
  Math.max(0, Math.min((goal * pct) / 100, points - heal));
/** La Hidra: its warning, this long before it grows */
export const GROW_WARN_MS = 3000;

/** El Murciélago is seen coming this long before it turns the letters */
export const BAT_WARN_MS = 2000;
/** …and it takes this long to fly away */
export const BAT_OFF_MS = 700;
