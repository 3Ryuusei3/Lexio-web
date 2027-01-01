import { newRun, settleRound } from "./run";
import { describe, expect, it } from "vitest";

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
  mechanicsCount,
  newChallengeOrder,
  newMechanicAt,
  objectivePct,
  perfectHintsFor,
  secondsAfterRound,
  unlockedMechanics,
} from "./eras";
import useArcadeStore from "../../store/useArcadeStore";
import { PERFECT_SHARE, SCORE_GROUPS, groupPoints, qualityBonus, roundScore, speedPoints } from "./scoring";
import { GOLDEN_MIN_LEN, goldenWordsOf } from "../golden";
import {
  ALL_ERA_RULES,
  CONFLICTS,
  ERA_RULES,
  FIXED_ERA_RULES,
  LAST_FIXED_ERA,
  NO_ERA_EFFECTS,
  DRAWN_RULES,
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
  MAX_AUTO_HINTS,
  MODE_HINTS,
  allowedHints,
  boardCharge,
  emptyLexio,
  lexioFill,
  lexioMark,
  lexioMarks,
  lexioMultiplier,
  lexioOnWord,
  quickFill,
  lexioShares,
  lexioStarts,
  lightningPhase,
  lightningSchedule,
  neverWhole,
  nextLightningChange,
  pickHint,
  pickStartHint,
  pickWordStarts,
  uniqueHints,
  wordCharge,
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
  it("costs 1 s every level, a perfect one too, never below 40 s", () => {
    expect(secondsAfterRound(70)).toBe(-1);
    expect(secondsAfterRound(40)).toBe(0);
    expect(levelCost()).toBe(1);
    // (the infinite era: 2 s)
    expect(levelCost(2)).toBe(2);
    expect(payClock(80, 2)).toBe(-2);
    expect(payClock(41, 2)).toBe(-1);
    expect(payClock(40, 1)).toBe(0);
    expect(arcadeMode.levelsToAdvance(100)).toBe(1);
  });
});

describe("points", () => {
  it("adds up a round like the designs (level 12 → 350)", () => {
    const r = {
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
    };
    expect(roundScore(r)).toMatchObject({ letters: 84, level: 120, challenges: 25, speed: 36, quality: 25, challenge: 60, perfect: 0, total: 350 });
    // The perfect prize: 15 % of the letters
    expect(roundScore({ ...r, perfectPrize: true })).toMatchObject({ perfect: Math.round(84 * PERFECT_SHARE), total: 363 });
    // The golden word's extra is part of the letters (a line of its own)
    expect(roundScore({ ...r, goldenExtra: 20 })).toMatchObject({ golden: 20, letters: 84, total: 350 });
  });

  it("weighs speed like the letters", () => {
    expect(speedPoints(80, 45, 90)).toBe(40);
    expect(speedPoints(80, 90, 90)).toBe(80);
    expect(speedPoints(80, 0, 90)).toBe(0);
  });

  it("gives the quality bonus by %", () => {
    expect([69, 70, 90, 100].map(qualityBonus)).toEqual([0, 25, 60, 150]);
  });

  it("picks golden words: the same for the same board, not the longest, 5+ letters, never all", () => {
    const words = ["casa", "cosa", "saco", "cocas", "sacos", "ocasos", "cascos", "acosos"];
    const [g] = goldenWordsOf(words);
    expect(goldenWordsOf([...words].reverse())).toEqual([g]);
    expect(g.length).toBeGreaterThanOrEqual(GOLDEN_MIN_LEN);
    expect(g.length).toBeLessThan(6);
    // Three: the two 5-letter ones first, then a shorter one
    const three = goldenWordsOf(words, 3);
    expect(three).toHaveLength(3);
    expect(new Set(three).size).toBe(3);
    expect(three.slice(0, 2).sort()).toEqual(["cocas", "sacos"]);
    expect(three[2]).toHaveLength(4);
    expect(goldenWordsOf(["casa", "cosa"], 5)).toHaveLength(1);
    expect(goldenWordsOf([])).toEqual([]);
  });
});

describe("LEXIO bar", () => {
  // A board of 12 words, 60 letters
  const board = Array.from({ length: 12 }, () => "CASAS");
  const marks = lexioMarks(boardCharge(board));

  it("asks for 35 % of the board's letters, and 60 %", () => {
    expect(marks).toEqual({ mode: 21, super: 36 });
    expect(lexioMark(marks)).toBeCloseTo(21 / 36);
    // (rooms: everyone fills it, and they find nearly everything)
    expect(lexioShares(2)).toEqual({ mode: 0.35, super: 0.6 });
    expect(lexioMarks(60, 3)).toEqual({ mode: 27, super: 42 });
    expect(lexioMarks(60, 8)).toEqual({ mode: 33, super: 45 });
    // …and whatever asks for more, never for the whole board
    expect(lexioMarks(60, 8, { barFactor: 1.6 })).toEqual({ mode: 51, super: 57 });
  });

  it("fills with each word's letters, never goes down and stays till the end", () => {
    let s = emptyLexio();
    const ups: [number, number][] = [];
    board.forEach((w, i) => {
      const r = lexioOnWord(s, wordCharge(w.length), marks);
      expect(r.state.charge).toBeGreaterThan(s.charge);
      expect(r.state.tier).toBeGreaterThanOrEqual(s.tier);
      if (r.tierUp) ups.push([i + 1, r.tierUp]);
      s = r.state;
    });
    expect(ups).toEqual([[5, 1], [8, 2]]);
    expect(lexioFill(s, marks)).toBe(1);
    // A single word may pass both
    expect(lexioOnWord({ charge: 20, tier: 0 }, 18, marks)).toMatchObject({ tierUp: 2, climbed: 2 });
    expect(lexioOnWord({ charge: 20, tier: 0 }, 5, marks)).toMatchObject({ tierUp: 1, climbed: 1 });
  });

  it("a word within 6 s of the same player's last one fills half as much again (COMBO)", () => {
    expect(quickFill(undefined, 1000)).toBe(1);
    expect(quickFill(1000, 7000)).toBe(1.5);
    expect(quickFill(1000, 7001)).toBe(1);
  });

  it("multiplies ×2 and ×3, whatever the goal; SÚPER LEXIO shows three starts", () => {
    expect([0, 1, 2, 3].map((tier) => lexioMultiplier(tier))).toEqual([1, 2, 3, 3]);
    expect(lexioMultiplier(2, [2.5, 3.5])).toBe(3.5);
    expect([lexioStarts(1), lexioStarts(2)]).toEqual([0, 3]);
  });

  it("the golden words and the X tile's fill it twice, on the board's count too", () => {
    expect(wordCharge(5, true)).toBe(10);
    expect(boardCharge(["ROSA", "TACO"], (w) => w === "ROSA")).toBe(12);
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
    expect(allowedHints([{ word: "ALA", index: 0 }, { word: "ROSA", index: 0 }], banned)).toEqual([{ word: "ROSA", index: 0 }]);
  });

  it("never finishes a word: one letter is always left to find", () => {
    const three = [0, 1, 2].map((index) => ({ word: "ROSA", index }));
    expect(pickHint(["ROSA"], three, Math.random)).toBeNull();
    expect(pickStartHint(["ROSA"], three, Math.random)).toBeNull();
    expect(pickWordStarts(["ROSA"], three, 2)).toEqual([]);
    expect(pickWordStarts(["ROSA"], [{ word: "ROSA", index: 2 }, { word: "ROSA", index: 3 }], 1)).toHaveLength(1);
    // …nor two sources together
    const all = [...three, { word: "ROSA", index: 3 }, { word: "TACO", index: 0 }];
    expect(neverWhole(all)).toEqual([...three, { word: "TACO", index: 0 }]);
    expect(neverWhole(three)).toBe(three);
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
    for (let level = 1; level <= 7; level++) run = settleRound(run, { ...base, level }).run;
    run = settleRound(run, { ...base, level: 8, passed: false }).run;
    expect(run.eras.map((e) => [e.era, e.levels])).toEqual([
      [1, 3],
      [2, 3],
    ]);
    const open = run.era.rounds.reduce((n, x) => n + x.score.total, 0);
    expect(run.eras.reduce((n, e) => n + e.rounds + e.points, 0) + open).toBe(run.score);
  });

  it("keeps the perfect levels (their star on the map), not the failed ones", () => {
    let run = newRun();
    run = settleRound(run, { ...base, level: 1, isPerfect: true, completionPct: 100 }).run;
    run = settleRound(run, { ...base, level: 2, isPerfect: false }).run;
    run = settleRound(run, { ...base, level: 3, isPerfect: true, completionPct: 100 }).run;
    expect(run.perfectLevels).toEqual([1, 3]);
    // (a game saved before: none yet)
    const old = settleRound({ ...run, perfectLevels: undefined }, { ...base, level: 4, isPerfect: false });
    expect(old.run.perfectLevels ?? []).toEqual([]);
  });

  it("adds the round and takes 1 s", () => {
    const { run, outcome } = settleRound(newRun(), { ...base, level: 2 });
    // 100 letters + 20 level + 11 speed (10 of 90 s) + 25 quality
    expect(outcome.points.total).toBe(156);
    expect(run.score).toBe(156);
    expect(outcome.seconds).toBe(-1);
    expect(outcome.eraEnd).toBeNull();
    expect(outcome.perfectPrize).toBe(false);
    expect(run.perfectNext).toBe(false);
  });

  it("a perfect level: 15 % of its letters and word starts on the next one, but its second all the same", () => {
    const { run, outcome } = settleRound(newRun(), { ...base, level: 2, isPerfect: true, completionPct: 100 });
    expect(outcome.perfectPrize).toBe(true);
    expect(outcome.points.perfect).toBe(Math.round(100 * PERFECT_SHARE));
    expect(run.perfectNext).toBe(true);
    expect(run.totals.perfect).toBe(15);
    expect(outcome.seconds).toBe(-1);
    expect(perfectHintsFor(12)).toBe(2);
    expect(perfectHintsFor(24)).toBe(6);
  });

  it("the golden word's extra counts in the letters, with its own line", () => {
    const { outcome } = settleRound(newRun(), { ...base, level: 2, letterPoints: 130, goldenExtra: 30 });
    expect(outcome.points).toMatchObject({ letters: 130, golden: 30 });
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
    // A perfect threshold too (a perfect level costs its second)
    const perfect = settleRound(run, { ...base, level: 3, isPerfect: true, completionPct: 100 });
    expect(perfect.outcome.eraEnd?.seconds).toBe(-1);
    expect(perfect.outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 1, isPerfect: true, completionPct: 100 }).outcome.seconds).toBe(-1);
    expect(after.era).toEqual({ roundsAt90: 0, lifeUsed: false, netUsed: false, secondsLost: 0, rounds: [] });
    expect(after.order).toEqual(run.order);
    // The era's end keeps its rounds
    expect(outcome.eraEnd?.rounds.map((x) => x.level)).toEqual([1, 2, 3]);
    expect(outcome.eraEnd?.rounds.every((x) => x.score.total > 0)).toBe(true);
  });

  it("no era gives a life (not even era 5)", () => {
    for (const level of [15, 45]) {
      const { run: after, outcome } = settleRound({ ...newRun(), lives: 0 }, { ...base, level });
      expect(outcome.eraEnd?.lifeGained).toBe(false);
      expect(after.lives).toBe(0);
    }
  });

  it("fails with a life: repeats", () => {
    const run = { ...newRun(), lives: 1 };
    const { run: after, outcome } = settleRound(run, { ...base, level: 17, passed: false, completionPct: 20 });
    expect(outcome.repeat).toBe(true);
    expect(outcome.gameOver).toBe(false);
    expect(after.lives).toBe(0);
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
      tt.letters + tt.levels + tt.challenges + tt.speed + tt.quality + tt.thresholds + tt.eras + (tt.perfect ?? 0);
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

  it("brings the same rules to eras 1–10, alone and in rooms: none in era 1, one and one to era 5, two and two after", () => {
    expect(FIXED_ERA_RULES).toHaveLength(10);
    expect(LAST_FIXED_ERA).toBe(10);
    expect(eraRulesFor(1, solo(1))).toEqual({ good: [], bad: [] });
    expect(eraRulesFor(2, solo(1))).toEqual({ good: ["goldTile"], bad: ["nervousShuffle"] });
    expect(eraRulesFor(4, solo(1))).toEqual({ good: ["safeClock"], bad: ["heavyBar"] });
    expect(eraRulesFor(5, solo(9))).toEqual({ good: ["lowAim"], bad: ["noHints"] });
    for (let era = 2; era <= LAST_FIXED_ERA; era++) {
      const r = FIXED_ERA_RULES[era - 1];
      const n = era <= 5 ? 1 : 2;
      expect([r.good.length, r.bad.length]).toEqual([n, n]);
    }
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

  it("draws from era 11: two for and two against, nothing from the era before, nothing that clashes", () => {
    for (const key of [solo(3), solo(77), room(5), room(1234)]) {
      for (let era = LAST_FIXED_ERA + 1; era <= 60; era++) {
        const r = eraRulesFor(era, key);
        const before = eraRulesFor(era - 1, key);
        const all = [...r.good, ...r.bad];
        expect(r.good).toHaveLength(DRAWN_RULES.good);
        expect(r.bad).toHaveLength(DRAWN_RULES.bad);
        expect(all.some((id) => id === "safeClock")).toBe(false);
        // (no RELOJ GENEROSO after era 10)
        expect(all.includes("spareTime")).toBe(false);
        expect(r.good.every((id) => ERA_RULES[id].kind === "good")).toBe(true);
        expect(r.bad.every((id) => ERA_RULES[id].kind === "bad")).toBe(true);
        expect(new Set(all).size).toBe(all.length);
        // CRISTAL except in eras ending in 3 or 7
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
      barFactor: 1,
      barStart: 0,
      modeHints: MODE_HINTS,
      roundLoss: 1,
      longWordLoss: 0,
      thresholdExtra: 6,
    });
    // Eras 1–2: PISTAS RÁPIDAS's hints as the base; 3–4: every 12 s, 5 at most
    expect(eraEffectsFor(7, solo(1)).goldenWords).toBe(1);
    expect(eraEffectsFor(1, solo(1))).toMatchObject({ startHints: 5, autoHintMs: 8000, maxAutoHints: 8, longWordLoss: 0 });
    expect(eraEffectsFor(2, solo(1))).toMatchObject({ autoHintMs: 8000, shuffleMs: 5000, xDouble: true });
    expect(eraEffectsFor(3, solo(1))).toMatchObject({ startHints: 0, autoHintMs: 12000, maxAutoHints: 5, spyglass: true, thresholdExtra: 12, longWordLoss: 1 });
    expect(eraEffectsFor(4, solo(1))).toMatchObject({ safeClockPct: 90, startHintsOnly: false });
    // From era 5: word starts every 20 s, 3 at most; POCAS PISTAS: 30 s, 2, one every 5 words
    expect(eraEffectsFor(5, solo(9))).toMatchObject({ goalDelta: -5, autoHintMs: 30000, maxAutoHints: 2, wordsPerHint: 5, startHintsOnly: true });
    expect(eraEffectsFor(6, solo(1))).toMatchObject({ startHints: 5, autoHintMs: 8000, maxAutoHints: 8, barStart: 0.2, wrongWordSeconds: 1 });
    expect(eraEffectsFor(7, solo(1))).toMatchObject({ spareFromPct: 90, maxAutoHints: 2 });
    expect(eraEffectsFor(8, solo(1))).toMatchObject({ autoHintMs: 15000, maxAutoHints: 4, startHintsOnly: true, goldenWords: 3, lateReveal: true });
    expect(eraEffectsFor(9, solo(1))).toMatchObject({ noGain: false, xDouble: true });
    expect(eraEffectsFor(10, solo(1))).toMatchObject({ noGain: true, goalDelta: -5 });
    // Hints never stop: never none by time nor for words found
    for (let era = 1; era < 40; era++) {
      const e = eraEffectsFor(era, solo(era));
      expect(e.maxAutoHints).toBeGreaterThan(0);
      expect(e.wordsPerHint).toBeGreaterThan(0);
    }
    // The infinite era: levels cost 2 s, 1 more without the longest word
    for (let era = 6; era < 30; era++) {
      const e = eraEffectsFor(era, solo(5));
      expect(e.roundLoss).toBe(2);
      expect(e.longWordLoss).toBe(1);
    }
    expect(eraEffectsFor(1, room(1))).toEqual(eraEffectsFor(1, solo(1)));
    expect(eraEffects({ good: ["secondFill"], bad: ["highThreshold", "stubborn"] })).toMatchObject({
      barStart: 0.2,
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

  it("tunes the LEXIO bar (BARRA PESADA, PRECARGA, CARGA LARGA, CARGA CORTA, DOBLE PISTA)", () => {
    const fx = eraEffects({ good: ["longCombo", "secondFill", "longLexio"], bad: ["heavyBar", "shortCombo"] });
    expect(fx).toMatchObject({ barFactor: 1.2, longFill: 2, shortFill: 0.5, barStart: 0.2, modeHints: 2 });
    const tuning = { barFactor: fx.barFactor, longFill: fx.longFill, shortFill: fx.shortFill, start: fx.barStart };
    expect(lexioMarks(100, 1, tuning)).toEqual({ mode: 42, super: 72 });
    expect(emptyLexio(lexioMarks(100, 1, tuning), tuning)).toEqual({ charge: 14, tier: 0 });
    expect([4, 5, 6, 8].map((n) => wordCharge(n, false, tuning))).toEqual([2, 5, 12, 16]);
    // (never in MODO LEXIO from the start)
    expect(emptyLexio({ mode: 20, super: 90 }, { barFactor: 1, start: 0.6 }).charge).toBe(19);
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

  it("RED: the era's first failed level again, no life spent; the second, as always", () => {
    const run = { ...newRun(), lives: 1 };
    const effects = fx({ safetyNet: true });
    const first = settleRound(run, { ...base, level: 13, passed: false, completionPct: 20, effects });
    expect(first.outcome).toMatchObject({ repeat: true, netUsed: true, gameOver: false });
    expect(first.run).toMatchObject({ lives: 1, livesUsed: 0 });
    expect(first.run.era.netUsed).toBe(true);
    expect(first.run.era.lifeUsed).toBe(false);
    expect(first.outcome.eraEnd).toBeNull();
    // Again in the same era: the life now
    const second = settleRound(first.run, { ...base, level: 13, passed: false, completionPct: 20, effects });
    expect(second.outcome).toMatchObject({ repeat: true, netUsed: false });
    expect(second.run).toMatchObject({ lives: 0 });
    // And without lives, the end
    const third = settleRound(second.run, { ...base, level: 13, passed: false, effects });
    expect(third.outcome.gameOver).toBe(true);
  });

  it("RELOJ VORAZ: 1 s more without the longest word (not a perfect one); PERFECTO PREMIADO: the prize from 90 %", () => {
    const greedy = fx({ longWordLoss: 1 });
    expect(settleRound(newRun(), { ...base, level: 7, effects: greedy }).outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 7, longestFound: true, effects: greedy }).outcome.seconds).toBe(-1);
    expect(settleRound(newRun(), { ...base, level: 7, isPerfect: true, effects: greedy }).outcome.seconds).toBe(-1);
    const spare = settleRound(newRun(), { ...base, level: 7, completionPct: 92, effects: fx({ spareFromPct: 90 }) });
    expect(spare.outcome).toMatchObject({ perfectPrize: true, seconds: -1 });
    expect(spare.outcome.points.perfect).toBe(15);
    expect(spare.run.perfectNext).toBe(true);
    // The infinite era: 2 s a level, a perfect one too; 3 s the threshold
    const inf = fx({ roundLoss: 2 });
    expect(settleRound(newRun(), { ...base, level: 19, effects: inf }).outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 19, isPerfect: true, effects: inf }).outcome.seconds).toBe(-2);
    expect(settleRound(newRun(), { ...base, level: 21, effects: inf }).outcome.seconds).toBe(-3);
  });

  it("RELOJ A SALVO: a level at 90 % or more costs no seconds (its threshold neither)", () => {
    const safe = fx({ safeClockPct: 90, longWordLoss: 1 });
    expect(settleRound(newRun(), { ...base, level: 10, completionPct: 91, effects: safe }).outcome).toMatchObject({ seconds: 0, clockSaved: true });
    expect(settleRound(newRun(), { ...base, level: 12, completionPct: 91, effects: safe }).outcome.seconds).toBe(0);
    expect(settleRound(newRun(), { ...base, level: 10, completionPct: 89, effects: safe }).outcome).toMatchObject({ seconds: -2, clockSaved: false });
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

describe("the era's table groups", () => {
  it("add up to the level's total, with every kind of points", () => {
    const s = roundScore({
      level: 6,
      letterPoints: 200,
      lexioExtra: 90,
      goldExtra: 30,
      goldenExtra: 12,
      mechanics: 2,
      secondsLeft: 33,
      roundSeconds: 80,
      completionPct: 100,
      challengePoints: 0,
      threshold: true,
      passed: true,
      perfectPrize: true,
    });
    expect(SCORE_GROUPS.reduce((n, g) => n + groupPoints(g, s), 0)).toBe(s.total);
    expect(SCORE_GROUPS.every((g) => g.parts.every((x) => x.of(s) > 0))).toBe(true);
  });
});
