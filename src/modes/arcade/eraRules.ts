/**
 * INFINITO arcade: every era brings rules for the player and against (the
 * warm-up, era 1, only one for). They last their era and touch what the
 * challenges don't: the clock, the LEXIO bar, the combo, the hint letters,
 * the streak and the goal. Alone and in rooms, the same.
 *
 * Eras 1–10 bring the same rules every game (FIXED_ERA_RULES), more of them
 * as they go; CRISTAL first comes in era 10. From era 11 they are drawn
 * every era (two for; three against, four from era 12; no seconds won from
 * era 10): never what the era before had, never two that cancel each other
 * out. The draw comes from a seed (the game's, or the room's code), so
 * every screen of a room gets the same rules without sending them.
 */
import { SECONDS_PER_ROUND, THRESHOLD_EXTRA, isInfiniteEra } from "./eras";
import { AUTO_HINT_MS, COMBO_WINDOW_MS, MAX_AUTO_HINTS, REFILL_FACTOR, WORDS_PER_HINT } from "./lexio";

export type EraRuleKind = "good" | "bad";

export type EraRuleId =
  // For
  | "quickHints"
  | "longCombo"
  | "goldTile"
  | "lowAim"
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
  /** A hint letter every this many words found out of MODO LEXIO (0: none) */
  wordsPerHint: number;
  /** Words closer than this keep the combo going */
  comboWindowMs: number;
  /** The LEXIO bar's size × this */
  barFactor: number;
  /** Each time the bar has filled in a level, the next one × this */
  refillFactor: number;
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
  /** The era's first failed level is played again, no life spent (the
   *  RED rule, gone: always false now) */
  safetyNet: boolean;
  /** Seconds a level costs (a perfect one, half rounded down: see eras.levelCost) */
  roundLoss: number;
  /** RELOJ VORAZ: seconds more when the board's longest word isn't found */
  longWordLoss: number;
  /** Rounds at this % of the board or more cost as perfect ones (0: only
   *  the perfect ones) */
  spareFromPct: number;
  /** Letters shuffle this often (null: as always) */
  shuffleMs: number | null;
  /** The challenges' letters never show as they are (old RETOS TERCOS) */
  noReveal: boolean;
  /** RETOS TERCOS: the letters show later, with half the usual time left */
  lateReveal: boolean;
  /** The time left gives no points */
  noSpeed: boolean;
  /** From era 10: no seconds won in any way (perfect, era end, LARGUITAS) */
  noGain: boolean;
}

export const NO_ERA_EFFECTS: EraEffects = {
  startHints: 0,
  autoHintMs: AUTO_HINT_MS,
  maxAutoHints: MAX_AUTO_HINTS,
  wordsPerHint: WORDS_PER_HINT,
  comboWindowMs: COMBO_WINDOW_MS,
  barFactor: 1,
  refillFactor: REFILL_FACTOR,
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
  longWordLoss: 0,
  spareFromPct: 0,
  shuffleMs: null,
  noReveal: false,
  lateReveal: false,
  noSpeed: false,
  noGain: false,
};

/** The infinite era: a round that isn't perfect takes this (games don't
 *  drag on) */
export const INFINITE_ROUND_LOSS = 2;
/** The first eras (those that bring new challenges): hint letters come
 *  sooner and more of them, so the board keeps moving and the bar fills */
export const EARLY_HINT_MS = 12000;
export const EARLY_MAX_HINTS = 5;

/** What every level of an era has before its rules */
/** The LEXIO bar along the game: small in era 1 (its boards are small) and
 *  a bit bigger every era, at most ×1,6, so MODO LEXIO gets rarer steadily
 *  (BARRA PESADA multiplies on top). Smaller than it was (×0,75, +0,12 to
 *  ×2): the bar must feel within reach, the ladder does the rest */
export const BAR_ERA_1 = 0.6;
export const BAR_GROWTH_PER_ERA = 0.1;
export const BAR_GROWTH_MAX = 1.6;
export const eraBarFactor = (era: number) =>
  Math.min(BAR_GROWTH_MAX, BAR_ERA_1 + BAR_GROWTH_PER_ERA * (Math.max(1, Math.floor(era)) - 1));

export const baseEraEffects = (era: number): EraEffects => ({
  ...(isInfiniteEra(era)
    ? { ...NO_ERA_EFFECTS, roundLoss: INFINITE_ROUND_LOSS }
    : { ...NO_ERA_EFFECTS, autoHintMs: EARLY_HINT_MS, maxAutoHints: EARLY_MAX_HINTS }),
  barFactor: eraBarFactor(era),
});

/** Words this long or more give seconds with LARGUITAS */
export const LONG_WORD_LEN = 7;

interface EraRuleDef {
  kind: EraRuleKind;
  apply: (e: EraEffects) => EraEffects;
}

export const ERA_RULES: Record<EraRuleId, EraRuleDef> = {
  // ── For ──
  quickHints: {
    kind: "good",
   
    apply: (e) => ({ ...e, startHints: 5, autoHintMs: 8000, maxAutoHints: 8 }),
  },
  longCombo: { kind: "good", apply: (e) => ({ ...e, comboWindowMs: e.comboWindowMs + 3000 }) },
  goldTile: { kind: "good", apply: (e) => ({ ...e, xDouble: true }) },
  lowAim: { kind: "good", apply: (e) => ({ ...e, goalDelta: e.goalDelta - 5 }) },
  // RECARGA (it was SEGUNDA CARGA: the bar filled twice; now it always
  // fills again): every refill, the same size as the first
  secondFill: { kind: "good", apply: (e) => ({ ...e, refillFactor: 1 }) },
  longLexio: { kind: "good", apply: (e) => ({ ...e, lexioMsFactor: 2 }) },
  // (it gave 3 s for a perfect round: no seconds are won any more; now a
  // round at 90 % costs as a perfect one)
  perfectBonus: { kind: "good", apply: (e) => ({ ...e, spareFromPct: 90 }) },
  spyglass: { kind: "good", apply: (e) => ({ ...e, spyglass: true }) },
  longWords: { kind: "good", apply: (e) => ({ ...e, longWordSeconds: 2 }) },
  spareTime: { kind: "good", apply: (e) => ({ ...e, extraSeconds: e.extraSeconds + 8 }) },
  tailwind: { kind: "good", apply: (e) => ({ ...e, rachaStepFactor: 2 }) },
  // ── Against ──
  noHints: { kind: "bad", apply: (e) => ({ ...e, maxAutoHints: 0, wordsPerHint: 0 }) },
  heavyBar: { kind: "bad", apply: (e) => ({ ...e, barFactor: e.barFactor * 1.25 }) },
  frozenRacha: { kind: "bad", apply: (e) => ({ ...e, rachaFrozen: true }) },
  // (it took 1 s more every round that wasn't perfect: now only without
  // the board's longest word)
  greedyClock: { kind: "bad", apply: (e) => ({ ...e, longWordLoss: 1 }) },
  glass: { kind: "bad", apply: (e) => ({ ...e, wrongWordSeconds: 1 }) },
  shortCombo: { kind: "bad", apply: (e) => ({ ...e, comboWindowMs: e.comboWindowMs - 1000 }) },
  // (1 s more to chain words, so the shuffle doesn't break the combos; the
  // combo rules add to or take from the window, in any order)
  nervousShuffle: { kind: "bad", apply: (e) => ({ ...e, shuffleMs: 5000, comboWindowMs: e.comboWindowMs + 1000 }) },
  stubborn: { kind: "bad", apply: (e) => ({ ...e, lateReveal: true }) },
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

/** Eras 1–10, every game (alone and in rooms), as tuned in the eras' editor
 *  (December 2026). Era 10 keeps LARGUITAS's seconds though it gives no
 *  others (see eraEffectsOf) */
export const FIXED_ERA_RULES: EraRules[] = [
  pair("quickHints"),
  pair("quickHints", "nervousShuffle"),
  // (era 3: nothing against the LEXIO bar, which grows steadily on its own;
  // BARRA PESADA from era 8, COMBO CORTO only in drawn eras)
  { good: ["goldTile", "quickHints"], bad: ["greedyClock", "highThreshold"] },
  { good: ["spyglass", "longWords"], bad: ["greedyClock", "highThreshold"] },
  { good: ["lowAim", "tailwind"], bad: ["greedyClock", "noHints"] },
  { good: ["secondFill", "spyglass", "quickHints"], bad: ["highThreshold", "greedyClock"] },
  { good: ["longLexio", "perfectBonus", "secondFill"], bad: ["glass", "noHints"] },
  { good: ["tailwind", "longWords"], bad: ["nervousShuffle", "heavyBar", "greedyClock"] },
  { good: ["spareTime", "goldTile"], bad: ["stubborn", "highThreshold", "glass"] },
  { good: ["lowAim", "longWords"], bad: ["glass", "greedyClock", "nervousShuffle"] },
];
/** The last era with fixed rules; then they are drawn */
export const LAST_FIXED_ERA = FIXED_ERA_RULES.length;
/** CRISTAL never comes before this era */
export const GLASS_FROM = 10;

/** How many rules a drawn era brings */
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

/** The rules of a kind that can come in an era */
export const ruleOptions = (kind: EraRuleKind, era: number) =>
  ALL_ERA_RULES.filter(
    (id) =>
      ERA_RULES[id].kind === kind &&
      !((era < GLASS_FROM || noGlassEra(era)) && id === "glass") &&
      !(era >= NO_GAIN_FROM && GAIN_RULES.includes(id)),
  );

/** An infinite era's draw: not what the era before had, nothing that clashes */
function drawEra(era: number, key: RulesKey, before: EraRules): EraRules {
  const rand = mulberry32(key.seed ^ Math.imul(era, 0x9e3779b1));
  const last = [...before.good, ...before.bad];
  const picked: EraRuleId[] = [];
  const take = (kind: EraRuleKind, n: number) => {
    const out: EraRuleId[] = [];
    for (let i = 0; i < n; i++) {
      const fit = ruleOptions(kind, era).filter(
        (id) => !picked.includes(id) && !picked.some((p) => clash(p, id)),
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
  // Every drawn era: RELOJ VORAZ, and CRISTAL except in eras ending in 3 or 7
  const forced = forcedBad(era);
  picked.push(...forced);
  const bad = [...forced, ...take("bad", n.bad - forced.length)];
  return { good, bad };
}

/** The rules against every drawn era has (they count in its number) */
export const forcedBad = (era: number): EraRuleId[] =>
  noGlassEra(era) ? ["greedyClock"] : ["greedyClock", "glass"];
/** Drawn eras ending in 3 or 7: no CRISTAL */
const noGlassEra = (era: number) => era % 10 === 3 || era % 10 === 7;

const drawn = new Map<string, EraRules>();

/** The rules an era brings */
export function eraRulesFor(era: number, key: RulesKey): EraRules {
  const e = Math.max(1, Math.floor(era));
  if (e <= LAST_FIXED_ERA) return FIXED_ERA_RULES[e - 1];
  const id = (n: number) => `${key.seed}|${key.room ? 1 : 0}|${n}`;
  // Each era looks at the one before: drawn in order (and kept)
  let before = FIXED_ERA_RULES[LAST_FIXED_ERA - 1];
  for (let n = LAST_FIXED_ERA + 1; n <= e; n++) {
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

/** An era's rules folded with its base (from era 10, no seconds back at
 *  the era's end nor from its rounds; a rule that gives them, chosen for a
 *  fixed era, still does: era 10's LARGUITAS) */
export const eraEffectsOf = (era: number, rules: EraRules): EraEffects => {
  const base = baseEraEffects(era);
  return eraEffects(rules, era >= NO_GAIN_FROM ? { ...base, noGain: true } : base);
};

export const eraEffectsFor = (era: number, key: RulesKey) => eraEffectsOf(era, eraRulesFor(era, key));

/** The rules this era brings for the first time in the game (none in era 1:
 *  there everything is new, the welcome presents it) */
export function newRulesAt(era: number, key: RulesKey): Set<EraRuleId> {
  const e = Math.max(1, Math.floor(era));
  if (e <= 1) return new Set();
  const seen = new Set<EraRuleId>();
  for (let n = 1; n < e; n++) {
    const r = eraRulesFor(n, key);
    for (const id of [...r.good, ...r.bad]) seen.add(id);
  }
  const now = eraRulesFor(e, key);
  return new Set([...now.good, ...now.bad].filter((id) => !seen.has(id)));
}
