import { newRun, settleRound } from "./run";
import { describe, expect, it } from "vitest";

import { groupGoalDelta } from "../groupGoal";
import arcadeMode, { activeMechanics, arcadeBoardSpec, mechanicsFrom } from ".";
import {
  ALL_MECHANICS,
  UNLOCK_LEVELS,
  drawArcadeMechanics,
  levelCost,
  payClock,
  eraOf,
  goalPct,
  isThreshold,
  levelInEra,
  livesAfterEra,
  mechanicsCount,
  newChallengeOrder,
  newMechanicAt,
  objectivePct,
  secondsAfterRound,
  unlockedMechanics,
} from "./eras";
import useArcadeStore from "../../store/useArcadeStore";
import {
  fmtRacha,
  nextRachaTier,
  nextStreak,
  qualityBonus,
  rachaMultiplier,
  roundScore,
  speedPoints,
} from "./scoring";
import {
  ALL_ERA_RULES,
  CONFLICTS,
  ERA_RULES,
  FIXED_ERA_RULES,
  LAST_FIXED_ERA,
  NO_ERA_EFFECTS,
  rulesCount,
  forcedBad,
  NO_GAIN_FROM,
  eraEffects,
  eraEffectsFor,
  eraRulesFor,
  hashSeed,
  rulesKeyFor,
  type EraEffects,
} from "./eraRules";
import { SHUFFLE_INTERVAL } from "../../constant";
import es from "../../i18n/locales/es.json";
import en from "../../i18n/locales/en.json";
import {
  AUTO_HINT_MS,
  COMBO_WINDOW_MS,
  MAX_AUTO_HINTS,
  REFILL_FACTOR,
  DEFAULT_LEXIO,
  lexioSettle,
  lexioHyper,
  lexioTier,
  lexioFill,
  tierSize,
  barSize,
  emptyLexio,
  lexioMode,
  lexioSuper,
  superFill,
  superSize,
  lexioOnWord,
  lightningPhase,
  nextLightningChange,
  lightningSchedule,
  pickHint,
  pickFirstLetters,
  allowedHints,
  pickWordStarts,
  roomBarFactor,
  uniqueHints,
  WORDS_PER_HINT,
} from "./lexio";

/** Deterministic random numbers */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe("eras", () => {
  it("groups levels by 3, the last one is the threshold", () => {
    expect([1, 3, 4, 6, 7].map(eraOf)).toEqual([1, 1, 2, 2, 3]);
    expect([1, 3, 4, 8].map(levelInEra)).toEqual([1, 3, 1, 2]);
    expect([3, 6, 9].every(isThreshold)).toBe(true);
    expect([2, 4, 7].some(isThreshold)).toBe(false);
  });

  it("brings new challenges one at a time: every era's end, then its start and end", () => {
    // Eras 1–3: their threshold; eras 4–5: their first and last level
    expect(UNLOCK_LEVELS).toEqual([3, 6, 9, 10, 12, 13, 15]);
    expect(new Set(UNLOCK_LEVELS).size).toBe(UNLOCK_LEVELS.length);
    expect(UNLOCK_LEVELS).toHaveLength(ALL_MECHANICS.length);
    expect(unlockedMechanics(2)).toEqual([]);
    expect(unlockedMechanics(3)).toEqual(["still"]);
    expect(unlockedMechanics(9)).toHaveLength(3);
    expect(unlockedMechanics(15)).toHaveLength(7);
    expect(unlockedMechanics(99)).toHaveLength(7);
    expect(newMechanicAt(10, ["first", "dark", "still", "hidden", "fake", "lightning", "mirrored"])).toBe("hidden");
    expect(newMechanicAt(11)).toBeNull();
  });

  it("meets the challenges in a different order every game", () => {
    const firsts = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const order = newChallengeOrder(seeded(seed * 104729));
      expect([...order].sort()).toEqual([...ALL_MECHANICS].sort());
      firsts.add(order[0]);
    }
    expect(firsts.size).toBeGreaterThan(3);
  });

  it("keeps the warm-up easy, then climbs evenly from 45 % to 75 %, more on thresholds", () => {
    expect([1, 2, 3].map(objectivePct)).toEqual([30, 35, 40]);
    expect(objectivePct(4)).toBe(45);
    expect(objectivePct(10)).toBe(54);
    expect(objectivePct(6)).toBe(48 + 6);
    expect(objectivePct(13)).toBe(58);
    // 75 % by era 9's first level, then the ceiling (80 %, thresholds
    // included) by era 12's
    expect(objectivePct(24)).toBe(80);
    expect(objectivePct(25)).toBe(75);
    expect(objectivePct(27)).toBe(80);
    expect(objectivePct(34)).toBe(80);
    expect(objectivePct(61)).toBe(80);
    for (let l = 1; l < 80; l++) expect(objectivePct(l)).toBeLessThanOrEqual(80);
    // never down from one level to the next (thresholds aside)
    for (let l = 4; l < 40; l++) expect(goalPct(l + 1, 0, 0)).toBeGreaterThanOrEqual(goalPct(l, 0, 0));
  });
});

describe("challenges per level", () => {
  const ORDER = ["first", "dark", "still", "hidden", "fake", "lightning", "mirrored"] as const;
  const order = [...ORDER];

  it("draws none before the first one comes, up to 3 in the infinite era, 4 from era 9", () => {
    const r = seeded(7);
    for (let l = 1; l <= 2; l++) expect(drawArcadeMechanics(l, [], r, order)).toEqual([]);
    for (let l = 3; l <= 60; l++) {
      const m = drawArcadeMechanics(l, [], r, order);
      expect(m.length).toBeGreaterThanOrEqual(1);
      expect(m.length).toBeLessThanOrEqual(l < 8 ? 1 : l <= 15 ? (l === 13 || l === 15 ? 3 : 2) : l < 25 ? 3 : 4);
      expect(new Set(m).size).toBe(m.length);
      expect(m.every((k) => unlockedMechanics(l, order).includes(k))).toBe(true);
    }
    expect(mechanicsCount(7)).toBe(1);
    expect(mechanicsCount(8)).toBe(2);
    expect(mechanicsCount(9)).toBe(2);
    expect(mechanicsCount(13)).toBe(3);
    expect(mechanicsCount(14)).toBe(2);
    expect(mechanicsCount(15)).toBe(3);
    expect(mechanicsCount(24)).toBe(3);
    expect(mechanicsCount(45)).toBe(4);
  });

  it("always brings a level's new challenge, and only one new per level", () => {
    for (let seed = 1; seed < 40; seed++) {
      UNLOCK_LEVELS.forEach((l, i) => {
        const m = drawArcadeMechanics(l, [], seeded(seed), order);
        expect(m).toContain(order[i]);
        // The others have all come before
        expect(m.filter((k) => !unlockedMechanics(l - 1, order).includes(k))).toEqual([order[i]]);
      });
    }
    // Level 3 and 6: the new one alone
    expect(drawArcadeMechanics(3, [], seeded(1), order)).toEqual(["first"]);
    expect(drawArcadeMechanics(6, ["first"], seeded(1), order)).toEqual(["dark"]);
  });

  it("rotates: prefers what the previous level didn't have", () => {
    const r = seeded(11);
    let repeated = 0;
    for (let i = 0; i < 200; i++) {
      const m = drawArcadeMechanics(32, ["first", "still"], r).filter((k) => k !== "first");
      if (m.includes("still")) repeated++;
    }
    expect(repeated).toBe(0);
    // Two have come, one a level: they take turns
    expect(drawArcadeMechanics(7, ["dark"], seeded(2), order)).toEqual(["first"]);
    // From level 8, both
    expect(drawArcadeMechanics(8, ["first"], seeded(2), order).sort()).toEqual(["dark", "first"]);
  });

  it("goes through the mode's drawMechanics, in this game's order", () => {
    const { order: gameOrder } = useArcadeStore.getState().run;
    const m = arcadeMode.drawMechanics!(3, mechanicsFrom([]), seeded(5));
    expect(activeMechanics(m)).toEqual([gameOrder[0]]);
  });
});

describe("board", () => {
  it("asks thresholds for a long word (not in the warm-up)", () => {
    expect(arcadeBoardSpec(6, "es").strict.minLen).toBe(8);
    expect(arcadeBoardSpec(12, "es").strict.minLen).toBe(9);
    // The warm-up's threshold is a warm-up board too
    expect(arcadeBoardSpec(3, "es").strict.maxLen).toBe(6);
    expect(arcadeBoardSpec(7, "es")).toEqual(arcadeBoardSpec(7, "es"));
  });
});

describe("time and lives", () => {
  it("costs 1 s a level, nothing a perfect one, never below 40 s", () => {
    expect(secondsAfterRound(false, 70)).toBe(-1);
    expect(secondsAfterRound(true, 70)).toBe(0);
    expect(secondsAfterRound(false, 40)).toBe(0);
    expect(levelCost(false)).toBe(1);
    expect(levelCost(true)).toBe(0);
    // (the infinite era: 2 s, a perfect one 1 s)
    expect(levelCost(true, 2)).toBe(1);
    expect(payClock(80, 2)).toBe(-2);
    expect(payClock(41, 2)).toBe(-1);
    expect(payClock(40, 1)).toBe(0);
    expect(arcadeMode.levelsToAdvance(100)).toBe(1);
  });

  it("gives a life at the end of eras 5, 15, 25…, one at most", () => {
    expect(livesAfterEra(3, 0)).toBe(0);
    expect(livesAfterEra(5, 0)).toBe(1);
    expect(livesAfterEra(6, 0)).toBe(0);
    expect(livesAfterEra(10, 0)).toBe(0);
    expect(livesAfterEra(15, 0)).toBe(1);
    expect(livesAfterEra(25, 1)).toBe(1);
  });
});

describe("points", () => {
  it("adds up a round like the designs (level 12, ×1,3 → 455)", () => {
    const s = roundScore(
      {
        level: 12,
        letterPoints: 84,
        lexioExtra: 0,
        mechanics: 2,
        secondsLeft: 18,
        roundSeconds: 42,
        completionPct: 78,
        challengePoints: 60,
        threshold: false,
        passed: true,
      },
      1.3,
    );
    expect(s).toMatchObject({ letters: 84, level: 120, challenges: 25, speed: 36, quality: 25, challenge: 60, subtotal: 350, total: 455 });
  });

  it("weighs speed like the letters", () => {
    expect(speedPoints(80, 45, 90)).toBe(40);
    expect(speedPoints(80, 90, 90)).toBe(80);
    expect(speedPoints(80, 0, 90)).toBe(0);
  });

  it("gives the quality bonus by %", () => {
    expect([69, 70, 90, 100].map(qualityBonus)).toEqual([0, 25, 60, 150]);
  });

  it("counts the levels in a row on time: +1, perfect +2, long word +1, late −1, a life to 0", () => {
    const r = { passed: true, onTime: true, isPerfect: false, lifeUsed: false, longWord: false };
    expect(nextStreak(4, r)).toEqual({ streak: 5, why: "onTime" });
    expect(nextStreak(4, { ...r, isPerfect: true })).toEqual({ streak: 6, why: "perfect" });
    expect(nextStreak(4, { ...r, longWord: true }).streak).toBe(6);
    expect(nextStreak(4, { ...r, onTime: false })).toEqual({ streak: 3, why: "late" });
    expect(nextStreak(0, { ...r, onTime: false }).streak).toBe(0);
    // Late, but the long word: +1 all the same
    expect(nextStreak(4, { ...r, onTime: false, longWord: true }).streak).toBe(5);
    expect(nextStreak(7, { ...r, passed: false, lifeUsed: true })).toEqual({ streak: 0, why: "life" });
    // Not passed, no life spent (the RED): as it was
    expect(nextStreak(7, { ...r, passed: false })).toEqual({ streak: 7, why: "kept" });
    // The era's rules
    expect(nextStreak(4, r, { rachaFrozen: true })).toEqual({ streak: 4, why: "frozen" });
    expect(nextStreak(4, { ...r, onTime: false }, { rachaFrozen: true }).streak).toBe(4);
    expect(nextStreak(4, r, { rachaStepFactor: 2 }).streak).toBe(6);
  });

  it("multiplies by steps: 3 ×1,25, 6 ×1,5, 9 ×2", () => {
    expect([0, 2, 3, 5, 6, 8, 9, 25].map(rachaMultiplier)).toEqual([1, 1, 1.25, 1.25, 1.5, 1.5, 2, 2]);
    expect(nextRachaTier(0)).toEqual([3, 1.25]);
    expect(nextRachaTier(7)).toEqual([9, 2]);
    expect(nextRachaTier(9)).toBeNull();
    expect([1, 1.25, 1.5, 2].map(fmtRacha)).toEqual(["×1,0", "×1,25", "×1,5", "×2,0"]);
  });
});

describe("LEXIO bar", () => {
  const word = (at: number, length = 5, usesX = false) => ({ at, length, usesX, boardWords: 20 });

  it("charges with every word, more in combo and with the X tile", () => {
    let s = emptyLexio();
    // A word: 1 per letter; in combo +15, +20, +25 (half for 4 letters);
    // the X tile +12
    ({ state: s } = lexioOnWord(s, word(0)));
    expect(s.charge).toBe(5);
    ({ state: s } = lexioOnWord(s, word(3000)));
    expect(s.charge).toBe(25);
    ({ state: s } = lexioOnWord(s, word(6000, 4)));
    expect(s.charge).toBe(39);
    ({ state: s } = lexioOnWord(s, word(20000, 6, true)));
    expect(s.combo).toBe(1);
    expect(s.charge).toBe(57);
  });

  it("fills again in the level, each time a bigger bar (RECARGA: the same)", () => {
    let s = emptyLexio();
    let fills = 0;
    // (8 s apart: no combos, and each MODO LEXIO is over before the next word)
    for (let i = 1; i <= 200; i++) {
      const r = lexioOnWord(s, word(i * 30000, 7));
      s = r.state;
      if (r.filled) fills++;
    }
    expect(fills).toBeGreaterThan(3);
    expect(barSize(16, 1)).toBe(Math.round(barSize(16, 0) * REFILL_FACTOR));
    expect(barSize(16, 9)).toBe(barSize(16, 4));
    expect(barSize(16, 3, 1, 1, 1)).toBe(barSize(16, 0));
    expect(barSize(14, 0, 3)).toBe(Math.round(98 * 1.5));
    // (rooms: it stops growing at 3 players, a step more from 5 and from 8)
    expect(roomBarFactor(2)).toBe(1.25);
    expect(roomBarFactor(4)).toBe(1.5);
    expect(roomBarFactor(5)).toBe(1.75);
    expect(roomBarFactor(7)).toBe(1.75);
    expect(roomBarFactor(8)).toBe(2);
    expect(roomBarFactor(12)).toBe(2);
    expect(barSize(4, 0)).toBe(60);
    expect(barSize(40, 0)).toBe(100);
  });

  it("is a ladder: MODO LEXIO charges towards SÚPER LEXIO, and it towards HIPER LEXIO", () => {
    let s: ReturnType<typeof emptyLexio> = { ...emptyLexio(), tier: 1, activeUntil: 10000, lastWordAt: 1000, combo: 3 };
    const r = lexioOnWord(s, word(2000));
    expect(r.state.charge).toBe(0);
    expect(r.state.superCharge).toBeGreaterThan(0);
    // (each word keeps the step going: +0,5 s)
    expect(r.state.activeUntil).toBe(10500);
    const climb = (from: number, maxTier?: number) => {
      for (let t = from; t < from + 9000; t += 500) {
        const x = lexioOnWord(s, { ...word(t, 7), maxTier });
        s = x.state;
        if (x.tierUp) return { at: t, ...x };
      }
      return null;
    };
    const up = climb(2000);
    expect(up?.superFilled).toBe(true);
    expect(s.tier).toBe(2);
    expect(s.activeUntil).toBe(up!.at + 12000);
    // HIPER LEXIO already used in the game: nothing above SÚPER LEXIO
    expect(superFill(s, 20, 1, undefined, 2)).toBe(1);
    expect(lexioOnWord(s, { ...word(up!.at + 300, 7), maxTier: 2 }).tierUp).toBeUndefined();
    const top = climb(up!.at + 500);
    expect(top?.tierUp).toBe(3);
    expect(top?.superFilled).toBe(false);
    expect(superFill(s, 20)).toBe(1);
    expect(lexioSuper(false)).toEqual({ multiplier: 3, ms: 12000, starts: 3 });
    expect(lexioSuper(true).multiplier).toBe(4);
    expect(lexioHyper(false).multiplier).toBe(5);
    expect(lexioTier(3, true).multiplier).toBe(6);
    expect(superSize(16)).toBe(barSize(16, 0));
    // HIPER LEXIO asks for the same bar again (its factor undoes the climb)
    expect(tierSize(3, 1, 16)).toBe(tierSize(2, 0, 16));
    // The era's growth of the bar stops at ×1 for the steps
    const late = { comboWindowMs: 5000, barFactor: 1.6, refillFactor: 1.3 };
    expect(tierSize(2, 0, 16, 1, late)).toBe(tierSize(2, 0, 16));
    expect(tierSize(2, 0, 16, 1, { ...late, barFactor: 0.6 })).toBe(Math.round(0.6 * tierSize(2, 0, 16)));
    // Each climb in the level makes the next one bigger
    expect(tierSize(2, 1, 16)).toBeGreaterThan(tierSize(2, 0, 16));
  });

  it("goes down a step when a step's clock runs out, then out; the bar charges again", () => {
    const hyper = { ...emptyLexio(), tier: 3, activeUntil: 10000, fills: 1, climbs: 2, superCharge: 9 };
    expect(lexioSettle(hyper, 9999)).toBe(hyper);
    expect(lexioSettle(hyper, 10000)).toMatchObject({ tier: 2, activeUntil: 17000, superCharge: 0 });
    expect(lexioSettle(hyper, 17000)).toMatchObject({ tier: 1, activeUntil: 24000 });
    expect(lexioSettle(hyper, 24000)).toMatchObject({ tier: 0 });
    // LEXIO LARGO: the way down lasts twice too
    expect(lexioSettle(hyper, 10000, { ...DEFAULT_LEXIO, msFactor: 2 }).activeUntil).toBe(24000);
    // Out of the ladder: the word charges the bar (the second one, bigger)
    const r = lexioOnWord(hyper, word(30000, 7));
    expect(r.state).toMatchObject({ tier: 0, charge: 7 });
    expect(lexioFill(r.state, 20)).toBeCloseTo(7 / barSize(20, 1));
  });

  it("MODO LEXIO: 10 s, ×1,5 before the goal and ×2 past it, two words' starts", () => {
    expect(lexioMode(false)).toEqual({ multiplier: 1.5, ms: 12000, starts: 4 });
    expect(lexioMode(true)).toEqual({ multiplier: 2, ms: 12000, starts: 4 });
  });

  it("shows how the shortest missing words start, without repeating letters", () => {
    const missing = ["CANTARES", "ROSA", "TACO", "CARTONES"];
    expect(pickWordStarts(missing, [], 2)).toEqual([
      { word: "ROSA", index: 0 },
      { word: "ROSA", index: 1 },
      { word: "TACO", index: 0 },
      { word: "TACO", index: 1 },
    ]);
    // ROSA's start already shown: the next ones; TACO's first letter is kept
    const shown = [
      { word: "ROSA", index: 0 },
      { word: "ROSA", index: 1 },
      { word: "TACO", index: 0 },
    ];
    expect(pickWordStarts(missing, shown, 2)).toEqual([
      { word: "TACO", index: 1 },
      { word: "CANTARES", index: 0 },
      { word: "CANTARES", index: 1 },
    ]);
  });
});

describe("hints and lightning", () => {
  it("never lands on a letter already on view (the gift letter's)", () => {
    // ROSA shows its R as a gift: a hint on ROSA is one of the other three
    const gift = [{ word: "ROSA", index: 0 }];
    for (let i = 0; i < 30; i++) {
      const h = pickHint(["ROSA"], gift, Math.random)!;
      expect(h.index).not.toBe(0);
    }
    // …and the word with fewer letters on view goes first
    for (let i = 0; i < 20; i++) expect(pickHint(["ROSA", "TACO"], gift, Math.random)!.word).toBe("TACO");
    expect(pickWordStarts(["ROSA"], gift, 1)).toEqual([{ word: "ROSA", index: 1 }]);
  });

  it("shows each cell once", () => {
    const a = [{ word: "ROSA", index: 0 }, { word: "TACO", index: 1 }];
    expect(uniqueHints(a)).toBe(a);
    expect(uniqueHints([...a, { word: "ROSA", index: 0 }])).toEqual(a);
  });

  it("shows a letter of a missing word that isn't shown yet", () => {
    const r = seeded(2);
    const shown = [{ word: "TACON", index: 0 }];
    for (let i = 0; i < 20; i++) {
      const h = pickHint(["TACON", "NORIA"], shown, r)!;
      expect(h.word).toBe("NORIA");
    }
    expect(pickHint([], [], r)).toBeNull();
  });

  it("never shows a banned letter (the hidden tile's, the fake one's)", () => {
    const banned = new Set(["a"]);
    for (let i = 0; i < 20; i++) {
      const h = pickHint(["CASA", "ALA"], [], Math.random, banned)!;
      expect(h.word[h.index]).not.toBe("A");
    }
    expect(pickHint(["ALA"], [{ word: "ALA", index: 1 }], Math.random, banned)).toBeNull();
    expect(allowedHints(pickFirstLetters(["ALA", "ROSA"], []), banned)).toEqual([{ word: "ROSA", index: 0 }]);
    // HIPER LEXIO: a word that already shows its first letter gets the next
    // one; a banned first letter, the one after it
    expect(pickFirstLetters(["ROSA", "TACO"], [{ word: "ROSA", index: 0 }])).toEqual([
      { word: "ROSA", index: 1 },
      { word: "TACO", index: 0 },
    ]);
    expect(pickFirstLetters(["ALA"], [], banned)).toEqual([{ word: "ALA", index: 1 }]);
  });

  it("strikes three times before the letters show (two if they show soon)", () => {
    // 34 s until the reveal: three slots of 9 s from 4 s to 31 s
    expect(lightningSchedule(34000)).toEqual([6500, 15500, 24500]);
    expect(lightningSchedule(21000)).toHaveLength(2);
    expect(lightningSchedule(9000)).toHaveLength(0);
    // never close to the reveal: the last one is over 3 s before it
    for (const reveal of [12000, 22000, 40000, 90000]) {
      const last = lightningSchedule(reveal).at(-1)!;
      expect(last + 4000).toBeLessThanOrEqual(reveal - 3000);
    }
  });

  it("warning, blackout, the letter; and when that changes", () => {
    const s = [6500, 15500, 24500];
    expect(lightningPhase(5000, s)).toBe("none");
    expect(lightningPhase(7000, s)).toBe("warn");
    expect(lightningPhase(8000, s)).toBe("blackout");
    expect(lightningPhase(10000, s)).toBe("letter");
    expect(lightningPhase(11000, s)).toBe("none");
    expect(lightningPhase(30000, s)).toBe("none");
    expect(nextLightningChange(0, s)).toBe(6500);
    expect(nextLightningChange(7000, s)).toBe(7500);
    expect(nextLightningChange(10000, s)).toBe(10500);
    expect(nextLightningChange(10500, s)).toBe(15500);
    expect(nextLightningChange(29000, s)).toBe(Infinity);
  });
});

describe("run (settleRound)", () => {
  const base = {
    letterPoints: 100,
    lexioExtra: 0,
    mechanics: 0,
    secondsLeft: 10,
    completionPct: 75,
    passed: true,
    isPerfect: false,
    gameTime: 90,
  };

  it("keeps every finished era: its levels and prize add up to the score with the open era", () => {
    let run = newRun();
    for (let level = 1; level <= 7; level++) run = settleRound(run, { ...base, level, onTime: true }).run;
    run = settleRound(run, { ...base, level: 8, passed: false }).run;
    expect(run.eras.map((e) => [e.era, e.levels])).toEqual([
      [1, 3],
      [2, 3],
    ]);
    const open = run.era.rounds.reduce((n, x) => n + x.score.total, 0);
    expect(run.eras.reduce((n, e) => n + e.rounds + e.points, 0) + open).toBe(run.score);
  });

  it("adds the round, grows the streak and takes 1 s", () => {
    const { run, outcome } = settleRound(newRun(), { ...base, level: 2, onTime: true });
    // 100 letters + 20 level + 11 speed (10 of 90 s) + 25 quality
    expect(outcome.points.total).toBe(156);
    expect(run.score).toBe(156);
    expect(run.streak).toBe(1);
    expect(outcome).toMatchObject({ streakBefore: 0, streakAfter: 1, streakWhy: "onTime" });
    // The multiplier comes at 3 in a row, and counts from the next level
    let r3 = { ...run, streak: 2 };
    const third = settleRound(r3, { ...base, level: 3, onTime: true });
    r3 = third.run;
    expect(r3).toMatchObject({ streak: 3, racha: 1.25, bestStreak: 3 });
    expect(third.outcome.points.racha).toBe(1);
    expect(settleRound(r3, { ...base, level: 4, onTime: true }).outcome.points.racha).toBe(1.25);
    expect(outcome.seconds).toBe(-1);
    expect(outcome.eraEnd).toBeNull();
  });

  it("ends the era at the threshold: era points, seconds, new era", () => {
    let run = newRun();
    for (let level = 1; level <= 2; level++) {
      run = settleRound(run, { ...base, level, completionPct: 95 }).run;
    }
    expect(run.era.roundsAt90).toBe(2);
    expect(run.era.secondsLost).toBe(2);
    const { run: after, outcome } = settleRound(run, { ...base, level: 3, completionPct: 95 });
    expect(outcome.eraEnd?.era).toBe(1);
    expect(outcome.eraEnd?.points).toBe(50);
    // The threshold: its level's second and the era's
    expect(outcome.eraEnd?.seconds).toBe(-1);
    expect(outcome.seconds).toBe(-2);
    // A perfect threshold: only the era's second; a perfect level: nothing
    const perfect = settleRound(run, { ...base, level: 3, isPerfect: true, completionPct: 100 });
    expect(perfect.outcome.eraEnd?.seconds).toBe(-1);
    expect(perfect.outcome.seconds).toBe(-1);
    expect(settleRound(newRun(), { ...base, level: 1, isPerfect: true, completionPct: 100 }).outcome.seconds).toBe(0);
    expect(after.era).toEqual({ roundsAt90: 0, lifeUsed: false, netUsed: false, secondsLost: 0, rounds: [] });
    expect(after.order).toEqual(run.order);
    // The era's end keeps its rounds
    expect(outcome.eraEnd?.rounds.map((x) => x.level)).toEqual([1, 2, 3]);
    expect(outcome.eraEnd?.rounds.every((x) => x.score.total > 0)).toBe(true);
  });

  it("gives a life at the end of era 5", () => {
    const run = { ...newRun(), lives: 0 };
    const { run: after, outcome } = settleRound(run, { ...base, level: 15 });
    expect(outcome.eraEnd?.lifeGained).toBe(true);
    expect(after.lives).toBe(1);
  });

  it("fails with a life: repeats, streak back to ×1", () => {
    const run = { ...newRun(), lives: 1, streak: 7, racha: 1.5 };
    const { run: after, outcome } = settleRound(run, { ...base, level: 17, passed: false, completionPct: 20 });
    expect(outcome.repeat).toBe(true);
    expect(outcome.gameOver).toBe(false);
    expect(after.lives).toBe(0);
    expect(after.racha).toBe(1);
    expect(after.streak).toBe(0);
    expect(after.era.lifeUsed).toBe(true);
    // A level played again scores nothing (only the try that passes it)
    expect(outcome.points.total).toBe(0);
  });

  it("keeps where the points came from", () => {
    let run = newRun();
    for (let level = 1; level <= 3; level++) {
      run = settleRound(run, { ...base, level, completionPct: 95, wordsFound: 6 }).run;
    }
    const tt = run.totals;
    const sum =
      tt.letters + tt.levels + tt.challenges + tt.speed + tt.quality + tt.thresholds + tt.eras + tt.racha;
    expect(sum).toBe(run.score);
    expect(tt.words).toBe(18);
    expect(tt.eras).toBe(50);
  });

  it("fails without lives: game over, no seconds", () => {
    const { outcome } = settleRound(newRun(), { ...base, level: 3, passed: false });
    expect(outcome.gameOver).toBe(true);
    expect(outcome.seconds).toBe(0);
  });
});

describe("era rules", () => {
  const solo = (seed: number) => ({ seed, room: false });
  const room = (seed: number) => ({ seed, room: true });

  it("brings the same rules to eras 1–10, alone and in rooms: the warm-up only one for", () => {
    expect(FIXED_ERA_RULES).toHaveLength(10);
    expect(LAST_FIXED_ERA).toBe(10);
    expect(eraRulesFor(1, solo(1))).toEqual({ good: ["quickHints"], bad: [] });
    expect(eraRulesFor(2, solo(1))).toEqual({ good: ["quickHints"], bad: ["nervousShuffle"] });
    // Hints through era 3; era 5 the first without them
    for (const era of [1, 2, 3, 4]) expect(eraRulesFor(era, solo(1)).bad).not.toContain("noHints");
    expect(eraRulesFor(5, solo(9))).toEqual({ good: ["lowAim", "tailwind"], bad: ["greedyClock", "noHints"] });
    for (let era = 1; era <= LAST_FIXED_ERA; era++) {
      const r = FIXED_ERA_RULES[era - 1];
      expect(eraRulesFor(era, room(era * 31))).toEqual(r);
      expect(eraRulesFor(era, solo(era * 17))).toEqual(r);
      const all = [...r.good, ...r.bad];
      expect(r.good.every((id) => ERA_RULES[id].kind === "good")).toBe(true);
      expect(r.bad.every((id) => ERA_RULES[id].kind === "bad")).toBe(true);
      expect(new Set(all).size).toBe(all.length);
      for (const [a, b] of CONFLICTS) expect(all.includes(a) && all.includes(b)).toBe(false);
      if (era >= NO_GAIN_FROM) expect(all.includes("perfectBonus")).toBe(false);
    }
    // RED is gone
    expect(ALL_ERA_RULES).not.toContain("safetyNet");
  });

  it("draws from era 11: two for and three or four against, nothing from the era before, nothing that clashes", () => {
    for (const key of [solo(3), solo(77), room(5), room(1234)]) {
      for (let era = LAST_FIXED_ERA + 1; era <= 60; era++) {
        const r = eraRulesFor(era, key);
        const before = eraRulesFor(era - 1, key);
        const all = [...r.good, ...r.bad];
        expect(r.good).toHaveLength(rulesCount(era).good);
        expect(r.bad).toHaveLength(rulesCount(era).bad);
        expect(all.some((id) => id === "perfectBonus" || id === "longWords")).toBe(false);
        expect(r.good.every((id) => ERA_RULES[id].kind === "good")).toBe(true);
        expect(r.bad.every((id) => ERA_RULES[id].kind === "bad")).toBe(true);
        expect(new Set(all).size).toBe(all.length);
        // RELOJ VORAZ always; CRISTAL except in eras ending in 3 or 7
        expect(r.bad).toContain("greedyClock");
        expect(r.bad.includes("glass")).toBe(era % 10 !== 3 && era % 10 !== 7);
        const fixed = forcedBad(era);
        expect(
          all.filter((id) => !fixed.includes(id)).some((id) => [...before.good, ...before.bad].includes(id)),
        ).toBe(false);
        for (const [a, b] of CONFLICTS) expect(all.includes(a) && all.includes(b)).toBe(false);
      }
    }
  });

  it("draws the same for the same seed (every screen of a room), others for others", () => {
    expect(eraRulesFor(12, solo(42))).toEqual(eraRulesFor(12, solo(42)));
    const key = rulesKeyFor(true, "ABCD", 1);
    expect(key).toEqual(rulesKeyFor(true, "ABCD", 999));
    expect(key.seed).toBe(hashSeed("ABCD"));
    expect(rulesKeyFor(false, "ABCD", 7)).toEqual({ seed: 7, room: false });
    const draws = new Set<string>();
    for (let seed = 1; seed < 40; seed++) draws.add(JSON.stringify(eraRulesFor(11, solo(seed))));
    expect(draws.size).toBeGreaterThan(8);
    // Every rule comes sometime
    const seen = new Set<string>();
    for (let seed = 1; seed < 60; seed++)
      for (let era = 1; era <= 20; era++) {
        const r = eraRulesFor(era, solo(seed));
        [...r.good, ...r.bad].forEach((id) => seen.add(id));
      }
    expect(seen.size).toBe(ALL_ERA_RULES.length);
  });

  it("folds into what they change", () => {
    expect(NO_ERA_EFFECTS).toMatchObject({
      autoHintMs: AUTO_HINT_MS,
      maxAutoHints: MAX_AUTO_HINTS,
      wordsPerHint: WORDS_PER_HINT,
      comboWindowMs: COMBO_WINDOW_MS,
      refillFactor: REFILL_FACTOR,
      roundLoss: 1,
      longWordLoss: 0,
      thresholdExtra: 6,
    });
    expect(eraEffectsFor(1, solo(1))).toMatchObject({ autoHintMs: 8000, maxAutoHints: 8 });
    // (the first eras without PISTAS RÁPIDAS: a hint every 12 s, 5 at most)
    expect(eraEffectsFor(4, solo(1))).toMatchObject({ autoHintMs: 12000, maxAutoHints: 5 });
    expect(eraEffectsFor(8, solo(1))).toMatchObject({ autoHintMs: AUTO_HINT_MS, maxAutoHints: MAX_AUTO_HINTS });
    // SIN PISTAS: none by time nor for words found (only MODO LEXIO's)
    expect(eraEffectsFor(5, solo(9))).toMatchObject({ maxAutoHints: 0, wordsPerHint: 0 });
    expect(eraEffectsFor(7, solo(1))).toMatchObject({ spareFromPct: 90 });
    expect(eraEffectsFor(2, solo(1))).toMatchObject({ autoHintMs: 8000, shuffleMs: 5000 });
    expect(eraEffectsFor(3, solo(1))).toMatchObject({ xDouble: true, barFactor: 0.8, comboWindowMs: 5000 });
    expect(eraEffectsFor(4, solo(1))).toMatchObject({ spyglass: true, longWordSeconds: 2, thresholdExtra: 12, roundLoss: 1, longWordLoss: 1 });
    expect(eraEffectsFor(5, solo(1))).toMatchObject({ goalDelta: -5, rachaStepFactor: 2, maxAutoHints: 0, safetyNet: false });
    expect(eraEffectsFor(9, solo(1))).toMatchObject({ noGain: false, lateReveal: true });
    // Era 10: no seconds back, but its LARGUITAS still gives them
    expect(eraEffectsFor(10, solo(1))).toMatchObject({ noGain: true, longWordSeconds: 2 });
    expect(eraEffectsFor(1, solo(1)).startHints).toBe(5);
    // The infinite era: levels cost 2 s (RELOJ VORAZ: 1 more without the longest word)
    for (let era = 6; era < 30; era++) {
      const e = eraEffectsFor(era, solo(5));
      const greedy = eraRulesFor(era, solo(5)).bad.includes("greedyClock");
      expect(e.roundLoss).toBe(2);
      expect(e.longWordLoss).toBe(greedy ? 1 : 0);
    }
    expect(eraEffectsFor(1, room(1))).toEqual(eraEffectsFor(1, solo(1)));
    expect(eraEffectsFor(10, solo(1))).toMatchObject({ wrongWordSeconds: 1 });
    expect(eraEffects({ good: ["secondFill"], bad: ["highThreshold", "stubborn"] })).toMatchObject({
      refillFactor: 1,
      thresholdExtra: 12,
      lateReveal: true,
    });
  });

  it("has a name and what it does in both languages", () => {
    for (const lang of [es, en]) {
      const rules = (lang as { arcade: { rules: Record<string, { name: string; desc: string }> } }).arcade.rules;
      for (const id of ALL_ERA_RULES) {
        expect(rules[id]?.name).toBeTruthy();
        expect(rules[id]?.desc).toBeTruthy();
      }
    }
  });

  it("moves the goal with how many play: alone −5, two as is, three +2, four or more +5", () => {
    expect([1, 2, 3, 4, 8].map(groupGoalDelta)).toEqual([-5, 0, 2, 5, 5]);
  });

  it("moves the goal (MIRA BAJA, UMBRAL ALTO)", () => {
    expect(goalPct(10, -5)).toBe(objectivePct(10) - 5);
    expect(goalPct(12, -5)).toBe(objectivePct(12) - 5);
    expect(goalPct(15, 0, 12)).toBe(objectivePct(15) + 6);
    // (UMBRAL ALTO never past the ceiling)
    expect(goalPct(33, 0, 12)).toBe(80);
    expect(goalPct(2)).toBe(objectivePct(2));
    // Through the mode (alone: era 5 is MIRA BAJA's, and alone 5 lower)
    const ctx = { language: "es", difficulty: "medium" as const };
    expect(arcadeMode.levelConfig(13, ctx).objectivePct).toBe(objectivePct(13) - 5 - 5);
    expect(arcadeMode.levelConfig(7, ctx).shuffleIntervalMs).toBe(SHUFFLE_INTERVAL);
    // (era 2, BARAJADO NERVIOSO: every 5 s)
    expect(arcadeMode.levelConfig(4, ctx).shuffleIntervalMs).toBe(5000);
  });

  it("tunes the LEXIO bar (BARRA PESADA, TERCERA CARGA, COMBO LARGO, LEXIO LARGO)", () => {
    expect(barSize(16, 0, 1, 1.5)).toBe(Math.round(barSize(16, 0) * 1.5));
    const word = (at: number) => ({ at, length: 7, usesX: false, boardWords: 20 });
    const tuning = { comboWindowMs: 8000, barFactor: 1, refillFactor: 1 };
    let s = emptyLexio();
    for (let i = 1; i <= 20; i++) s = lexioOnWord(s, word(i * 7000), tuning).state;
    // 7 s apart: a combo with 8 s, not with 5
    expect(s.combo).toBeGreaterThan(1);
    expect(lexioOnWord({ ...emptyLexio(), lastWordAt: 0, combo: 1 }, word(7000)).state.combo).toBe(1);
    expect(lexioMode(false, 2).ms).toBe(24000);
  });
});

describe("run with the era's rules", () => {
  const base = {
    letterPoints: 100,
    lexioExtra: 0,
    mechanics: 0,
    secondsLeft: 10,
    completionPct: 75,
    passed: true,
    isPerfect: false,
    gameTime: 90,
  };
  const fx = (over: Partial<EraEffects>): EraEffects => ({ ...NO_ERA_EFFECTS, ...over });

  it("RED: the era's first failed level again, no life spent, the streak stays; the second, as always", () => {
    const run = { ...newRun(), lives: 1, streak: 6, racha: 1.5 };
    const effects = fx({ safetyNet: true });
    const first = settleRound(run, { ...base, level: 13, passed: false, completionPct: 20, effects });
    expect(first.outcome).toMatchObject({ repeat: true, netUsed: true, gameOver: false });
    expect(first.run).toMatchObject({ lives: 1, streak: 6, racha: 1.5, livesUsed: 0 });
    expect(first.run.era.netUsed).toBe(true);
    expect(first.run.era.lifeUsed).toBe(false);
    expect(first.outcome.eraEnd).toBeNull();
    // Again in the same era: the life now
    const second = settleRound(first.run, { ...base, level: 13, passed: false, completionPct: 20, effects });
    expect(second.outcome).toMatchObject({ repeat: true, netUsed: false });
    expect(second.run).toMatchObject({ lives: 0, streak: 0, racha: 1 });
    // And without lives, the end
    const third = settleRound(second.run, { ...base, level: 13, passed: false, effects });
    expect(third.outcome.gameOver).toBe(true);
  });

  it("the long word counts on thresholds only", () => {
    const run = { ...newRun(), streak: 2 };
    expect(settleRound(run, { ...base, level: 6, onTime: true, longWord: true }).run.streak).toBe(4);
    expect(settleRound(run, { ...base, level: 5, onTime: true, longWord: true }).run.streak).toBe(3);
    expect(settleRound(run, { ...base, level: 6, onTime: true, longWord: true }).outcome.longWord).toBe(true);
  });

  it("RACHA CONGELADA keeps the streak; a life spent still takes it to 0", () => {
    const effects = fx({ rachaFrozen: true });
    const run = { ...newRun(), streak: 4, racha: 1.25, lives: 1 };
    expect(settleRound(run, { ...base, level: 10, onTime: true, effects }).run.streak).toBe(4);
    expect(settleRound(run, { ...base, level: 10, onTime: false, effects }).run.streak).toBe(4);
    expect(settleRound(run, { ...base, level: 10, passed: false, effects }).run.streak).toBe(0);
  });

  it("VIENTO A FAVOR doubles the streak's step", () => {
    const run = newRun();
    expect(settleRound(run, { ...base, level: 7, onTime: true, effects: fx({ rachaStepFactor: 2 }) }).run.streak).toBe(2);
  });

  it("RELOJ VORAZ: 1 s more without the longest word; PERFECTO PREMIADO: as perfect from 90 %", () => {
    const greedy = fx({ longWordLoss: 1 });
    expect(settleRound(newRun(), { ...base, level: 7, effects: greedy }).outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 7, longestFound: true, effects: greedy }).outcome.seconds).toBe(-1);
    const spare = settleRound(newRun(), { ...base, level: 7, completionPct: 92, effects: fx({ spareFromPct: 90 }) });
    expect(spare.outcome.seconds).toBe(0);
    // The infinite era: 2 s a level, 1 s a perfect one; 3 s and 2 s the threshold
    const inf = fx({ roundLoss: 2 });
    expect(settleRound(newRun(), { ...base, level: 19, effects: inf }).outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 19, isPerfect: true, effects: inf }).outcome.seconds).toBe(-1);
    expect(settleRound(newRun(), { ...base, level: 21, effects: inf }).outcome.seconds).toBe(-3);
    expect(settleRound(newRun(), { ...base, level: 21, isPerfect: true, effects: inf }).outcome.seconds).toBe(-2);
  });

  it("SIN PROPINA: no speed points; RELOJ GENEROSO: the round's clock is longer", () => {
    const tip = settleRound(newRun(), { ...base, level: 7, secondsLeft: 45, effects: fx({ noSpeed: true }) });
    expect(tip.outcome.points.speed).toBe(0);
    const spare = settleRound(newRun(), { ...base, level: 4, gameTime: 72, secondsLeft: 40, effects: fx({ extraSeconds: 8 }) });
    expect(spare.outcome.roundTime).toBe(80);
    expect(spare.outcome.points.speed).toBe(50);
    // The clock it carries on doesn't keep them
    expect(spare.outcome.seconds).toBe(-1);
  });
});
