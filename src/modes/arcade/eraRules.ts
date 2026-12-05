/**
 * INFINITO arcade: every era brings a rule for the player and one against
 * (the warm-up, era 1, only one for). They last their era and touch what
 * the challenges don't: the clock, the LEXIO bar, the combo, the hint
 * letters, the streak and the goal.
 *
 * Eras 1–5 bring the same pair every game; rooms have their own, because
 * the LEXIO bar, the combo, the X tile and the hint letters only exist
 * alone. The infinite era draws its rules every era (one for and two
 * against, era 5 too; then two for and two against, three from era 8,
 * four from era 12; from era 10 no seconds are won): never what the era before had, never two that cancel each
 * other out. The draw comes from a seed (the game's, or the room's code),
 * so every screen of a room gets the same rules without sending them.
 */
import { LAST_NAMED_ERA, SECONDS_PER_ROUND, THRESHOLD_EXTRA, isInfiniteEra } from "./eras";
import { AUTO_HINT_MS, COMBO_WINDOW_MS, MAX_AUTO_HINTS, MAX_FILLS } from "./lexio";

export type EraRuleKind = "good" | "bad";

export type EraRuleId =
  // For
  | "quickHints"
  | "longCombo"
  | "goldTile"
  | "lowAim"
  | "safetyNet"
  | "secondFill"
  | "longLexio"
  | "perfectBonus"
  | "spyglass"
  | "longWords"
  | "spareTime"
  | "tailwind"
  // Against
  | "noHints"
  | "heavyBar"
  | "frozenRacha"
  | "greedyClock"
  | "glass"
  | "shortCombo"
  | "nervousShuffle"
  | "stubborn"
  | "highThreshold"
  | "noTip";

/** What an era's rules change, folded together */
export interface EraEffects {
  /** Hint letters on the board from the start */
  startHints: number;
  /** A hint letter after this long without a word; how many at most */
  autoHintMs: number;
  maxAutoHints: number;
  /** Words closer than this keep the combo going */
  comboWindowMs: number;
  /** The LEXIO bar's size × this */
  barFactor: number;
  /** How many times the bar can fill in a level */
  maxFills: number;
  /** MODO LEXIO lasts × this */
  lexioMsFactor: number;
  /** Words with the X tile are worth double */
  xDouble: boolean;
  /** The longest word shows its first and last letter */
  spyglass: boolean;
  /** Seconds each word of LONG_WORD_LEN letters or more gives */
  longWordSeconds: number;
  /** Seconds each word that isn't on the board takes */
  wrongWordSeconds: number;
  /** Seconds the era's levels have on top (not carried on) */
  extraSeconds: number;
  /** Points added to the goal's % (negative: lower) */
  goalDelta: number;
  /** What the threshold asks on top */
  thresholdExtra: number;
  /** The streak doesn't grow */
  rachaFrozen: boolean;
  /** The streak grows × this */
  rachaStepFactor: number;
  /** The era's first failed level is played again, no life spent */
  safetyNet: boolean;
  /** Seconds a round that isn't perfect takes away; a perfect one gives */
  roundLoss: number;
  perfectGain: number;
  /** Letters shuffle this often (null: as always) */
  shuffleMs: number | null;
  /** The challenges' letters never show as they are */
  noReveal: boolean;
  /** The time left gives no points */
  noSpeed: boolean;
  /** From era 10: no seconds won in any way (perfect, era end, LARGUITAS) */
  noGain: boolean;
}

export const NO_ERA_EFFECTS: EraEffects = {
  startHints: 0,
  autoHintMs: AUTO_HINT_MS,
  maxAutoHints: MAX_AUTO_HINTS,
  comboWindowMs: COMBO_WINDOW_MS,
  barFactor: 1,
  maxFills: MAX_FILLS,
  lexioMsFactor: 1,
  xDouble: false,
  spyglass: false,
  longWordSeconds: 0,
  wrongWordSeconds: 0,
  extraSeconds: 0,
  goalDelta: 0,
  thresholdExtra: THRESHOLD_EXTRA,
  rachaFrozen: false,
  rachaStepFactor: 1,
  safetyNet: false,
  roundLoss: SECONDS_PER_ROUND,
  perfectGain: 0,
  shuffleMs: null,
  noReveal: false,
  noSpeed: false,
  noGain: false,
};

/** The infinite era: a round that isn't perfect takes this (games don't
 *  drag on) */
export const INFINITE_ROUND_LOSS = 2;

/** What every level of an era has before its rules */
export const baseEraEffects = (era: number): EraEffects =>
  isInfiniteEra(era) ? { ...NO_ERA_EFFECTS, roundLoss: INFINITE_ROUND_LOSS } : NO_ERA_EFFECTS;

/** Words this long or more give seconds with LARGUITAS */
export const LONG_WORD_LEN = 7;

interface EraRuleDef {
  kind: EraRuleKind;
  /** Only alone (rooms have no LEXIO bar, combo, X tile nor hint letters) */
  soloOnly?: boolean;
  apply: (e: EraEffects) => EraEffects;
}

export const ERA_RULES: Record<EraRuleId, EraRuleDef> = {
  // ── For ──
  quickHints: {
    kind: "good",
    soloOnly: true,
    apply: (e) => ({ ...e, startHints: 4, autoHintMs: 10000, maxAutoHints: 5 }),
  },
  longCombo: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, comboWindowMs: 8000 }) },
  goldTile: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, xDouble: true }) },
  lowAim: { kind: "good", apply: (e) => ({ ...e, goalDelta: e.goalDelta - 5 }) },
  safetyNet: { kind: "good", apply: (e) => ({ ...e, safetyNet: true }) },
  secondFill: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, maxFills: e.maxFills + 1 }) },
  longLexio: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, lexioMsFactor: 2 }) },
  perfectBonus: { kind: "good", apply: (e) => ({ ...e, perfectGain: 3 }) },
  spyglass: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, spyglass: true }) },
  longWords: { kind: "good", soloOnly: true, apply: (e) => ({ ...e, longWordSeconds: 2 }) },
  spareTime: { kind: "good", apply: (e) => ({ ...e, extraSeconds: e.extraSeconds + 8 }) },
  tailwind: { kind: "good", apply: (e) => ({ ...e, rachaStepFactor: 2 }) },
  // ── Against ──
  noHints: { kind: "bad", soloOnly: true, apply: (e) => ({ ...e, maxAutoHints: 0 }) },
  heavyBar: { kind: "bad", soloOnly: true, apply: (e) => ({ ...e, barFactor: 1.5 }) },
  frozenRacha: { kind: "bad", apply: (e) => ({ ...e, rachaFrozen: true }) },
  greedyClock: { kind: "bad", apply: (e) => ({ ...e, roundLoss: e.roundLoss + 1 }) },
  glass: { kind: "bad", soloOnly: true, apply: (e) => ({ ...e, wrongWordSeconds: 1 }) },
  shortCombo: { kind: "bad", soloOnly: true, apply: (e) => ({ ...e, comboWindowMs: 3000 }) },
  nervousShuffle: { kind: "bad", apply: (e) => ({ ...e, shuffleMs: 5000 }) },
  stubborn: { kind: "bad", apply: (e) => ({ ...e, noReveal: true }) },
  highThreshold: { kind: "bad", apply: (e) => ({ ...e, thresholdExtra: 12 }) },
  noTip: { kind: "bad", apply: (e) => ({ ...e, noSpeed: true }) },
};

export const ALL_ERA_RULES = Object.keys(ERA_RULES) as EraRuleId[];

/** Never in the same era: one undoes the other */
export const CONFLICTS: [EraRuleId, EraRuleId][] = [
  ["longCombo", "shortCombo"],
  ["quickHints", "noHints"],
  ["lowAim", "highThreshold"],
  ["tailwind", "frozenRacha"],
];

export interface EraRules {
  good: EraRuleId[];
  bad: EraRuleId[];
}

const pair = (good: EraRuleId, bad?: EraRuleId): EraRules => ({ good: [good], bad: bad ? [bad] : [] });

/** Eras 1–5, every game. The hints stay through era 3 (era 1 quicker);
 *  era 4 is the first without them (losing them in era 2 was too big a
 *  step after the warm-up) */
export const NAMED_ERA_RULES: EraRules[] = [
  pair("quickHints"),
  pair("longCombo", "nervousShuffle"),
  pair("goldTile", "heavyBar"),
  pair("lowAim", "noHints"),
  { good: ["safetyNet"], bad: ["greedyClock", "stubborn"] },
];

/** Eras 1–5 in rooms (nothing that only works alone) */
export const NAMED_ERA_RULES_ROOM: EraRules[] = [
  pair("spareTime"),
  pair("perfectBonus", "noTip"),
  pair("tailwind", "nervousShuffle"),
  pair("lowAim", "frozenRacha"),
  { good: ["safetyNet"], bad: ["greedyClock", "stubborn"] },
];

/** The infinite era: one for and two against; from this era on, two for
 *  and three against */
export const TWO_AGAINST_FROM = 9;
export const rulesCount = (era: number) =>
  era >= 12 ? { good: 2, bad: 4 } : era >= 8 ? { good: 2, bad: 3 } : { good: 2, bad: 2 };
/** From this era on no seconds are won (and the rules that give them don't come) */
export const NO_GAIN_FROM = 10;
const GAIN_RULES: EraRuleId[] = ["perfectBonus", "longWords"];

/** Where the infinite era's draws come from */
export interface RulesKey {
  seed: number;
  room: boolean;
}

/** A number from a text (a room's code) */
export function hashSeed(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Rooms: the room's code (the same on every screen); alone: the game's */
export const rulesKeyFor = (isRoom: boolean, roomCode: string, gameSeed: number): RulesKey =>
  isRoom ? { seed: hashSeed(roomCode || "room"), room: true } : { seed: gameSeed, room: false };

const mulberry32 = (seed: number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clash = (a: EraRuleId, b: EraRuleId) =>
  CONFLICTS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** The rules that can come (rooms: not those that only work alone) */
export const ruleOptions = (kind: EraRuleKind, room: boolean) =>
  ALL_ERA_RULES.filter((id) => ERA_RULES[id].kind === kind && !(room && ERA_RULES[id].soloOnly));

/** An infinite era's draw: not what the era before had, nothing that clashes */
function drawEra(era: number, key: RulesKey, before: EraRules): EraRules {
  const rand = mulberry32(key.seed ^ Math.imul(era, 0x9e3779b1));
  const last = [...before.good, ...before.bad];
  const picked: EraRuleId[] = [];
  const take = (kind: EraRuleKind, n: number) => {
    const out: EraRuleId[] = [];
    for (let i = 0; i < n; i++) {
      const fit = ruleOptions(kind, key.room).filter(
        (id) =>
          !picked.includes(id) &&
          !picked.some((p) => clash(p, id)) &&
          !(era >= NO_GAIN_FROM && GAIN_RULES.includes(id)),
      );
      const fresh = fit.filter((id) => !last.includes(id));
      const from = fresh.length > 0 ? fresh : fit;
      if (from.length === 0) break;
      const id = from[Math.floor(rand() * from.length)];
      picked.push(id);
      out.push(id);
    }
    return out;
  };
  const n = rulesCount(era);
  const good = take("good", n.good);
  const bad = take("bad", n.bad);
  return { good, bad };
}

const drawn = new Map<string, EraRules>();

/** The rules an era brings */
export function eraRulesFor(era: number, key: RulesKey): EraRules {
  const e = Math.max(1, Math.floor(era));
  if (e <= LAST_NAMED_ERA) return (key.room ? NAMED_ERA_RULES_ROOM : NAMED_ERA_RULES)[e - 1];
  const id = (n: number) => `${key.seed}|${key.room ? 1 : 0}|${n}`;
  // Each era looks at the one before: drawn in order (and kept)
  let before = (key.room ? NAMED_ERA_RULES_ROOM : NAMED_ERA_RULES)[LAST_NAMED_ERA - 1];
  for (let n = LAST_NAMED_ERA + 1; n <= e; n++) {
    let rules = drawn.get(id(n));
    if (!rules) {
      rules = drawEra(n, key, before);
      drawn.set(id(n), rules);
    }
    before = rules;
  }
  return before;
}

/** The rules folded into what they change (on top of the era's base) */
export const eraEffects = (rules: EraRules, base: EraEffects = NO_ERA_EFFECTS): EraEffects =>
  [...rules.good, ...rules.bad].reduce((e, id) => ERA_RULES[id].apply(e), base);

/** An era's rules folded with its base (from era 10, nothing gives seconds) */
export const eraEffectsOf = (era: number, rules: EraRules): EraEffects => {
  const e = eraEffects(rules, baseEraEffects(era));
  return era >= NO_GAIN_FROM ? { ...e, noGain: true, perfectGain: 0, longWordSeconds: 0 } : e;
};

export const eraEffectsFor = (era: number, key: RulesKey) => eraEffectsOf(era, eraRulesFor(era, key));
