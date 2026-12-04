import { newRun, settleRound } from "./run";
import { describe, expect, it } from "vitest";

import arcadeMode, { activeMechanics, arcadeBoardSpec, mechanicsFrom } from ".";
import {
  drawArcadeMechanics,
  eraEndSeconds,
  eraOf,
  isThreshold,
  levelInEra,
  livesAfterEra,
  mechanicsCount,
  mechanicsRange,
  objectivePct,
  secondsAfterRound,
  unlockedMechanics,
} from "./eras";
import { fmtRacha, nextRacha, qualityBonus, roundScore, speedPoints } from "./scoring";
import {
  MAX_FILLS,
  barSize,
  emptyLexio,
  lexioMode,
  lexioOnWord,
  lightningPhase,
  nextLightningChange,
  pickHint,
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

  it("unlocks the challenges in pairs, all of them by level 13", () => {
    expect(unlockedMechanics(3)).toEqual([]);
    expect(unlockedMechanics(4)).toEqual(["still", "mirrored"]);
    expect(unlockedMechanics(7)).toEqual(["still", "mirrored", "dark", "lightning"]);
    expect(unlockedMechanics(10)).toHaveLength(6);
    expect(unlockedMechanics(13)).toHaveLength(7);
    expect(unlockedMechanics(99)).toHaveLength(7);
  });

  it("keeps the warm-up easy, then one point per level up to 75 %, more on thresholds", () => {
    expect([1, 2, 3].map(objectivePct)).toEqual([20, 24, 28]);
    expect(objectivePct(4)).toBe(33);
    expect(objectivePct(11)).toBe(40);
    expect(objectivePct(6)).toBe(35 + 6);
    expect(objectivePct(46)).toBe(75);
    expect(objectivePct(61)).toBe(75);
    expect(objectivePct(60)).toBe(81);
  });
});

describe("challenges per level", () => {
  it("draws none in the warm-up and up to 3 in the infinite era", () => {
    const r = seeded(7);
    for (let l = 1; l <= 3; l++) expect(drawArcadeMechanics(l, [], r)).toEqual([]);
    for (let l = 4; l <= 60; l++) {
      const m = drawArcadeMechanics(l, [], r);
      expect(m.length).toBeLessThanOrEqual(3);
      expect(new Set(m).size).toBe(m.length);
      expect(m.every((k) => unlockedMechanics(l).includes(k))).toBe(true);
    }
    expect(mechanicsCount(45)).toBe(3);
    // The era end tells how many: it agrees with the draw
    for (let l = 1; l <= 40; l++) {
      const [lo, hi] = mechanicsRange(eraOf(l));
      for (const x of [0.1, 0.9]) {
        const n = mechanicsCount(l, () => x);
        expect(n).toBeGreaterThanOrEqual(lo);
        expect(n).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("always brings the era's new challenge on its first level", () => {
    for (let seed = 1; seed < 40; seed++) {
      const era3 = drawArcadeMechanics(7, [], seeded(seed));
      expect(era3.some((k) => k === "dark" || k === "lightning")).toBe(true);
      expect(drawArcadeMechanics(13, [], seeded(seed))).toContain("first");
    }
  });

  it("shows both of an era's new challenges by its second level", () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = seeded(seed);
      const first = drawArcadeMechanics(4, [], r);
      const second = drawArcadeMechanics(5, first, r);
      expect(new Set([...first, ...second])).toEqual(new Set(["still", "mirrored"]));
    }
  });

  it("brings the era's new challenge almost always in its era", () => {
    const r = seeded(3);
    let hits = 0;
    for (let i = 0; i < 400; i++) if (drawArcadeMechanics(14, [], r).includes("first")) hits++;
    expect(hits / 400).toBeGreaterThan(0.75);
  });

  it("rotates: prefers what the previous level didn't have", () => {
    const r = seeded(11);
    let repeated = 0;
    for (let i = 0; i < 200; i++) {
      const m = drawArcadeMechanics(32, ["first", "still"], r).filter((k) => k !== "first");
      if (m.includes("still")) repeated++;
    }
    expect(repeated).toBe(0);
  });

  it("goes through the mode's drawMechanics", () => {
    const m = arcadeMode.drawMechanics!(13, mechanicsFrom([]), seeded(5));
    expect(activeMechanics(m)).toContain("first");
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
  it("takes 1 s after a round that isn't perfect, never below 40 s", () => {
    expect(secondsAfterRound(false, 70)).toBe(-1);
    expect(secondsAfterRound(true, 70)).toBe(0);
    expect(secondsAfterRound(false, 40)).toBe(0);
    expect(arcadeMode.levelsToAdvance(100)).toBe(1);
  });

  it("ends an era with −2 s and a bonus, but the era always takes 1 s or more", () => {
    // 2 rounds at 90 % and no life used: +3, but +2 at most
    expect(eraEndSeconds({ roundsAt90: 2, lifeUsed: false, secondsLostInRounds: 4, gameTime: 80 })).toBe(0);
    // All perfect (nothing lost): the bonus can't make the era give time
    expect(eraEndSeconds({ roundsAt90: 5, lifeUsed: false, secondsLostInRounds: 0, gameTime: 80 })).toBe(-1);
    expect(eraEndSeconds({ roundsAt90: 0, lifeUsed: true, secondsLostInRounds: 5, gameTime: 80 })).toBe(-2);
    // Never below the minimum
    expect(eraEndSeconds({ roundsAt90: 0, lifeUsed: true, secondsLostInRounds: 5, gameTime: 41 })).toBe(-1);
  });

  it("gives a life every 3 eras, one at most", () => {
    expect(livesAfterEra(2, 0)).toBe(0);
    expect(livesAfterEra(3, 0)).toBe(1);
    expect(livesAfterEra(6, 1)).toBe(1);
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

  it("grows the streak with every level passed, up to ×2, and resets it on a life", () => {
    // Passed: +0,05; 80 % or more: +0,1; perfect: +0,25
    expect(nextRacha(1, 40)).toBe(1.05);
    expect(nextRacha(1.3, 80)).toBe(1.4);
    expect(nextRacha(1.1, 100, false, true)).toBe(1.35);
    expect(nextRacha(1.95, 95)).toBe(2);
    expect(nextRacha(1.5, 95, true)).toBe(1);
    expect([1, 1.05, 1.3, 2].map(fmtRacha)).toEqual(["×1,0", "×1,05", "×1,3", "×2,0"]);
  });
});

describe("LEXIO bar", () => {
  const word = (at: number, length = 5, usesX = false) => ({ at, length, usesX, boardWords: 20 });

  it("charges with every word, more in combo and with the X tile", () => {
    let s = emptyLexio();
    ({ state: s } = lexioOnWord(s, word(0)));
    expect(s.charge).toBe(10);
    ({ state: s } = lexioOnWord(s, word(3000)));
    expect(s.charge).toBe(35);
    ({ state: s } = lexioOnWord(s, word(6000, 4)));
    expect(s.charge).toBe(53);
    ({ state: s } = lexioOnWord(s, word(20000, 6, true)));
    expect(s.combo).toBe(1);
    expect(s.charge).toBe(77);
  });

  it("fills at most twice, the second time costing more", () => {
    let s = emptyLexio();
    let fills = 0;
    let t = 0;
    for (let i = 0; i < 200; i++) {
      t += 2000;
      const r = lexioOnWord(s, word(t, 7));
      s = r.state;
      if (r.filled) fills++;
    }
    expect(fills).toBe(MAX_FILLS);
    expect(barSize(16, 1)).toBeGreaterThan(barSize(16, 0));
    expect(barSize(16, 0, 3)).toBe(Math.round(96 * 1.5));
    expect(barSize(4, 0)).toBe(45);
    expect(barSize(40, 0)).toBe(100);
  });

  it("doesn't charge during MODO LEXIO", () => {
    const s = { ...emptyLexio(), activeUntil: 10000, lastWordAt: 1000, combo: 3 };
    expect(lexioOnWord(s, word(2000)).state.charge).toBe(0);
  });

  it("MODO LEXIO gives more before the goal and multiplies more after it", () => {
    expect(lexioMode(false)).toEqual({ multiplier: 2, ms: 6000, hints: 4 });
    expect(lexioMode(true)).toEqual({ multiplier: 3, ms: 5000, hints: 4 });
  });
});

describe("hints and lightning", () => {
  it("shows a letter of a missing word that isn't shown yet", () => {
    const r = seeded(2);
    const shown = [{ word: "TACON", index: 0 }];
    for (let i = 0; i < 20; i++) {
      const h = pickHint(["TACON", "NORIA"], shown, r)!;
      expect(h.word).toBe("NORIA");
    }
    expect(pickHint([], [], r)).toBeNull();
  });

  it("strikes every 15 s: warning, blackout, the letter", () => {
    expect(lightningPhase(5000)).toBe("none");
    expect(lightningPhase(14500)).toBe("warn");
    expect(lightningPhase(15500)).toBe("blackout");
    expect(lightningPhase(17000)).toBe("letter");
    expect(lightningPhase(19000)).toBe("none");
    expect(lightningPhase(29500)).toBe("warn");
  });

  it("knows when the lightning's phase changes next", () => {
    expect(nextLightningChange(0)).toBe(14000);
    expect(nextLightningChange(14200)).toBe(15000);
    expect(nextLightningChange(15000)).toBe(16500);
    expect(nextLightningChange(16500)).toBe(18500);
    expect(nextLightningChange(18500)).toBe(29000);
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

  it("adds the round, grows the streak and takes 1 s", () => {
    const { run, outcome } = settleRound(newRun(), { ...base, level: 2 });
    // 100 letters + 20 level + 11 speed (10 of 90 s) + 25 quality
    expect(outcome.points.total).toBe(156);
    expect(run.score).toBe(156);
    expect(run.racha).toBe(1.05);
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
    // −2 + min(2, 3 + 2 − 1) = 0; the era: −3 + 0 = −3
    expect(outcome.eraEnd?.seconds).toBe(0);
    expect(outcome.seconds).toBe(-1);
    expect(after.era).toEqual({ roundsAt90: 0, lifeUsed: false, secondsLost: 0, rounds: [] });
    // The era's end keeps its rounds
    expect(outcome.eraEnd?.rounds.map((x) => x.level)).toEqual([1, 2, 3]);
    expect(outcome.eraEnd?.rounds.every((x) => x.points > 0)).toBe(true);
  });

  it("gives a life at the end of era 3", () => {
    const run = { ...newRun(), lives: 0 };
    const { run: after, outcome } = settleRound(run, { ...base, level: 9 });
    expect(outcome.eraEnd?.lifeGained).toBe(true);
    expect(after.lives).toBe(1);
  });

  it("fails with a life: repeats, streak back to ×1", () => {
    const run = { ...newRun(), lives: 1, racha: 1.5 };
    const { run: after, outcome } = settleRound(run, { ...base, level: 17, passed: false, completionPct: 20 });
    expect(outcome.repeat).toBe(true);
    expect(outcome.gameOver).toBe(false);
    expect(after.lives).toBe(0);
    expect(after.racha).toBe(1);
    expect(after.era.lifeUsed).toBe(true);
    // Letters still count (×1,5), nothing for passing
    expect(outcome.points.total).toBe(150);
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
