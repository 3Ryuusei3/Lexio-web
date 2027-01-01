import { describe, expect, it } from "vitest";

import {
  BASE_EFFECTS,
  CARDS,
  CARD_BY_ID,
  MERGED_SOURCES,
  sourceCard,
  conflictsWith,
  babelWordPoints,
  computeEffects,
  drawCard,
  drawChoice,
  canUpgrade,
  cardFamilies,
  emblemFamilies,
  PLAY_FAMILIES,
  FINISHERS,
  CARD_FAMILIES,
  familyCounts,
  familyPull,
  isBonusCard,
  floorEffects,
  MASTER_PLAY,
  tamerChallenges,
  scholarLetterFor,
  withBoard,
  pickedPlans,
  PLAN_CARDS,
  RETIRED_CARDS,
  dominoes,
  emblemStep,
  mapCount,
} from "./cards";
import { pickBoard } from "../../utils/pickBoard";
import { bossExclusions, floorCardBonus, forgeCoins, forgePoints, vaultCoins } from "./controller";
import useBabelStore from "../../store/useBabelStore";
import { babelLexioSteps } from "./useBabelFloor";
import {
  FLOORS,
  canHaveLongWords,
  drawFloorMechanics,
  floorBoard,
  floorObjective,
  floorSpec,
  floorTime,
  fateHard,
  fateOptions,
  fateSet,
  fateWeight,
  shopAfter,
  stopAfter,
  tideDelta,
  towerLevel,
} from "./floors";
import { bossPhase, BOSSES, ELITE_RULES, eliteRules } from "./bosses";
import { NO_MECHANICS, COVERS, eliteTier, swapCovers } from "./floors";
import { wordColumn } from "../../utils/wordColumns";
import {
  CLIMB_MULTIPLIER,
  computeScore,
  runMultiplier,
  shopLifeChance,
  floorCoins,
  generateShop,
  openChest,
  rerollPrice,
  floorTimeBonus,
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
    expect(floorSpec(9, "easy").objective).toBe(65);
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
    expect(floorObjective(1, "easy", e)).toBe(32);
    expect(floorTime(1, "easy", e)).toBe(95);
    const hurry = computeEffects([
      { id: "hurry", upgraded: false },
      { id: "againstClock", upgraded: false },
    ]);
    // (Prisa takes seconds while playing, not from the floor's time)
    expect(floorTime(9, "hard", hurry)).toBe(51);
    expect(hurry.hurrySeconds).toBe(3);
    expect(hurry.hurryIdleMs).toBe(8000);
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

  it("board: floor 1 has few words (exactly 12, as INFINITO), floor 2 easy letters", () => {
    expect(floorBoard(1, BASE_EFFECTS).wordCount).toEqual([12, 12]);
    expect(floorBoard(2, BASE_EFFECTS).wordCount).toEqual([12, 24]);
    // the same maximum in every mode
    expect(floorBoard(7, BASE_EFFECTS).wordCount).toEqual([12, 24]);
    expect(floorBoard(10, BASE_EFFECTS).wordCount).toEqual([14, 24]);
    expect(floorBoard(2, BASE_EFFECTS).strict.easyLetters).toEqual({ letters: "ase", min: 3 });
    expect(floorBoard(3, BASE_EFFECTS).strict.easyLetters).toBeUndefined();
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
    // (Contrarreloj ×2 and Bruma ×2)
    expect(e.scoreMultiplier).toBeCloseTo(1 + 1 + 1);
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
    expect(babelWordPoints("casa", P, shorties)).toBe(15);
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
      // (Estandarte needs its families: only in a choice)
      expect(won).not.toBe("emblem");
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

  it("prices: the second shop dearer, Tienda cara ×1,5", () => {
    const shop3 = generateShop(3, [], BASE_EFFECTS);
    const life3 = shop3.find((o) => o.item === "extraLife")!.price;
    const life9 = generateShop(9, [], BASE_EFFECTS).find((o) => o.item === "extraLife")!.price;
    expect(life3).toBe(16);
    expect(life9).toBe(20);
    const pricey = computeEffects([{ id: "pricey", upgraded: false }]);
    expect(generateShop(3, [], pricey).find((o) => o.item === "extraLife")!.price).toBe(24);
    expect(rerollPrice(0)).toBe(3);
    expect(rerollPrice(2)).toBe(5);
  });

  it("a second extra life in the run costs more (30 after floor 9)", () => {
    const life = (floor: number, livesBought: number) =>
      generateShop(floor, [], BASE_EFFECTS, Math.random, [], { livesBought }).find((o) => o.item === "extraLife")!;
    expect(life(9, 0)).toMatchObject({ price: 20 });
    expect(life(9, 0).again).toBeUndefined();
    expect(life(9, 1)).toMatchObject({ price: 30, again: true });
  });

  it("shop: 4 offers, and what was not seen yet comes first", () => {
    const shop = generateShop(5, [], BASE_EFFECTS);
    expect(shop).toHaveLength(4);
    expect(shop.filter((o) => o.item === "card")).toHaveLength(1);
    // Everything but magnifier and umbrella already seen: those two come
    // (Amuleto is a relic now: never sold)
    const seen = ["freeze", "chest", "ladder", "jackpot", "wildcard"];
    for (let i = 0; i < 20; i++) {
      const items = generateShop(5, [], BASE_EFFECTS, Math.random, seen)
        .filter((o) => o.item !== "extraLife" && o.item !== "card")
        .map((o) => o.item)
        .sort();
      expect(items).toEqual(["magnifier", "umbrella"]);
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

  it("the shop's extra life: always in a fresh first shop, not always after a reroll", () => {
    expect(shopLifeChance([], 3, false)).toBe(1);
    expect(shopLifeChance([], 3, true)).toBe(0.75);
    // (the last shop: less often without CORAZONES cards)
    expect(shopLifeChance([], 9, false)).toBe(0.5);
    const hearts = [
      { id: "calm", upgraded: false },
      { id: "transfusion", upgraded: false },
    ];
    expect(shopLifeChance(hearts, 9, false)).toBe(0.75);
    // (CORAZONES went into AVARO: its life cards still count)
    const avaroHearts = [
      { id: "secondLife", upgraded: false },
      { id: "stoneheart", upgraded: false },
    ];
    expect(shopLifeChance(avaroHearts, 9, false)).toBe(0.75);
    expect(shopLifeChance([{ id: "interest", upgraded: false }, { id: "stoneheart", upgraded: false }], 9, false)).toBe(0.5);
    expect(
      generateShop(3, [], BASE_EFFECTS, () => 0.9, [], { lifeChance: 0.75 }).some(
        (o) => o.item === "extraLife",
      ),
    ).toBe(false);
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

  it("each floor counts with the pacts it was played with; floors passed ×0,05 for all", () => {
    const floor = (n: number, pactMultiplier: number): FloorResult => ({
      floor: n,
      points: 100,
      timeLeft: 0,
      wordsFound: 5,
      wordsBeyondGoal: 0,
      perfect: false,
      boss: false,
      coins: 0,
      passed: true,
      pactMultiplier,
    });
    // A pact ×2 taken after floor 1: floor 1 at ×1, floor 2 at ×2 (+0,1 for
    // the two floors passed, on both)
    const e = computeEffects([{ id: "glass", upgraded: false, since: 1 }]);
    const floors = [floor(1, 1), floor(2, 2)];
    const own = (f: FloorResult) => f.points + 10 * f.floor;
    const s = computeScore(floors, 4, e, 1);
    const sum = own(floors[0]) * 1.1 + own(floors[1]) * 2.1 + 4 * 3 * 2.1;
    expect(s.total).toBe(Math.round(sum));
    // Without errors: all ×1,1
    expect(computeScore(floors, 4, e, 0).total).toBe(Math.round(sum * 1.1));
    // The floors since January 2027 bring their own ×0,08; the ones before, ×0,05
    const now = floors.map((f) => ({ ...f, climb: CLIMB_MULTIPLIER }));
    expect(computeScore(now, 4, e, 1).total).toBe(Math.round(own(floors[0]) * 1.16 + own(floors[1]) * 2.16 + 4 * 3 * 2.16));
    expect(runMultiplier([floors[0], now[1]], BASE_EFFECTS)).toBe(1.13);
    // A floor without the pacts' multiplier (a run saved before): the old way
    const old = [{ ...floors[0], pactMultiplier: undefined }, floors[1]];
    expect(computeScore(old, 4, e, 1).total).toBe(Math.round((own(floors[0]) + own(floors[1]) + 12) * 2.1));
  });
});

describe("cards of the second batch", () => {
  it("Erudito triples the hard letters; Larguísimas doubles 6+; Cortitas mejorada ×3 the 4-letter ones", () => {
    const e = computeEffects([{ id: "scholar", upgraded: false }]);
    // (Z is hard: its points ×3, the rest as they were)
    expect(babelWordPoints("zeta", P, e) - babelWordPoints("zeta", P, BASE_EFFECTS)).toBe(
      2 * (P["z"] ?? 0),
    );
    expect(babelWordPoints("sale", P, e)).toBe(babelWordPoints("sale", P, BASE_EFFECTS));
    const l = computeEffects([{ id: "longWords", upgraded: false }]);
    expect(babelWordPoints("saleros", P, l)).toBe(2 * babelWordPoints("saleros", P, BASE_EFFECTS));
    expect(babelWordPoints("salero", P, l)).toBe(2 * babelWordPoints("salero", P, BASE_EFFECTS));
    expect(babelWordPoints("sale", P, l)).toBe(babelWordPoints("sale", P, BASE_EFFECTS));
    expect(l.secondsLongWord).toBe(5);
    // Erudito, a board without hard letters: its most valuable letter
    // (a tie: the first in alphabetical order) counts as one
    expect(scholarLetterFor("pelota", { p: 3, e: 1, l: 1, o: 1, t: 1, a: 1 })).toBe("p");
    expect(scholarLetterFor("cabo", { c: 3, b: 3, a: 1, o: 1 })).toBe("b");
    expect(scholarLetterFor("zeta", P)).toBe("");
    const board = withBoard(e, "carpeta", P);
    const top = scholarLetterFor("carpeta", P);
    expect(babelWordPoints("pera", P, board)).toBeGreaterThanOrEqual(babelWordPoints("pera", P, e));
    expect(babelWordPoints(top.repeat(4), P, board)).toBe(3 * babelWordPoints(top.repeat(4), P, e));
    const s = computeEffects([{ id: "shorties", upgraded: true }]);
    expect(babelWordPoints("sale", P, s)).toBe(3 * babelWordPoints("sale", P, BASE_EFFECTS));
  });

  it("Larguísimas (Cosecha inside): coins for long words; Hipoteca and Ladrón set their rules", () => {
    const e = computeEffects([{ id: "longWords", upgraded: false }]);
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
    expect(p.coinsPerFloor).toBe(0);
    // Hipoteca (Usura inside): no payments, but no buying down to 10 coins
    expect(p.minCoinsKept).toBe(11);
    expect(CARD_BY_ID.mortgage.coinsOnPick).toBe(25);
    expect(p.thiefEveryMs).toBe(10000);
    expect(p.scoreMultiplier).toBeCloseTo(1 + 0.75 + CARD_BY_ID.thiefPact.multiplier! - 1);
  });

  it("Cartógrafo and Destino never together: too much of the floor chosen", () => {
    expect(conflictsWith(["mapMaker"]).has("fate")).toBe(true);
    expect(conflictsWith(["fate"]).has("mapMaker")).toBe(true);
  });

  it("Remolino and Estático, Sin red and Segunda vida never together", () => {
    expect(conflictsWith(["static"]).has("whirlPact")).toBe(true);
    expect(conflictsWith(["noLives"]).has("secondLife")).toBe(true);
    // With Sin red the shop sells no lives
    const e = computeEffects([{ id: "noLives", upgraded: false }]);
    expect(generateShop(5, [], e).some((o) => o.item === "extraLife")).toBe(false);
  });

  it("Cansancio only comes up to the first shop; strategy cards have no multiplier", () => {
    const pool = (floor: number) =>
      Array.from(
        { length: 200 },
        (_, i) => drawCard("pact", [], [], () => (i + 0.5) / 200, { floor })?.id,
      );
    // (Cansancio: retired in December 2026, never offered)
    expect(pool(3)).not.toContain("fatigue");
    expect(pool(3)).toContain("againstClock");
    const s = computeEffects([{ id: "stolen", upgraded: false }]);
    expect(s.extraLetters).toBe(-1);
    expect(s.scoreMultiplier).toBe(1);
    // Letra extra / Letra robada: only old runs (Medida justa does both)
    const strategies = Array.from(
      { length: 100 },
      (_, i) => drawCard("strategy", [], [], () => (i + 0.5) / 100)?.id,
    );
    expect(strategies).not.toContain("extraLetter");
    expect(strategies).not.toContain("stolen");
    // (Medida justa: retired since the six families)
    expect(strategies).not.toContain("rightSize");
  });

  it("strategy cards: their choice changes the next floor", () => {
    const size = (pick?: string) =>
      computeEffects([{ id: "rightSize", upgraded: false, pick }]).extraLetters;
    expect([size("more"), size("less"), size("none"), size()]).toEqual([1, -1, 0, 0]);
    // Jugada maestra: the long words ×2,5
    const long = computeEffects([{ id: "masterPlay", upgraded: false, pick: "long" }]);
    expect(babelWordPoints("cocinar", P, long)).toBe(
      Math.round(babelWordPoints("cocinar", P, BASE_EFFECTS) * MASTER_PLAY.long),
    );
    expect(babelWordPoints("cosa", P, long)).toBe(babelWordPoints("cosa", P, BASE_EFFECTS));
    // LARGAS: only on boards of 7+ letters (floors 1–3 not, unless +1 letter)
    expect([1, 2, 3].some((f) => canHaveLongWords(f, BASE_EFFECTS))).toBe(false);
    expect(canHaveLongWords(3, computeEffects([{ id: "rightSize", upgraded: false, pick: "more" }]))).toBe(true);
    expect(canHaveLongWords(5, BASE_EFFECTS)).toBe(true);
    // Destino: the chosen challenge comes, the other one never
    const fate = computeEffects([{ id: "fate", upgraded: false, pick: "dark>still" }]);
    for (let i = 0; i < 20; i++) {
      const m = drawFloorMechanics(5, "easy", fate, () => (i + 0.5) / 20);
      expect(m.dark).toBe(true);
      expect(m.still).toBe(false);
    }
    expect(fateOptions(5, BASE_EFFECTS)).toHaveLength(2);
    // Forjador / Cartógrafo: the board
    const forge = computeEffects([{ id: "wordForge", upgraded: false, pick: "E" }]);
    expect(floorBoard(3, forge).repeatLetter).toBe("e");
    const map = computeEffects([{ id: "mapMaker", upgraded: false, pick: "cantero" }]);
    const words = ["cantero", "carta", "nota", "cerca", "tren", "cero", "trance"];
    const board = pickBoard({ words, easyWords: words, board: floorBoard(3, map), rareLetters: [] });
    expect(board.word).toBe("cantero");
    expect(board.possibleWords).toContain("tren");
    const rep = pickBoard({
      words,
      easyWords: words,
      board: { ...floorBoard(3, BASE_EFFECTS), wordCount: [1, 30], repeatLetter: "c" },
      rareLetters: [],
    });
    expect(rep.word).toBe("cerca");
    // Never improved
    expect(canUpgrade({ id: "rightSize", upgraded: false })).toBe(false);
    expect(canUpgrade({ id: "relicThorns", upgraded: false })).toBe(false);
  });

  it("Tijeras on the pacts without a number: half of it", () => {
    const blind = computeEffects([{ id: "blind", upgraded: false, power: 0.5 }]);
    expect(floorEffects(blind, 5).forceMechanics).toContain("dark");
    expect(floorEffects(blind, 4).forceMechanics).not.toContain("dark");
    const vertigo = computeEffects([{ id: "vertigo", upgraded: false, power: 0.5 }]);
    expect(floorEffects(vertigo, 3).shield).toBe(-1);
    expect(floorEffects(vertigo, 2).shield).toBe(0);
    const tongue = computeEffects([{ id: "longTongue", upgraded: false, power: 0.5 }]);
    expect(tongue.minWordLength).toBe(4);
    expect(babelWordPoints("cosa", P, tongue)).toBe(
      Math.round(babelWordPoints("cosa", P, BASE_EFFECTS) / 2),
    );
    const purist = computeEffects([{ id: "purist", upgraded: false, power: 0.5 }]);
    expect([shopAfter(3, purist), shopAfter(9, purist)]).toEqual([true, false]);
    const tip = computeEffects([{ id: "noTip", upgraded: false, power: 0.5 }]);
    expect(floorTimeBonus({ timeLeft: 10, boss: false }, tip)).toBe(10);
    // (the multiplier stays whole)
    expect(computeEffects([{ id: "storm", upgraded: false, power: 0.5 }]).scoreMultiplier).toBe(
      1.25,
    );
  });

  it("new advantages: Marea lowers the goal for each floor passed with time left", () => {
    const tide = computeEffects([{ id: "tide", upgraded: false }]);
    expect(tideDelta(tide, 2)).toBe(-4);
    expect(tide.tideSeconds).toBe(20);
    const tideUp = computeEffects([{ id: "tide", upgraded: true }]);
    expect(tideUp.tideSeconds).toBe(15);
    expect(tideDelta(tideUp, 2)).toBe(-6);
    // (the goal never under 25 %)
    expect(floorObjective(5, "easy", { ...tide, objectiveDelta: tideDelta(tide, 30) })).toBe(25);
    // Tormenta with Tijeras: two strikes
    expect(computeEffects([{ id: "storm", upgraded: false, power: 0.5 }]).lightningStrikes).toBe(2);
    expect(computeEffects([{ id: "storm", upgraded: false }]).lightningStrikes).toBe(3);
    expect(computeEffects([{ id: "opening", upgraded: false, power: 2 }]).openingMultiplier).toBe(7);
    expect(computeEffects([{ id: "hunter", upgraded: false, power: 2 }]).hunterSeconds).toBe(20);
    expect(computeEffects([{ id: "loan", upgraded: false }])).toMatchObject({ timeBonus: 10, loanPerWord: 1, scoreMultiplier: 1.75 });
  });

  it("every card in play can be improved, and Eco changes every one of them", () => {
    const play = CARDS.filter((c) => !c.eventOnly && c.kind !== "relic");
    expect(play.length).toBeGreaterThan(45);
    expect(play.filter((c) => !canUpgrade({ id: c.id, upgraded: false })).map((c) => c.id)).toEqual([]);
    expect(play.filter((c) => !c.scalable && !c.instant).map((c) => c.id)).toEqual([]);
    const picks: Record<string, string> = { fate: "still+dark!", masterPlay: "long", bet: "b100", wordForge: "Z" };
    // (of the hand or of its own screen, not in the effects)
    const apart = ["emblem", "mapMaker"];
    for (const c of play) {
      if (c.instant || apart.includes(c.id)) continue;
      for (const upgraded of [false, true]) {
        const as = (power: number, up = upgraded) =>
          JSON.stringify(computeEffects([{ id: c.id, upgraded: up, power, pick: picks[c.id] }]));
        expect(as(c.kind === "pact" ? 0.5 : 2), `${c.id} with Eco`).not.toBe(as(1));
        if (upgraded && c.id !== "purist") expect(as(1), `${c.id} improved`).not.toBe(as(1, false));
      }
    }
    expect(emblemStep(false, 2)).toBeCloseTo(0.3);
    expect([mapCount({ upgraded: false }), mapCount({ upgraded: true }), mapCount({ upgraded: false, power: 2 })]).toEqual([2, 3, 4]);
  });

  it("the strategy cards improved and with Eco give more", () => {
    const e = (id: string, pick: string, upgraded: boolean, power = 1) => computeEffects([{ id, pick, upgraded, power }]);
    expect([e("fate", "still!", false), e("fate", "still!", true), e("fate", "still!", true, 2)].map((x) => x.fateBonus)).toEqual([0.25, 0.5, 1]);
    expect(e("fate", "still", true).fateBonus).toBe(0);
    expect([e("bet", "b100", false), e("bet", "b100", true), e("bet", "b100", false, 2)].map((x) => x.betWin)).toEqual([1, 1.25, 2]);
    // (what a lost bet costs stays)
    expect(e("bet", "b100", true, 2).betLoss).toBe(e("bet", "b100", false).betLoss);
    expect([e("masterPlay", "long", true), e("masterPlay", "short", false, 2)].map((x) => x.lengthMultiplier)).toEqual([10, 3]);
    expect(["A", "D", "G"].map((l) => forgePoints(l, {}, "es"))).toEqual([0, 25, 50]);
    expect(["A", "D", "G"].map((l) => forgePoints(l, { up: true }, "es"))).toEqual([25, 50, 75]);
    expect(forgeCoins("G", { up: true, k: 2 }, "es")).toBe(24);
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
    expect(cut.timeBonus).toBe(-6);
    expect(cut.scoreMultiplier).toBeCloseTo(2);
  });

  it("an improved pact keeps its multiplier and punishment, and gains a perk", () => {
    const up = computeEffects([{ id: "againstClock", upgraded: true }]);
    expect(up.timeBonus).toBe(-10);
    expect(up.scoreMultiplier).toBeCloseTo(2);
    expect(up.secondsLen5).toBe(1);
    expect(computeEffects([{ id: "againstClock", upgraded: false }]).secondsLen5).toBe(0);
    expect(computeEffects([{ id: "greed", upgraded: true }]).coinMultiplier).toBe(2);
    expect(computeEffects([{ id: "noTip", upgraded: true }]).carryOverShare).toBe(0.25);
  });

  it("cards that clash are never offered together", () => {
    for (let i = 0; i < 40; i++) {
      const choice = drawChoice([{ id: "lantern", upgraded: false }]);
      expect(choice).not.toContain("blind");
    }
    expect(conflictsWith(["blind"]).has("lantern")).toBe(true);
    // Linterna and Ojo de halcón: two challenges each, only one of the two
    expect([...conflictsWith(["lantern"])].sort()).toEqual(["blind", "hawkEye", "storm"]);
    expect([...conflictsWith(["hawkEye"])].sort()).toEqual(["forger", "lantern", "mask"]);
    const l = computeEffects([{ id: "lantern", upgraded: false }]);
    expect(l.removeMechanics.sort()).toEqual(["dark", "lightning"]);
    const h = computeEffects([{ id: "hawkEye", upgraded: false }]);
    expect(h.removeMechanics.sort()).toEqual(["fake", "hidden"]);
    // Ojo de halcón from floor 4 · Detector no longer offered
    const advantages = (floor: number) =>
      Array.from({ length: 300 }, (_, i) => drawCard("advantage", [], [], () => (i + 0.5) / 300, { floor })?.id);
    // (Linterna and Ojo de halcón: retired in December 2026, Escudo stays)
    expect(advantages(4)).not.toContain("hawkEye");
    expect(advantages(4)).not.toContain("lantern");
    expect(advantages(4)).toContain("shield");
    expect(advantages(4)).not.toContain("detector");
    expect(advantages(4)).toContain("compass");
  });

  it("Eco and Tijeras don't show up in the last choice", () => {
    for (let i = 0; i < 60; i++) {
      const choice = drawChoice([], Math.random, { allowInstantNext: false });
      expect(choice).not.toContain("echo");
      expect(choice).not.toContain("scissors");
    }
  });

  it("every choice has 3 cards, an advantage and a pact among them", () => {
    for (let i = 0; i < 60; i++) {
      const choice = drawChoice([], Math.random, { floor: 2 });
      expect(choice).toHaveLength(3);
      expect(new Set(choice).size).toBe(3);
      expect(choice.some((id) => CARD_BY_ID[id].kind === "advantage")).toBe(true);
      expect(choice.some((id) => CARD_BY_ID[id].kind === "pact")).toBe(true);
    }
  });

  it("a strategy card still comes in about one choice in three", () => {
    let n = 0;
    for (let i = 0; i < 4000; i++)
      if (drawChoice([], Math.random, { floor: 4 }).some((id) => CARD_BY_ID[id].kind === "strategy")) n++;
    expect(n / 4000).toBeGreaterThan(0.3);
    expect(n / 4000).toBeLessThan(0.42);
  });

  it("every card but the old bonuses has its families listed", () => {
    for (const c of CARDS) {
      // (relics only when they go with a family)
      if (isBonusCard(c.id) || c.kind === "relic" || ["detector", "extraLetter", "stolen", "tailwind", "emblem"].includes(c.id)) continue;
      expect(cardFamilies(c.id).length, c.id).toBeGreaterThan(0);
    }
  });

  it("with 2 cards of a family, one of the 3 is of it", () => {
    const owned = [
      { id: "pocket", upgraded: false },
      { id: "interest", upgraded: false },
    ];
    for (let i = 0; i < 80; i++) {
      const choice = drawChoice(owned, Math.random, { floor: 4 });
      expect(choice.some((id) => cardFamilies(id).includes("avaro"))).toBe(true);
    }
  });

  it("Emblema only comes with an advantage and a pact of the same family", () => {
    for (let i = 0; i < 200; i++) {
      const c = drawChoice([], Math.random, { floor: 5, rareOnly: true });
      expect(c).not.toContain("emblem");
      expect(c).not.toContain("hoard");
    }
    // (two advantages are not enough any more)
    const twoAdv = [
      { id: "pocket", upgraded: false },
      { id: "interest", upgraded: false },
    ];
    for (let i = 0; i < 300; i++) expect(drawChoice(twoAdv, Math.random, { floor: 5 })).not.toContain("emblem");
    expect(emblemFamilies(twoAdv)).toEqual([]);
    const owned = [
      { id: "pocket", upgraded: false },
      { id: "greed", upgraded: false },
    ];
    expect(emblemFamilies(owned)).toEqual(["avaro"]);
    // (random draws: plenty of them, so it never fails by chance)
    let seen = false;
    for (let i = 0; i < 4000 && !seen; i++) {
      seen = drawChoice(owned, Math.random, { floor: 5 }).includes("emblem");
    }
    expect(seen).toBe(true);
    // +×0,15 for each card of that family (mejorado 0,2)
    const base = computeEffects(owned).scoreMultiplier;
    expect(computeEffects([...owned, { id: "emblem", upgraded: false }]).scoreMultiplier).toBeCloseTo(base + 0.3);
    expect(computeEffects([...owned, { id: "emblem", upgraded: true }]).scoreMultiplier).toBeCloseTo(base + 0.4);
  });

  it("LINCE: 2×1, Primer vistazo, Regalo inesperado and Peaje (Venda in RETADOR); twice as likely in floors 1 to 3", () => {
    const fxOf = (id: string, up = false) => computeEffects([{ id, upgraded: up }]);
    expect([fxOf("twoForOne").giftFactor, fxOf("twoForOne", true).giftFactor]).toEqual([2, 3]);
    expect([fxOf("firstLook").firstLookWords, fxOf("firstLook", true).firstLookWords]).toEqual([2, 4]);
    expect([fxOf("surprise").surpriseEveryMs, fxOf("surprise", true).surpriseEveryMs]).toEqual([7000, 5000]);
    const venda = fxOf("blindfold");
    expect([venda.giftFactor, venda.noIdleHints, venda.scoreMultiplier]).toEqual([0, true, 2]);
    for (const id of ["target", "compass", "twoForOne", "firstLook", "surprise", "toll", "perfectionist", "pride"])
      expect(cardFamilies(id)).toEqual(["lince"]);
    expect(cardFamilies("blindfold")).toEqual(["retador"]);
    // Peaje (Bien envuelto, retired on 28 December 2026: old runs keep it):
    // words with a letter showing give less
    expect(RETIRED_CARDS).toContain("toll");
    // (Prórroga is back, in VELOZ)
    expect(RETIRED_CARDS).not.toContain("calm");
    expect(cardFamilies("calm")).toEqual(["veloz"]);
    expect([false, true].map((upgraded) => computeEffects([{ id: "calm", upgraded }]).secondWindSeconds)).toEqual([10, 15]);
    const peaje = fxOf("toll");
    expect([peaje.scoreMultiplier, peaje.tollFactor, peaje.tollSeconds]).toEqual([1.75, 0.75, 0]);
    expect(fxOf("toll", true).tollSeconds).toBe(1);
    // seven families: Reloj de arena to VELOZ, the strategy cards (Destino,
    // Jugada maestra, Forjador, Cartógrafo) with Eco, Escudo and Sin
    // propina in ESTRATEGA, Racha to VELOZ, Soborno and the hearts to AVARO
    expect(["hourglass", "fate", "streak", "patron", "secondLife", "glass"].map((id) => cardFamilies(id)[0])).toEqual(
      ["veloz", "estratega", "veloz", "avaro", "avaro", "lexio"],
    );
    for (const id of ["fate", "masterPlay", "wordForge", "mapMaker", "echo", "shield", "noTip", "longTongue", "cold"])
      expect(cardFamilies(id)).toEqual(["estratega"]);
    // LÉXICO out: Cortitas to VELOZ, Larguísimas to LEXIO, Erudito to RETADOR
    expect(["shorties", "longWords", "scholar"].map((id) => cardFamilies(id)[0])).toEqual(["veloz", "lexio", "retador"]);
    expect(PLAY_FAMILIES).toEqual(["avaro", "veloz", "retador", "lexio", "lince", "estratega"]);
    for (let i = 0; i < 300; i++)
      for (const id of drawChoice([], Math.random, { floor: 4 }))
        expect(["inheritance", "tide", "combo", "rightSize", "pricey", "pocket", "noLives", "collector", "silence"]).not.toContain(id);
    expect(computeEffects([{ id: "tamer", upgraded: true }]).collectorCoins).toBe(2);
    // (Domador: the boss counts as two challenges, with none of its own too)
    expect([tamerChallenges(2, false), tamerChallenges(0, true), tamerChallenges(1, true)]).toEqual([2, 2, 3]);
    // (Crono LEXIO: only seconds, its coins gone in December 2026)
    const clock = computeEffects([{ id: "lexioClock", upgraded: false }]);
    expect([clock.lexioClimbSeconds, clock.lexioCoinEvery]).toEqual([5, 0]);
    expect(computeEffects([{ id: "lexioClock", upgraded: true }]).lexioClimbSeconds).toBe(8);
    expect(RETIRED_CARDS).toEqual(expect.arrayContaining(["bloodletting", "bolt", "lexioGold", "daredevil"]));
    // Venda can't come with what it takes away
    for (let i = 0; i < 200; i++)
      expect(drawChoice([{ id: "blindfold", upgraded: false }], Math.random, { floor: 4 })).not.toContain("twoForOne");
    const lince = (floor: number) => {
      let n = 0;
      for (let i = 0; i < 3000; i++)
        n += drawChoice([], Math.random, { floor }).filter((id) => cardFamilies(id).includes("lince")).length;
      return n;
    };
    expect(lince(1)).toBeGreaterThan(lince(5) * 1.4);
  });

  it("second round of joins: each kept card does both jobs", () => {
    const fxOf = (id: string, up = false) => computeEffects([{ id, upgraded: up }]);
    expect([fxOf("hourglass").timeBonus, fxOf("hourglass").secondsPerWord]).toEqual([10, 1]);
    expect([fxOf("tide").objectiveDelta, fxOf("tide").tidePct]).toEqual([-5, 2]);
    // (A toda prisa only does one thing: its seconds, 8 points and 12)
    expect([2 * fxOf("rush").timeRewardFactor, 2 * fxOf("rush", true).timeRewardFactor]).toEqual([8, 12]);
    expect([fxOf("rush").climbPointsFactor, fxOf("rush", true).boltSeconds]).toEqual([1, 0]);
    expect(fxOf("treasurer").coinPointsBonus).toBe(10);
    expect(fxOf("secondLife", true).phoenixMultiplier).toBe(1.25);
    expect(fxOf("scholar", true).vowelMultiplier).toBe(2);
    // (Brújula mejorada: 4 s without a word; finding one starts the wait again)
    expect(fxOf("compass", true).idleHintMs).toBe(4000);
    expect(fxOf("compass", true).idleHintSteady).toBe(false);
    expect(fxOf("whirlPact").shuffleEveryMs).toBe(5000);
    expect(fxOf("relicBuried").coinValueFactor).toBe(2);
    // (Estático and Cortitas stay)
    for (const id of ["static", "shorties"]) expect(CARD_BY_ID[id].eventOnly ?? false, id).toBe(false);
  });

  it("Dominó: starts with the letter the last one ended with; Crescendo up to +100 %", () => {
    expect(dominoes("casa", "arte")).toBe(true);
    expect(dominoes("casa", "mesa")).toBe(false);
    expect(computeEffects([{ id: "crescendo", upgraded: false }]).crescendoStep).toBe(0.1);
    expect(computeEffects([{ id: "crescendo", upgraded: true }]).crescendoStep).toBe(0.15);
    expect(cardFamilies("crescendo")).toEqual(["lexio"]);
    expect(CARD_BY_ID.crescendo.rarity).toBe("epic");
  });

  it("joined cards do what the retired ones did", () => {
    const rhyme = computeEffects([{ id: "rhyme", upgraded: false }]);
    expect(rhyme.anagramMultiplier).toBe(3);
    const opening = computeEffects([{ id: "opening", upgraded: false }]);
    expect(opening.kickoffWords).toBe(3);
    const bolt = computeEffects([{ id: "bolt", upgraded: false }]);
    expect([bolt.boltSeconds, bolt.boltCoins]).toEqual([20, 3]);
    // Diana: the golden words (one a floor without her; three, five mejorada)
    expect(computeEffects([]).targetWords).toBe(1);
    const target = computeEffects([{ id: "target", upgraded: false }]);
    expect([target.targetWords, target.targetSeconds, target.targetCoins, target.targetReveal]).toEqual([3, 3, 2, true]);
    expect(computeEffects([{ id: "target", upgraded: true }])).toMatchObject({ targetWords: 5, hunterPoints: 0 });
    // …and their prize ×2
    expect([computeEffects([]).goldenFactor, target.goldenFactor]).toEqual([1, 2]);
    for (const id of RETIRED_CARDS) expect(CARD_BY_ID[id]?.eventOnly, id).toBe(true);
  });

  it("a finisher adds ×0,15 for each card of its family", () => {
    const owned = [
      { id: "pocket", upgraded: false },
      { id: "interest", upgraded: false },
      { id: "hoard", upgraded: false },
    ];
    expect(computeEffects(owned).scoreMultiplier).toBeCloseTo(1 + 0.15 * 3);
  });

  it("family cards come more often from floor 3", () => {
    const owned = [
      { id: "pocket", upgraded: false },
      { id: "interest", upgraded: false },
      { id: "piggyBank", upgraded: false },
    ];
    expect(familyPull("vault", familyCounts(owned))).toBe(3);
    expect(familyPull("hourglass", familyCounts(owned))).toBe(1);
  });

  it("Destino offers two different sets of challenges, and the floor brings the one chosen", () => {
    const e = { ...BASE_EFFECTS };
    for (let i = 0; i < 40; i++) {
      const sets = fateOptions(7, e);
      expect(sets).toHaveLength(2);
      expect(sets[0]).not.toBe(sets[1]);
      const pick = computeEffects([{ id: "fate", upgraded: false, pick: sets[0] }]);
      const m = drawFloorMechanics(7, "easy", pick);
      const on = Object.entries(m).filter(([, v]) => v).map(([k]) => k).sort();
      expect(on.join("+")).toBe(sets[0]);
      expect(pick.fateBonus).toBe(0);
    }
  });

  it("Destino's second set: always harder by weight, and its words +25 %", () => {
    // (floor 1 has only two challenges to draw from)
    for (const floor of [1, 4, 5, 7, 9])
      for (let i = 0; i < 40; i++) {
        const [easy, hard] = fateOptions(floor, BASE_EFFECTS);
        expect([fateHard(easy), fateHard(hard)]).toEqual([false, true]);
        expect(fateSet(hard).length - fateSet(easy).length).toBeGreaterThanOrEqual(0);
        expect(fateSet(hard).length - fateSet(easy).length).toBeLessThanOrEqual(1);
        const gap = fateWeight(hard) - fateWeight(easy);
        expect(gap).toBeGreaterThanOrEqual(2);
        expect(gap).toBeLessThanOrEqual(4);
        // (with challenges enough, none in both)
        if (floor === 9) expect(fateSet(hard).filter((m) => fateSet(easy).includes(m))).toEqual([]);
        const e = computeEffects([{ id: "fate", upgraded: false, pick: hard }]);
        expect(e.fateBonus).toBe(0.25);
        const m = drawFloorMechanics(floor, "easy", e);
        const on = Object.entries(m).filter(([, v]) => v).map(([k]) => k).sort();
        expect(on).toEqual(fateSet(hard));
      }
    // Whatever the cards leave to draw from, there is a hard one
    const all = ["still", "dark", "fake", "lightning", "hidden", "mirrored", "first"] as const;
    for (const a of all)
      for (const b of all)
        for (const floor of [1, 5, 7, 9]) {
          const e = { ...BASE_EFFECTS, removeMechanics: [a], forceMechanics: [b] };
          const sets = fateOptions(floor, e, Math.random, "hard");
          if (sets.length === 0) continue;
          expect(fateWeight(sets[1])).toBeGreaterThan(fateWeight(sets[0]));
          expect(fateSet(sets.join("+").replace("!", ""))).not.toContain(a);
        }
    // An older run's pick: as it was
    expect(computeEffects([{ id: "fate", upgraded: false, pick: "dark>still" }])).toMatchObject({
      fatePick: "dark",
      fateReject: "still",
      fateBonus: 0,
    });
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
    const r = {
      timeLeft: 45,
      wordsFound: 9,
      wordsBeyondGoal: 3,
      perfect: true,
      longWordsFound: 2,
    };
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
      if (first.eyeEveryMs) {
        expect(a.eyeEveryMs!).toBeGreaterThan(b.eyeEveryMs!);
        expect(b.eyeForMs!).toBeLessThan(first.eyeForMs!);
      }
      if (first.guardAfter) expect(a.guardAfter!).toBeGreaterThan(b.guardAfter!);
      if (first.growEveryMs) {
        expect(a.growEveryMs!).toBeGreaterThan(b.growEveryMs!);
        expect(b.growEveryMs!).toBeGreaterThan(first.growEveryMs);
        expect(a.growPct!).toBeLessThan(b.growPct!);
        expect(b.growPct!).toBeLessThanOrEqual(first.growPct!);
      }
      if (first.hangEveryMs) {
        // (El Murciélago's are its first two phases, whole)
        expect([a, b]).toEqual(boss.phases.slice(0, 2));
      }
      if (first.stealEveryMs) {
        expect(a.stealEveryMs!).toBeGreaterThan(b.stealEveryMs!);
        expect(b.stealEveryMs!).toBeGreaterThan(first.stealEveryMs);
        expect(b.stealCount!).toBeLessThanOrEqual(first.stealCount!);
      }
      if (first.hideWordLengths) {
        expect(a.fogColumns!).toBeLessThan(b.fogColumns!);
        expect(b.fogColumns!).toBeLessThan(3);
      }
      if (first.dimEveryMs) {
        expect(a.dimEveryMs!).toBeGreaterThan(b.dimEveryMs!);
        expect(b.dimEveryMs!).toBeGreaterThanOrEqual(first.dimEveryMs);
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

  it("knows each word's column in the list (3, top to bottom)", () => {
    const col = (i: number) => wordColumn(i, 13);
    expect([0, 4, 5, 9, 10, 12].map(col)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(wordColumn(-1, 13)).toBe(-1);
  });
});

describe("BABEL families' new cards", () => {
  const fx = (id: string, upgraded = false) => computeEffects([{ id, upgraded }]);
  const o = { timeLeft: 35, wordsBeyondGoal: 0, points: 110, goal: 100 };
  const floor = { boss: false, bonus: false, retry: false };

  it("Rayo, Justo and Equilibrista multiply a whole passed floor", () => {
    expect(floorCardBonus(o, fx("bolt"), 200, floor)).toEqual({ bolt: 100 });
    expect(floorCardBonus({ ...o, timeLeft: 19 }, fx("bolt"), 200, floor)).toEqual({});
    expect(floorCardBonus(o, fx("exact"), 200, floor)).toEqual({ exact: 100 });
    expect(floorCardBonus({ ...o, wordsBeyondGoal: 1 }, fx("exact"), 200, floor)).toEqual({});
    expect(floorCardBonus(o, fx("tightrope"), 200, floor)).toEqual({ tightrope: 200 });
    // (past the goal's 15 %: nothing)
    expect(floorCardBonus({ ...o, points: 120 }, fx("tightrope"), 200, floor)).toEqual({});
    // (never on the boss)
    expect(floorCardBonus(o, fx("bolt"), 200, { ...floor, boss: true })).toEqual({});
  });

  it("Fénix only on a floor played again; A toda prisa: 8 points a second left instead of 2", () => {
    expect(floorCardBonus(o, fx("phoenix"), 200, floor)).toEqual({});
    expect(floorCardBonus(o, fx("phoenix"), 200, { ...floor, retry: true })).toEqual({ phoenix: 50 });
    // 35 s: 6 more each, whatever the floor gave (mejorada, 10 more)
    expect(floorCardBonus(o, fx("rush"), 200, floor)).toEqual({ rush: 35 * 6 });
    expect(floorCardBonus({ ...o, timeLeft: 1 }, fx("rush"), 900, floor)).toEqual({ rush: 6 });
    expect(floorCardBonus(o, fx("rush", true), 200, floor)).toEqual({ rush: 35 * 10 });
    expect(floorCardBonus({ ...o, timeLeft: 0 }, fx("rush"), 200, floor)).toEqual({});
  });

  it("Caja fuerte: 20 % of the coins left, up to 15", () => {
    expect(vaultCoins(40, fx("vault"))).toBe(8);
    expect(vaultCoins(200, fx("vault"))).toBe(15);
    expect(vaultCoins(200, fx("vault", true))).toBe(25);
    expect(vaultCoins(40, BASE_EFFECTS)).toBe(0);
  });

  it("Coleccionista: coins per challenge of a floor passed", () => {
    const r = { timeLeft: 0, wordsFound: 5, wordsBeyondGoal: 0, perfect: false, challenges: 2 };
    expect(floorCoins(r, fx("collector")) - floorCoins(r, BASE_EFFECTS)).toBe(4);
  });

  it("pacts of the families: Usura, Temerario, Sangría and Austero with Tijeras", () => {
    const half = (id: string) => computeEffects([{ id, upgraded: false, power: 0.5 }]);
    expect(fx("usury").minCoinsKept).toBe(15);
    expect(half("usury").minCoinsKept).toBe(8);
    expect(fx("daredevil").secondsPerChallenge).toBe(-4);
    expect(half("daredevil").secondsPerChallenge).toBe(-2);
    expect(fx("bloodletting").shopTakesLife).toBe(true);
    expect(half("bloodletting").shopTakesLife).toBe(false);
    expect(half("bloodletting").lateShopTakesLife).toBe(true);
    expect(fx("austere").austereWords).toBe(10);
    expect(half("austere").austereWords).toBe(15);
  });

  it("Vértigo: ×1,75, the boss's floor too, and the challenges show later", () => {
    const e = fx("vertigo");
    expect(e.scoreMultiplier).toBeCloseTo(1.75);
    expect(e.bossExtraChallenges).toBe(1);
    expect(e.revealBonusPct).toBeLessThan(0);
  });

  it("every new card has its texts and its drawing", async () => {
    const es = (await import("../../i18n/locales/es.json")).default as unknown as {
      babel: { cards: Record<string, { name?: string; desc?: string }> };
    };
    const { hasGlyph } = await import("../../atoms/BabelGlyph");
    for (const id of Object.keys(CARD_FAMILIES)) {
      expect(es.babel.cards[id]?.name, id).toBeTruthy();
      expect(es.babel.cards[id]?.desc, id).toBeTruthy();
      expect(hasGlyph(id), id).toBe(true);
    }
  });
});

describe("BABEL LEXIO family", () => {
  const fx = (ids: string[], up = false) =>
    computeEffects(ids.map((id) => ({ id, upgraded: up })));

  it("leaves LEXIO as in INFINITO without its cards", () => {
    const e = fx([]);
    expect(e.lexioBarFactor).toBe(1);
    expect(babelLexioSteps(e)).toEqual([2, 3]);
    expect(e.lexioOffFactor).toBe(1);
  });

  it("tunes the bar and the multipliers", () => {
    expect(fx(["spark"])).toMatchObject({ lexioBarFactor: 1, lexioStartCharge: 0.3, lexioArriveHints: 2 });
    expect(fx(["spark"], true)).toMatchObject({ lexioStartCharge: 0.45, lexioArriveHints: 2 });
    // (LEXIO largo and Enlace, retired, in games saved before)
    expect(fx(["longLexio"]).lexioBarFactor).toBe(0.9);
    expect(fx(["chainWindow"], true).lexioBarFactor).toBe(0.8);
    expect(fx(["lexioGold"]).lexioCoinEvery).toBe(2);
    expect(fx(["warmUp"], true).lexioStartCharge).toBe(0.4);
    expect(babelLexioSteps(fx(["frenzy"]))).toEqual([3, 4]);
    expect(babelLexioSteps(fx(["frenzy"], true))).toEqual([4, 5]);
    // (its improvement gives coins, not SÚPER's multiplier; Eco, half more)
    expect([fx([]), fx(["rewind"]), fx(["rewind"], true)].map((e) => [e.lexioRewind, e.lexioRewindCoins])).toEqual([[false, 0], [true, 0], [true, 1]]);
    expect(computeEffects([{ id: "rewind", upgraded: false, power: 2 }]).lexioRewindBonus).toBe(0.5);
    expect(babelLexioSteps(computeEffects([{ id: "frenzy", upgraded: true, power: 2 }]))).toEqual([5, 6]);
    // (Frenesí is back; Rebobinar took Crono LEXIO's place)
    expect(RETIRED_CARDS).not.toContain("frenzy");
    expect(RETIRED_CARDS).toContain("lexioClock");
    // (Crono LEXIO: no coins since it only says its seconds)
    expect(fx(["lexioClock"])).toMatchObject({ lexioClimbSeconds: 5, lexioCoinEvery: 0 });
  });

  it("has its pacts: Fiebre halves the words before MODO LEXIO, Barra pesada asks for more", () => {
    expect(fx(["fever"]).lexioOffFactor).toBe(0.5);
    expect(babelLexioSteps(fx(["fever"], true))).toEqual([2.25, 3.25]);
    expect(fx(["heavyBar"]).lexioBarFactor).toBe(1.2);
    expect(fx(["heavyBar"]).comboMs).toBe(-2000);
    // (improved, it only punishes less)
    expect(fx(["heavyBar"], true).lexioBarFactor).toBeCloseTo(1.15);
    expect(fx(["heavyBar"], true).comboMs).toBe(-1000);
    // (with Crescendo, that makes it longer, the usual)
    expect(fx(["heavyBar", "crescendo"]).comboMs).toBe(0);
    expect(CARD_BY_ID.fever.multiplier).toBe(2);
    expect(CARD_BY_ID.heavyBar.multiplier).toBe(1.5);
  });

  it("has a finisher and every card in the LEXIO family", () => {
    expect(FINISHERS.lexioCrown).toBe("lexio");
    for (const id of ["spark", "longLexio", "chainWindow", "lexioGold", "warmUp", "frenzy", "rewind", "lexioClock", "fever", "heavyBar", "lexioCrown"])
      expect(cardFamilies(id)).toContain("lexio");
  });

  it("never offers Chispa with Barra pesada", () => {
    for (let i = 0; i < 200; i++) {
      const c = drawChoice([{ id: "spark", upgraded: false }], Math.random, { floor: 4 });
      expect(c).not.toContain("heavyBar");
    }
  });
});

describe("BABEL: holding coins or lives pays up to a point, pacts always cost", () => {
  it("Corazón roto also raises the goal", () => {
    expect(computeEffects([{ id: "noLives", upgraded: false }]).objectiveDelta).toBe(3);
    expect(computeEffects([{ id: "noLives", upgraded: false, power: 0.5 }]).objectiveDelta).toBe(2);
  });
});

describe("BABEL ESTRATEGA", () => {
  it("every strategy card asks for a choice, and only the chosen ones are in the ESTRATEGIA box", () => {
    const strategies = CARDS.filter((c) => c.kind === "strategy" && !c.eventOnly);
    expect(strategies.length).toBeGreaterThan(3);
    for (const c of strategies) expect(PLAN_CARDS).toContain(c.id);
    const owned = [
      { id: "bet", upgraded: false, pick: "pass" },
      { id: "fate", upgraded: false },
      { id: "greed", upgraded: false },
      { id: "masterPlay", upgraded: false, pick: "long" },
    ];
    expect(pickedPlans(owned).map((c) => c.id)).toEqual(["bet", "masterPlay"]);
  });
  it("with 2 of its cards, one of the 3 is of it (a strategy card when the rest are taken)", () => {
    const owned = ["echo", "shield", "noTip"].map((id) => ({ id, upgraded: false }));
    for (let i = 0; i < 100; i++)
      expect(drawChoice(owned, Math.random, { floor: 4 }).some((id) => cardFamilies(id).includes("estratega"))).toBe(true);
  });
});

describe("BABEL merged cards", () => {
  it("every merged reward names real cards, the retired one first when owned", () => {
    for (const ids of Object.values(MERGED_SOURCES)) for (const id of ids) expect(CARD_BY_ID[id]).toBeDefined();
    expect(sourceCard([], "anagram")).toBe("rhyme");
    expect(sourceCard([{ id: "anagram" }], "anagram")).toBe("anagram");
  });

  it("Rayo's floor bonus goes to the card that gives it", () => {
    expect(computeEffects([{ id: "bolt", upgraded: false }]).boltCard).toBe("bolt");
  });
});

describe("BABEL glyphs", () => {
  it("2×1 has its drawing but isn't a profile icon", async () => {
    const { BABEL_EMBLEM_IDS, hasGlyph } = await import("../../atoms/BabelGlyph");
    expect(hasGlyph("twoForOne")).toBe(true);
    expect(BABEL_EMBLEM_IDS).not.toContain("twoForOne");
  });
});

describe("El Apagón's floor", () => {
  const on = (m: object) => Object.entries(m).filter(([, v]) => v === true).map(([k]) => k);
  it("never has another thing that covers letters: other challenges instead", () => {
    for (let i = 0; i < 40; i++) {
      const now = swapCovers({ ...NO_MECHANICS, lightning: true, dark: true, hidden: true }, 8, BASE_EFFECTS, () => i / 40);
      expect(on(now)).toHaveLength(3);
      for (const m of COVERS) expect(now[m]).toBe(false);
    }
    expect(on(swapCovers({ ...NO_MECHANICS, still: true, fake: true }, 8, BASE_EFFECTS)).sort()).toEqual(["fake", "still"]);
  });
  it("floor 4, with nothing else to draw: one less", () => {
    expect(on(swapCovers({ ...NO_MECHANICS, dark: true, still: true }, 4, BASE_EFFECTS))).toEqual(["still"]);
    expect(on(swapCovers({ ...NO_MECHANICS, dark: true }, 4, BASE_EFFECTS))).toEqual(["still"]);
  });
});

describe("cards that make no sense with the run's boss", () => {
  it("never offers Estático against Remolino, nor Bruma against the fog", () => {
    const before = useBabelStore.getState().bossId;
    useBabelStore.setState({ bossId: "whirl" });
    expect(bossExclusions()).toEqual(["static"]);
    useBabelStore.setState({ bossId: "fog" });
    expect(bossExclusions()).toEqual(["silence"]);
    useBabelStore.setState({ bossId: "blackout" });
    expect(bossExclusions()).toEqual(["storm", "blind", "mask"]);
    useBabelStore.setState({ bossId: "thief" });
    expect(bossExclusions()).toEqual([]);
    useBabelStore.setState({ bossId: before });
  });
});

describe("the drawn tower", () => {
  it("every stop is a storey of its own, over its floor", () => {
    const floors = Array.from({ length: FLOORS }, (_, i) => i + 1);
    expect(floors.filter((f) => stopAfter(f))).toEqual([3, 6, 9]);
    expect([1, 3, 4, 6, 7, 9, 10].map(towerLevel)).toEqual([1, 3, 5, 7, 9, 11, 13]);
  });
});
