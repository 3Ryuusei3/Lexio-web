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
  /** Every N ms a found word is covered again (must be found again) */
  thiefEveryMs?: number;
  /** The list doesn't show how many letters each word has */
  hideWordLengths?: boolean;
  /** Wrong or repeated words heal it this % of its life */
  healOnWrongPct?: number;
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
      { thiefEveryMs: 15000 },
      { thiefEveryMs: 12000 },
      { thiefEveryMs: 9000, hideWordLengths: true },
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
export const BOSS_LIFE_SHARE = 60;
