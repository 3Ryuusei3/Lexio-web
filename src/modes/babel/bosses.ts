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
  | "echo";

export interface BossRules {
  /** Only one word every N ms */
  cooldownMs?: number;
  /** Every N ms all letters go dark for `blackoutForMs` */
  blackoutEveryMs?: number;
  blackoutForMs?: number;
  /** Letters shuffle every N ms */
  shuffleEveryMs?: number;
  /** El Ladrón: every N ms it takes tiles off the board for a while (the
   *  words can still be written: you just don't see those letters) */
  stealEveryMs?: number;
  stealForMs?: number;
  /** How many tiles it takes each time */
  stealCount?: number;
  /** The list doesn't show how many letters each word has */
  hideWordLengths?: boolean;
  /** Wrong or repeated words heal it this % of its life */
  healOnWrongPct?: number;
  // ── Only its elites use these (a taste of the boss on floors 4 and 8) ──
  /** The fog covers only the list's last N columns (the longest words) */
  fogColumns?: number;
  /** Only this share of the letters goes dark (at least 2) */
  blackoutShare?: number;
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
      { cooldownMs: 4000, blackoutEveryMs: 9000, blackoutForMs: 2000 },
    ],
  },
  {
    id: "blackout",
    phases: [
      { blackoutEveryMs: 8000, blackoutForMs: 2000 },
      { blackoutEveryMs: 6500, blackoutForMs: 2500 },
      { blackoutEveryMs: 5500, blackoutForMs: 2500, shuffleEveryMs: 4000 },
    ],
  },
  {
    id: "whirl",
    phases: [
      { shuffleEveryMs: 3000 },
      { shuffleEveryMs: 2000 },
      { shuffleEveryMs: 1500, cooldownMs: 2000 },
    ],
  },
  {
    id: "thief",
    phases: [
      { stealEveryMs: 9000, stealForMs: 4000, stealCount: 1 },
      { stealEveryMs: 8000, stealForMs: 4000, stealCount: 2 },
      { stealEveryMs: 7000, stealForMs: 5000, stealCount: 3 },
    ],
  },
  {
    id: "fog",
    phases: [
      { hideWordLengths: true },
      { hideWordLengths: true, shuffleEveryMs: 4000 },
      { hideWordLengths: true, shuffleEveryMs: 3000, cooldownMs: 2000 },
    ],
  },
  {
    id: "echo",
    phases: [
      { healOnWrongPct: 5 },
      { healOnWrongPct: 8 },
      { healOnWrongPct: 10, blackoutEveryMs: 8000, blackoutForMs: 2000 },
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
    { blackoutEveryMs: 10000, blackoutForMs: 2000, blackoutShare: 0.25 },
    { blackoutEveryMs: 9000, blackoutForMs: 2000, blackoutShare: 0.5 },
  ],
  whirl: [{ shuffleEveryMs: 6000 }, { shuffleEveryMs: 4000 }],
  thief: [
    { stealEveryMs: 12000, stealForMs: 3000, stealCount: 1 },
    { stealEveryMs: 10000, stealForMs: 4000, stealCount: 1 },
  ],
  fog: [
    { hideWordLengths: true, fogColumns: 1 },
    { hideWordLengths: true, fogColumns: 2 },
  ],
  echo: [{ goalUpOnWrongPct: 0.5 }, { goalUpOnWrongPct: 1 }],
};

/** An elite floor's rules: its boss's, part of them (tier 0: the first) */
export const eliteRules = (bossId: BossId, tier: number): BossRules =>
  ELITE_RULES[bossId][Math.min(1, Math.max(0, tier))];

/** How many letters a partial blackout darkens (at least 2) */
export const blackoutCount = (letters: number, share = 1) =>
  share >= 1 ? letters : Math.min(letters, Math.max(2, Math.round(letters * share)));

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
