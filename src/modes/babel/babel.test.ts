import { describe, expect, it } from "vitest";

import {
  BASE_EFFECTS,
  CARDS,
  CARD_BY_ID,
  conflictsWith,
  babelWordPoints,
  computeEffects,
  drawChoice,
} from "./cards";
import {
  FLOORS,
  drawFloorMechanics,
  floorBoard,
  floorObjective,
  floorSpec,
  floorTime,
} from "./floors";
import { blackoutCount, bossPhase, BOSSES, ELITE_RULES, eliteRules } from "./bosses";
import { eliteTier } from "./floors";
import { wordColumn } from "../../utils/wordColumns";
import {
  computeScore,
  runMultiplier,
  floorCoins,
  generateShop,
  openChest,
  rerollPrice,
  type FloorResult,
} from "./economy";
import { getLanguageConstants } from "../../constant";

const P = getLanguageConstants("es").POINTS_PER_LETTER as Record<string, number>;
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("floors", () => {
  it("get harder floor by floor, never extreme", () => {
    for (let f = 2; f < FLOORS; f++) {
      const prev = floorSpec(f - 1, "easy");
      const cur = floorSpec(f, "easy");
      expect(cur.objective).toBeGreaterThanOrEqual(prev.objective);
      expect(cur.time).toBeLessThanOrEqual(prev.time);
      expect(cur.letters[0]).toBeGreaterThanOrEqual(prev.letters[0]);
    }
    expect(floorSpec(1, "easy").objective).toBe(40);
    expect(floorSpec(9, "easy").objective).toBe(60);
  });

  it("harder difficulties shift the table", () => {
    expect(floorSpec(4, "medium").objective).toBe(floorSpec(4, "easy").objective + 2);
    expect(floorSpec(4, "hard").time).toBe(floorSpec(4, "easy").time - 6);
    expect(floorSpec(5, "hard").challenges[0]).toBe(2);
    // The boss keeps its time
    expect(floorSpec(10, "hard").time).toBe(90);
  });

  it("cards move goal and time within limits", () => {
    const e = computeEffects([
      { id: "lowAim", upgraded: false },
      { id: "hourglass", upgraded: true },
    ]);
    expect(floorObjective(1, "easy", e)).toBe(35);
    expect(floorTime(1, "easy", e)).toBe(95);
    const hurry = computeEffects([
      { id: "hurry", upgraded: false },
      { id: "againstClock", upgraded: false },
    ]);
    expect(floorTime(9, "hard", hurry)).toBe(37);
    // Never below 20 s nor a goal under 25 %
    expect(floorTime(9, "hard", { ...hurry, timeBonus: -100 })).toBe(20);
    expect(floorObjective(1, "easy", { ...BASE_EFFECTS, objectiveDelta: -50 })).toBe(25);
  });

  it("first floors have no challenges; counts follow the table", () => {
    expect(Object.values(drawFloorMechanics(1, "easy", BASE_EFFECTS)).some(Boolean)).toBe(false);
    const count = (f: number) =>
      Object.values(drawFloorMechanics(f, "easy", BASE_EFFECTS, seq(0.99, 0.1, 0.5))).filter(
        Boolean,
      ).length;
    expect(count(3)).toBe(1);
    expect(count(6)).toBe(2);
    expect(count(9)).toBe(3);
  });

  it("cards remove and force challenges", () => {
    const e = computeEffects([
      { id: "lantern", upgraded: false },
      { id: "mirror", upgraded: false },
      { id: "shield", upgraded: false },
    ]);
    for (let i = 0; i < 20; i++) {
      const m = drawFloorMechanics(4, "easy", e);
      expect(m.dark).toBe(false);
      expect(m.mirrored).toBe(true);
    }
  });

  it("board: word length by floor, extra letter card", () => {
    expect(floorBoard(1, BASE_EFFECTS).strict).toMatchObject({
      minLen: 5,
      maxLen: 6,
      baseMustBeEasy: true,
    });
    expect(floorBoard(9, BASE_EFFECTS).strict).toMatchObject({
      minLen: 8,
      maxLen: 8,
    });
    const e = computeEffects([{ id: "extraLetter", upgraded: false }]);
    expect(floorBoard(9, e).strict).toMatchObject({ minLen: 9, maxLen: 9 });
  });
});

describe("cards", () => {
  it("every card has a unique id and pacts a multiplier", () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    for (const c of CARDS.filter((c) => c.kind === "pact")) {
      expect(c.multiplier).toBeGreaterThanOrEqual(1);
    }
  });

  it("pacts add their multipliers up", () => {
    const e = computeEffects([
      { id: "againstClock", upgraded: false },
      { id: "silence", upgraded: false },
    ]);
    expect(e.scoreMultiplier).toBeCloseTo(1 + 0.35 + 0.5);
  });

  it("offers an advantage and a pact, never one already owned", () => {
    for (let i = 0; i < 30; i++) {
      const owned = [{ id: "hourglass", upgraded: false }];
      const choice = drawChoice(owned);
      const [a, b] = choice;
      expect(choice).toHaveLength(3);
      expect(new Set(choice).size).toBe(3);
      expect(choice).not.toContain("hourglass");
      expect(CARDS.find((c) => c.id === a)!.kind).toBe("advantage");
      expect(CARDS.find((c) => c.id === b)!.kind).toBe("pact");
    }
  });

  it("word points with multipliers", () => {
    // casa: c3 a1 s1 a1 = 6
    expect(babelWordPoints("casa", P, BASE_EFFECTS)).toBe(6);
    const gold = computeEffects([{ id: "goldenVowels", upgraded: false }]);
    expect(babelWordPoints("casa", P, gold)).toBe(8);
    const shorties = computeEffects([{ id: "shorties", upgraded: false }]);
    expect(babelWordPoints("casa", P, shorties)).toBe(12);
    const longTongue = computeEffects([{ id: "longTongue", upgraded: false }]);
    expect(babelWordPoints("casa", P, longTongue)).toBe(0);
    expect(babelWordPoints("casas", P, longTongue)).toBe(7);
  });
});

describe("bosses", () => {
  it("three phases by life left", () => {
    expect(bossPhase(100)).toBe(0);
    expect(bossPhase(66)).toBe(1);
    expect(bossPhase(34)).toBe(1);
    expect(bossPhase(33)).toBe(2);
    for (const b of BOSSES) expect(b.phases).toHaveLength(3);
  });
});

describe("economy", () => {
  it("the chest never gives Tijeras nor a card that clashes", () => {
    for (let i = 0; i < 200; i++) {
      const won = openChest([], () => (i % 100) / 100 + 0.005);
      expect(won).not.toBe("scissors");
    }
    let seed = 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const won = openChest([{ id: "blind", upgraded: false }], rand);
      expect(won).not.toBe("lantern");
    }
  });

  it("coins per floor", () => {
    const r = {
      timeLeft: 25,
      wordsFound: 8,
      wordsBeyondGoal: 2,
      perfect: false,
    };
    // 1 for climbing + 1 for 2 words past the goal + 1 per 20 s left
    expect(floorCoins(r, BASE_EFFECTS)).toBe(3);
    const greedPocket = computeEffects([
      { id: "greed", upgraded: false },
      { id: "pocket", upgraded: false },
    ]);
    // (1 climbing + 1 + 1 + 2 perfect + 8 words / 3) × 1.5
    expect(floorCoins({ ...r, perfect: true }, greedPocket)).toBe(
      Math.round((1 + 1 + 1 + 2 + 2) * 1.5),
    );
    // Words past the goal: 3 coins at most (and the one for climbing)
    expect(floorCoins({ ...r, wordsBeyondGoal: 12, timeLeft: 0 }, BASE_EFFECTS)).toBe(4);
    // Always one at least
    expect(floorCoins({ ...r, wordsBeyondGoal: 0, timeLeft: 0 }, BASE_EFFECTS)).toBe(1);
  });

  it("prices: the second shop dearer, Tienda cara double", () => {
    const shop3 = generateShop(3, [], BASE_EFFECTS);
    const life3 = shop3.find((o) => o.item === "extraLife")!.price;
    const life9 = generateShop(9, [], BASE_EFFECTS).find((o) => o.item === "extraLife")!.price;
    expect(life3).toBe(16);
    expect(life9).toBe(20);
    const pricey = computeEffects([{ id: "pricey", upgraded: false }]);
    expect(generateShop(3, [], pricey).find((o) => o.item === "extraLife")!.price).toBe(32);
    expect(rerollPrice(0)).toBe(3);
    expect(rerollPrice(2)).toBe(5);
  });

  it("shop: 4 offers, and what was not seen yet comes first", () => {
    const shop = generateShop(5, [], BASE_EFFECTS);
    expect(shop).toHaveLength(4);
    expect(shop.filter((o) => o.item === "card")).toHaveLength(1);
    // Everything but magnifier and amulet already seen: those two come
    const seen = ["freeze", "chest", "ladder", "jackpot", "umbrella", "wildcard"];
    for (let i = 0; i < 20; i++) {
      const items = generateShop(5, [], BASE_EFFECTS, Math.random, seen)
        .filter((o) => o.item !== "extraLife" && o.item !== "card")
        .map((o) => o.item)
        .sort();
      expect(items).toEqual(["amulet", "magnifier"]);
    }
    // Pacts can be sold too
    const kinds = new Set(
      Array.from(
        { length: 60 },
        () => generateShop(5, [], BASE_EFFECTS).find((o) => o.item === "card")!.cardId!,
      ).map((id) => CARD_BY_ID[id].kind),
    );
    expect(kinds).toEqual(new Set(["advantage", "pact"]));
  });

  it("shop always sells an extra life; sage only after floor 9", () => {
    expect(generateShop(5, [], BASE_EFFECTS).some((o) => o.item === "extraLife")).toBe(true);
    for (let i = 0; i < 20; i++) {
      expect(generateShop(5, [], BASE_EFFECTS).some((o) => o.item === "sage")).toBe(false);
      expect(generateShop(5, [], BASE_EFFECTS).some((o) => o.item === "exorcist")).toBe(false);
    }
  });

  it("final score", () => {
    const floors: FloorResult[] = [
      {
        floor: 1,
        points: 40,
        timeLeft: 20,
        wordsFound: 6,
        wordsBeyondGoal: 0,
        perfect: true,
        boss: false,
        coins: 5,
      },
      {
        floor: 10,
        points: 100,
        timeLeft: 30,
        wordsFound: 9,
        wordsBeyondGoal: 0,
        perfect: false,
        boss: true,
        coins: 0,
      },
    ];
    const s = computeScore(floors, 4, BASE_EFFECTS, 0);
    expect(s.letters).toBe(140);
    expect(s.time).toBe(40);
    expect(s.perfects).toBe(50);
    expect(s.boss).toBe(200 + 30 * 2);
    expect(s.coins).toBe(12);
    // Floors climbed: 10 × floor (1 and 10); coins earned: 3 points each
    expect(s.climb).toBe(10 + 100);
    expect(s.coinsEarned).toBe(5 * 3);
    expect(s.subtotal).toBe(627);
    // Two floors passed: ×1,1 (+0,05 each)
    expect(s.total).toBe(Math.round(627 * 1.1 * 1.1));
    const withErrors = computeScore(floors, 4, BASE_EFFECTS, 2);
    expect(withErrors.total).toBe(Math.round(627 * 1.1));
    // A failed floor (repeated with a life) doesn't add to it
    const failed = { ...floors[0], passed: false, timeLeft: 0 };
    expect(runMultiplier([failed, ...floors], BASE_EFFECTS)).toBe(1.1);
  });
});

describe("cards of the second batch", () => {
  it("Erudito doubles words of 6+ letters; Cortitas mejorada triples 4", () => {
    const e = computeEffects([{ id: "scholar", upgraded: false }]);
    expect(babelWordPoints("salero", P, e)).toBe(2 * babelWordPoints("salero", P, BASE_EFFECTS));
    expect(babelWordPoints("sale", P, e)).toBe(babelWordPoints("sale", P, BASE_EFFECTS));
    const s = computeEffects([{ id: "shorties", upgraded: true }]);
    expect(babelWordPoints("sale", P, s)).toBe(3 * babelWordPoints("sale", P, BASE_EFFECTS));
  });

  it("Cosecha: coins for long words; Hipoteca and Ladrón set their rules", () => {
    const e = computeEffects([{ id: "harvest", upgraded: false }]);
    const r = {
      timeLeft: 0,
      wordsFound: 5,
      wordsBeyondGoal: 0,
      perfect: false,
      longWordsFound: 3,
    };
    expect(floorCoins(r, e)).toBe(floorCoins(r, BASE_EFFECTS) + 3);
    const p = computeEffects([
      { id: "mortgage", upgraded: false },
      { id: "thiefPact", upgraded: false },
    ]);
    expect(p.coinsPerFloor).toBe(3);
    expect(p.thiefEveryMs).toBe(20000);
    expect(p.scoreMultiplier).toBeCloseTo(1.95);
  });

  it("Remolino and Estático, Sin red and Segunda vida never together", () => {
    expect(conflictsWith(["static"]).has("whirlPact")).toBe(true);
    expect(conflictsWith(["noLives"]).has("secondLife")).toBe(true);
    // With Sin red the shop sells no lives
    const e = computeEffects([{ id: "noLives", upgraded: false }]);
    expect(generateShop(5, [], e).some((o) => o.item === "extraLife")).toBe(false);
  });

  it("Escudo and Pista improved", () => {
    expect(computeEffects([{ id: "shield", upgraded: true }]).shield).toBe(2);
    expect(computeEffects([{ id: "hint", upgraded: true }]).hint).toBe(2);
  });
});

describe("new cards", () => {
  it("Eco doubles an advantage; Tijeras halves a pact but keeps its multiplier", () => {
    const echoed = computeEffects([{ id: "hourglass", upgraded: false, power: 2 }]);
    expect(echoed.timeBonus).toBe(20);
    const cut = computeEffects([{ id: "againstClock", upgraded: false, power: 0.5 }]);
    expect(cut.timeBonus).toBe(-8);
    expect(cut.scoreMultiplier).toBeCloseTo(1.35);
  });

  it("an improved pact multiplies more, same punishment", () => {
    const up = computeEffects([{ id: "againstClock", upgraded: true }]);
    expect(up.timeBonus).toBe(-15);
    expect(up.scoreMultiplier).toBeCloseTo(1.5);
  });

  it("cards that clash are never offered together", () => {
    for (let i = 0; i < 40; i++) {
      const choice = drawChoice([{ id: "lantern", upgraded: false }]);
      expect(choice).not.toContain("blind");
    }
    expect(conflictsWith(["blind"]).has("lantern")).toBe(true);
  });

  it("Eco and Tijeras don't show up in the last choice", () => {
    for (let i = 0; i < 60; i++) {
      const choice = drawChoice([], Math.random, { allowInstantNext: false });
      expect(choice).not.toContain("echo");
      expect(choice).not.toContain("scissors");
    }
  });

  it("Amuleto: 4 cards, one rare at least", () => {
    for (let i = 0; i < 30; i++) {
      const choice = drawChoice([], Math.random, { amulet: true });
      expect(choice).toHaveLength(4);
      expect(choice.some((id) => CARD_BY_ID[id].rarity !== "common")).toBe(true);
    }
  });

  it("Cansancio: 3 s less on each floor after it", () => {
    const e = computeEffects([{ id: "fatigue", upgraded: false, since: 4 }]);
    expect(floorTime(5, "easy", e, 0)).toBe(floorTime(5, "easy", BASE_EFFECTS, 0) - 3);
    expect(floorTime(7, "easy", e, 0)).toBe(floorTime(7, "easy", BASE_EFFECTS, 0) - 9);
  });
});

describe("BABEL floor score", () => {
  const { POINTS_PER_LETTER } = getLanguageConstants("es");

  it("the points split (letters, each card, on top) add up to the floor's", async () => {
    const { pointsFrom } = await import("./useBabelFloor");
    const cards = [
      { id: "goldenVowels", upgraded: false },
      { id: "longTongue", upgraded: false },
    ];
    const words = ["casa", "cosas", "acosas"];
    const from = pointsFrom(words, cards, POINTS_PER_LETTER, { combo: 3 });
    const e = computeEffects(cards);
    const total = words.reduce((s, w) => s + babelWordPoints(w, POINTS_PER_LETTER, e), 0);
    const sum =
      from.base +
      Object.values(from.cards).reduce((a, b) => a + b, 0) +
      Object.values(from.extra).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(total + 3);
    // Lengua larga takes "casa" away
    expect(from.cards.longTongue).toBeLessThan(0);
  });

  it("the coins, piece by piece, give the floor's coins", async () => {
    const { floorCoinsParts, floorCoins } = await import("./economy");
    const e = computeEffects([
      { id: "pocket", upgraded: true },
      { id: "harvest", upgraded: false },
    ]);
    const r = { timeLeft: 45, wordsFound: 9, wordsBeyondGoal: 3, perfect: true, longWordsFound: 2 };
    const parts = floorCoinsParts(r, e);
    expect(parts).toMatchObject({
      climb: 1,
      beyond: 1,
      time: 2,
      perfect: 2,
      words: 4,
      longWords: 2,
    });
    expect(parts.total).toBe(floorCoins(r, e));
  });
});

describe("elite floors: a part of the boss's power", () => {
  it("every boss has two elites, the second one harder, both softer than its first phase", () => {
    for (const boss of BOSSES) {
      const [a, b] = ELITE_RULES[boss.id];
      const first = boss.phases[0];
      if (first.cooldownMs) {
        expect(a.cooldownMs!).toBeLessThan(b.cooldownMs!);
        expect(b.cooldownMs!).toBeLessThan(first.cooldownMs);
      }
      if (first.shuffleEveryMs) {
        expect(a.shuffleEveryMs!).toBeGreaterThan(b.shuffleEveryMs!);
        expect(b.shuffleEveryMs!).toBeGreaterThan(first.shuffleEveryMs);
      }
      if (first.thiefEveryMs) {
        expect(a.thiefEveryMs!).toBeGreaterThan(b.thiefEveryMs!);
        expect(a.thiefColumns!).toBeLessThan(b.thiefColumns!);
        expect(b.thiefColumns!).toBeLessThan(3);
      }
      if (first.hideWordLengths) {
        expect(a.fogColumns!).toBeLessThan(b.fogColumns!);
        expect(b.fogColumns!).toBeLessThan(3);
      }
      if (first.blackoutEveryMs) {
        expect(a.blackoutShare!).toBeLessThan(b.blackoutShare!);
        expect(b.blackoutShare!).toBeLessThan(1);
        expect(a.blackoutEveryMs!).toBeGreaterThan(first.blackoutEveryMs);
      }
      if (first.healOnWrongPct) {
        expect(a.goalUpOnWrongPct).toBe(0.5);
        expect(b.goalUpOnWrongPct).toBe(1);
      }
    }
  });

  it("floors 4 and 8 are the first and the second elite", () => {
    expect([4, 8, 5].map(eliteTier)).toEqual([0, 1, -1]);
    expect(eliteRules("fog", eliteTier(8)).fogColumns).toBe(2);
  });

  it("a partial blackout darkens at least 2 letters", () => {
    expect(blackoutCount(6, 0.25)).toBe(2);
    expect(blackoutCount(6, 0.5)).toBe(3);
    expect(blackoutCount(8, 0.5)).toBe(4);
    expect(blackoutCount(8)).toBe(8);
  });

  it("knows each word's column in the list (3, top to bottom)", () => {
    const col = (i: number) => wordColumn(i, 13);
    expect([0, 4, 5, 9, 10, 12].map(col)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(wordColumn(-1, 13)).toBe(-1);
  });
});
